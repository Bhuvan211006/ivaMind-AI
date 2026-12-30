import { and, eq, gt, isNull } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { db } from '../db/index.ts';
import { createAuditLog, getOrCreateUser } from '../db/queries.ts';
import { authSessions, users } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  hashOpaqueToken,
  verifySessionToken,
  type AccountRole,
} from '../lib/security.ts';

export type DbUserRecord = typeof users.$inferSelect;

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: DbUserRecord;
  authSessionId?: number;
  portalRole?: string;
  isSandbox?: boolean;
}

export function extractCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0]!.trim();
  }
  return req.ip || req.socket.remoteAddress || '';
}

function isMutatingMethod(method: string): boolean {
  return method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
}

function hasValidCsrfProof(req: Request): boolean {
  const customHeader = req.headers['x-requested-with'];
  if (typeof customHeader === 'string' && customHeader === 'VivaMind-SPA') {
    return true;
  }
  const host = req.get('host');
  const origin = req.get('origin');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  return false;
}

async function resolveSessionToken(
  rawToken: string,
): Promise<{ user: DbUserRecord; sessionId: number; portalRole: string } | null> {
  const parsed = verifySessionToken(rawToken);
  if (!parsed) return null;

  const tokenHash = hashOpaqueToken(rawToken);
  const now = new Date();

  const [session] = await db
    .select()
    .from(authSessions)
    .where(
      and(
        eq(authSessions.id, parsed.sessionId),
        eq(authSessions.tokenHash, tokenHash),
        isNull(authSessions.revokedAt),
        gt(authSessions.expiresAt, now),
      ),
    )
    .limit(1);

  if (!session) return null;

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1);

  if (!user) return null;
  return { user, sessionId: session.id, portalRole: session.portalRole };
}

export async function authenticateRequest(
  req: AuthRequest,
): Promise<{ ok: true; authenticated: boolean } | { ok: false; status: number; error: string }> {
  const authHeader = req.headers.authorization;
  const cookieToken = extractCookie(req.headers.cookie, 'vm_session');

  if (authHeader) {
    if (!authHeader.startsWith('Bearer ')) {
      return { ok: false, status: 401, error: 'Unauthorized: Malformed Authorization header.' };
    }
    const bearerToken = authHeader.slice('Bearer '.length).trim();
    if (!bearerToken) {
      return { ok: false, status: 401, error: 'Unauthorized: Empty Bearer token.' };
    }

    // 1. Check server-signed VivaMind session token first
    const sessionResolved = await resolveSessionToken(bearerToken);
    if (sessionResolved) {
      const st = sessionResolved.user.accountStatus;
      if (st !== 'active') {
        return {
          ok: false,
          status: 403,
          error:
            st === 'suspended'
              ? 'Account suspended. Contact an institutional administrator.'
              : st === 'pending_approval'
                ? 'Account is pending administrator approval.'
                : 'Account is deactivated.',
        };
      }
      req.dbUser = sessionResolved.user;
      req.authSessionId = sessionResolved.sessionId;
      req.portalRole = sessionResolved.portalRole;
      req.isSandbox = false;
      return { ok: true, authenticated: true };
    }

    // 2. Otherwise verify Firebase ID Token via Firebase Admin
    try {
      const decoded = await adminAuth.verifyIdToken(bearerToken);
      const dbUser = await getOrCreateUser({
        uid: decoded.uid,
        email: decoded.email ?? 'user@vivamind.edu',
        displayName: decoded.name || decoded.email?.split('@')[0] || 'VivaMind User',
      });
      if (dbUser.accountStatus !== 'active') {
        return {
          ok: false,
          status: 403,
          error:
            dbUser.accountStatus === 'suspended'
              ? 'Account suspended. Contact an institutional administrator.'
              : dbUser.accountStatus === 'pending_approval'
                ? 'Account is pending administrator approval.'
                : 'Account is deactivated.',
        };
      }
      req.user = decoded;
      req.dbUser = dbUser;
      req.isSandbox = false;
      return { ok: true, authenticated: true };
    } catch {
      return { ok: false, status: 401, error: 'Unauthorized: Invalid or expired authentication token.' };
    }
  }

  // 3. Fallback to HttpOnly vm_session cookie
  if (cookieToken) {
    if (isMutatingMethod(req.method) && !hasValidCsrfProof(req)) {
      return { ok: false, status: 403, error: 'Forbidden: Missing CSRF protection header.' };
    }
    const sessionResolved = await resolveSessionToken(cookieToken);
    if (!sessionResolved) {
      return { ok: false, status: 401, error: 'Session expired or revoked. Please sign in again.' };
    }
    if (sessionResolved.user.accountStatus !== 'active') {
      return {
        ok: false,
        status: 403,
        error:
          sessionResolved.user.accountStatus === 'suspended'
            ? 'Account suspended. Contact an institutional administrator.'
            : 'Account is not active.',
      };
    }
    req.dbUser = sessionResolved.user;
    req.authSessionId = sessionResolved.sessionId;
    req.portalRole = sessionResolved.portalRole;
    req.isSandbox = false;
    return { ok: true, authenticated: true };
  }

  return { ok: true, authenticated: false };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const result = await authenticateRequest(req);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    if (!result.authenticated || !req.dbUser) {
      res.status(401).json({ error: 'Authentication required for this portal resource.' });
      return;
    }
    next();
  } catch (error) {
    console.error('Authentication middleware error:', error);
    res.status(500).json({ error: 'Authentication verification failed.' });
  }
};

export const optionalAuthWithSandbox = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const result = await authenticateRequest(req);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    if (!result.authenticated) {
      req.isSandbox = true;
    }
    next();
  } catch (error) {
    console.error('Optional auth middleware error:', error);
    res.status(500).json({ error: 'Authentication check failed.' });
  }
};

export function requireRole(...allowedRoles: AccountRole[]) {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    const role = (req.dbUser?.role ?? 'guest') as AccountRole;
    if (!req.dbUser || req.isSandbox || !allowedRoles.includes(role)) {
      await createAuditLog({
        actorUserId: req.dbUser?.id ?? null,
        actorEmail: req.dbUser?.email ?? 'sandbox-or-anonymous',
        actorRole: req.dbUser?.role ?? 'sandbox',
        action: 'ACCESS_DENIED',
        targetType: 'route',
        targetId: `${req.method} ${req.path}`,
        details: { requiredRoles: allowedRoles },
        ipAddress: getClientIp(req),
      });
      res.status(403).json({
        error: `Forbidden: ${allowedRoles.join(' or ')} role privileges required.`,
      });
      return;
    }
    next();
  };
}

export async function requireSuperAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const user = req.dbUser;
  const isSuper = Boolean(user && (user.role === 'super_admin' || user.isSuperAdmin));
  if (!user || !isSuper) {
    await createAuditLog({
      actorUserId: user?.id ?? null,
      actorEmail: user?.email ?? 'anonymous',
      actorRole: user?.role ?? 'guest',
      action: 'SUPER_ADMIN_ACCESS_DENIED',
      targetType: 'route',
      targetId: `${req.method} ${req.path}`,
      ipAddress: getClientIp(req),
    });
    res.status(403).json({
      error: 'Forbidden: Only Super Administrators can perform administrator governance actions.',
    });
    return;
  }
  next();
}
