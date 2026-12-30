import crypto from 'crypto';
import { eq, sql } from 'drizzle-orm';
import { formatAnonymizedStudentCode } from '../agents/rules.ts';
import { db } from '../db/index.ts';
import {
  departments,
  platformSettings,
  roleAssignments,
  userProfiles,
  users,
} from '../db/schema.ts';
import {
  DEMO_LOGIN_IDS,
  hashPassword,
  isDemoAccount,
  validatePasswordStrength,
  type PortalRoleKey,
} from './security.ts';

export interface DemoAccountSpec {
  portalRole: PortalRoleKey;
  portalName: string;
  uid: string;
  loginId: string;
  email: string;
  displayName: string;
  role: PortalRoleKey;
  designation: string;
  specialization: string;
  researchConsent: boolean;
}

export const DEMO_ACCOUNT_SPECS: Record<PortalRoleKey, DemoAccountSpec> = {
  student: {
    portalRole: 'student',
    portalName: 'Student Examination Portal',
    uid: 'demo-portal-student',
    loginId: DEMO_LOGIN_IDS.student,
    email: 'demo.student@vivamind.demo',
    displayName: 'Student Demo Account',
    role: 'student',
    designation: 'Demo Oral Examination Learner',
    specialization: 'Python & Adaptive Oral Reasoning',
    researchConsent: true,
  },
  faculty: {
    portalRole: 'faculty',
    portalName: 'Faculty Assessment Portal',
    uid: 'demo-portal-faculty',
    loginId: DEMO_LOGIN_IDS.faculty,
    email: 'demo.faculty@vivamind.demo',
    displayName: 'Faculty Demo Account',
    role: 'faculty',
    designation: 'Demo Faculty Assessor',
    specialization: 'Rubric Calibration & Question Design',
    researchConsent: false,
  },
  admin: {
    portalRole: 'admin',
    portalName: 'Administration & Security Portal',
    uid: 'demo-portal-admin',
    loginId: DEMO_LOGIN_IDS.admin,
    email: 'demo.admin@vivamind.demo',
    displayName: 'Administrator Demo Account',
    role: 'admin',
    designation: 'Demo Platform Administrator',
    specialization: 'Account Governance & Audit Oversight',
    researchConsent: false,
  },
  researcher: {
    portalRole: 'researcher',
    portalName: 'Empirical Research Portal',
    uid: 'demo-portal-researcher',
    loginId: DEMO_LOGIN_IDS.researcher,
    email: 'demo.researcher@vivamind.demo',
    displayName: 'Researcher Demo Account',
    role: 'researcher',
    designation: 'Demo Assessment Researcher',
    specialization: 'Adaptive vs. Fixed Cohort Analysis',
    researchConsent: false,
  },
};

const demoRuntimePasswords = new Map<PortalRoleKey, string>();
let demoProvisionPromise: Promise<void> | null = null;

export function isDemoAccessEnabled(options?: {
  nodeEnv?: string;
  envFlag?: string;
  dbPolicyEnabled?: boolean | null;
}): boolean {
  const nodeEnv = (options?.nodeEnv ?? process.env['NODE_ENV'] ?? 'development').trim().toLowerCase();
  const rawFlag = (options?.envFlag ?? process.env['ENABLE_DEMO_PORTAL_ACCESS'] ?? '').trim().toLowerCase();

  if (rawFlag === 'false' || rawFlag === '0' || rawFlag === 'off' || rawFlag === 'disabled') {
    return false;
  }

  if (options?.dbPolicyEnabled === false) {
    return false;
  }

  if (nodeEnv === 'production') {
    return rawFlag === 'true' || rawFlag === '1' || rawFlag === 'on' || rawFlag === 'enabled';
  }

  return true;
}

export function generateRuntimeDemoPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%*';
  const all = upper + lower + digits + symbols;

  const pick = (alphabet: string) => alphabet[crypto.randomInt(0, alphabet.length)]!;
  const chars = [
    pick(upper),
    pick(upper),
    pick(lower),
    pick(lower),
    pick(digits),
    pick(digits),
    pick(symbols),
    ...Array.from({ length: 7 }, () => pick(all)),
  ];

  // Fisher-Yates unbiased shuffle using crypto.randomInt
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = chars[i]!;
    chars[i] = chars[j]!;
    chars[j] = tmp;
  }

  const candidate = chars.join('');
  if (!validatePasswordStrength(candidate).valid) {
    return generateRuntimeDemoPassword();
  }
  return candidate;
}

export function getOrCreateRuntimeDemoPassword(portalRole: PortalRoleKey): string {
  const existing = demoRuntimePasswords.get(portalRole);
  if (existing) return existing;
  const generated = generateRuntimeDemoPassword();
  demoRuntimePasswords.set(portalRole, generated);
  return generated;
}

export async function isDemoPolicyAllowedInDb(): Promise<boolean> {
  try {
    const [row] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.settingKey, 'demo_access_policy'))
      .limit(1);
    if (!row) return true;
    const enabledVal = row.settingValue?.['enabled'];
    return enabledVal !== false;
  } catch {
    return true;
  }
}

export async function isEffectiveDemoAccessEnabled(): Promise<boolean> {
  if (!isDemoAccessEnabled()) return false;
  return isDemoPolicyAllowedInDb();
}

export async function ensureDemoAccountsProvisioned(): Promise<void> {
  if (!isDemoAccessEnabled()) {
    return;
  }
  if (demoProvisionPromise) return demoProvisionPromise;
  demoProvisionPromise = provisionAllDemoAccounts().catch((err) => {
    demoProvisionPromise = null;
    throw err;
  });
  return demoProvisionPromise;
}

async function provisionAllDemoAccounts(): Promise<void> {
  const [defaultDept] = await db.select().from(departments).limit(1);

  await db
    .insert(platformSettings)
    .values({
      settingKey: 'demo_access_policy',
      settingValue: {
        enabled: true,
        mode: 'isolated_demo_accounts',
        note: 'Controls whether VM-*-2027-DEMO accounts can be inspected and authenticated.',
      },
    })
    .onConflictDoNothing();

  const roles: PortalRoleKey[] = ['student', 'faculty', 'admin', 'researcher'];

  for (const portalRole of roles) {
    const spec = DEMO_ACCOUNT_SPECS[portalRole];
    const runtimePassword = getOrCreateRuntimeDemoPassword(portalRole);
    const hashed = hashPassword(runtimePassword);

    // Defensive check: Demo Administrator is ALWAYS standard 'admin' with isSuperAdmin: false
    const isSuperAdmin = false;

    const [existing] = await db
      .select()
      .from(users)
      .where(eq(users.uid, spec.uid))
      .limit(1);

    let userId: number;
    if (existing) {
      const [updated] = await db
        .update(users)
        .set({
          loginId: spec.loginId,
          email: spec.email,
          displayName: spec.displayName,
          role: spec.role,
          accountStatus: 'active',
          isSuperAdmin,
          departmentId: existing.departmentId ?? defaultDept?.id ?? null,
          passwordHash: hashed,
          failedLoginAttempts: 0,
          lockedUntil: null,
          researchConsent: spec.researchConsent,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.id))
        .returning();
      userId = updated.id;
    } else {
      const [inserted] = await db
        .insert(users)
        .values({
          uid: spec.uid,
          loginId: spec.loginId,
          email: spec.email,
          displayName: spec.displayName,
          role: spec.role,
          accountStatus: 'active',
          isSuperAdmin,
          departmentId: defaultDept?.id ?? null,
          passwordHash: hashed,
          failedLoginAttempts: 0,
          lockedUntil: null,
          researchConsent: spec.researchConsent,
          anonymizedId: `ANON-DEMO-${portalRole.toUpperCase().slice(0, 3)}`,
        })
        .returning();

      const anonCode =
        portalRole === 'student'
          ? formatAnonymizedStudentCode(inserted.id)
          : `DEMO-${portalRole.toUpperCase().slice(0, 3)}-${String(inserted.id).padStart(3, '0')}`;

      await db.update(users).set({ anonymizedId: anonCode }).where(eq(users.id, inserted.id));
      userId = inserted.id;
    }

    await db
      .insert(userProfiles)
      .values({
        userId,
        designation: spec.designation,
        academicCode: spec.loginId,
        specialization: spec.specialization,
      })
      .onConflictDoUpdate({
        target: userProfiles.userId,
        set: {
          designation: spec.designation,
          academicCode: spec.loginId,
          specialization: spec.specialization,
          updatedAt: new Date(),
        },
      });

    const activeAssignments = await db
      .select({ id: roleAssignments.id })
      .from(roleAssignments)
      .where(sql`${roleAssignments.userId} = ${userId} AND ${roleAssignments.isActive} = true`)
      .limit(1);

    if (activeAssignments.length === 0) {
      await db.insert(roleAssignments).values({
        userId,
        roleName: spec.role,
        isActive: true,
      });
    }
  }
}

export function assertDemoLoginIdMatches(user: {
  uid?: string | null;
  loginId?: string | null;
}): boolean {
  return isDemoAccount(user);
}
