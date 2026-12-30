import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canActorManageTargetRole,
  doesRoleMatchPortal,
  generateLoginId,
  hashPassword,
  isDemoAccount,
  maskEmailForDemoView,
  normalizePortalForRole,
  signSessionToken,
  stripPiiFromResearchRow,
  validatePasswordStrength,
  verifyPassword,
  verifySessionToken,
} from './security';

test('generateLoginId produces required role-prefixed 2027 codes', () => {
  assert.equal(generateLoginId('student', 1), 'VM-STU-2027-0001');
  assert.equal(generateLoginId('faculty', 14), 'VM-FAC-2027-0014');
  assert.equal(generateLoginId('admin', 2), 'VM-ADM-2027-0002');
  assert.equal(generateLoginId('super_admin', 1), 'VM-ADM-2027-0001');
  assert.equal(generateLoginId('researcher', 42), 'VM-RES-2027-0042');
});

test('doesRoleMatchPortal strictly isolates each portal', () => {
  assert.equal(doesRoleMatchPortal('student', 'student'), true);
  assert.equal(doesRoleMatchPortal('student', 'faculty'), false);
  assert.equal(doesRoleMatchPortal('faculty', 'admin'), false);
  assert.equal(doesRoleMatchPortal('researcher', 'faculty'), false);
  assert.equal(doesRoleMatchPortal('admin', 'admin'), true);
  assert.equal(doesRoleMatchPortal('super_admin', 'admin'), true);
  assert.equal(normalizePortalForRole('super_admin'), 'admin');
});

test('canActorManageTargetRole restricts administrator provisioning to super_admin', () => {
  assert.equal(
    canActorManageTargetRole({ actorRole: 'admin', actorIsSuperAdmin: false, targetRole: 'student' }),
    true,
  );
  assert.equal(
    canActorManageTargetRole({ actorRole: 'admin', actorIsSuperAdmin: false, targetRole: 'admin' }),
    false,
  );
  assert.equal(
    canActorManageTargetRole({
      actorRole: 'super_admin',
      actorIsSuperAdmin: true,
      targetRole: 'admin',
    }),
    true,
  );
  assert.equal(
    canActorManageTargetRole({
      actorRole: 'faculty',
      actorIsSuperAdmin: false,
      targetRole: 'student',
    }),
    false,
  );
});

test('hashPassword and verifyPassword securely validate scrypt digests', () => {
  const digest = hashPassword('VivaMind2027!');
  assert.ok(digest.includes(':'));
  assert.equal(verifyPassword('VivaMind2027!', digest), true);
  assert.equal(verifyPassword('WrongPass2027!', digest), false);
  assert.equal(validatePasswordStrength('short').valid, false);
  assert.equal(validatePasswordStrength('Research2027').valid, true);
});

test('signSessionToken and verifySessionToken enforce expiry and HMAC integrity', () => {
  const valid = signSessionToken({
    sessionId: 7,
    userId: 3,
    expMs: Date.now() + 60_000,
  });
  const parsed = verifySessionToken(valid);
  assert.ok(parsed);
  assert.equal(parsed.sessionId, 7);
  assert.equal(parsed.userId, 3);

  const tampered = valid.slice(0, -3) + 'xyz';
  assert.equal(verifySessionToken(tampered), null);

  const expired = signSessionToken({
    sessionId: 7,
    userId: 3,
    expMs: Date.now() - 1_000,
  });
  assert.equal(verifySessionToken(expired), null);
});

test('stripPiiFromResearchRow excludes names, emails, and raw user IDs', () => {
  const sanitized = stripPiiFromResearchRow({
    id: 11,
    studentAnonymizedId: 'ANON-VM-014',
    topicName: 'Recursion',
    mode: 'adaptive',
    experimentGroup: 'adaptive_pathway',
    status: 'completed',
    questionCount: 4,
    isSampleData: false,
    evaluation: { totalScore: 88, facultyOverrideScore: null },
    misconceptionCount: 1,
    startedAt: '2026-12-27T00:00:00Z',
    endedAt: '2026-12-27T00:10:00Z',
  });
  assert.equal(sanitized.anonymizedParticipantId, 'ANON-VM-014');
  assert.equal(sanitized.totalScore, 88);
  assert.equal('email' in sanitized, false);
  assert.equal('userId' in sanitized, false);
});

test('isDemoAccount and maskEmailForDemoView protect sensitive PII', () => {
  assert.equal(isDemoAccount({ uid: 'demo-portal-faculty', loginId: 'VM-FAC-2027-DEMO' }), true);
  assert.equal(isDemoAccount({ uid: 'local-123', loginId: 'VM-FAC-2027-0009' }), false);
  assert.equal(maskEmailForDemoView('assessor.one@domain.org'), 'a***@domain.org');
});

