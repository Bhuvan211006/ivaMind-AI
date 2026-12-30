import { CheckCircle2, KeyRound, Loader2, Save, User as UserIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiFetch } from '../../lib/firebase';
import type { AppUser } from '../../types/app';

interface ProfileSettingsPanelProps {
  user: AppUser;
  onUpdated: () => Promise<void>;
}

export function ProfileSettingsPanel({ user, onUpdated }: ProfileSettingsPanelProps) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [designation, setDesignation] = useState(user.profile?.designation ?? '');
  const [specialization, setSpecialization] = useState(user.profile?.specialization ?? '');
  const [phone, setPhone] = useState(user.profile?.phone ?? '');
  const [bio, setBio] = useState(user.profile?.bio ?? '');
  const [researchConsent, setResearchConsent] = useState(user.researchConsent);
  const [preferredVoiceInput, setPreferredVoiceInput] = useState(
    user.profile?.preferredVoiceInput ?? true,
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    setProfileErr(null);
    try {
      const resp = await apiFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName,
          designation,
          specialization,
          phone,
          bio,
          researchConsent,
          preferredVoiceInput,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed to update profile.');
      setProfileMsg('Account profile saved to PostgreSQL.');
      await onUpdated();
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    setPwMsg(null);
    setPwErr(null);
    try {
      const resp = await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Password update failed.');
      setPwMsg('Password updated cleanly.');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : 'Unable to change password.');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div className="border-b border-slate-800/80 pb-5">
        <p className="text-xs font-medium text-cyan-400">Account Identity & Security</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-50">
          Profile & Credentials
        </h1>
      </div>

      {/* Account Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-4">
          <p className="text-xs text-slate-400">Assigned Login ID</p>
          <p className="mt-1 text-sm font-mono font-semibold text-cyan-300">
            {user.loginId || user.anonymizedId}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-4">
          <p className="text-xs text-slate-400">Assigned Role</p>
          <p className="mt-1 text-sm font-semibold uppercase text-slate-100">
            {user.role.replace('_', ' ')}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-4">
          <p className="text-xs text-slate-400">Department</p>
          <p className="mt-1 text-sm font-medium text-slate-200 truncate">
            {user.departmentName || 'Computer Science & AI Assessment'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-4">
          <p className="text-xs text-slate-400">Account Status</p>
          <p className="mt-1 text-sm font-medium text-emerald-300 capitalize">
            {user.accountStatus || 'active'}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSaveProfile}
        className="rounded-xl border border-slate-800 bg-[#0E1526] p-6 space-y-5"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <UserIcon className="h-4 w-4 text-violet-400" aria-hidden="true" />
          <span>Academic Profile Details</span>
        </div>

        {profileErr && (
          <p role="alert" className="text-xs text-rose-300 bg-rose-950/40 border border-rose-500/40 rounded-lg px-3 py-2">
            {profileErr}
          </p>
        )}
        {profileMsg && (
          <p role="status" className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-500/40 rounded-lg px-3 py-2 inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            <span>{profileMsg}</span>
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Display Name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-sm text-slate-100 focus:border-violet-400 focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Registered Email</label>
            <input
              type="email"
              disabled
              value={user.email}
              className="w-full rounded-lg border border-slate-800 bg-[#070B16]/60 px-3 py-2 text-sm text-slate-400 cursor-not-allowed"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Designation / Track</label>
            <input
              type="text"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-sm text-slate-100 focus:border-violet-400 focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Specialization</label>
            <input
              type="text"
              value={specialization}
              onChange={(e) => setSpecialization(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-sm text-slate-100 focus:border-violet-400 focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Contact Phone</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Optional contact number"
              className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-sm text-slate-100 focus:border-violet-400 focus:outline-none"
            />
          </div>
          <div className="flex flex-col justify-end gap-2 text-xs text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={researchConsent}
                onChange={(e) => setResearchConsent(e.target.checked)}
                className="rounded border-slate-600 bg-[#070B16]"
              />
              <span>Participate in anonymized empirical research cohorts</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={preferredVoiceInput}
                onChange={(e) => setPreferredVoiceInput(e.target.checked)}
                className="rounded border-slate-600 bg-[#070B16]"
              />
              <span>Enable Web Speech oral transcription by default</span>
            </label>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-300">Academic Bio / Notes</label>
          <textarea
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-sm text-slate-100 focus:border-violet-400 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="inline-flex items-center gap-2 rounded-lg bg-violet-600 hover:bg-violet-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
        >
          {savingProfile ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          <span>Save Profile</span>
        </button>
      </form>

      {/* Password Update */}
      <form
        onSubmit={handlePasswordChange}
        className="rounded-xl border border-slate-800 bg-[#0E1526] p-6 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <KeyRound className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <span>Update Account Password</span>
        </div>

        {pwErr && (
          <p role="alert" className="text-xs text-rose-300 bg-rose-950/40 border border-rose-500/40 rounded-lg px-3 py-2">
            {pwErr}
          </p>
        )}
        {pwMsg && (
          <p role="status" className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-500/40 rounded-lg px-3 py-2">
            {pwMsg}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Current Password</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password (if set)"
              className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 8 chars, letters + numbers"
              className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingPassword}
          className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 px-4 py-2 text-xs font-semibold text-cyan-200 cursor-pointer disabled:opacity-60"
        >
          {savingPassword && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>Update Password</span>
        </button>
      </form>
    </div>
  );
}
