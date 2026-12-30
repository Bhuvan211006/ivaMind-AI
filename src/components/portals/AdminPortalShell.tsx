import {
  Activity,
  BookOpen,
  BrainCircuit,
  Building2,
  CheckCircle2,
  FlaskConical,
  GraduationCap,
  Home,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Plus,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiFetch } from '../../lib/firebase';
import type { AdminOverviewPayload, AppUser } from '../../types/app';

export type AdminTabId =
  | 'overview'
  | 'users'
  | 'students'
  | 'faculty'
  | 'researchers'
  | 'departments'
  | 'subjects'
  | 'audit'
  | 'settings';

interface AdminPortalShellProps {
  onNavigateHome: () => void;
  onSignOut: () => Promise<void>;
}

export function AdminPortalShell({ onNavigateHome, onSignOut }: AdminPortalShellProps) {
  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Provision account state
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<'student' | 'faculty' | 'researcher' | 'admin'>('student');
  const [newPassword, setNewPassword] = useState('');
  const [newDeptId, setNewDeptId] = useState<string>('');
  const [creatingUser, setCreatingUser] = useState(false);

  // Reset token output box
  const [issuedResetInfo, setIssuedResetInfo] = useState<{
    token: string;
    loginId: string;
    expiresAt: string;
  } | null>(null);

  // Department & Subject creation
  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [deptHead, setDeptHead] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subLevel, setSubLevel] = useState('Core Track');

  // Audit filter
  const [auditQuery, setAuditQuery] = useState('');

  // Role filter & User Edit state
  const [userRoleFilter, setUserRoleFilter] = useState<string>('all');
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editDeptId, setEditDeptId] = useState('');
  const [editSpec, setEditSpec] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const loadAdminOverview = useCallback(async () => {
    setError(null);
    try {
      const resp = await apiFetch('/api/admin/overview');
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Unable to load admin console.');
      setOverview(json);
      if (json.departments?.[0]?.id && !newDeptId) {
        setNewDeptId(String(json.departments[0].id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin governance load failed.');
    } finally {
      setLoading(false);
    }
  }, [newDeptId]);

  useEffect(() => {
    loadAdminOverview();
  }, [loadAdminOverview]);

  const isSuperAdmin = Boolean(
    overview?.currentUser.isSuperAdmin || overview?.currentUser.role === 'super_admin',
  );

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingUser(true);
    setStatusMsg(null);
    setError(null);
    try {
      const resp = await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          displayName: newName.trim(),
          email: newEmail.trim(),
          role: newRole,
          password: newPassword,
          departmentId: newDeptId ? Number(newDeptId) : null,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed to provision user.');
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setStatusMsg(
        `Account created: ${json.user.loginId} (${json.user.role}) for ${json.user.email}.`,
      );
      await loadAdminOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create account.');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleUpdateUserStatus = async (userId: number, accountStatus: string) => {
    setError(null);
    setStatusMsg(null);
    try {
      const resp = await apiFetch(`/api/admin/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ accountStatus }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Status change failed.');
      setStatusMsg(`Updated ${json.user.loginId} status to ${accountStatus}.`);
      await loadAdminOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleChangeRole = async (userId: number, role: string) => {
    setError(null);
    setStatusMsg(null);
    try {
      const resp = await apiFetch(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Role update failed.');
      setStatusMsg(`Updated role to ${json.user.role} (Login ID: ${json.user.loginId}).`);
      await loadAdminOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Role update failed.');
    }
  };

  const handleIssueResetToken = async (userId: number) => {
    setError(null);
    try {
      const resp = await apiFetch(`/api/admin/users/${userId}/reset-token`, {
        method: 'POST',
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Unable to generate reset token.');
      setIssuedResetInfo({
        token: json.resetToken,
        loginId: json.targetLoginId,
        expiresAt: json.expiresAt,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset token generation failed.');
    }
  };

  const openEditUser = (user: AppUser) => {
    setEditingUser(user);
    setEditName(user.displayName);
    setEditEmail(user.email);
    setEditDeptId(user.departmentId ? String(user.departmentId) : '');
    setEditSpec(user.profile?.specialization ?? '');
    setError(null);
  };

  const handleSaveUserEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingEdit(true);
    setError(null);
    setStatusMsg(null);
    try {
      const resp = await apiFetch(`/api/admin/users/${editingUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: editName.trim(),
          email: editEmail.trim(),
          departmentId: editDeptId ? Number(editDeptId) : null,
          specialization: editSpec.trim(),
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Account update failed.');
      setStatusMsg(`Updated account details for ${json.user.loginId || json.user.email}.`);
      setEditingUser(null);
      await loadAdminOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update account.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreateDepartment = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const resp = await apiFetch('/api/admin/departments', {
        method: 'POST',
        body: JSON.stringify({ code: deptCode, name: deptName, headName: deptHead }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Department creation failed.');
      setDeptCode('');
      setDeptName('');
      setDeptHead('');
      setStatusMsg(`Department ${json.code} created.`);
      await loadAdminOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Department creation failed.');
    }
  };

  const handleCreateSubject = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const resp = await apiFetch('/api/admin/subjects', {
        method: 'POST',
        body: JSON.stringify({
          code: subCode,
          name: subName,
          level: subLevel,
          departmentId: newDeptId ? Number(newDeptId) : null,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Subject creation failed.');
      setSubCode('');
      setSubName('');
      setStatusMsg(`Subject ${json.code} added.`);
      await loadAdminOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Subject creation failed.');
    }
  };

  const handleToggleSettingBool = async (
    settingKey: string,
    currentVal: Record<string, unknown>,
    field: string,
  ) => {
    try {
      const nextVal = { ...currentVal, [field]: !Boolean(currentVal[field]) };
      const resp = await apiFetch(`/api/admin/settings/${settingKey}`, {
        method: 'PUT',
        body: JSON.stringify({ settingValue: nextVal }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(json.error || 'Setting update failed.');
      setStatusMsg(`Security setting "${field}" updated.`);
      await loadAdminOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setting update failed.');
    }
  };

  const handleUpdateRolePermission = async (roleName: string, permissionsText: string) => {
    try {
      const permissions = permissionsText
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      const resp = await apiFetch(`/api/admin/permissions/${roleName}`, {
        method: 'PUT',
        body: JSON.stringify({ permissions }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Permission update failed.');
      setStatusMsg(`Updated permission matrix for role "${roleName}".`);
      await loadAdminOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Permission update failed.');
    }
  };

  const navItems: Array<{ id: AdminTabId; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'users', label: 'User Management', icon: Users },
    { id: 'students', label: 'Student Management', icon: GraduationCap },
    { id: 'faculty', label: 'Faculty Management', icon: UserCheck },
    { id: 'researchers', label: 'Researcher Management', icon: FlaskConical },
    { id: 'departments', label: 'Departments', icon: Building2 },
    { id: 'subjects', label: 'Subjects', icon: BookOpen },
    { id: 'audit', label: 'Audit Logs', icon: Activity },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const selectTab = (tab: AdminTabId) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const renderUserTable = (userRows: AppUser[], defaultCreateRole?: 'student' | 'faculty' | 'researcher') => (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0E1526]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 bg-[#0A1020] text-slate-400">
            <tr>
              <th className="px-3 py-3">Login ID</th>
              <th className="px-3 py-3">Account Details</th>
              <th className="px-3 py-3">Role</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-3 py-3">Governance Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {userRows.map((u) => {
              const isTargetAdminTier = u.role === 'admin' || u.role === 'super_admin';
              const actorCanManage = !isTargetAdminTier || isSuperAdmin;
              return (
                <tr key={u.id} className="hover:bg-slate-800/20">
                  <td className="px-3 py-3 font-mono text-amber-300 whitespace-nowrap">
                    {u.loginId || u.anonymizedId}
                  </td>
                  <td className="px-3 py-3 min-w-[160px]">
                    <p className="font-medium text-slate-100">{u.displayName}</p>
                    <p className="text-[11px] text-slate-400 break-all">{u.email}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Last login: {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                    </p>
                  </td>
                  <td className="px-3 py-3">
                    {actorCanManage && u.id !== overview?.currentUser.id ? (
                      <select
                        aria-label={`Change role for ${u.email}`}
                        value={u.role}
                        onChange={(e) => handleChangeRole(u.id, e.target.value)}
                        className="rounded border border-slate-700 bg-[#070B16] px-2 py-1 text-[11px] text-slate-200"
                      >
                        <option value="student">student</option>
                        <option value="faculty">faculty</option>
                        <option value="researcher">researcher</option>
                        {isSuperAdmin && <option value="admin">admin</option>}
                        {isSuperAdmin && <option value="super_admin">super_admin</option>}
                      </select>
                    ) : (
                      <span className="font-mono uppercase text-[11px] text-slate-300 whitespace-nowrap">
                        {u.role.replace('_', ' ')}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <span
                      className={`font-mono text-[11px] uppercase ${
                        u.accountStatus === 'active'
                          ? 'text-emerald-300'
                          : u.accountStatus === 'pending_approval'
                            ? 'text-amber-300'
                            : 'text-rose-300'
                      }`}
                    >
                      {u.accountStatus || 'active'}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-[190px]">
                      {u.accountStatus === 'pending_approval' && actorCanManage && (
                        <button
                          type="button"
                          onClick={() => handleUpdateUserStatus(u.id, 'active')}
                          className="rounded bg-emerald-500 hover:bg-emerald-400 px-2 py-1 text-[11px] font-semibold text-slate-950 cursor-pointer"
                        >
                          Approve
                        </button>
                      )}
                      {actorCanManage && u.uid !== 'research-sandbox-student' && (
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          className="rounded border border-slate-700 bg-[#070B16] px-2 py-1 text-[11px] text-slate-200 hover:border-cyan-400 cursor-pointer"
                        >
                          Edit
                        </button>
                      )}
                      {u.accountStatus === 'active' &&
                        actorCanManage &&
                        u.id !== overview?.currentUser.id && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleUpdateUserStatus(u.id, 'suspended')}
                              className="rounded border border-rose-500/40 bg-rose-500/15 px-2 py-1 text-[11px] text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                            >
                              Suspend
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateUserStatus(u.id, 'deactivated')}
                              className="rounded border border-slate-600 bg-slate-800/80 px-2 py-1 text-[11px] text-slate-300 hover:border-rose-400 cursor-pointer"
                            >
                              Deactivate
                            </button>
                          </>
                        )}
                      {(u.accountStatus === 'suspended' || u.accountStatus === 'deactivated') &&
                        actorCanManage && (
                          <button
                            type="button"
                            onClick={() => handleUpdateUserStatus(u.id, 'active')}
                            className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] text-emerald-200 cursor-pointer"
                          >
                            Activate
                          </button>
                        )}
                      {actorCanManage && u.uid !== 'research-sandbox-student' && (
                        <button
                          type="button"
                          onClick={() => handleIssueResetToken(u.id)}
                          className="rounded border border-slate-700 bg-[#070B16] px-2 py-1 text-[11px] text-slate-300 hover:border-amber-400 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <KeyRound className="h-3 w-3" />
                          <span>Reset Token</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {defaultCreateRole && (
        <p className="text-[11px] text-slate-400">
          Use User Management to provision new {defaultCreateRole} accounts with automatic{' '}
          <code className="text-amber-300">VM-*-2027-XXXX</code> login identifiers.
        </p>
      )}
    </div>
  );

  const pendingApprovals =
    overview?.users.filter((u) => u.accountStatus === 'pending_approval') ?? [];

  const filteredAudits =
    overview?.auditLogs.filter((a) => {
      if (!auditQuery.trim()) return true;
      const q = auditQuery.toLowerCase();
      return (
        a.action.toLowerCase().includes(q) ||
        a.actorEmail.toLowerCase().includes(q) ||
        a.targetId.toLowerCase().includes(q)
      );
    }) ?? [];

  return (
    <div className="min-h-screen bg-[#070B16] text-slate-100 flex flex-col lg:flex-row">
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between border-b border-slate-800/80 bg-[#070B16]/95 backdrop-blur-md px-4 h-14">
        <button
          type="button"
          onClick={onNavigateHome}
          className="font-display text-base font-semibold tracking-tight text-slate-50 whitespace-nowrap cursor-pointer"
        >
          VivaMind AI · Admin
        </button>
        <button
          type="button"
          aria-label="Toggle navigation"
          onClick={() => setMobileNavOpen((v) => !v)}
          className="rounded-lg border border-slate-800 p-2 text-slate-200"
        >
          {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      <aside
        className={`${
          mobileNavOpen ? 'fixed inset-0 top-14 z-20 block overflow-y-auto' : 'hidden'
        } lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 shrink-0 border-r border-slate-800/80 bg-[#0A1020] flex-col justify-between p-5`}
      >
        <div className="space-y-6">
          <div className="hidden lg:block space-y-1">
            <button
              type="button"
              onClick={onNavigateHome}
              className="flex items-center gap-2.5 text-left cursor-pointer"
            >
              <BrainCircuit className="h-5 w-5 text-amber-400 shrink-0" aria-hidden="true" />
              <span className="font-display text-lg font-semibold tracking-tight text-slate-50 whitespace-nowrap">
                VivaMind AI
              </span>
            </button>
            <p className="text-[11px] font-mono text-amber-300/90">
              {isSuperAdmin ? 'Super Admin Governance' : 'Institutional Admin Portal'}
            </p>
          </div>

          <nav aria-label="Admin sidebar navigation" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-amber-500/15 text-amber-200 border border-amber-500/40'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40 border border-transparent'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? 'text-amber-300' : 'text-slate-500'}`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-5 border-t border-slate-800/80 space-y-3">
          {overview?.currentUser && (
            <div className="text-xs space-y-0.5">
              <p className="font-medium text-slate-200 truncate">
                {overview.currentUser.displayName}
              </p>
              <p className="text-amber-300 font-mono">
                {overview.currentUser.loginId || overview.currentUser.anonymizedId}
              </p>
              <p className="text-slate-500 uppercase text-[10px]">
                {overview.currentUser.role.replace('_', ' ')}
              </p>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={onNavigateHome}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-800 bg-[#0E1526] px-3 py-2 text-xs font-medium text-slate-300 hover:border-slate-600 cursor-pointer"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Public Homepage</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#0E1526] px-3 py-2 text-xs font-medium text-slate-200 hover:border-rose-500/50 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 min-w-0 px-4 py-6 sm:px-8 sm:py-8 max-w-[1280px] mx-auto w-full space-y-6">
        {loading ? (
          <div className="h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 className="h-7 w-7 animate-spin text-amber-400" aria-hidden="true" />
            <p className="text-sm">Loading Institutional Governance Console...</p>
          </div>
        ) : error && !overview ? (
          <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-6 space-y-3">
            <p className="text-sm text-rose-200">{error}</p>
            <button
              type="button"
              onClick={loadAdminOverview}
              className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : overview ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-slate-800/80 pb-5">
              <div>
                <p className="text-xs font-mono text-amber-400">
                  {isSuperAdmin
                    ? 'ROOT SUPER-ADMIN AUTHORITY · FULL RBAC GOVERNANCE'
                    : 'INSTITUTIONAL ADMIN · STANDARD ACCOUNT GOVERNANCE'}
                </p>
                <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50">
                  Platform Administration & Audit
                </h1>
              </div>
              <div className="text-xs font-mono text-slate-300">
                Active Auth Sessions: <span className="text-amber-300">{overview.activeSessionCount}</span>
              </div>
            </div>

            {overview.currentUser.isDemoAccount && (
              <div
                role="status"
                className="rounded-xl border border-[#E8B4B8]/35 bg-[#881337]/15 px-4 py-2.5 text-xs text-[#F6D7D9]"
              >
                Demo Administrator Mode (<span className="font-mono font-semibold">{overview.currentUser.loginId}</span>) — institutional accounts, Super Admin credentials, and settings are masked & write-protected.
              </div>
            )}

            {statusMsg && (
              <div role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span>{statusMsg}</span>
              </div>
            )}
            {error && (
              <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-4 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            {issuedResetInfo && (
              <div className="rounded-xl border border-amber-500/50 bg-amber-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-amber-200">
                    One-Time Reset Token Issued for {issuedResetInfo.loginId}
                  </p>
                  <p className="text-xs font-mono text-slate-100 break-all">
                    {issuedResetInfo.token}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Expires {new Date(issuedResetInfo.expiresAt).toLocaleTimeString()} · Provide securely to account owner.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIssuedResetInfo(null)}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-5">
                    <p className="text-xs text-slate-400">Total Managed Accounts</p>
                    <p className="mt-2 text-3xl font-semibold font-mono tabular-nums">
                      {overview.users.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-5">
                    <p className="text-xs text-slate-400">Pending Approvals</p>
                    <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-amber-300">
                      {pendingApprovals.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-5">
                    <p className="text-xs text-slate-400">Departments</p>
                    <p className="mt-2 text-3xl font-semibold font-mono tabular-nums">
                      {overview.departments.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-5">
                    <p className="text-xs text-slate-400">Recorded Audit Events</p>
                    <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-cyan-300">
                      {overview.auditLogs.length}
                    </p>
                  </div>
                </div>

                {pendingApprovals.length > 0 && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-950/15 p-5 space-y-3">
                    <h2 className="text-sm font-semibold text-amber-200 flex items-center gap-2">
                      <ShieldAlert className="h-4 w-4 text-amber-400" />
                      <span>Pending Faculty & Researcher Registration Approvals</span>
                    </h2>
                    {renderUserTable(pendingApprovals)}
                  </div>
                )}

                <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-100">Recent Authentication & Security Events</h2>
                  <div className="space-y-2">
                    {overview.auditLogs.slice(0, 6).map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/70 pb-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-amber-300">{log.action}</span>
                          <span className="text-slate-300">{log.actorEmail}</span>
                        </div>
                        <span className="text-[11px] text-slate-500">
                          {new Date(log.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'users' && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <form
                  onSubmit={handleCreateUser}
                  className="xl:col-span-4 rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-3.5"
                >
                  <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                    <UserCog className="h-4 w-4 text-amber-400" />
                    <span>Provision Institutional Account</span>
                  </h2>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                  />
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="Institutional Email"
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                  />
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as typeof newRole)}
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                  >
                    <option value="student">Student (VM-STU-2027-XXXX)</option>
                    <option value="faculty">Faculty (VM-FAC-2027-XXXX)</option>
                    <option value="researcher">Researcher (VM-RES-2027-XXXX)</option>
                    {isSuperAdmin && <option value="admin">Admin (VM-ADM-2027-XXXX)</option>}
                  </select>
                  <select
                    value={newDeptId}
                    onChange={(e) => setNewDeptId(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                  >
                    {overview.departments.map((d) => (
                      <option key={d.id} value={String(d.id)}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Initial password (min 8 chars + digits)"
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={creatingUser}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{creatingUser ? 'Provisioning...' : 'Create Account & Generate ID'}</span>
                  </button>
                  {!isSuperAdmin && (
                    <p className="text-[11px] text-slate-400">
                      Only Root Super Administrators can provision Admin accounts.
                    </p>
                  )}
                </form>

                <div className="xl:col-span-8 min-w-0 space-y-4">
                  {editingUser && (
                    <form
                      onSubmit={handleSaveUserEdit}
                      className="rounded-xl border border-cyan-500/40 bg-[#0E1526] p-5 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-cyan-200">
                          Edit Account · {editingUser.loginId || editingUser.email}
                        </h3>
                        <button
                          type="button"
                          onClick={() => setEditingUser(null)}
                          className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          required
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Display Name"
                          className="rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                        />
                        <input
                          type="email"
                          required
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          placeholder="Email"
                          className="rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                        />
                        <select
                          value={editDeptId}
                          onChange={(e) => setEditDeptId(e.target.value)}
                          className="rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                        >
                          <option value="">No Department</option>
                          {overview.departments.map((d) => (
                            <option key={d.id} value={String(d.id)}>
                              {d.code} — {d.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={editSpec}
                          onChange={(e) => setEditSpec(e.target.value)}
                          placeholder="Specialization"
                          className="rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={savingEdit}
                        className="rounded-lg bg-cyan-500 hover:bg-cyan-400 px-4 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
                      >
                        {savingEdit ? 'Saving...' : 'Save Account Changes'}
                      </button>
                    </form>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { id: 'all', label: 'All Roles' },
                      { id: 'student', label: 'Students' },
                      { id: 'faculty', label: 'Faculty' },
                      { id: 'researcher', label: 'Researchers' },
                      { id: 'admin', label: 'Administrators' },
                    ].map((rf) => (
                      <button
                        key={rf.id}
                        type="button"
                        onClick={() => setUserRoleFilter(rf.id)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium border cursor-pointer ${
                          userRoleFilter === rf.id
                            ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                            : 'border-slate-800 bg-[#0E1526] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {rf.label}
                      </button>
                    ))}
                  </div>

                  {renderUserTable(
                    userRoleFilter === 'all'
                      ? overview.users
                      : userRoleFilter === 'admin'
                        ? overview.users.filter((u) => u.role === 'admin' || u.role === 'super_admin')
                        : overview.users.filter((u) => u.role === userRoleFilter),
                  )}
                </div>
              </div>
            )}

            {activeTab === 'students' &&
              renderUserTable(
                overview.users.filter((u) => u.role === 'student'),
                'student',
              )}

            {activeTab === 'faculty' &&
              renderUserTable(
                overview.users.filter((u) => u.role === 'faculty'),
                'faculty',
              )}

            {activeTab === 'researchers' &&
              renderUserTable(
                overview.users.filter((u) => u.role === 'researcher'),
                'researcher',
              )}

            {activeTab === 'departments' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={handleCreateDepartment}
                  className="lg:col-span-4 rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-3.5 h-fit"
                >
                  <h2 className="text-sm font-semibold text-slate-100">Add Department</h2>
                  <input
                    type="text"
                    required
                    value={deptCode}
                    onChange={(e) => setDeptCode(e.target.value)}
                    placeholder="CS-AI"
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs font-mono text-slate-100"
                  />
                  <input
                    type="text"
                    required
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    placeholder="Department Name"
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                  />
                  <input
                    type="text"
                    value={deptHead}
                    onChange={(e) => setDeptHead(e.target.value)}
                    placeholder="Department Head"
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
                  >
                    Save Department
                  </button>
                </form>

                <div className="lg:col-span-8 space-y-3">
                  {overview.departments.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-xl border border-slate-800 bg-[#0E1526] p-4 flex items-center justify-between gap-4"
                    >
                      <div>
                        <p className="text-xs font-mono text-amber-300">{d.code}</p>
                        <h3 className="text-sm font-semibold text-slate-100">{d.name}</h3>
                        <p className="text-xs text-slate-400">Head: {d.headName}</p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete department ${d.code}`}
                        onClick={async () => {
                          await apiFetch(`/api/admin/departments/${d.id}`, { method: 'DELETE' });
                          await loadAdminOverview();
                        }}
                        className="text-slate-500 hover:text-rose-400 p-1.5 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'subjects' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={handleCreateSubject}
                  className="lg:col-span-4 rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-3.5 h-fit"
                >
                  <h2 className="text-sm font-semibold text-slate-100">Add Institutional Subject</h2>
                  <input
                    type="text"
                    required
                    value={subCode}
                    onChange={(e) => setSubCode(e.target.value)}
                    placeholder="CS-CN-204"
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs font-mono text-slate-100"
                  />
                  <input
                    type="text"
                    required
                    value={subName}
                    onChange={(e) => setSubName(e.target.value)}
                    placeholder="Computer Networks"
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                  />
                  <input
                    type="text"
                    value={subLevel}
                    onChange={(e) => setSubLevel(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
                  >
                    Create Subject
                  </button>
                </form>

                <div className="lg:col-span-8 space-y-3">
                  {overview.subjects.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl border border-slate-800 bg-[#0E1526] p-4 flex items-center justify-between gap-4"
                    >
                      <div>
                        <p className="text-xs font-mono text-amber-300">
                          {s.code} · {s.level}
                        </p>
                        <h3 className="text-sm font-semibold text-slate-100">{s.name}</h3>
                        <p className="text-xs text-slate-400">{s.description}</p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete subject ${s.code}`}
                        onClick={async () => {
                          await apiFetch(`/api/admin/subjects/${s.id}`, { method: 'DELETE' });
                          await loadAdminOverview();
                        }}
                        className="text-slate-500 hover:text-rose-400 p-1.5 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'audit' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold text-slate-100">
                    Immutable Security Audit Logs ({filteredAudits.length})
                  </h2>
                  <input
                    type="search"
                    value={auditQuery}
                    onChange={(e) => setAuditQuery(e.target.value)}
                    placeholder="Filter by action, actor email, target..."
                    className="rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100 w-full sm:w-72"
                  />
                </div>
                <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0E1526]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 bg-[#0A1020] text-slate-400">
                      <tr>
                        <th className="px-4 py-3">Timestamp</th>
                        <th className="px-4 py-3">Action</th>
                        <th className="px-4 py-3">Actor</th>
                        <th className="px-4 py-3">Target</th>
                        <th className="px-4 py-3">IP Address</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {filteredAudits.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-800/20">
                          <td className="px-4 py-3 text-[11px] text-slate-400 whitespace-nowrap">
                            {new Date(log.createdAt).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 font-mono text-amber-300">{log.action}</td>
                          <td className="px-4 py-3 text-slate-200">
                            {log.actorEmail}{' '}
                            <span className="text-slate-500 font-mono">({log.actorRole})</span>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-300">
                            {log.targetType}:{log.targetId}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                            {log.ipAddress || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'settings' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {overview.platformSettings.map((setting) => (
                    <div
                      key={setting.id}
                      className="rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-3"
                    >
                      <h2 className="text-sm font-semibold font-mono text-amber-300 uppercase">
                        {setting.settingKey}
                      </h2>
                      <div className="space-y-2">
                        {Object.entries(setting.settingValue).map(([k, v]) => (
                          <div key={k} className="flex items-center justify-between text-xs">
                            <span className="text-slate-300 font-mono">{k}</span>
                            {typeof v === 'boolean' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleToggleSettingBool(setting.settingKey, setting.settingValue, k)
                                }
                                className={`rounded px-2.5 py-1 font-mono text-[11px] cursor-pointer ${
                                  v
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                                }`}
                              >
                                {String(v)}
                              </button>
                            ) : (
                              <span className="font-mono text-slate-200">{String(v)}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-amber-400" />
                      <h2 className="text-sm font-semibold text-slate-100">
                        Role Permission Matrix {isSuperAdmin ? '(Super Admin Editable)' : '(Read-Only)'}
                      </h2>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {overview.rolePermissions.map((rp) => (
                      <RolePermissionEditorRow
                        key={rp.id}
                        roleName={rp.roleName}
                        permissions={rp.permissions}
                        description={rp.description}
                        editable={isSuperAdmin}
                        onSave={(nextCsv) => handleUpdateRolePermission(rp.roleName, nextCsv)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}

function RolePermissionEditorRow({
  roleName,
  permissions,
  description,
  editable,
  onSave,
}: {
  roleName: string;
  permissions: string[];
  description: string;
  editable: boolean;
  onSave: (csv: string) => Promise<void>;
}) {
  const [csv, setCsv] = useState(permissions.join(', '));
  const [saving, setSaving] = useState(false);

  return (
    <div className="rounded-lg border border-slate-800 bg-[#070B16] p-4 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-mono font-semibold uppercase text-amber-300">{roleName}</span>
        <span className="text-[11px] text-slate-400">{description}</span>
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          disabled={!editable}
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          className="flex-1 rounded border border-slate-700 bg-[#0E1526] px-3 py-1.5 text-xs font-mono text-slate-200 disabled:opacity-60"
        />
        {editable && (
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              await onSave(csv);
              setSaving(false);
            }}
            className="rounded border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 cursor-pointer shrink-0"
          >
            {saving ? 'Saving...' : 'Update Permissions'}
          </button>
        )}
      </div>
    </div>
  );
}
