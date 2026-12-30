import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEMO_ACCOUNT_SPECS,
  generateRuntimeDemoPassword,
  getOrCreateRuntimeDemoPassword,
  isDemoAccessEnabled,
} from './demoAccounts';
import { hashPassword, isDemoAccount, validatePasswordStrength, verifyPassword } from './security';

test('DEMO_ACCOUNT_SPECS enforce exact portal demo IDs and least privilege for Admin', () => {
  assert.equal(DEMO_ACCOUNT_SPECS.student.loginId, 'VM-STU-2027-DEMO');
  assert.equal(DEMO_ACCOUNT_SPECS.faculty.loginId, 'VM-FAC-2027-DEMO');
  assert.equal(DEMO_ACCOUNT_SPECS.admin.loginId, 'VM-ADM-2027-DEMO');
  assert.equal(DEMO_ACCOUNT_SPECS.researcher.loginId, 'VM-RES-2027-DEMO');

  assert.equal(DEMO_ACCOUNT_SPECS.admin.role, 'admin');
  assert.equal(isDemoAccount(DEMO_ACCOUNT_SPECS.student), true);
  assert.equal(isDemoAccount(DEMO_ACCOUNT_SPECS.admin), true);
  assert.equal(isDemoAccount({ uid: 'research-sandbox-student', loginId: 'VM-STU-2027-0001' }), false);
  assert.equal(isDemoAccount({ uid: 'local-root', loginId: 'VM-ADM-2027-0001' }), false);
});

test('isDemoAccessEnabled restricts production unless explicitly opted in and honors kill-switch', () => {
  assert.equal(isDemoAccessEnabled({ nodeEnv: 'development', envFlag: '', dbPolicyEnabled: true }), true);
  assert.equal(isDemoAccessEnabled({ nodeEnv: 'staging', envFlag: '', dbPolicyEnabled: true }), true);
  assert.equal(isDemoAccessEnabled({ nodeEnv: 'production', envFlag: '', dbPolicyEnabled: true }), false);
  assert.equal(isDemoAccessEnabled({ nodeEnv: 'production', envFlag: 'true', dbPolicyEnabled: true }), true);
  assert.equal(isDemoAccessEnabled({ nodeEnv: 'development', envFlag: 'false', dbPolicyEnabled: true }), false);
  assert.equal(isDemoAccessEnabled({ nodeEnv: 'development', envFlag: 'true', dbPolicyEnabled: false }), false);
});

test('runtime demo passwords are unique, high-entropy, never hardcoded, and verify via scrypt', () => {
  const pwStudent = getOrCreateRuntimeDemoPassword('student');
  const pwFaculty = getOrCreateRuntimeDemoPassword('faculty');
  const pwAdmin = getOrCreateRuntimeDemoPassword('admin');
  const pwResearcher = getOrCreateRuntimeDemoPassword('researcher');

  for (const pw of [pwStudent, pwFaculty, pwAdmin, pwResearcher]) {
    assert.equal(validatePasswordStrength(pw).valid, true);
    assert.ok(pw.length >= 14);
    const digest = hashPassword(pw);
    assert.equal(verifyPassword(pw, digest), true);
    assert.equal(verifyPassword(pw + 'x', digest), false);
  }

  assert.notEqual(pwStudent, pwFaculty);
  assert.notEqual(pwAdmin, pwResearcher);
  assert.notEqual(generateRuntimeDemoPassword(), generateRuntimeDemoPassword());
});
