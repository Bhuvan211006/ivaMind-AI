import crypto from 'crypto';

export type AccountRole = 'student' | 'faculty' | 'admin' | 'super_admin' | 'researcher';
export type PortalRoleKey = 'student' | 'faculty' | 'admin' | 'researcher';
export type AccountStatus = 'active' | 'pending_approval' | 'suspended' | 'deactivated';

const SESSION_SIGNING_KEY =
  process.env['SESSION_SIGNING_SECRET']?.trim() || crypto.randomBytes(32).toString('hex');

export function generateLoginId(role: AccountRole, numericSeq: number): string {
  const prefixMap: Record<AccountRole, string> = {
    student: 'VM-STU',
    faculty: 'VM-FAC',
    admin: 'VM-ADM',
    super_admin: 'VM-ADM',
    researcher: 'VM-RES',
  };
  const prefix = prefixMap[role];
  const padded = String(Math.max(1, Math.trunc(numericSeq))).padStart(4, '0');
  return `${prefix}-2027-${padded}`;
}

export function normalizePortalForRole(role: string): PortalRoleKey {
  if (role === 'super_admin' || role === 'admin') return 'admin';
  if (role === 'faculty') return 'faculty';
  if (role === 'researcher') return 'researcher';
  return 'student';
}

export function doesRoleMatchPortal(userRole: string, portal: PortalRoleKey): boolean {
  if (portal === 'admin') {
    return userRole === 'admin' || userRole === 'super_admin';
  }
  return userRole === portal;
}

export function canActorManageTargetRole(params: {
  actorRole: string;
  actorIsSuperAdmin: boolean;
  targetRole: string;
}): boolean {
  const isActorSuper =
    params.actorRole === 'super_admin' || (params.actorRole === 'admin' && params.actorIsSuperAdmin);
  const targetIsAdminTier = params.targetRole === 'admin' || params.targetRole === 'super_admin';

  if (targetIsAdminTier) {
    return isActorSuper;
  }
  return params.actorRole === 'admin' || isActorSuper;
}

export const DEMO_LOGIN_IDS: Record<PortalRoleKey, string> = {
  student: 'VM-STU-2027-DEMO',
  faculty: 'VM-FAC-2027-DEMO',
  admin: 'VM-ADM-2027-DEMO',
  researcher: 'VM-RES-2027-DEMO',
};

export function isDemoAccount(user?: {
  uid?: string | null;
  loginId?: string | null;
} | null): boolean {
  if (!user) return false;
  const uid = String(user.uid ?? '').trim();
  const loginId = String(user.loginId ?? '').trim().toUpperCase();
  return uid.startsWith('demo-portal-') || loginId.endsWith('-2027-DEMO');
}

export function maskEmailForDemoView(email: string): string {
  const clean = String(email ?? '').trim();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 1) return '***@protected.local';
  return `${clean[0]}***@${clean.slice(atIdx + 1)}`;
}

export function validatePasswordStrength(password: string): { valid: boolean; reason?: string } {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, reason: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      valid: false,
      reason: 'Password must include both letters and numbers.',
    };
  }
  return { valid: true };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function signSessionToken(payload: {
  sessionId: number;
  userId: number;
  expMs: number;
}): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(
  token: string,
): { sessionId: number; userId: number; expMs: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  try {
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SIGNING_KEY)
      .update(body)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      sessionId: number;
      userId: number;
      expMs: number;
    };
    if (!parsed || typeof parsed.sessionId !== 'number' || typeof parsed.expMs !== 'number') {
      return null;
    }
    if (Date.now() > parsed.expMs) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function stripPiiFromResearchRow(row: {
  id: number;
  studentAnonymizedId: string;
  topicName: string;
  mode: string;
  experimentGroup: string;
  status: string;
  questionCount: number;
  isSampleData: boolean;
  evaluation: Record<string, unknown> | null;
  misconceptionCount: number;
  startedAt: Date | string;
  endedAt: Date | string | null;
}) {
  return {
    sessionId: row.id,
    anonymizedParticipantId: row.studentAnonymizedId,
    topicName: row.topicName,
    experimentalMethod: row.mode,
    experimentGroup: row.experimentGroup,
    status: row.status,
    questionCount: row.questionCount,
    isSampleBaseline: row.isSampleData,
    totalScore:
      row.evaluation && typeof row.evaluation['totalScore'] === 'number'
        ? row.evaluation['totalScore']
        : null,
    facultyOverrideScore:
      row.evaluation && typeof row.evaluation['facultyOverrideScore'] === 'number'
        ? row.evaluation['facultyOverrideScore']
        : null,
    misconceptionsDetected: row.misconceptionCount,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
  };
}
