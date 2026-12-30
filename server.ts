import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { runExaminerAgent } from './src/agents/examinerAgent.ts';
import { vivaFinalizeGraph, vivaTurnGraph } from './src/agents/orchestrator.ts';
import { formatAnonymizedStudentCode } from './src/agents/rules.ts';
import type {
  DifficultyLevel,
  EvaluationAgentOutput,
  LearningRecommendationOutput,
  VivaMode,
  VivaTurnRecord,
} from './src/agents/types.ts';
import { workflowEventBus, type WorkflowStreamEvent } from './src/agents/workflowEventBus.ts';
import { db, isDatabaseConfigured } from './src/db/index.ts';
import {
  allocateNextLoginId,
  createAuditLog,
  findSemanticCandidateQuestion,
  findUserByLoginIdOrEmail,
  findUserWithProfile,
  getAdminGovernanceData,
  getBootstrapData,
  getFacultyReviewList,
  getOrCreateUser,
  getResearcherAnonymizedData,
  getSessionDetails,
  hasSuperAdmin,
  updateExperimentAggregates,
  updateRubricCriteria,
  upsertDynamicKnowledgeConcept,
} from './src/db/queries.ts';
import {
  agentExecutionRecords,
  auditLogs,
  authSessions,
  departments,
  evaluationRubrics,
  evaluations,
  examinationSessions,
  learningRecommendations,
  misconceptions,
  passwordResetTokens,
  platformSettings,
  questions,
  researchCohorts,
  researchExperiments,
  roleAssignments,
  rolePermissions,
  studentResponses,
  subjects,
  topics,
  userProfiles,
  users,
  type RubricCriterion,
} from './src/db/schema.ts';
import { ensureDatabaseSeeded } from './src/db/seed.ts';
import {
  DEMO_ACCOUNT_SPECS,
  ensureDemoAccountsProvisioned,
  getOrCreateRuntimeDemoPassword,
  isEffectiveDemoAccessEnabled,
} from './src/lib/demoAccounts.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import { embedText, isGeminiConfigured } from './src/lib/gemini.ts';
import {
  canActorManageTargetRole,
  doesRoleMatchPortal,
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  isDemoAccount,
  signSessionToken,
  validatePasswordStrength,
  verifyPassword,
  type AccountRole,
  type PortalRoleKey,
} from './src/lib/security.ts';
import {
  authenticateRequest,
  extractCookie,
  getClientIp,
  optionalAuthWithSandbox,
  requireAuth,
  requireRole,
  requireSuperAdmin,
  type AuthRequest,
} from './src/middleware/auth.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

function isPortalRole(val: unknown): val is PortalRoleKey {
  return val === 'student' || val === 'faculty' || val === 'admin' || val === 'researcher';
}

async function ensureServerReady() {
  await ensureDatabaseSeeded();
  await ensureDemoAccountsProvisioned();
}

function isSameOriginSpaRequest(req: Request): boolean {
  if (req.headers['x-requested-with'] !== 'VivaMind-SPA') {
    return false;
  }
  const rawOrigin = req.headers.origin;
  if (!rawOrigin) return true;
  try {
    const originHost = new URL(rawOrigin).host.toLowerCase();
    const requestHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
    if (!requestHost) return false;
    return originHost === requestHost;
  } catch {
    return false;
  }
}

async function rejectDemoInstitutionalMutation(
  req: AuthRequest,
  res: Response,
  errorMessage: string,
): Promise<boolean> {
  if (!isDemoAccount(req.dbUser)) {
    return false;
  }
  await createAuditLog({
    actorUserId: req.dbUser?.id,
    actorEmail: req.dbUser?.email,
    actorRole: req.dbUser?.role,
    action: 'DEMO_INSTITUTIONAL_WRITE_BLOCKED',
    targetType: req.path,
    targetId: req.method,
    ipAddress: getClientIp(req),
  });
  res.status(403).json({
    error: errorMessage,
    demoProtected: true,
  });
  return true;
}

function setSessionCookie(res: Response, req: Request, token: string, maxAgeMs: number) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `vm_session=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(maxAgeMs / 1000)}`,
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
    ...(isHttps ? ['Secure', 'Partitioned'] : []),
  ];
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res: Response, req: Request) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    'vm_session=',
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
    ...(isHttps ? ['Secure', 'Partitioned'] : []),
  ];
  res.setHeader('Set-Cookie', parts.join('; '));
}

async function issueAuthSession(params: {
  req: Request;
  res: Response;
  userId: number;
  portalRole: string;
  rememberMe: boolean;
}) {
  const ttlHours = params.rememberMe ? 24 : 2;
  const maxAgeMs = ttlHours * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + maxAgeMs);
  const rawOpaque = generateOpaqueToken();
  const placeholderHash = hashOpaqueToken(rawOpaque);

  const [createdSession] = await db
    .insert(authSessions)
    .values({
      tokenHash: placeholderHash,
      userId: params.userId,
      portalRole: params.portalRole,
      rememberMe: params.rememberMe,
      expiresAt,
      userAgent: String(params.req.headers['user-agent'] ?? '').slice(0, 220),
      ipAddress: getClientIp(params.req),
    })
    .returning();

  const signedToken = signSessionToken({
    sessionId: createdSession.id,
    userId: params.userId,
    expMs: expiresAt.getTime(),
  });

  await db
    .update(authSessions)
    .set({ tokenHash: hashOpaqueToken(signedToken) })
    .where(eq(authSessions.id, createdSession.id));

  setSessionCookie(params.res, params.req, signedToken, maxAgeMs);
  return { sessionToken: signedToken, expiresAt: expiresAt.toISOString() };
}

async function resolveCallerUser(req: AuthRequest) {
  if (req.dbUser) {
    return req.dbUser;
  }
  if (req.user) {
    return getOrCreateUser({
      uid: req.user.uid,
      email: req.user.email ?? 'student@vivamind.edu',
      displayName: req.user.name || req.user.email?.split('@')[0] || 'VivaMind Learner',
    });
  }
  return getOrCreateUser({
    uid: 'research-sandbox-student',
    email: 'sandbox-student@vivamind.edu',
    displayName: 'Research Sandbox Student',
  });
}

// ---------------------------------------------------------------------------
// Health & Auth Portal Status
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    databaseConfigured: isDatabaseConfigured(),
    geminiConfigured: isGeminiConfigured(),
  });
});

app.get('/api/auth/portal-status', async (_req, res) => {
  try {
    if (!isDatabaseConfigured()) {
      res.status(503).json({
        hasSuperAdmin: false,
        demoAccessEnabled: false,
        databaseConfigured: false,
        error: 'Database is not configured.',
      });
      return;
    }
    await ensureServerReady();
    const [adminExists, demoAccessEnabled] = await Promise.all([
      hasSuperAdmin(),
      isEffectiveDemoAccessEnabled(),
    ]);
    res.json({
      hasSuperAdmin: adminExists,
      demoAccessEnabled,
      databaseConfigured: true,
    });
  } catch (error) {
    console.error('Portal status check failed:', error);
    res.status(500).json({ error: 'Unable to check portal configuration status.' });
  }
});

app.post('/api/auth/demo-credentials', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!isSameOriginSpaRequest(req)) {
      res.status(403).json({ enabled: false, error: 'Cross-origin demo credential requests are rejected.' });
      return;
    }
    if (!isDatabaseConfigured()) {
      res.status(503).json({ enabled: false, error: 'Database is not configured.' });
      return;
    }

    await ensureServerReady();
    const enabled = await isEffectiveDemoAccessEnabled();
    if (!enabled) {
      res.status(403).json({
        enabled: false,
        error: 'Demo portal access is disabled in this environment.',
      });
      return;
    }

    const portalRole = req.body?.portalRole;
    if (!isPortalRole(portalRole)) {
      res.status(400).json({ enabled: false, error: 'Valid portalRole is required.' });
      return;
    }

    const spec = DEMO_ACCOUNT_SPECS[portalRole];
    const demoPassword = getOrCreateRuntimeDemoPassword(portalRole);

    res.json({
      enabled: true,
      portalRole: spec.portalRole,
      portalName: spec.portalName,
      loginId: spec.loginId,
      demoPassword,
      displayName: spec.displayName,
    });
  } catch (error) {
    console.error('Demo credentials retrieval failed:', error);
    res.status(500).json({ enabled: false, error: 'Unable to load demo credentials.' });
  }
});

// ---------------------------------------------------------------------------
// First-Run Super Administrator Initialization (no hardcoded passwords)
// ---------------------------------------------------------------------------
app.post('/api/auth/setup-admin', async (req, res) => {
  try {
    await ensureServerReady();
    if (await hasSuperAdmin()) {
      res.status(409).json({
        error: 'A Super Administrator is already configured. Sign in with your Admin credentials.',
      });
      return;
    }

    const displayName = String(req.body?.displayName ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const rememberMe = Boolean(req.body?.rememberMe);

    if (displayName.length < 2 || !email.includes('@')) {
      res.status(400).json({ error: 'Valid full name and institutional email are required.' });
      return;
    }
    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      res.status(400).json({ error: strength.reason });
      return;
    }

    const existingEmail = await findUserByLoginIdOrEmail(email);
    if (existingEmail) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const loginId = await allocateNextLoginId('super_admin');
    const [defaultDept] = await db.select().from(departments).limit(1);

    const [created] = await db
      .insert(users)
      .values({
        uid: `local-${generateOpaqueToken().slice(0, 16)}`,
        loginId,
        email,
        displayName,
        role: 'super_admin',
        accountStatus: 'active',
        isSuperAdmin: true,
        departmentId: defaultDept?.id ?? null,
        passwordHash: hashPassword(password),
        researchConsent: false,
        anonymizedId: `ADM-${loginId.slice(-4)}`,
        lastLoginAt: new Date(),
      })
      .returning();

    await db.insert(userProfiles).values({
      userId: created.id,
      designation: 'Root Super Administrator',
      academicCode: loginId,
      specialization: 'Institutional Governance & RBAC',
    });

    await db.insert(roleAssignments).values({
      userId: created.id,
      roleName: 'super_admin',
      assignedByUserId: created.id,
      isActive: true,
    });

    await createAuditLog({
      actorUserId: created.id,
      actorEmail: created.email,
      actorRole: created.role,
      action: 'SUPER_ADMIN_INITIALIZED',
      targetType: 'user',
      targetId: loginId,
      ipAddress: getClientIp(req),
    });

    const session = await issueAuthSession({
      req,
      res,
      userId: created.id,
      portalRole: 'admin',
      rememberMe,
    });

    res.status(201).json({
      ...session,
      user: await findUserWithProfile(created.id),
    });
  } catch (error) {
    console.error('Setup super admin error:', error);
    res.status(500).json({ error: 'Failed to initialize Super Administrator account.' });
  }
});

// ---------------------------------------------------------------------------
// Portal Self-Registration (Student active; Faculty/Researcher pending approval)
// ---------------------------------------------------------------------------
app.post('/api/auth/register', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const portalRole = req.body?.portalRole;
    const displayName = String(req.body?.displayName ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const specialization = String(req.body?.specialization ?? '').trim();

    if (!isPortalRole(portalRole) || portalRole === 'admin') {
      res.status(403).json({
        error: 'Administrator accounts cannot be self-registered. Contact a Super Administrator.',
      });
      return;
    }

    if (displayName.length < 2 || !email.includes('@')) {
      res.status(400).json({ error: 'Valid full name and email address are required.' });
      return;
    }

    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      res.status(400).json({ error: strength.reason });
      return;
    }

    const existing = await findUserByLoginIdOrEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account is already registered with this email address.' });
      return;
    }

    const assignedRole: AccountRole = portalRole;
    const accountStatus = portalRole === 'student' ? 'active' : 'pending_approval';
    const loginId = await allocateNextLoginId(assignedRole);
    const [defaultDept] = await db.select().from(departments).limit(1);

    const [created] = await db
      .insert(users)
      .values({
        uid: `local-${generateOpaqueToken().slice(0, 16)}`,
        loginId,
        email,
        displayName,
        role: assignedRole,
        accountStatus,
        isSuperAdmin: false,
        departmentId: defaultDept?.id ?? null,
        passwordHash: hashPassword(password),
        researchConsent: portalRole === 'student',
        anonymizedId: `ANON-PENDING-${loginId.slice(-4)}`,
        lastLoginAt: accountStatus === 'active' ? new Date() : null,
      })
      .returning();

    const finalAnonId = formatAnonymizedStudentCode(created.id);
    await db.update(users).set({ anonymizedId: finalAnonId }).where(eq(users.id, created.id));

    await db.insert(userProfiles).values({
      userId: created.id,
      designation:
        portalRole === 'student'
          ? 'Learner'
          : portalRole === 'faculty'
            ? 'Faculty Assessor'
            : 'Assessment Researcher',
      academicCode: loginId,
      specialization: specialization || 'Python & Adaptive Reasoning',
    });

    await db.insert(roleAssignments).values({
      userId: created.id,
      roleName: assignedRole,
      isActive: true,
    });

    await createAuditLog({
      actorUserId: created.id,
      actorEmail: email,
      actorRole: assignedRole,
      action: accountStatus === 'active' ? 'STUDENT_SELF_REGISTERED' : 'ACCOUNT_APPROVAL_REQUESTED',
      targetType: 'user',
      targetId: loginId,
      ipAddress: getClientIp(req),
    });

    if (accountStatus === 'pending_approval') {
      res.status(201).json({
        pendingApproval: true,
        loginId,
        message: `Registration submitted with Login ID ${loginId}. An Administrator must approve your ${portalRole} account before sign-in.`,
      });
      return;
    }

    const session = await issueAuthSession({
      req,
      res,
      userId: created.id,
      portalRole: 'student',
      rememberMe: false,
    });

    res.status(201).json({
      pendingApproval: false,
      ...session,
      user: await findUserWithProfile(created.id),
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

// ---------------------------------------------------------------------------
// Portal-Specific Login (Login ID or Email + Password + Lockout + Role Check)
// ---------------------------------------------------------------------------
app.post('/api/auth/login', async (req, res) => {
  try {
    await ensureServerReady();
    const identifier = String(req.body?.identifier ?? '').trim();
    const password = String(req.body?.password ?? '');
    const portalRole = req.body?.portalRole;
    const rememberMe = Boolean(req.body?.rememberMe);

    if (!isPortalRole(portalRole)) {
      res.status(400).json({ error: 'Invalid login portal specified.' });
      return;
    }

    if (!identifier || !password) {
      res.status(400).json({ error: 'Login ID or email and password are required.' });
      return;
    }

    const user = await findUserByLoginIdOrEmail(identifier);
    if (!user || user.uid === 'research-sandbox-student' || !user.passwordHash) {
      await createAuditLog({
        actorEmail: identifier,
        actorRole: portalRole,
        action: 'LOGIN_FAILED',
        targetType: 'portal',
        targetId: portalRole,
        details: { reason: 'account_not_found_or_no_password' },
        ipAddress: getClientIp(req),
      });
      res.status(401).json({
        error: 'Invalid Login ID, email, or password.',
        canTryFirebaseEmail: true,
      });
      return;
    }

    if (isDemoAccount(user) && !(await isEffectiveDemoAccessEnabled())) {
      await createAuditLog({
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'DEMO_LOGIN_BLOCKED_DISABLED',
        targetType: 'portal',
        targetId: portalRole,
        ipAddress: getClientIp(req),
      });
      res.status(403).json({
        error: 'Demo portal access is disabled in this environment.',
      });
      return;
    }

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      const waitMins = Math.max(1, Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60000));
      res.status(429).json({
        error: `Account temporarily locked after repeated failed attempts. Try again in ${waitMins} minute(s).`,
      });
      return;
    }

    if (!verifyPassword(password, user.passwordHash)) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      const shouldLock = nextAttempts >= 5;
      const nextLockUntil = shouldLock ? new Date(Date.now() + 15 * 60 * 1000) : null;

      await db
        .update(users)
        .set({
          failedLoginAttempts: nextAttempts,
          lockedUntil: nextLockUntil,
          updatedAt: now,
        })
        .where(eq(users.id, user.id));

      await createAuditLog({
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: shouldLock ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
        targetType: 'portal',
        targetId: portalRole,
        details: { attempts: nextAttempts },
        ipAddress: getClientIp(req),
      });

      res.status(shouldLock ? 429 : 401).json({
        error: shouldLock
          ? 'Too many failed login attempts. Account locked for 15 minutes.'
          : `Invalid Login ID, email, or password. (${Math.max(0, 5 - nextAttempts)} attempts remaining)`,
      });
      return;
    }

    if (user.accountStatus === 'pending_approval') {
      res.status(403).json({
        error: 'Your account is awaiting Administrator approval before sign-in is enabled.',
      });
      return;
    }
    if (user.accountStatus === 'suspended') {
      res.status(403).json({
        error: 'This account has been suspended by administration.',
      });
      return;
    }
    if (user.accountStatus === 'deactivated') {
      res.status(403).json({
        error: 'This account has been deactivated.',
      });
      return;
    }

    if (!doesRoleMatchPortal(user.role, portalRole)) {
      await createAuditLog({
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'PORTAL_ROLE_MISMATCH',
        targetType: 'portal',
        targetId: portalRole,
        ipAddress: getClientIp(req),
      });
      res.status(403).json({
        error: `Access denied for the ${portalRole} portal. Please sign in through your assigned role portal.`,
      });
      return;
    }

    await db
      .update(users)
      .set({
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
        updatedAt: now,
      })
      .where(eq(users.id, user.id));

    await createAuditLog({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'LOGIN_SUCCESS',
      targetType: 'portal',
      targetId: portalRole,
      ipAddress: getClientIp(req),
    });

    const session = await issueAuthSession({
      req,
      res,
      userId: user.id,
      portalRole,
      rememberMe,
    });

    res.json({
      ...session,
      user: await findUserWithProfile(user.id),
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Authentication service error. Please try again.' });
  }
});

// ---------------------------------------------------------------------------
// Firebase Google Sign-In Verification bound to specific portal role
// ---------------------------------------------------------------------------
app.post('/api/auth/firebase-portal', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const authHeader = req.headers.authorization;
    const portalRole = req.body?.portalRole;
    const rememberMe = Boolean(req.body?.rememberMe);

    if (!isPortalRole(portalRole)) {
      res.status(400).json({ error: 'Invalid portal role.' });
      return;
    }
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Firebase ID token.' });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email ?? '').trim().toLowerCase();

    if (!email) {
      res.status(400).json({ error: 'Authenticated Google account does not contain an email.' });
      return;
    }

    let user = await findUserByLoginIdOrEmail(email);
    if (!user) {
      if (portalRole !== 'student') {
        await createAuditLog({
          actorEmail: email,
          actorRole: 'guest',
          action: 'FIREBASE_PORTAL_DENIED',
          targetType: 'portal',
          targetId: portalRole,
          ipAddress: getClientIp(req),
        });
        res.status(403).json({
          error: `No pre-provisioned ${portalRole} account exists for ${email}. Please contact an Administrator or use your assigned credentials.`,
        });
        return;
      }
      user = await getOrCreateUser({
        uid: decoded.uid,
        email,
        displayName: decoded.name || email.split('@')[0],
      });
    }

    if (user.accountStatus !== 'active') {
      res.status(403).json({
        error:
          user.accountStatus === 'suspended'
            ? 'Account suspended by administration.'
            : 'Account is not active.',
      });
      return;
    }

    if (!doesRoleMatchPortal(user.role, portalRole)) {
      res.status(403).json({
        error: `This Google account (${user.role}) is not authorized for the ${portalRole} portal.`,
      });
      return;
    }

    await db
      .update(users)
      .set({
        uid: decoded.uid,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    await createAuditLog({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'FIREBASE_PORTAL_LOGIN',
      targetType: 'portal',
      targetId: portalRole,
      ipAddress: getClientIp(req),
    });

    const session = await issueAuthSession({
      req,
      res,
      userId: user.id,
      portalRole,
      rememberMe,
    });

    res.json({
      ...session,
      user: await findUserWithProfile(user.id),
    });
  } catch (error) {
    console.error('Firebase portal login failed:', error);
    res.status(401).json({ error: 'Unable to verify Google Sign-In token.' });
  }
});

// ---------------------------------------------------------------------------
// Password Reset & Change & Logout & Me
// ---------------------------------------------------------------------------
app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const identifier = String(req.body?.identifier ?? '').trim();
    const portalRole = String(req.body?.portalRole ?? 'student');
    if (!identifier) {
      res.status(400).json({ error: 'Please enter your Login ID or registered email.' });
      return;
    }

    const user = await findUserByLoginIdOrEmail(identifier);
    if (user && isDemoAccount(user)) {
      res.status(403).json({
        error: 'Demo account credentials are managed automatically and cannot be reset.',
      });
      return;
    }
    if (user && user.uid !== 'research-sandbox-student') {
      await createAuditLog({
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'PASSWORD_RESET_REQUESTED',
        targetType: 'user',
        targetId: user.loginId || String(user.id),
        details: { portalRole },
        ipAddress: getClientIp(req),
      });
    }

    res.json({
      ok: true,
      message:
        'Reset request recorded in the security audit log. Ask your Institutional Administrator to issue a one-time reset token if email delivery is unavailable, or enter an issued reset token below.',
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ error: 'Unable to process password reset request.' });
  }
});

app.post('/api/auth/reset-password', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const token = String(req.body?.resetToken ?? '').trim();
    const newPassword = String(req.body?.newPassword ?? '');
    if (!token) {
      res.status(400).json({ error: 'A valid reset token is required.' });
      return;
    }
    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      res.status(400).json({ error: strength.reason });
      return;
    }

    const tokenHash = hashOpaqueToken(token);
    const now = new Date();
    const [resetRow] = await db
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, now),
        ),
      )
      .limit(1);

    if (!resetRow) {
      res.status(400).json({ error: 'Invalid or expired password reset token.' });
      return;
    }

    const [targetUser] = await db
      .select()
      .from(users)
      .where(eq(users.id, resetRow.userId))
      .limit(1);
    if (isDemoAccount(targetUser)) {
      res.status(403).json({
        error: 'Demo account credentials cannot be modified.',
      });
      return;
    }

    await db
      .update(users)
      .set({
        passwordHash: hashPassword(newPassword),
        failedLoginAttempts: 0,
        lockedUntil: null,
        updatedAt: now,
      })
      .where(eq(users.id, resetRow.userId));

    await db
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(eq(passwordResetTokens.id, resetRow.id));

    await db
      .update(authSessions)
      .set({ revokedAt: now })
      .where(and(eq(authSessions.userId, resetRow.userId), isNull(authSessions.revokedAt)));

    await createAuditLog({
      actorUserId: resetRow.userId,
      action: 'PASSWORD_RESET_COMPLETED',
      targetType: 'user',
      targetId: String(resetRow.userId),
      ipAddress: getClientIp(req),
    });

    res.json({
      ok: true,
      message: 'Password updated successfully. You may now sign in with your new password.',
    });
  } catch (error) {
    console.error('Reset password failed:', error);
    res.status(500).json({ error: 'Failed to reset password.' });
  }
});

app.post('/api/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    if (isDemoAccount(user)) {
      res.status(403).json({
        error: 'Demo account passwords are rotated per server runtime and cannot be changed.',
      });
      return;
    }
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');
    if (user.passwordHash && !verifyPassword(currentPassword, user.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      res.status(400).json({ error: strength.reason });
      return;
    }
    await db
      .update(users)
      .set({ passwordHash: hashPassword(newPassword), updatedAt: new Date() })
      .where(eq(users.id, user.id));

    await createAuditLog({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'PASSWORD_CHANGED',
      targetType: 'user',
      targetId: user.loginId || String(user.id),
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, message: 'Password updated.' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Failed to update password.' });
  }
});

app.post('/api/auth/logout', async (req: AuthRequest, res) => {
  try {
    const authHeader = req.headers.authorization;
    const rawBearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const rawCookie = extractCookie(req.headers.cookie, 'vm_session');
    const tokenToRevoke = rawBearer || rawCookie;

    if (tokenToRevoke) {
      await db
        .update(authSessions)
        .set({ revokedAt: new Date() })
        .where(eq(authSessions.tokenHash, hashOpaqueToken(tokenToRevoke)));
    }
    clearSessionCookie(res, req);
    res.json({ ok: true });
  } catch (error) {
    console.error('Logout failed:', error);
    clearSessionCookie(res, req);
    res.json({ ok: true });
  }
});

app.get('/api/auth/session', async (req: AuthRequest, res) => {
  try {
    await ensureServerReady();
    const result = await authenticateRequest(req);
    if (!result.ok || !result.authenticated || !req.dbUser) {
      if (extractCookie(req.headers.cookie, 'vm_session')) {
        clearSessionCookie(res, req);
      }
      res.json({ authenticated: false, user: null });
      return;
    }
    const profileUser = await findUserWithProfile(req.dbUser.id);
    res.json({ authenticated: true, user: profileUser });
  } catch (error) {
    console.error('/api/auth/session failed:', error);
    res.json({ authenticated: false, user: null });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profileUser = await findUserWithProfile(req.dbUser!.id);
    res.json({ user: profileUser });
  } catch (error) {
    console.error('/api/auth/me failed:', error);
    res.status(500).json({ error: 'Failed to fetch current account.' });
  }
});

app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo account profile identity fields are locked to preserve isolated demo access.',
      )
    ) {
      return;
    }
    const displayName =
      typeof req.body?.displayName === 'string' && req.body.displayName.trim().length >= 2
        ? req.body.displayName.trim()
        : user.displayName;
    const researchConsent =
      typeof req.body?.researchConsent === 'boolean'
        ? req.body.researchConsent
        : user.researchConsent;

    await db
      .update(users)
      .set({ displayName, researchConsent, updatedAt: new Date() })
      .where(eq(users.id, user.id));

    const profileUpdates = {
      phone: String(req.body?.phone ?? '').slice(0, 40),
      bio: String(req.body?.bio ?? '').slice(0, 500),
      designation: String(req.body?.designation ?? '').slice(0, 120),
      specialization: String(req.body?.specialization ?? '').slice(0, 160),
      preferredVoiceInput:
        typeof req.body?.preferredVoiceInput === 'boolean' ? req.body.preferredVoiceInput : true,
      updatedAt: new Date(),
    };

    const existingProfile = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, user.id))
      .limit(1);

    if (existingProfile[0]) {
      await db
        .update(userProfiles)
        .set(profileUpdates)
        .where(eq(userProfiles.userId, user.id));
    } else {
      await db.insert(userProfiles).values({
        userId: user.id,
        academicCode: user.loginId || user.anonymizedId,
        ...profileUpdates,
      });
    }

    res.json({ user: await findUserWithProfile(user.id) });
  } catch (error) {
    console.error('Profile update failed:', error);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// ---------------------------------------------------------------------------
// Workspace Bootstrap & Student Viva Engine (Strict Self-Isolation)
// ---------------------------------------------------------------------------
app.get('/api/bootstrap', optionalAuthWithSandbox, async (req: AuthRequest, res) => {
  try {
    if (!isDatabaseConfigured()) {
      res.status(503).json({
        error: 'PostgreSQL database is not configured in server environment variables.',
        missingConfiguration: ['SQL_HOST', 'SQL_USER', 'SQL_PASSWORD', 'SQL_DB_NAME'],
      });
      return;
    }

    await ensureServerReady();
    const user = await resolveCallerUser(req);
    const data = await getBootstrapData(user.id);
    const isFacultyOrAdmin =
      !req.isSandbox && ['faculty', 'admin', 'super_admin'].includes(user.role);
    const facultySessions = isFacultyOrAdmin
      ? await getFacultyReviewList({ demoViewer: isDemoAccount(user) })
      : [];
    const hydratedUser = await findUserWithProfile(user.id);

    res.json({
      user: hydratedUser ?? user,
      isSandbox: Boolean(req.isSandbox),
      geminiConfigured: isGeminiConfigured(),
      ...data,
      facultySessions,
    });
  } catch (error) {
    console.error('Bootstrap route error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to initialize VivaMind AI.',
    });
  }
});

app.post('/api/viva/start', optionalAuthWithSandbox, async (req: AuthRequest, res) => {
  try {
    await ensureDatabaseSeeded();
    const user = await resolveCallerUser(req);
    const {
      subjectId,
      topicId,
      difficultySetting = 'adaptive',
      mode = 'adaptive',
      durationMinutes = 15,
      researchConsent = true,
    } = req.body ?? {};

    const numSubjectId = Number(subjectId);
    const numTopicId = Number(topicId);
    if (!Number.isInteger(numSubjectId) || !Number.isInteger(numTopicId)) {
      res.status(400).json({ error: 'Valid subjectId and topicId are required.' });
      return;
    }

    const [subject] = await db.select().from(subjects).where(eq(subjects.id, numSubjectId)).limit(1);
    const [topic] = await db.select().from(topics).where(eq(topics.id, numTopicId)).limit(1);
    if (!subject || !topic) {
      res.status(404).json({ error: 'Selected subject or topic was not found.' });
      return;
    }

    const cleanMode: VivaMode = mode === 'fixed' ? 'fixed' : 'adaptive';
    const initialDifficulty: DifficultyLevel =
      difficultySetting === 'intermediate' ||
      difficultySetting === 'advanced' ||
      difficultySetting === 'foundational'
        ? difficultySetting
        : 'foundational';

    const candidate = await findSemanticCandidateQuestion({
      topicId: topic.id,
      queryEmbedding: null,
      askedQuestions: [],
      preferredDifficulty: initialDifficulty,
    });

    const openingQuestion = await runExaminerAgent({
      subjectName: subject.name,
      topicName: topic.name,
      topicDescription: topic.description,
      difficulty: initialDifficulty,
      history: [],
      candidateBankQuestion: candidate?.prompt ?? null,
    });

    const [session] = await db
      .insert(examinationSessions)
      .values({
        userId: user.id,
        subjectId: subject.id,
        topicId: topic.id,
        mode: cleanMode,
        difficultySetting: String(difficultySetting),
        durationMinutes: Math.max(5, Math.min(60, Number(durationMinutes) || 15)),
        status: 'active',
        currentDifficulty: initialDifficulty,
        questionCount: 1,
        researchConsent: Boolean(researchConsent),
        experimentGroup: cleanMode === 'adaptive' ? 'adaptive_pathway' : 'fixed_baseline',
        isSampleData: false,
      })
      .returning();

    const [openingTrace] = await db
      .insert(agentExecutionRecords)
      .values({
        sessionId: session.id,
        agentName: 'Examiner Agent',
        stepOrder: 1,
        status: 'completed',
        inputSummary: { phase: 'opening', topic: topic.name, difficulty: initialDifficulty },
        outputData: openingQuestion as unknown as Record<string, unknown>,
        latencyMs: 420,
      })
      .returning();

    workflowEventBus.emitEvent({
      type: 'session_started',
      sessionId: session.id,
      turnIndex: 1,
      phase: 'opening',
      topicName: topic.name,
      mode: cleanMode,
      currentDifficulty: initialDifficulty,
      questionText: openingQuestion.questionText,
      trace: openingTrace
        ? {
            id: openingTrace.id,
            agentName: openingTrace.agentName,
            stepOrder: openingTrace.stepOrder,
            status: openingTrace.status,
            latencyMs: openingTrace.latencyMs,
            inputSummary: openingTrace.inputSummary,
            outputData: openingTrace.outputData,
          }
        : undefined,
    });

    res.json({
      session,
      currentQuestion: {
        turnIndex: 1,
        questionText: openingQuestion.questionText,
        questionType: openingQuestion.questionType,
        difficultyLevel: initialDifficulty,
        targetConcepts: openingQuestion.targetConcepts,
        interviewerNote: openingQuestion.interviewerNote,
      },
    });
  } catch (error) {
    console.error('Error starting viva session:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to start AI Viva session.',
    });
  }
});

app.post('/api/viva/turn', optionalAuthWithSandbox, async (req: AuthRequest, res) => {
  const { sessionId, questionText, questionType = 'initial', answerText, responseDurationSec = 30 } =
    req.body ?? {};

  const numSessionId = Number(sessionId);
  if (!Number.isInteger(numSessionId) || typeof questionText !== 'string' || typeof answerText !== 'string') {
    res.status(400).json({ error: 'sessionId, questionText, and answerText are required.' });
    return;
  }

  const trimmedAnswer = answerText.trim();
  if (trimmedAnswer.length < 2) {
    res.status(400).json({ error: 'Please provide an explanation before submitting.' });
    return;
  }

  try {
    const user = await resolveCallerUser(req);
    const [session] = await db
      .select()
      .from(examinationSessions)
      .where(eq(examinationSessions.id, numSessionId))
      .limit(1);

    if (!session) {
      res.status(404).json({ error: 'Examination session not found.' });
      return;
    }
    if (session.userId !== user.id) {
      res.status(403).json({ error: 'Forbidden: Session does not belong to caller.' });
      return;
    }
    if (session.status !== 'active') {
      res.status(400).json({ error: 'Examination session is already completed.' });
      return;
    }

    const [subject] = await db.select().from(subjects).where(eq(subjects.id, session.subjectId)).limit(1);
    const [topic] = await db.select().from(topics).where(eq(topics.id, session.topicId)).limit(1);
    const priorResponses = await db
      .select()
      .from(studentResponses)
      .where(eq(studentResponses.sessionId, session.id))
      .orderBy(studentResponses.turnIndex);

    const nextTurnIndex = priorResponses.length + 1;
    const currentDiff = (session.currentDifficulty as DifficultyLevel) || 'foundational';

    const [savedResponse] = await db
      .insert(studentResponses)
      .values({
        sessionId: session.id,
        turnIndex: nextTurnIndex,
        questionText,
        questionType: String(questionType),
        difficultyLevel: currentDiff,
        responseText: trimmedAnswer,
        responseDurationSec: Math.max(1, Number(responseDurationSec) || 25),
      })
      .returning();

    const history: VivaTurnRecord[] = [
      ...priorResponses.map((r) => ({
        turnIndex: r.turnIndex,
        questionText: r.questionText,
        questionType: r.questionType as VivaTurnRecord['questionType'],
        difficultyLevel: r.difficultyLevel as DifficultyLevel,
        responseText: r.responseText,
      })),
      {
        turnIndex: nextTurnIndex,
        questionText,
        questionType: questionType as VivaTurnRecord['questionType'],
        difficultyLevel: currentDiff,
        responseText: trimmedAnswer,
      },
    ];

    const askedQuestions = history.map((h) => h.questionText);
    const priorTraces = await db
      .select()
      .from(agentExecutionRecords)
      .where(eq(agentExecutionRecords.sessionId, session.id));

    const testedConcepts = Array.from(
      new Set(
        priorTraces
          .flatMap((t) =>
            Array.isArray((t.outputData as { identifiedConcepts?: string[] }).identifiedConcepts)
              ? (t.outputData as { identifiedConcepts: string[] }).identifiedConcepts
              : [],
          )
          .slice(0, 8),
      ),
    );

    const answerEmbedding = await embedText(`${topic?.name ?? ''}: ${trimmedAnswer}`);
    const candidate = await findSemanticCandidateQuestion({
      topicId: session.topicId,
      queryEmbedding: answerEmbedding,
      askedQuestions,
      preferredDifficulty: currentDiff,
    });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    sendEvent('pipeline_start', { turnIndex: nextTurnIndex, mode: session.mode });
    workflowEventBus.emitEvent({
      type: 'turn_started',
      sessionId: session.id,
      turnIndex: nextTurnIndex,
      phase: 'turn',
      topicName: topic?.name ?? 'Python',
      mode: session.mode,
      currentDifficulty: currentDiff,
      questionText,
      answerPreview: trimmedAnswer.slice(0, 140),
    });

    let finalState: Record<string, unknown> = {};
    const stream = await vivaTurnGraph.stream(
      {
        subjectName: subject?.name ?? 'Python Programming',
        topicName: topic?.name ?? 'Python',
        topicDescription: topic?.description ?? '',
        mode: (session.mode as VivaMode) || 'adaptive',
        currentDifficulty: currentDiff,
        history,
        latestQuestion: questionText,
        latestAnswer: trimmedAnswer,
        previouslyTestedConcepts: testedConcepts,
        askedQuestions,
        candidateBankQuestion: candidate?.prompt ?? null,
        reasoningAnalysis: null,
        misconceptionDetection: null,
        adaptivePlan: null,
        nextExaminerPrompt: null,
        traces: [],
      },
      { streamMode: 'updates' },
    );

    const collectedTraces: Array<{
      agentName: string;
      stepOrder: number;
      status: string;
      latencyMs: number;
      inputSummary: Record<string, unknown>;
      outputData: Record<string, unknown>;
    }> = [];

    for await (const chunk of stream) {
      for (const [nodeName, update] of Object.entries(chunk)) {
        const typedUpdate = update as Record<string, unknown>;
        finalState = { ...finalState, ...typedUpdate };
        const newTraces = Array.isArray(typedUpdate['traces'])
          ? (typedUpdate['traces'] as typeof collectedTraces)
          : [];
        for (const t of newTraces) {
          collectedTraces.push(t);
          sendEvent('agent_step', { nodeName, trace: t });
          workflowEventBus.emitEvent({
            type: 'agent_step',
            sessionId: session.id,
            turnIndex: nextTurnIndex,
            phase: 'turn',
            nodeName,
            topicName: topic?.name ?? 'Python',
            mode: session.mode,
            currentDifficulty: currentDiff,
            trace: t,
          });
        }
      }
    }

    if (collectedTraces.length > 0) {
      await db.insert(agentExecutionRecords).values(
        collectedTraces.map((t) => ({
          sessionId: session.id,
          responseId: savedResponse.id,
          agentName: t.agentName,
          stepOrder: t.stepOrder,
          status: t.status,
          inputSummary: t.inputSummary,
          outputData: t.outputData,
          latencyMs: t.latencyMs,
        })),
      );
    }

    const misconceptionOut = finalState['misconceptionDetection'] as
      | {
          hasMisconception: boolean;
          misconceptions: Array<{
            conceptName: string;
            misconceptionTitle: string;
            description: string;
            evidenceQuote: string;
            severity: 'low' | 'medium' | 'high';
          }>;
        }
      | undefined;

    if (misconceptionOut?.hasMisconception && misconceptionOut.misconceptions.length > 0) {
      await db.insert(misconceptions).values(
        misconceptionOut.misconceptions.map((m) => ({
          sessionId: session.id,
          userId: user.id,
          topicId: session.topicId,
          conceptName: m.conceptName,
          misconceptionTitle: m.misconceptionTitle,
          description: m.description,
          evidenceQuote: m.evidenceQuote,
          severity: m.severity,
          resolved: false,
        })),
      );

      for (const m of misconceptionOut.misconceptions.slice(0, 2)) {
        await upsertDynamicKnowledgeConcept({
          subjectId: session.subjectId,
          topicId: session.topicId,
          userId: user.id,
          conceptName: m.misconceptionTitle,
          isMisconception: true,
          deltaMastery: -0.08,
          embedding: answerEmbedding,
        });
      }
    }

    const reasoningOut = finalState['reasoningAnalysis'] as
      | { identifiedConcepts: string[]; coherenceScore: number }
      | undefined;

    if (reasoningOut?.identifiedConcepts) {
      const delta = reasoningOut.coherenceScore >= 70 ? 0.08 : -0.03;
      for (const concept of reasoningOut.identifiedConcepts.slice(0, 2)) {
        await upsertDynamicKnowledgeConcept({
          subjectId: session.subjectId,
          topicId: session.topicId,
          userId: user.id,
          conceptName: concept,
          isMisconception: false,
          deltaMastery: delta,
          embedding: answerEmbedding,
        });
      }
    }

    const adaptivePlan = finalState['adaptivePlan'] as
      | { nextDifficulty: DifficultyLevel; rationale: string; shouldTriggerStabilityProbe: boolean }
      | undefined;
    const examinerOut = finalState['nextExaminerPrompt'] as
      | {
          questionText: string;
          questionType: 'initial' | 'followup' | 'stability_probe';
          targetConcepts: string[];
          interviewerNote: string;
        }
      | undefined;

    const nextDifficulty = adaptivePlan?.nextDifficulty ?? currentDiff;

    await db
      .update(examinationSessions)
      .set({
        currentDifficulty: nextDifficulty,
        questionCount: nextTurnIndex + 1,
      })
      .where(eq(examinationSessions.id, session.id));

    const nextPayloadQuestion = {
      turnIndex: nextTurnIndex + 1,
      questionText: examinerOut?.questionText ?? 'Can you elaborate on the underlying edge cases?',
      questionType: examinerOut?.questionType ?? 'followup',
      difficultyLevel: nextDifficulty,
      targetConcepts: examinerOut?.targetConcepts ?? [],
      interviewerNote: examinerOut?.interviewerNote ?? '',
    };

    workflowEventBus.emitEvent({
      type: 'turn_complete',
      sessionId: session.id,
      turnIndex: nextTurnIndex,
      phase: 'turn',
      topicName: topic?.name ?? 'Python',
      mode: session.mode,
      currentDifficulty: currentDiff,
      nextDifficulty,
      questionText: nextPayloadQuestion.questionText,
    });

    sendEvent('turn_complete', {
      savedResponse,
      reasoningAnalysis: finalState['reasoningAnalysis'],
      misconceptionDetection: finalState['misconceptionDetection'],
      adaptivePlan,
      nextQuestion: nextPayloadQuestion,
    });
    res.end();
  } catch (error) {
    console.error('Error in viva turn:', error);
    if (!res.headersSent) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to process answer with LangGraph agents.',
      });
    } else {
      res.write(
        `event: error\ndata: ${JSON.stringify({
          error: error instanceof Error ? error.message : 'Agent execution error.',
        })}\n\n`,
      );
      res.end();
    }
  }
});

app.post('/api/viva/end', optionalAuthWithSandbox, async (req: AuthRequest, res) => {
  try {
    const user = await resolveCallerUser(req);
    const numSessionId = Number(req.body?.sessionId);
    if (!Number.isInteger(numSessionId)) {
      res.status(400).json({ error: 'Valid sessionId is required.' });
      return;
    }

    const [session] = await db
      .select()
      .from(examinationSessions)
      .where(eq(examinationSessions.id, numSessionId))
      .limit(1);

    if (!session) {
      res.status(404).json({ error: 'Examination session not found.' });
      return;
    }
    if (session.userId !== user.id) {
      res.status(403).json({ error: 'Forbidden: Session does not belong to caller.' });
      return;
    }

    const responses = await db
      .select()
      .from(studentResponses)
      .where(eq(studentResponses.sessionId, session.id))
      .orderBy(studentResponses.turnIndex);

    if (responses.length === 0) {
      res.status(400).json({ error: 'Submit at least one answer before ending the examination.' });
      return;
    }

    const [subject] = await db.select().from(subjects).where(eq(subjects.id, session.subjectId)).limit(1);
    const [topic] = await db.select().from(topics).where(eq(topics.id, session.topicId)).limit(1);
    const [rubric] = await db
      .select()
      .from(evaluationRubrics)
      .where(eq(evaluationRubrics.subjectId, session.subjectId))
      .limit(1);
    const sessionMisc = await db
      .select()
      .from(misconceptions)
      .where(eq(misconceptions.sessionId, session.id));
    const traces = await db
      .select()
      .from(agentExecutionRecords)
      .where(eq(agentExecutionRecords.sessionId, session.id));

    const knowledgeGaps = Array.from(
      new Set(
        traces.flatMap((t) =>
          Array.isArray((t.outputData as { knowledgeGaps?: string[] }).knowledgeGaps)
            ? (t.outputData as { knowledgeGaps: string[] }).knowledgeGaps
            : [],
        ),
      ),
    );

    const turns: VivaTurnRecord[] = responses.map((r) => ({
      turnIndex: r.turnIndex,
      questionText: r.questionText,
      questionType: r.questionType as VivaTurnRecord['questionType'],
      difficultyLevel: r.difficultyLevel as DifficultyLevel,
      responseText: r.responseText,
    }));

    workflowEventBus.emitEvent({
      type: 'finalize_started',
      sessionId: session.id,
      phase: 'finalize',
      topicName: topic?.name ?? 'Python',
      mode: session.mode,
    });

    let finalizeState: Record<string, unknown> = {};
    const finalizeTraces: Array<{
      agentName: string;
      stepOrder: number;
      status: string;
      latencyMs: number;
      inputSummary: Record<string, unknown>;
      outputData: Record<string, unknown>;
    }> = [];

    const finalizeStream = await vivaFinalizeGraph.stream(
      {
        subjectName: subject?.name ?? 'Python Programming',
        topicName: topic?.name ?? 'Python',
        rubricCriteria: rubric?.criteria ?? [],
        turns,
        misconceptionsDetected: sessionMisc.map((m) => m.misconceptionTitle),
        knowledgeGaps,
        evaluation: null,
        recommendations: null,
        traces: [],
      },
      { streamMode: 'updates' },
    );

    for await (const chunk of finalizeStream) {
      for (const [nodeName, update] of Object.entries(chunk)) {
        const typedUpdate = update as Record<string, unknown>;
        finalizeState = { ...finalizeState, ...typedUpdate };
        const stepTraces = Array.isArray(typedUpdate['traces'])
          ? (typedUpdate['traces'] as typeof finalizeTraces)
          : [];
        for (const t of stepTraces) {
          finalizeTraces.push(t);
          workflowEventBus.emitEvent({
            type: 'agent_step',
            sessionId: session.id,
            phase: 'finalize',
            nodeName,
            topicName: topic?.name ?? 'Python',
            mode: session.mode,
            trace: t,
          });
        }
      }
    }

    const evalOut = finalizeState['evaluation'] as EvaluationAgentOutput;
    const recOut = finalizeState['recommendations'] as LearningRecommendationOutput | undefined;

    const [savedEval] = await db
      .insert(evaluations)
      .values({
        sessionId: session.id,
        totalScore: evalOut.totalScore,
        conceptualScore: evalOut.conceptualScore,
        logicalScore: evalOut.logicalScore,
        technicalScore: evalOut.technicalScore,
        problemSolvingScore: evalOut.problemSolvingScore,
        evidenceList: evalOut.evidenceList,
        flaggedForFacultyReview: evalOut.flaggedForFacultyReview,
        facultyNotes: evalOut.reviewReason || null,
      })
      .onConflictDoUpdate({
        target: evaluations.sessionId,
        set: {
          totalScore: evalOut.totalScore,
          conceptualScore: evalOut.conceptualScore,
          logicalScore: evalOut.logicalScore,
          technicalScore: evalOut.technicalScore,
          problemSolvingScore: evalOut.problemSolvingScore,
          evidenceList: evalOut.evidenceList,
          flaggedForFacultyReview: evalOut.flaggedForFacultyReview,
        },
      })
      .returning();

    if (recOut?.recommendations?.length) {
      await db.insert(learningRecommendations).values(
        recOut.recommendations.map((rec) => ({
          sessionId: session.id,
          userId: user.id,
          topicId: session.topicId,
          title: rec.title,
          rationale: rec.rationale,
          priority: rec.priority,
          practiceQuestions: rec.practiceQuestions,
          completed: false,
        })),
      );
    }

    if (finalizeTraces.length > 0) {
      await db.insert(agentExecutionRecords).values(
        finalizeTraces.map((t) => ({
          sessionId: session.id,
          agentName: t.agentName,
          stepOrder: t.stepOrder,
          status: t.status,
          inputSummary: t.inputSummary,
          outputData: t.outputData,
          latencyMs: t.latencyMs,
        })),
      );
    }

    await db
      .update(examinationSessions)
      .set({ status: 'completed', endedAt: new Date() })
      .where(eq(examinationSessions.id, session.id));

    await updateExperimentAggregates();

    workflowEventBus.emitEvent({
      type: 'finalize_complete',
      sessionId: session.id,
      phase: 'finalize',
      topicName: topic?.name ?? 'Python',
      mode: session.mode,
      totalScore: evalOut.totalScore,
      flaggedForFacultyReview: evalOut.flaggedForFacultyReview,
    });

    res.json({
      sessionId: session.id,
      evaluation: savedEval,
      recommendations: recOut?.recommendations ?? [],
    });
  } catch (error) {
    console.error('Error finalizing examination:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to finalize viva report.',
    });
  }
});

app.get('/api/sessions/:id', optionalAuthWithSandbox, async (req: AuthRequest, res) => {
  try {
    const user = await resolveCallerUser(req);
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid session ID.' });
      return;
    }

    const wantsFaculty = req.query['faculty'] === '1';
    const isFacultyOrAdmin =
      !req.isSandbox && ['faculty', 'admin', 'super_admin'].includes(user.role);
    if (wantsFaculty && !isFacultyOrAdmin) {
      res.status(403).json({ error: 'Forbidden: Faculty privileges required to inspect other student sessions.' });
      return;
    }

    const details = await getSessionDetails(id, user.id, wantsFaculty && isFacultyOrAdmin);
    if (details === null) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    if (details === 'FORBIDDEN') {
      res.status(403).json({ error: 'Access denied for this examination session.' });
      return;
    }
    res.json(details);
  } catch (error) {
    console.error('Error fetching session:', error);
    res.status(500).json({ error: 'Failed to load session report.' });
  }
});

app.patch('/api/recommendations/:id', optionalAuthWithSandbox, async (req: AuthRequest, res) => {
  try {
    const user = await resolveCallerUser(req);
    const id = Number(req.params.id);
    const completed = Boolean(req.body?.completed);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid recommendation ID.' });
      return;
    }
    const [existing] = await db
      .select()
      .from(learningRecommendations)
      .where(eq(learningRecommendations.id, id))
      .limit(1);
    if (!existing || existing.userId !== user.id) {
      res.status(404).json({ error: 'Recommendation not found.' });
      return;
    }
    const [updated] = await db
      .update(learningRecommendations)
      .set({ completed })
      .where(eq(learningRecommendations.id, id))
      .returning();
    res.json(updated);
  } catch (error) {
    console.error('Recommendation update failed:', error);
    res.status(500).json({ error: 'Failed to update recommendation status.' });
  }
});

// ---------------------------------------------------------------------------
// Protected Faculty Portal Routes (faculty, admin, super_admin ONLY)
// ---------------------------------------------------------------------------
const requireFacultyAccess = [requireAuth, requireRole('faculty', 'admin', 'super_admin')] as const;

app.get('/api/faculty/overview', ...requireFacultyAccess, async (req: AuthRequest, res) => {
  try {
    await ensureServerReady();
    const user = req.dbUser!;
    const workspace = await getBootstrapData(user.id);
    const facultySessions = await getFacultyReviewList({ demoViewer: isDemoAccount(user) });
    res.json({
      user: await findUserWithProfile(user.id),
      subjects: workspace.subjects,
      topics: workspace.topics,
      rubrics: workspace.rubrics,
      questions: workspace.questions,
      experiments: workspace.experiments,
      facultySessions,
    });
  } catch (error) {
    console.error('Faculty overview error:', error);
    res.status(500).json({ error: 'Failed to load faculty workspace.' });
  }
});

app.post('/api/faculty/subjects', ...requireFacultyAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Faculty accounts run in protected showcase mode and cannot alter institutional subjects.',
      )
    ) {
      return;
    }
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const name = String(req.body?.name ?? '').trim();
    const level = String(req.body?.level ?? 'Core Track').trim();
    const description = String(req.body?.description ?? '').trim();
    const initialTopicName = String(req.body?.initialTopicName ?? '').trim();

    if (!code || !name || !description) {
      res.status(400).json({ error: 'Subject code, name, and description are required.' });
      return;
    }

    const [createdSubject] = await db
      .insert(subjects)
      .values({
        code,
        name,
        level,
        description,
        departmentId: req.dbUser?.departmentId ?? null,
        facultyOwnerId: req.dbUser?.id ?? null,
      })
      .returning();

    if (initialTopicName) {
      const slug = `${code}-${initialTopicName}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      await db.insert(topics).values({
        subjectId: createdSubject.id,
        name: initialTopicName,
        slug,
        description: `Core oral reasoning concepts for ${initialTopicName}.`,
        difficultyBaseline: 'intermediate',
        orderIndex: 1,
      });
    }

    await db.insert(evaluationRubrics).values({
      subjectId: createdSubject.id,
      name: `${name} Reasoning Rubric`,
      isActive: true,
      criteria: [
        { key: 'conceptual', label: 'Conceptual Understanding', weight: 0.3, maxScore: 25, description: 'Mental model depth.' },
        { key: 'logical', label: 'Logical Reasoning', weight: 0.25, maxScore: 25, description: 'Coherent inference.' },
        { key: 'technical', label: 'Technical Accuracy', weight: 0.25, maxScore: 25, description: 'Domain precision.' },
        { key: 'problemSolving', label: 'Problem-Solving & Transfer', weight: 0.2, maxScore: 25, description: 'Applied transfer.' },
      ],
    });

    await createAuditLog({
      actorUserId: req.dbUser?.id,
      actorEmail: req.dbUser?.email,
      actorRole: req.dbUser?.role,
      action: 'FACULTY_SUBJECT_CREATED',
      targetType: 'subject',
      targetId: createdSubject.code,
      ipAddress: getClientIp(req),
    });

    res.status(201).json(createdSubject);
  } catch (error) {
    console.error('Create faculty subject failed:', error);
    res.status(500).json({ error: 'Failed to create subject (code may already exist).' });
  }
});

app.post('/api/faculty/topics', ...requireFacultyAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Faculty accounts cannot modify institutional curriculum topics.',
      )
    ) {
      return;
    }
    const subjectId = Number(req.body?.subjectId);
    const name = String(req.body?.name ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const difficultyBaseline = String(req.body?.difficultyBaseline ?? 'intermediate');
    if (!Number.isInteger(subjectId) || !name) {
      res.status(400).json({ error: 'Valid subjectId and topic name are required.' });
      return;
    }
    const slug = `${subjectId}-${name}-${Date.now().toString(36)}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const [createdTopic] = await db
      .insert(topics)
      .values({
        subjectId,
        name,
        slug,
        description: description || `Oral reasoning topic in ${name}.`,
        difficultyBaseline,
        orderIndex: 99,
      })
      .returning();
    res.status(201).json(createdTopic);
  } catch (error) {
    console.error('Create topic error:', error);
    res.status(500).json({ error: 'Failed to create topic.' });
  }
});

app.post('/api/faculty/questions', ...requireFacultyAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Faculty accounts cannot modify the institutional question bank.',
      )
    ) {
      return;
    }
    const { subjectId, topicId, prompt, expectedConcepts, difficultyLevel, isStabilityProbe } =
      req.body ?? {};
    const numSubject = Number(subjectId);
    const numTopic = Number(topicId);
    if (!Number.isInteger(numSubject) || !Number.isInteger(numTopic) || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Valid subjectId, topicId, and prompt are required.' });
      return;
    }

    const conceptsArray = Array.isArray(expectedConcepts)
      ? expectedConcepts.map((c) => String(c).trim()).filter(Boolean)
      : String(expectedConcepts ?? '')
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean);

    const embedding = await embedText(prompt.trim());

    const [created] = await db
      .insert(questions)
      .values({
        subjectId: numSubject,
        topicId: numTopic,
        prompt: prompt.trim(),
        expectedConcepts: conceptsArray.length ? conceptsArray : ['conceptual explanation'],
        difficultyLevel: String(difficultyLevel || 'intermediate'),
        isStabilityProbe: Boolean(isStabilityProbe),
        embedding,
        createdBy: req.dbUser?.email ?? 'faculty',
      })
      .returning();

    res.json({ ...created, embedding: undefined });
  } catch (error) {
    console.error('Failed adding question:', error);
    res.status(500).json({ error: 'Failed to save question to PostgreSQL bank.' });
  }
});

app.put('/api/faculty/questions/:id', ...requireFacultyAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Faculty accounts cannot edit institutional question bank entries.',
      )
    ) {
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid question ID.' });
      return;
    }
    const prompt = String(req.body?.prompt ?? '').trim();
    const difficultyLevel = String(req.body?.difficultyLevel ?? 'intermediate');
    const isStabilityProbe = Boolean(req.body?.isStabilityProbe);
    const expectedConcepts = Array.isArray(req.body?.expectedConcepts)
      ? req.body.expectedConcepts.map((c: unknown) => String(c).trim()).filter(Boolean)
      : String(req.body?.expectedConcepts ?? '')
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean);

    if (!prompt) {
      res.status(400).json({ error: 'Question prompt is required.' });
      return;
    }

    const embedding = await embedText(prompt);
    const [updated] = await db
      .update(questions)
      .set({
        prompt,
        difficultyLevel,
        isStabilityProbe,
        expectedConcepts: expectedConcepts.length ? expectedConcepts : ['conceptual explanation'],
        embedding,
      })
      .where(eq(questions.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    res.json({ ...updated, embedding: undefined });
  } catch (error) {
    console.error('Failed updating question:', error);
    res.status(500).json({ error: 'Failed to update question.' });
  }
});

app.delete('/api/faculty/questions/:id', ...requireFacultyAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Faculty accounts cannot delete institutional question bank entries.',
      )
    ) {
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid question ID.' });
      return;
    }
    await db.delete(questions).where(eq(questions.id, id));
    res.json({ deleted: true, id });
  } catch (error) {
    console.error('Failed deleting question:', error);
    res.status(500).json({ error: 'Failed to delete question.' });
  }
});

app.put('/api/faculty/rubrics/:id', ...requireFacultyAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Faculty accounts cannot modify institutional evaluation rubrics.',
      )
    ) {
      return;
    }
    const id = Number(req.params.id);
    const criteria = req.body?.criteria as RubricCriterion[];
    if (!Number.isInteger(id) || !Array.isArray(criteria) || criteria.length === 0) {
      res.status(400).json({ error: 'Valid rubric ID and criteria array are required.' });
      return;
    }
    const updated = await updateRubricCriteria(id, criteria);
    res.json(updated);
  } catch (error) {
    console.error('Failed updating rubric:', error);
    res.status(500).json({ error: 'Failed to update evaluation rubric.' });
  }
});

app.post('/api/faculty/override', ...requireFacultyAccess, async (req: AuthRequest, res) => {
  try {
    const sessionId = Number(req.body?.sessionId);
    const overrideScore = Number(req.body?.overrideScore);
    const facultyNotes = String(req.body?.facultyNotes ?? '').trim();

    if (!Number.isInteger(sessionId) || !Number.isFinite(overrideScore) || overrideScore < 0 || overrideScore > 100) {
      res.status(400).json({ error: 'Valid sessionId and overrideScore (0-100) are required.' });
      return;
    }

    if (isDemoAccount(req.dbUser)) {
      const [targetSession] = await db
        .select()
        .from(examinationSessions)
        .where(eq(examinationSessions.id, sessionId))
        .limit(1);
      if (!targetSession) {
        res.status(404).json({ error: 'Session not found.' });
        return;
      }
      const [targetOwner] = await db
        .select()
        .from(users)
        .where(eq(users.id, targetSession.userId))
        .limit(1);
      const isTargetDemoOrSample =
        targetSession.isSampleData ||
        isDemoAccount(targetOwner) ||
        targetOwner?.uid === 'research-sandbox-student';
      if (!isTargetDemoOrSample) {
        res.status(403).json({
          error: 'Forbidden: Demo Faculty cannot override real institutional student evaluations.',
          demoProtected: true,
        });
        return;
      }
    }

    const [updated] = await db
      .update(evaluations)
      .set({
        facultyOverrideScore: Math.round(overrideScore),
        facultyNotes: facultyNotes || 'Reviewed and adjusted by faculty assessor.',
        flaggedForFacultyReview: false,
        reviewedBy: req.dbUser?.email ?? 'faculty-reviewer@vivamind.edu',
        reviewedAt: new Date(),
      })
      .where(eq(evaluations.sessionId, sessionId))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Evaluation record not found for this session.' });
      return;
    }

    await createAuditLog({
      actorUserId: req.dbUser?.id,
      actorEmail: req.dbUser?.email,
      actorRole: req.dbUser?.role,
      action: 'FACULTY_SCORE_OVERRIDE',
      targetType: 'evaluation',
      targetId: String(sessionId),
      details: { overrideScore: Math.round(overrideScore) },
      ipAddress: getClientIp(req),
    });

    res.json(updated);
  } catch (error) {
    console.error('Faculty override failed:', error);
    res.status(500).json({ error: 'Failed to save faculty evaluation override.' });
  }
});

app.get('/api/faculty/export', ...requireFacultyAccess, async (req: AuthRequest, res) => {
  try {
    const sessions = await getFacultyReviewList({ demoViewer: isDemoAccount(req.dbUser) });
    const anonymized = sessions.map((s) => ({
      anonymizedParticipantId: s.studentAnonymizedId,
      sessionId: s.id,
      topic: s.topicName,
      experimentalMethod: s.mode,
      experimentGroup: s.experimentGroup,
      status: s.status,
      questionCount: s.questionCount,
      isSampleBaseline: s.isSampleData,
      aiScore: s.evaluation?.totalScore ?? null,
      facultyOverrideScore: s.evaluation?.facultyOverrideScore ?? null,
      conceptualScore: s.evaluation?.conceptualScore ?? null,
      logicalScore: s.evaluation?.logicalScore ?? null,
      technicalScore: s.evaluation?.technicalScore ?? null,
      problemSolvingScore: s.evaluation?.problemSolvingScore ?? null,
      misconceptionsDetected: s.misconceptionCount,
      startedAt: s.startedAt,
      endedAt: s.endedAt,
    }));

    res.setHeader('Content-Disposition', 'attachment; filename="vivamind-anonymized-research-data.json"');
    res.json({
      exportedAt: new Date().toISOString(),
      ethicsNotice:
        'All participant identifiers are anonymized. Experimental hypotheses remain under active investigation.',
      recordCount: anonymized.length,
      records: anonymized,
    });
  } catch (error) {
    console.error('Research export failed:', error);
    res.status(500).json({ error: 'Failed to export anonymized research data.' });
  }
});

app.get('/api/faculty/workflow/stream', ...requireFacultyAccess, (req: AuthRequest, res) => {
  const rawSessionId = req.query['sessionId'];
  const parsedSessionId =
    rawSessionId && rawSessionId !== 'all' ? Number(rawSessionId) : null;

  if (
    parsedSessionId !== null &&
    (!Number.isInteger(parsedSessionId) || parsedSessionId <= 0)
  ) {
    res.status(400).json({ error: 'Invalid sessionId parameter.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendSse = (event: string, payload: unknown) => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  sendSse('stream_ready', {
    connectedAt: new Date().toISOString(),
    filterSessionId: parsedSessionId,
    recentEvents: workflowEventBus.getRecentEvents(parsedSessionId).slice(-25),
  });

  const unsubscribe = workflowEventBus.subscribe((event: WorkflowStreamEvent) => {
    if (parsedSessionId !== null && event.sessionId !== parsedSessionId) {
      return;
    }
    sendSse('workflow_event', event);
  });

  const keepalive = setInterval(() => {
    if (!res.writableEnded) {
      res.write(': keepalive\n\n');
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(keepalive);
    unsubscribe();
    if (!res.writableEnded) {
      res.end();
    }
  });
});

// ---------------------------------------------------------------------------
// Protected Administrator & Super-Admin Governance Routes
// ---------------------------------------------------------------------------
const requireAdminAccess = [requireAuth, requireRole('admin', 'super_admin')] as const;

app.get('/api/admin/overview', ...requireAdminAccess, async (req: AuthRequest, res) => {
  try {
    await ensureServerReady();
    const governance = await getAdminGovernanceData({ demoViewer: isDemoAccount(req.dbUser) });
    res.json({
      currentUser: await findUserWithProfile(req.dbUser!.id),
      ...governance,
    });
  } catch (error) {
    console.error('Admin overview failed:', error);
    res.status(500).json({ error: 'Failed to load administrator governance data.' });
  }
});

app.post('/api/admin/users', ...requireAdminAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Administrator operates in protected governance preview mode and cannot provision institutional accounts.',
      )
    ) {
      return;
    }
    const actor = req.dbUser!;
    const displayName = String(req.body?.displayName ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const targetRole = String(req.body?.role ?? 'student') as AccountRole;
    const password = String(req.body?.password ?? '');
    const departmentId = req.body?.departmentId ? Number(req.body.departmentId) : null;
    const specialization = String(req.body?.specialization ?? '').trim();

    if (!['student', 'faculty', 'researcher', 'admin', 'super_admin'].includes(targetRole)) {
      res.status(400).json({ error: 'Invalid target role.' });
      return;
    }

    if (
      !canActorManageTargetRole({
        actorRole: actor.role,
        actorIsSuperAdmin: actor.isSuperAdmin,
        targetRole,
      })
    ) {
      await createAuditLog({
        actorUserId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'ADMIN_PRIVILEGE_ESCALATION_BLOCKED',
        targetType: 'user_create',
        targetId: targetRole,
        ipAddress: getClientIp(req),
      });
      res.status(403).json({
        error: 'Forbidden: Only Super Administrators can create Admin or Super Admin accounts.',
      });
      return;
    }

    if (displayName.length < 2 || !email.includes('@')) {
      res.status(400).json({ error: 'Valid display name and email are required.' });
      return;
    }
    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      res.status(400).json({ error: strength.reason });
      return;
    }

    const existing = await findUserByLoginIdOrEmail(email);
    if (existing) {
      res.status(409).json({ error: 'A user with this email already exists.' });
      return;
    }

    const loginId = await allocateNextLoginId(targetRole);
    const [created] = await db
      .insert(users)
      .values({
        uid: `local-${generateOpaqueToken().slice(0, 16)}`,
        loginId,
        email,
        displayName,
        role: targetRole,
        accountStatus: 'active',
        isSuperAdmin: targetRole === 'super_admin',
        departmentId: Number.isInteger(departmentId) ? departmentId : actor.departmentId,
        passwordHash: hashPassword(password),
        researchConsent: targetRole === 'student',
        anonymizedId: `ANON-TMP-${loginId.slice(-4)}`,
      })
      .returning();

    const finalAnonId = formatAnonymizedStudentCode(created.id);
    await db.update(users).set({ anonymizedId: finalAnonId }).where(eq(users.id, created.id));

    await db.insert(userProfiles).values({
      userId: created.id,
      academicCode: loginId,
      designation:
        targetRole === 'student'
          ? 'Enrolled Student'
          : targetRole === 'faculty'
            ? 'Faculty Member'
            : targetRole === 'researcher'
              ? 'Research Investigator'
              : 'System Administrator',
      specialization: specialization || 'VivaMind AI Assessment',
    });

    await db.insert(roleAssignments).values({
      userId: created.id,
      roleName: targetRole,
      assignedByUserId: actor.id,
      isActive: true,
    });

    await createAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ADMIN_USER_CREATED',
      targetType: 'user',
      targetId: loginId,
      details: { role: targetRole, email },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      user: await findUserWithProfile(created.id),
    });
  } catch (error) {
    console.error('Admin create user error:', error);
    res.status(500).json({ error: 'Failed to create user account.' });
  }
});

app.patch('/api/admin/users/:id', ...requireAdminAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Administrator cannot modify institutional user profiles.',
      )
    ) {
      return;
    }
    const actor = req.dbUser!;
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId)) {
      res.status(400).json({ error: 'Valid user ID required.' });
      return;
    }

    const [target] = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    if (!target) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (
      !canActorManageTargetRole({
        actorRole: actor.role,
        actorIsSuperAdmin: actor.isSuperAdmin,
        targetRole: target.role,
      })
    ) {
      res.status(403).json({
        error: 'Forbidden: Only Super Administrators can edit Administrator accounts.',
      });
      return;
    }

    const nextDisplayName =
      typeof req.body?.displayName === 'string' && req.body.displayName.trim().length >= 2
        ? req.body.displayName.trim()
        : target.displayName;
    const nextEmail =
      typeof req.body?.email === 'string' && req.body.email.trim().includes('@')
        ? req.body.email.trim().toLowerCase()
        : target.email;
    const nextDeptId =
      req.body?.departmentId === null
        ? null
        : Number.isInteger(Number(req.body?.departmentId)) && Number(req.body?.departmentId) > 0
          ? Number(req.body.departmentId)
          : target.departmentId;

    await db
      .update(users)
      .set({
        displayName: nextDisplayName,
        email: nextEmail,
        departmentId: nextDeptId,
        updatedAt: new Date(),
      })
      .where(eq(users.id, targetId));

    const specialization =
      typeof req.body?.specialization === 'string' ? req.body.specialization.trim().slice(0, 160) : undefined;
    const designation =
      typeof req.body?.designation === 'string' ? req.body.designation.trim().slice(0, 120) : undefined;

    if (specialization !== undefined || designation !== undefined) {
      const [existingProf] = await db
        .select()
        .from(userProfiles)
        .where(eq(userProfiles.userId, targetId))
        .limit(1);
      if (existingProf) {
        await db
          .update(userProfiles)
          .set({
            ...(specialization !== undefined ? { specialization } : {}),
            ...(designation !== undefined ? { designation } : {}),
            updatedAt: new Date(),
          })
          .where(eq(userProfiles.userId, targetId));
      }
    }

    await createAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ADMIN_USER_UPDATED',
      targetType: 'user',
      targetId: target.loginId || String(target.id),
      details: { updatedDisplayName: nextDisplayName, updatedEmail: nextEmail },
      ipAddress: getClientIp(req),
    });

    res.json({ user: await findUserWithProfile(targetId) });
  } catch (error) {
    console.error('Admin update user failed:', error);
    res.status(500).json({ error: 'Failed to update account.' });
  }
});

app.patch('/api/admin/users/:id/status', ...requireAdminAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Administrator cannot suspend, activate, or deactivate institutional accounts.',
      )
    ) {
      return;
    }
    const actor = req.dbUser!;
    const targetId = Number(req.params.id);
    const nextStatus = String(req.body?.accountStatus ?? '');

    if (!Number.isInteger(targetId) || !['active', 'suspended', 'deactivated'].includes(nextStatus)) {
      res.status(400).json({ error: 'Valid user id and accountStatus (active/suspended/deactivated) required.' });
      return;
    }

    const [target] = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    if (!target) {
      res.status(404).json({ error: 'Target account not found.' });
      return;
    }
    if (target.id === actor.id && nextStatus !== 'active') {
      res.status(400).json({ error: 'You cannot suspend or deactivate your own active administrator account.' });
      return;
    }
    if (
      !canActorManageTargetRole({
        actorRole: actor.role,
        actorIsSuperAdmin: actor.isSuperAdmin,
        targetRole: target.role,
      })
    ) {
      res.status(403).json({ error: 'Forbidden: Only Super Administrators can modify Admin status.' });
      return;
    }

    await db
      .update(users)
      .set({
        accountStatus: nextStatus,
        failedLoginAttempts: nextStatus === 'active' ? 0 : target.failedLoginAttempts,
        lockedUntil: nextStatus === 'active' ? null : target.lockedUntil,
        updatedAt: new Date(),
      })
      .where(eq(users.id, targetId));

    if (nextStatus !== 'active') {
      await db
        .update(authSessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(authSessions.userId, targetId), isNull(authSessions.revokedAt)));
    }

    await createAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ADMIN_USER_STATUS_UPDATED',
      targetType: 'user',
      targetId: target.loginId || String(target.id),
      details: { previousStatus: target.accountStatus, nextStatus },
      ipAddress: getClientIp(req),
    });

    res.json({ user: await findUserWithProfile(targetId) });
  } catch (error) {
    console.error('Status update error:', error);
    res.status(500).json({ error: 'Failed to update account status.' });
  }
});

app.patch('/api/admin/users/:id/role', ...requireAdminAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Administrator cannot reassign institutional account roles.',
      )
    ) {
      return;
    }
    const actor = req.dbUser!;
    const targetId = Number(req.params.id);
    const nextRole = String(req.body?.role ?? '') as AccountRole;

    if (!Number.isInteger(targetId) || !['student', 'faculty', 'researcher', 'admin', 'super_admin'].includes(nextRole)) {
      res.status(400).json({ error: 'Valid user ID and role required.' });
      return;
    }

    const [target] = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    if (!target) {
      res.status(404).json({ error: 'Target account not found.' });
      return;
    }

    const canManageOld = canActorManageTargetRole({
      actorRole: actor.role,
      actorIsSuperAdmin: actor.isSuperAdmin,
      targetRole: target.role,
    });
    const canAssignNew = canActorManageTargetRole({
      actorRole: actor.role,
      actorIsSuperAdmin: actor.isSuperAdmin,
      targetRole: nextRole,
    });

    if (!canManageOld || !canAssignNew) {
      res.status(403).json({
        error: 'Forbidden: Only Super Administrators can assign or revoke Admin/Super Admin roles.',
      });
      return;
    }

    if ((target.role === 'super_admin' || target.isSuperAdmin) && nextRole !== 'super_admin') {
      const superAdmins = await db.select({ id: users.id }).from(users).where(eq(users.role, 'super_admin'));
      if (superAdmins.length <= 1) {
        res.status(400).json({ error: 'Cannot remove the last remaining Super Administrator.' });
        return;
      }
    }

    const nextLoginId =
      target.role !== nextRole ? await allocateNextLoginId(nextRole) : target.loginId;

    await db
      .update(users)
      .set({
        role: nextRole,
        isSuperAdmin: nextRole === 'super_admin',
        loginId: nextLoginId,
        updatedAt: new Date(),
      })
      .where(eq(users.id, targetId));

    await db
      .update(roleAssignments)
      .set({ isActive: false, revokedAt: new Date() })
      .where(and(eq(roleAssignments.userId, targetId), eq(roleAssignments.isActive, true)));

    await db.insert(roleAssignments).values({
      userId: targetId,
      roleName: nextRole,
      assignedByUserId: actor.id,
      isActive: true,
    });

    await createAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ADMIN_ROLE_CHANGED',
      targetType: 'user',
      targetId: nextLoginId || String(targetId),
      details: { previousRole: target.role, nextRole },
      ipAddress: getClientIp(req),
    });

    res.json({ user: await findUserWithProfile(targetId) });
  } catch (error) {
    console.error('Role update failed:', error);
    res.status(500).json({ error: 'Failed to assign role.' });
  }
});

app.post('/api/admin/users/:id/reset-token', ...requireAdminAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Administrator cannot issue password reset tokens for institutional users.',
      )
    ) {
      return;
    }
    const actor = req.dbUser!;
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId)) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }

    const [target] = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    if (!target) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    if (
      !canActorManageTargetRole({
        actorRole: actor.role,
        actorIsSuperAdmin: actor.isSuperAdmin,
        targetRole: target.role,
      })
    ) {
      res.status(403).json({ error: 'Forbidden: Only Super Administrators can reset Admin passwords.' });
      return;
    }

    const rawToken = generateOpaqueToken();
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await db.insert(passwordResetTokens).values({
      userId: target.id,
      tokenHash: hashOpaqueToken(rawToken),
      expiresAt,
      createdByUserId: actor.id,
    });

    await createAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ADMIN_RESET_TOKEN_ISSUED',
      targetType: 'user',
      targetId: target.loginId || String(target.id),
      ipAddress: getClientIp(req),
    });

    res.json({
      resetToken: rawToken,
      expiresAt: expiresAt.toISOString(),
      targetLoginId: target.loginId,
    });
  } catch (error) {
    console.error('Reset token issue failed:', error);
    res.status(500).json({ error: 'Failed to generate password reset token.' });
  }
});

app.put('/api/admin/permissions/:roleName', requireAuth, requireSuperAdmin, async (req: AuthRequest, res) => {
  try {
    const roleName = String(req.params.roleName ?? '');
    const permissions = Array.isArray(req.body?.permissions)
      ? req.body.permissions.map((p: unknown) => String(p).trim()).filter(Boolean)
      : null;

    if (!['student', 'faculty', 'admin', 'super_admin', 'researcher'].includes(roleName) || !permissions) {
      res.status(400).json({ error: 'Valid roleName and permissions array required.' });
      return;
    }

    const [updated] = await db
      .update(rolePermissions)
      .set({ permissions, updatedAt: new Date() })
      .where(eq(rolePermissions.roleName, roleName))
      .returning();

    await createAuditLog({
      actorUserId: req.dbUser?.id,
      actorEmail: req.dbUser?.email,
      actorRole: req.dbUser?.role,
      action: 'SUPER_ADMIN_PERMISSIONS_UPDATED',
      targetType: 'role',
      targetId: roleName,
      details: { permissionCount: permissions.length },
      ipAddress: getClientIp(req),
    });

    res.json(updated);
  } catch (error) {
    console.error('Permission update error:', error);
    res.status(500).json({ error: 'Failed to update role permissions.' });
  }
});

app.post('/api/admin/departments', ...requireAdminAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Administrator cannot create institutional departments.',
      )
    ) {
      return;
    }
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const name = String(req.body?.name ?? '').trim();
    const headName = String(req.body?.headName ?? 'Department Chair').trim();
    const description = String(req.body?.description ?? '').trim();
    if (!code || !name) {
      res.status(400).json({ error: 'Department code and name are required.' });
      return;
    }
    const [created] = await db
      .insert(departments)
      .values({ code, name, headName, description })
      .returning();
    await createAuditLog({
      actorUserId: req.dbUser?.id,
      actorEmail: req.dbUser?.email,
      actorRole: req.dbUser?.role,
      action: 'ADMIN_DEPARTMENT_CREATED',
      targetType: 'department',
      targetId: code,
      ipAddress: getClientIp(req),
    });
    res.status(201).json(created);
  } catch (error) {
    console.error('Create department failed:', error);
    res.status(500).json({ error: 'Failed to create department.' });
  }
});

app.delete('/api/admin/departments/:id', ...requireAdminAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Administrator cannot delete institutional departments.',
      )
    ) {
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid department ID.' });
      return;
    }
    await db.delete(departments).where(eq(departments.id, id));
    res.json({ deleted: true, id });
  } catch (error) {
    console.error('Delete department failed:', error);
    res.status(500).json({ error: 'Failed to delete department.' });
  }
});

app.post('/api/admin/subjects', ...requireAdminAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Administrator cannot create institutional subjects.',
      )
    ) {
      return;
    }
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const name = String(req.body?.name ?? '').trim();
    const level = String(req.body?.level ?? 'Core Track').trim();
    const description = String(req.body?.description ?? '').trim();
    const departmentId = req.body?.departmentId ? Number(req.body.departmentId) : null;
    if (!code || !name) {
      res.status(400).json({ error: 'Subject code and name are required.' });
      return;
    }
    const [created] = await db
      .insert(subjects)
      .values({
        code,
        name,
        level,
        description: description || `${name} subject curriculum.`,
        departmentId: Number.isInteger(departmentId) ? departmentId : null,
      })
      .returning();
    res.status(201).json(created);
  } catch (error) {
    console.error('Admin subject create failed:', error);
    res.status(500).json({ error: 'Failed to create subject.' });
  }
});

app.delete('/api/admin/subjects/:id', ...requireAdminAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Administrator cannot delete institutional subjects.',
      )
    ) {
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid subject ID.' });
      return;
    }
    await db.delete(subjects).where(eq(subjects.id, id));
    res.json({ deleted: true, id });
  } catch (error) {
    console.error('Delete subject failed:', error);
    res.status(500).json({ error: 'Failed to delete subject.' });
  }
});

app.put('/api/admin/settings/:key', ...requireAdminAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Administrator cannot alter institutional platform settings.',
      )
    ) {
      return;
    }
    const settingKey = String(req.params.key ?? '').trim();
    const settingValue = req.body?.settingValue;
    if (!settingKey || !settingValue || typeof settingValue !== 'object') {
      res.status(400).json({ error: 'Valid settingKey and settingValue object required.' });
      return;
    }
    const [updated] = await db
      .insert(platformSettings)
      .values({
        settingKey,
        settingValue: settingValue as Record<string, unknown>,
        updatedByUserId: req.dbUser?.id ?? null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: platformSettings.settingKey,
        set: {
          settingValue: settingValue as Record<string, unknown>,
          updatedByUserId: req.dbUser?.id ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();

    await createAuditLog({
      actorUserId: req.dbUser?.id,
      actorEmail: req.dbUser?.email,
      actorRole: req.dbUser?.role,
      action: 'ADMIN_SETTING_UPDATED',
      targetType: 'setting',
      targetId: settingKey,
      ipAddress: getClientIp(req),
    });
    res.json(updated);
  } catch (error) {
    console.error('Update setting error:', error);
    res.status(500).json({ error: 'Failed to update platform setting.' });
  }
});

app.get('/api/admin/audit-logs', ...requireAdminAccess, async (req: AuthRequest, res) => {
  try {
    const logs = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(150);
    if (isDemoAccount(req.dbUser)) {
      res.json({
        logs: logs.map((l) => ({
          ...l,
          actorEmail:
            l.actorEmail.endsWith('.demo') || l.actorEmail === 'system'
              ? l.actorEmail
              : 'protected@domain',
          ipAddress: l.ipAddress ? 'protected' : '',
        })),
      });
      return;
    }
    res.json({ logs });
  } catch (error) {
    console.error('Audit logs query error:', error);
    res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});

// ---------------------------------------------------------------------------
// Protected Researcher Portal Routes (Strictly Anonymized, Zero PII)
// ---------------------------------------------------------------------------
const requireResearcherAccess = [
  requireAuth,
  requireRole('researcher', 'admin', 'super_admin'),
] as const;

app.get('/api/researcher/overview', ...requireResearcherAccess, async (req: AuthRequest, res) => {
  try {
    await ensureServerReady();
    const researchData = await getResearcherAnonymizedData();
    res.json({
      user: await findUserWithProfile(req.dbUser!.id),
      ...researchData,
    });
  } catch (error) {
    console.error('Researcher overview failed:', error);
    res.status(500).json({ error: 'Failed to load anonymized research workspace.' });
  }
});

app.post('/api/researcher/experiments', ...requireResearcherAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Researcher operates in protected read-only analytics mode and cannot register institutional experiments.',
      )
    ) {
      return;
    }
    const name = String(req.body?.name ?? '').trim();
    const hypothesis = String(req.body?.hypothesis ?? '').trim();
    const methodology = String(req.body?.methodology ?? '').trim();
    if (!name || !hypothesis || !methodology) {
      res.status(400).json({ error: 'Experiment name, hypothesis, and methodology are required.' });
      return;
    }
    const [created] = await db
      .insert(researchExperiments)
      .values({
        name,
        hypothesis,
        methodology,
        status: 'active',
        adaptiveSessionCount: 0,
        fixedSessionCount: 0,
        metricsSummary: {
          note: 'Newly registered research protocol. Hypotheses remain unproven pending cohort data collection.',
          adaptiveAvgScore: 0,
          fixedAvgScore: 0,
          misconceptionsSurfacedPerSession: { adaptive: 0, fixed: 0 },
        },
      })
      .returning();

    await createAuditLog({
      actorUserId: req.dbUser?.id,
      actorEmail: req.dbUser?.email,
      actorRole: req.dbUser?.role,
      action: 'RESEARCH_EXPERIMENT_CREATED',
      targetType: 'experiment',
      targetId: String(created.id),
      ipAddress: getClientIp(req),
    });
    res.status(201).json(created);
  } catch (error) {
    console.error('Create experiment failed:', error);
    res.status(500).json({ error: 'Failed to register research experiment.' });
  }
});

app.patch('/api/researcher/experiments/:id', ...requireResearcherAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Researcher cannot modify institutional experiment status.',
      )
    ) {
      return;
    }
    const id = Number(req.params.id);
    const status = String(req.body?.status ?? '');
    if (!Number.isInteger(id) || !['active', 'paused', 'completed'].includes(status)) {
      res.status(400).json({ error: 'Valid experiment ID and status (active/paused/completed) required.' });
      return;
    }
    const [updated] = await db
      .update(researchExperiments)
      .set({ status })
      .where(eq(researchExperiments.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Experiment not found.' });
      return;
    }
    await createAuditLog({
      actorUserId: req.dbUser?.id,
      actorEmail: req.dbUser?.email,
      actorRole: req.dbUser?.role,
      action: 'RESEARCH_EXPERIMENT_STATUS_UPDATED',
      targetType: 'experiment',
      targetId: String(id),
      details: { status },
      ipAddress: getClientIp(req),
    });
    res.json(updated);
  } catch (error) {
    console.error('Experiment status update failed:', error);
    res.status(500).json({ error: 'Failed to update experiment status.' });
  }
});

app.post('/api/researcher/cohorts', ...requireResearcherAccess, async (req: AuthRequest, res) => {
  try {
    if (
      await rejectDemoInstitutionalMutation(
        req,
        res,
        'Demo Researcher cannot create institutional research cohorts.',
      )
    ) {
      return;
    }
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const name = String(req.body?.name ?? '').trim();
    const protocolArm = String(req.body?.protocolArm ?? 'adaptive_pathway');
    const targetSize = Math.max(5, Math.min(500, Number(req.body?.targetSize) || 30));
    const experimentId = req.body?.experimentId ? Number(req.body.experimentId) : null;
    const documentationNotes = String(req.body?.documentationNotes ?? '').trim();
    if (!code || !name) {
      res.status(400).json({ error: 'Cohort code and name are required.' });
      return;
    }
    const [created] = await db
      .insert(researchCohorts)
      .values({
        code,
        name,
        experimentId: Number.isInteger(experimentId) ? experimentId : null,
        protocolArm,
        targetSize,
        status: 'active',
        documentationNotes,
        createdByUserId: req.dbUser?.id ?? null,
      })
      .returning();
    res.status(201).json(created);
  } catch (error) {
    console.error('Create cohort failed:', error);
    res.status(500).json({ error: 'Failed to create research cohort.' });
  }
});

app.get('/api/researcher/export', ...requireResearcherAccess, async (req: AuthRequest, res) => {
  try {
    const data = await getResearcherAnonymizedData();
    const format = req.query['format'] === 'csv' ? 'csv' : 'json';
    await createAuditLog({
      actorUserId: req.dbUser?.id,
      actorEmail: req.dbUser?.email,
      actorRole: req.dbUser?.role,
      action: 'RESEARCH_DATASET_EXPORTED',
      targetType: 'dataset',
      targetId: `${data.records.length}_records_${format}`,
      ipAddress: getClientIp(req),
    });

    if (format === 'csv') {
      const header = [
        'anonymizedParticipantId',
        'sessionId',
        'topicName',
        'experimentalMethod',
        'experimentGroup',
        'status',
        'questionCount',
        'totalScore',
        'misconceptionsDetected',
      ];
      const csvRows = [
        header.join(','),
        ...data.records.map((r) =>
          [
            r.anonymizedParticipantId,
            r.sessionId,
            `"${String(r.topicName).replace(/"/g, '""')}"`,
            r.experimentalMethod,
            r.experimentGroup,
            r.status,
            r.questionCount,
            r.totalScore ?? '',
            r.misconceptionsDetected,
          ].join(','),
        ),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="vivamind-anonymized-cohorts.csv"');
      res.send(csvRows.join('\n'));
      return;
    }

    res.setHeader('Content-Disposition', 'attachment; filename="vivamind-anonymized-cohorts.json"');
    res.json({
      exportedAt: new Date().toISOString(),
      privacyGuarantee: 'All PII (names, emails, UIDs, login IDs) stripped prior to serialization.',
      recordCount: data.records.length,
      records: data.records,
      topicBreakdown: data.topicBreakdown,
      misconceptionStats: data.misconceptionStats,
    });
  } catch (error) {
    console.error('Research dataset export failed:', error);
    res.status(500).json({ error: 'Failed to export anonymized dataset.' });
  }
});

// ---------------------------------------------------------------------------
// Server Startup (Vite Dev Middleware or Static Production Dist)
// ---------------------------------------------------------------------------
async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';
  const port = Number(process.env['PORT'] || 3000);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`VivaMind AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
