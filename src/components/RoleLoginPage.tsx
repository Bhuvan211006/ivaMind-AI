import {
  AlertCircle,
  ArrowLeft,
  BrainCircuit,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  FlaskConical,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Wand2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  apiFetch,
  setMemorySessionToken,
  signInWithFirebaseEmail,
  signInWithGoogle,
  trySendFirebaseResetEmail,
} from '../lib/firebase';
import type { AppUser, PortalRoleKey } from '../types/app';

interface RoleLoginPageProps {
  portalRole: PortalRoleKey;
  initialMode?: 'signin' | 'register';
  onNavigateHome: () => void;
  onNavigatePortal: (role: PortalRoleKey) => void;
  onAuthenticated: (user: AppUser) => void;
}

interface PortalThemeConfig {
  title: string;
  shortName: string;
  subtitle: string;
  badgeCode: string;
  badgeLabel: string;
  demoBadge: string;
  highlights: string[];
  accentText: string;
  accentBorder: string;
  accentBg: string;
  roleGlow: string;
  icon: typeof GraduationCap;
}

interface DemoCredentialsPayload {
  enabled: boolean;
  portalRole: PortalRoleKey;
  portalName: string;
  loginId: string;
  demoPassword: string;
  displayName: string;
}

const PORTAL_CONFIGS: Record<PortalRoleKey, PortalThemeConfig> = {
  student: {
    title: 'Student Examination Portal',
    shortName: 'Student Portal',
    subtitle:
      'Enter your adaptive AI viva workspace, inspect knowledge mastery graphs, and review personalized study plans.',
    badgeCode: 'VM-STU-2027-XXXX',
    badgeLabel: 'Candidate Identity Format',
    demoBadge: 'VM-STU-2027-DEMO',
    highlights: [
      'Adaptive 6-agent oral examinations with voice input',
      'Live concept mastery & misconception remediation maps',
      'Criterion-wise rubric reports with response evidence',
    ],
    accentText: 'text-[#F3C6C8]',
    accentBorder: 'border-[#D99B9E]/40',
    accentBg: 'bg-[#881337]/25',
    roleGlow: 'from-[#881337]/25 via-[#9F1239]/10 to-transparent',
    icon: GraduationCap,
  },
  faculty: {
    title: 'Faculty Assessment Portal',
    shortName: 'Faculty Portal',
    subtitle:
      'Curate oral question banks, calibrate rubric weights, verify AI evaluations, and inspect LangGraph reasoning traces.',
    badgeCode: 'VM-FAC-2027-XXXX',
    badgeLabel: 'Faculty Assessor Format',
    demoBadge: 'VM-FAC-2027-DEMO',
    highlights: [
      'Manage subjects, topics, and stability-probe question banks',
      'Inspect flagged student evaluations and override scores',
      'Real-time LangGraph multi-agent orchestration telemetry',
    ],
    accentText: 'text-[#F3C6C8]',
    accentBorder: 'border-[#D99B9E]/40',
    accentBg: 'bg-[#881337]/25',
    roleGlow: 'from-[#881337]/25 via-[#9F1239]/10 to-transparent',
    icon: UserCheck,
  },
  admin: {
    title: 'Administration & Security Portal',
    shortName: 'Administrator Portal',
    subtitle:
      'Govern institutional role assignments, approve educator access, oversee departments, and audit platform security.',
    badgeCode: 'VM-ADM-2027-XXXX',
    badgeLabel: 'Administrator Format',
    demoBadge: 'VM-ADM-2027-DEMO',
    highlights: [
      'Auto-provision VM-*-2027-XXXX identities and approve requests',
      'Enforce Super-Admin boundaries and role-permission matrices',
      'Inspect immutable login, lockouts, and access denial audit logs',
    ],
    accentText: 'text-[#F3C6C8]',
    accentBorder: 'border-[#D99B9E]/40',
    accentBg: 'bg-[#881337]/25',
    roleGlow: 'from-[#881337]/25 via-[#9F1239]/10 to-transparent',
    icon: ShieldCheck,
  },
  researcher: {
    title: 'Empirical Research Portal',
    shortName: 'Researcher Portal',
    subtitle:
      'Evaluate adaptive vs. fixed assessment baselines across de-identified cohorts and export verified telemetry.',
    badgeCode: 'VM-RES-2027-XXXX',
    badgeLabel: 'Investigator Format',
    demoBadge: 'VM-RES-2027-DEMO',
    highlights: [
      'Compare adaptive pathway vs. fixed baseline distributions',
      'Manage research cohorts and experimental protocols',
      'Export strictly anonymized datasets with zero PII exposure',
    ],
    accentText: 'text-[#F3C6C8]',
    accentBorder: 'border-[#D99B9E]/40',
    accentBg: 'bg-[#881337]/25',
    roleGlow: 'from-[#881337]/25 via-[#9F1239]/10 to-transparent',
    icon: FlaskConical,
  },
};

type AuthSubMode = 'signin' | 'register' | 'forgot' | 'setup_admin';

async function copyTextWithFallback(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall through to textarea copy fallback
  }
  try {
    const el = document.createElement('textarea');
    el.value = value;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function RoleLoginPage({
  portalRole,
  initialMode = 'signin',
  onNavigateHome,
  onNavigatePortal,
  onAuthenticated,
}: RoleLoginPageProps) {
  const cfg = PORTAL_CONFIGS[portalRole];
  const RoleIcon = cfg.icon;

  const [mode, setMode] = useState<AuthSubMode>(
    portalRole !== 'admin' && initialMode === 'register' ? 'register' : 'signin',
  );
  const [hasSuperAdmin, setHasSuperAdmin] = useState<boolean>(true);
  const [checkingPortalStatus, setCheckingPortalStatus] = useState<boolean>(
    portalRole === 'admin',
  );

  // Demo Access state
  const [demoAccessEnabled, setDemoAccessEnabled] = useState<boolean | null>(null);
  const [loadingDemo, setLoadingDemo] = useState<boolean>(true);
  const [demoCreds, setDemoCreds] = useState<DemoCredentialsPayload | null>(null);
  const [demoLoginSubmitting, setDemoLoginSubmitting] = useState<boolean>(false);
  const [copiedField, setCopiedField] = useState<'id' | 'password' | null>(null);
  const [copyToast, setCopyToast] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  // Form inputs
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  // Registration / Super Admin setup fields
  const [displayName, setDisplayName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [specialization, setSpecialization] = useState('');

  // Forgot / Reset fields
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Reset all credential fields and fetch portal-scoped status & demo access on portal switch
  useEffect(() => {
    let cancelled = false;
    if (copyTimerRef.current) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    setCopyToast(null);
    setCopiedField(null);
    setIdentifier('');
    setPassword('');
    setShowPassword(false);
    setShowNewPassword(false);
    setDisplayName('');
    setRegEmail('');
    setSpecialization('');
    setResetIdentifier('');
    setResetToken('');
    setNewPassword('');
    setDemoCreds(null);
    setLoadingDemo(true);
    setMode(portalRole !== 'admin' && initialMode === 'register' ? 'register' : 'signin');

    if (portalRole === 'admin') {
      setCheckingPortalStatus(true);
      apiFetch('/api/auth/portal-status')
        .then((r) => r.json())
        .then((json) => {
          if (cancelled) return;
          const exists = Boolean(json?.hasSuperAdmin);
          setHasSuperAdmin(exists);
          setDemoAccessEnabled(Boolean(json?.demoAccessEnabled));
          // Keep standard Sign In active so Demo Admin login is immediately available;
          // if demo mode is disabled and no Super Admin exists yet, open setup_admin.
          if (!exists && !json?.demoAccessEnabled) {
            setMode('setup_admin');
          }
        })
        .catch(() => {
          if (!cancelled) {
            setHasSuperAdmin(true);
          }
        })
        .finally(() => {
          if (!cancelled) setCheckingPortalStatus(false);
        });
    } else {
      setHasSuperAdmin(true);
      setCheckingPortalStatus(false);
    }

    apiFetch('/api/auth/demo-credentials', {
      method: 'POST',
      body: JSON.stringify({ portalRole }),
    })
      .then(async (r) => {
        const json = (await r.json()) as Partial<DemoCredentialsPayload>;
        if (cancelled) return;
        if (r.ok && json.enabled && json.loginId && json.demoPassword) {
          setDemoAccessEnabled(true);
          setDemoCreds(json as DemoCredentialsPayload);
        } else {
          setDemoAccessEnabled(false);
          setDemoCreds(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDemoAccessEnabled(false);
          setDemoCreds(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDemo(false);
      });

    return () => {
      cancelled = true;
    };
  }, [portalRole, initialMode]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const triggerCopyNotice = useCallback((field: 'id' | 'password', notice: string) => {
    setCopiedField(field);
    setCopyToast(notice);
    if (copyTimerRef.current) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedField(null);
      setCopyToast(null);
    }, 2800);
  }, []);

  const handleCopyDemoId = async () => {
    if (!demoCreds) return;
    await copyTextWithFallback(demoCreds.loginId);
    triggerCopyNotice('id', `Demo Login ID (${demoCreds.loginId}) copied.`);
  };

  const handleCopyDemoPassword = async () => {
    if (!demoCreds) return;
    await copyTextWithFallback(demoCreds.demoPassword);
    triggerCopyNotice('password', 'Demo Password copied.');
  };

  const handleAutofillDemo = () => {
    if (!demoCreds) return;
    setErrorMsg(null);
    setMode('signin');
    setIdentifier(demoCreds.loginId);
    setPassword(demoCreds.demoPassword);
    setSuccessMsg(
      `Demo credentials filled for ${demoCreds.portalName}. Click Sign In when ready.`,
    );
  };

  const executeCredentialLogin = async (
    loginIdentifier: string,
    loginPassword: string,
    isDemoOneClick = false,
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    if (isDemoOneClick) setDemoLoginSubmitting(true);

    try {
      const resp = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: loginIdentifier.trim(),
          password: loginPassword,
          portalRole,
          rememberMe,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        if (!isDemoOneClick && json?.canTryFirebaseEmail && loginIdentifier.includes('@')) {
          try {
            const fbCred = await signInWithFirebaseEmail(loginIdentifier.trim(), loginPassword);
            const idToken = await fbCred.user.getIdToken();
            const fbResp = await apiFetch('/api/auth/firebase-portal', {
              method: 'POST',
              headers: { Authorization: `Bearer ${idToken}` },
              body: JSON.stringify({ portalRole, rememberMe }),
            });
            const fbJson = await fbResp.json();
            if (!fbResp.ok) {
              throw new Error(fbJson.error || 'Authentication failed.');
            }
            if (fbJson.sessionToken) {
              setMemorySessionToken(fbJson.sessionToken);
            }
            onAuthenticated(fbJson.user);
            return;
          } catch (fbErr) {
            throw new Error(
              fbErr instanceof Error && !fbErr.message.includes('Firebase:')
                ? fbErr.message
                : json.error || 'Invalid Login ID, email, or password.',
            );
          }
        }
        throw new Error(json.error || 'Authentication failed.');
      }
      if (json.sessionToken) {
        setMemorySessionToken(json.sessionToken);
      }
      setSuccessMsg(`Verified ${cfg.shortName} session. Redirecting to dashboard...`);
      onAuthenticated(json.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
      setDemoLoginSubmitting(false);
    }
  };

  const handlePasswordSignIn = async (e: FormEvent) => {
    e.preventDefault();
    await executeCredentialLogin(identifier, password, false);
  };

  const handleOneClickDemoLogin = async () => {
    if (!demoCreds) return;
    setMode('signin');
    setIdentifier(demoCreds.loginId);
    setPassword(demoCreds.demoPassword);
    await executeCredentialLogin(demoCreds.loginId, demoCreds.demoPassword, true);
  };

  const handleGooglePortalSignIn = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const credential = await signInWithGoogle();
      const idToken = await credential.user.getIdToken();
      const resp = await apiFetch('/api/auth/firebase-portal', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          portalRole,
          rememberMe,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json.error || 'Google Sign-In not authorized for this portal.');
      }
      if (json.sessionToken) {
        setMemorySessionToken(json.sessionToken);
      }
      onAuthenticated(json.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const resp = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          portalRole,
          displayName: displayName.trim(),
          email: regEmail.trim(),
          password,
          specialization: specialization.trim(),
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json.error || 'Account registration failed.');
      }
      if (json.pendingApproval) {
        setSuccessMsg(
          json.message ||
            `Account created (${json.loginId}). Awaiting institutional administrator approval.`,
        );
        setPassword('');
        setMode('signin');
        setIdentifier(json.loginId || regEmail.trim());
        return;
      }
      if (json.sessionToken) {
        setMemorySessionToken(json.sessionToken);
      }
      onAuthenticated(json.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupSuperAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const resp = await apiFetch('/api/auth/setup-admin', {
        method: 'POST',
        body: JSON.stringify({
          displayName: displayName.trim(),
          email: regEmail.trim(),
          password,
          rememberMe,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json.error || 'Super Administrator initialization failed.');
      }
      if (json.sessionToken) {
        setMemorySessionToken(json.sessionToken);
      }
      onAuthenticated(json.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Initialization failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPasswordRequest = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      if (resetIdentifier.includes('@')) {
        await trySendFirebaseResetEmail(resetIdentifier.trim());
      }
      const resp = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({
          identifier: resetIdentifier.trim(),
          portalRole,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json.error || 'Unable to submit reset request.');
      }
      setSuccessMsg(json.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRedeemResetToken = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const resp = await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          resetToken: resetToken.trim(),
          newPassword,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json.error || 'Password reset failed.');
      }
      setSuccessMsg(json.message);
      setResetToken('');
      setNewPassword('');
      setMode('signin');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const allPortals: Array<{ id: PortalRoleKey; label: string; icon: typeof GraduationCap }> = [
    { id: 'student', label: 'Student', icon: GraduationCap },
    { id: 'faculty', label: 'Faculty', icon: UserCheck },
    { id: 'admin', label: 'Admin', icon: ShieldCheck },
    { id: 'researcher', label: 'Researcher', icon: FlaskConical },
  ];

  const primaryButtonClass =
    'bg-gradient-to-r from-[#881337] via-[#9F1239] to-[#7F1D3A] hover:from-[#9F1239] hover:to-[#881337] text-[#FFF1F2] border border-[#E8B4B8]/35 shadow-lg shadow-[#881337]/25';

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 relative overflow-x-hidden flex flex-col">
      {/* Subtle burgundy & rose-gold ambient gradient wash */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 h-[440px] bg-gradient-to-b ${cfg.roleGlow}`}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -top-24 right-1/4 h-72 w-72 rounded-full bg-[#E8B4B8]/10 blur-3xl"
        aria-hidden="true"
      />

      {/* Top Navigation */}
      <header className="relative z-10 border-b border-[#9F1239]/25 bg-[#060913]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2.5 text-slate-200 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 text-[#E8B4B8]" aria-hidden="true" />
            <BrainCircuit className="h-5 w-5 text-[#E8B4B8]" aria-hidden="true" />
            <span className="font-display text-base font-semibold tracking-tight">VivaMind AI</span>
          </button>

          <nav aria-label="Portal login switchers" className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto">
            {allPortals.map((p) => {
              const active = p.id === portalRole;
              const NavIcon = p.icon;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onNavigatePortal(p.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#881337]/35 text-[#F6D7D9] border border-[#E8B4B8]/45 shadow-sm'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
                  }`}
                >
                  <NavIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{p.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Split Portal Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-6 sm:px-6 sm:py-8">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-[#E8B4B8]/20 bg-[#0B1121]/95 shadow-2xl overflow-hidden">
          {/* Left Role Identity Panel */}
          <section className="lg:col-span-5 p-6 sm:p-8 border-b lg:border-b-0 lg:border-r border-[#9F1239]/25 bg-gradient-to-b from-[#0C1020] to-[#080B16] flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl border border-[#E8B4B8]/35 bg-[#881337]/25">
                  <RoleIcon className="h-6 w-6 text-[#F3C6C8]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">
                    {cfg.badgeLabel}
                  </p>
                  <p className="text-xs font-mono font-semibold text-[#F3C6C8]">
                    {cfg.badgeCode}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50">
                  {cfg.title}
                </h1>
                <p className="text-sm text-slate-300 leading-relaxed">{cfg.subtitle}</p>
              </div>

              <ul className="space-y-2.5 pt-1">
                {cfg.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-xs text-slate-300">
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 mt-0.5 text-[#E8B4B8]"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-[#E8B4B8]/20 bg-[#0D1326]/90 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-medium text-[#F6D7D9]">
                <Lock className="h-3.5 w-3.5 text-[#E8B4B8]" aria-hidden="true" />
                <span>Server-Verified Role Isolation</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Every session token is HMAC-signed and verified server-side against Cloud SQL role assignments, lockout controls, and portal authorization policies.
              </p>
            </div>
          </section>

          {/* Right Form & Demo Access Column */}
          <section className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
            {checkingPortalStatus ? (
              <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
                <Loader2 className="h-6 w-6 animate-spin text-[#E8B4B8]" aria-hidden="true" />
                <p className="text-xs">Verifying institutional governance status...</p>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Mode Tabs */}
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-800/90 pb-3">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setSuccessMsg(null);
                      setMode('signin');
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      mode === 'signin'
                        ? 'bg-[#881337]/30 text-[#F6D7D9] border border-[#E8B4B8]/40'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    Sign In
                  </button>

                  {portalRole !== 'admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setSuccessMsg(null);
                        setMode('register');
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        mode === 'register'
                          ? 'bg-[#881337]/30 text-[#F6D7D9] border border-[#E8B4B8]/40'
                          : 'text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {portalRole === 'student'
                          ? 'Create Student Account'
                          : `Request ${portalRole === 'faculty' ? 'Faculty' : 'Researcher'} Access`}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setSuccessMsg(null);
                      setMode('forgot');
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      mode === 'forgot'
                        ? 'bg-[#881337]/30 text-[#F6D7D9] border border-[#E8B4B8]/40'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Forgot Password</span>
                  </button>

                  {portalRole === 'admin' && !hasSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setSuccessMsg(null);
                        setMode('setup_admin');
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        mode === 'setup_admin'
                          ? 'bg-[#881337]/30 text-[#F6D7D9] border border-[#E8B4B8]/40'
                          : 'text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Initialize Super Admin</span>
                    </button>
                  )}
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-500/45 bg-rose-950/40 px-4 py-3 text-xs text-rose-100 flex items-start gap-2.5"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" aria-hidden="true" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {successMsg && (
                  <div
                    role="status"
                    className="rounded-xl border border-emerald-500/40 bg-emerald-950/35 px-4 py-3 text-xs text-emerald-100 flex items-start gap-2.5"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" aria-hidden="true" />
                    <span>{successMsg}</span>
                  </div>
                )}

                {/* FIRST-RUN SUPER ADMIN SETUP */}
                {mode === 'setup_admin' && !hasSuperAdmin && (
                  <form onSubmit={handleSetupSuperAdmin} className="space-y-4">
                    <div className="rounded-xl border border-[#E8B4B8]/30 bg-[#881337]/15 p-4 space-y-1">
                      <h2 className="text-sm font-semibold text-[#F6D7D9]">
                        First-Run Super Administrator Initialization
                      </h2>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        No Super Administrator exists yet. Initialize the root institutional administrator account ({`VM-ADM-2027-0001`}) to govern faculty, students, researchers, and security policies.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="setup-name" className="block text-xs font-medium text-slate-300">
                        Administrator Full Name
                      </label>
                      <input
                        id="setup-name"
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Administrator Name"
                        className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#E8B4B8] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="setup-email" className="block text-xs font-medium text-slate-300">
                        Administrator Email
                      </label>
                      <input
                        id="setup-email"
                        type="email"
                        required
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="admin@domain.org"
                        className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#E8B4B8] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="setup-password" className="block text-xs font-medium text-slate-300">
                        Master Password (min 8 chars, letters + numbers)
                      </label>
                      <div className="relative">
                        <input
                          id="setup-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Create strong password"
                          className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3.5 py-2.5 pr-10 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#E8B4B8] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className={`w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${primaryButtonClass}`}
                    >
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>Initialize Root Super Administrator</span>
                    </button>
                  </form>
                )}

                {/* SIGN IN FORM + DEDICATED DEMO ACCESS CARD */}
                {mode === 'signin' && (
                  <div className="space-y-5">
                    <form onSubmit={handlePasswordSignIn} className="space-y-3.5">
                      <div className="space-y-1.5">
                        <label htmlFor="login-identifier" className="block text-xs font-medium text-slate-300">
                          Login ID ({cfg.badgeCode}) or Registered Email
                        </label>
                        <input
                          id="login-identifier"
                          name="username"
                          type="text"
                          required
                          autoComplete="username"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder={`${cfg.badgeCode.replace('XXXX', '0001')} or email`}
                          className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#E8B4B8] focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="login-password" className="block text-xs font-medium text-slate-300">
                          Password
                        </label>
                        <div className="relative">
                          <input
                            id="login-password"
                            name="password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter your password"
                            className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3.5 py-2.5 pr-10 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#E8B4B8] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#F3C6C8] transition-colors cursor-pointer"
                          >
                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={rememberMe}
                            onChange={(e) => setRememberMe(e.target.checked)}
                            className="rounded border-slate-600 bg-[#070B16] accent-[#9F1239]"
                          />
                          <span>Remember me (24h session)</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => setMode('forgot')}
                          className="text-[#F3C6C8] hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className={`w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${primaryButtonClass}`}
                      >
                        {submitting && !demoLoginSubmitting && (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        )}
                        <span>Sign In to {cfg.shortName}</span>
                      </button>
                    </form>

                    {/* Dedicated Role Demo Access Section */}
                    {loadingDemo ? (
                      <div className="rounded-xl border border-[#9F1239]/30 bg-[#080C18] p-4 flex items-center gap-2.5 text-xs text-slate-400">
                        <Loader2 className="h-4 w-4 animate-spin text-[#E8B4B8]" aria-hidden="true" />
                        <span>Preparing isolated demo credentials for {cfg.shortName}...</span>
                      </div>
                    ) : demoAccessEnabled && demoCreds ? (
                      <section
                        aria-label="Demo Access"
                        className="rounded-xl border border-[#E8B4B8]/35 bg-gradient-to-br from-[#881337]/18 via-[#0B1020] to-[#080C18] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Sparkles className="h-4 w-4 shrink-0 text-[#E8B4B8]" aria-hidden="true" />
                            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F6D7D9] truncate">
                              Demo Access · {demoCreds.portalName}
                            </h2>
                          </div>
                          <span className="shrink-0 text-[11px] font-mono text-[#E8B4B8] border border-[#E8B4B8]/30 bg-[#881337]/25 px-2 py-0.5 rounded whitespace-nowrap">
                            Isolated Demo
                          </span>
                        </div>

                        {copyToast && (
                          <div
                            role="status"
                            className="rounded-lg border border-emerald-500/40 bg-emerald-950/35 px-3 py-1.5 text-[11px] text-emerald-200 flex items-center gap-2"
                          >
                            <ClipboardCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                            <span>{copyToast}</span>
                          </div>
                        )}

                        <div className="space-y-2">
                          <div className="rounded-lg border border-slate-800 bg-[#060913]/90 px-3.5 py-2 flex items-center justify-between gap-3">
                            <div className="min-w-0 flex flex-col sm:flex-row sm:items-center sm:gap-3">
                              <span className="text-[10px] uppercase tracking-wider text-slate-400 whitespace-nowrap sm:w-28">
                                Demo Login ID
                              </span>
                              <span
                                data-testid="demo-login-id"
                                className="text-xs font-mono font-semibold text-slate-100 break-all"
                              >
                                {demoCreds.loginId}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={handleCopyDemoId}
                              aria-label="Copy Demo Login ID"
                              className="shrink-0 inline-flex items-center gap-1 rounded-md border border-[#E8B4B8]/35 bg-[#881337]/25 hover:bg-[#881337]/45 px-2.5 py-1 text-[11px] font-medium text-[#F6D7D9] transition-colors whitespace-nowrap cursor-pointer"
                            >
                              {copiedField === 'id' ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" aria-hidden="true" />
                                  <span>Copy ID</span>
                                </>
                              )}
                            </button>
                          </div>

                          <div className="rounded-lg border border-slate-800 bg-[#060913]/90 px-3.5 py-2 flex items-center justify-between gap-3">
                            <div className="min-w-0 flex flex-col sm:flex-row sm:items-center sm:gap-3">
                              <span className="text-[10px] uppercase tracking-wider text-slate-400 whitespace-nowrap sm:w-28">
                                Demo Password
                              </span>
                              <span
                                data-testid="demo-password"
                                className="text-xs font-mono font-semibold text-slate-100 break-all"
                              >
                                {demoCreds.demoPassword}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={handleCopyDemoPassword}
                              aria-label="Copy Demo Password"
                              className="shrink-0 inline-flex items-center gap-1 rounded-md border border-[#E8B4B8]/35 bg-[#881337]/25 hover:bg-[#881337]/45 px-2.5 py-1 text-[11px] font-medium text-[#F6D7D9] transition-colors whitespace-nowrap cursor-pointer"
                            >
                              {copiedField === 'password' ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" aria-hidden="true" />
                                  <span>Copy Password</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={handleAutofillDemo}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E8B4B8]/40 bg-[#090D1A] hover:bg-[#881337]/25 px-3 py-2 text-xs font-medium text-[#F6D7D9] transition-colors cursor-pointer disabled:opacity-60"
                          >
                            <Wand2 className="h-3.5 w-3.5 text-[#E8B4B8]" aria-hidden="true" />
                            <span>Autofill Demo Credentials</span>
                          </button>

                          <button
                            type="button"
                            disabled={submitting}
                            onClick={handleOneClickDemoLogin}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#E8B4B8] hover:bg-[#F3C6C8] px-3 py-2 text-xs font-semibold text-[#1D0B12] transition-colors cursor-pointer disabled:opacity-60"
                          >
                            {demoLoginSubmitting && (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            )}
                            <span>Login with Demo Account</span>
                          </button>
                        </div>
                      </section>
                    ) : null}

                    {/* Federated Google Identity */}
                    <div className="space-y-2.5 pt-1">
                      <div className="relative py-1">
                        <div className="absolute inset-0 flex items-center">
                          <div className="w-full border-t border-slate-800" />
                        </div>
                        <div className="relative flex justify-center text-[10px] uppercase tracking-wider">
                          <span className="bg-[#0B1121] px-2.5 text-slate-500">or federated identity</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleGooglePortalSignIn}
                        className="w-full rounded-lg border border-slate-700/90 bg-[#080D1B] hover:border-[#E8B4B8]/40 px-4 py-2 text-xs font-medium text-slate-200 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        Continue with Google (Verified Portal Role)
                      </button>
                    </div>
                  </div>
                )}

                {/* REGISTER / REQUEST ACCESS */}
                {mode === 'register' && portalRole !== 'admin' && (
                  <form onSubmit={handleRegister} className="space-y-4">
                    <div className="space-y-1.5">
                      <label htmlFor="reg-name" className="block text-xs font-medium text-slate-300">
                        Full Name
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Participant Name"
                        className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#E8B4B8] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="reg-email" className="block text-xs font-medium text-slate-300">
                        Email Address
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        required
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="user@domain.org"
                        className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#E8B4B8] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="reg-spec" className="block text-xs font-medium text-slate-300">
                        Subject Focus / Specialization
                      </label>
                      <input
                        id="reg-spec"
                        type="text"
                        value={specialization}
                        onChange={(e) => setSpecialization(e.target.value)}
                        placeholder="Python Programming / Systems Reasoning"
                        className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#E8B4B8] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="reg-password" className="block text-xs font-medium text-slate-300">
                        Password (min 8 chars, letters + numbers)
                      </label>
                      <div className="relative">
                        <input
                          id="reg-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Create password"
                          className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3.5 py-2.5 pr-10 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#E8B4B8] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    {portalRole !== 'student' && (
                      <p className="text-[11px] text-slate-400">
                        {portalRole === 'faculty' ? 'Faculty' : 'Researcher'} accounts require Administrator approval before sign-in is activated. A unique Login ID ({cfg.badgeCode}) is assigned immediately upon request.
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className={`w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${primaryButtonClass}`}
                    >
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>
                        {portalRole === 'student'
                          ? 'Create Student Account & Enter Dashboard'
                          : 'Submit Registration for Approval'}
                      </span>
                    </button>
                  </form>
                )}

                {/* FORGOT / RESET PASSWORD */}
                {mode === 'forgot' && (
                  <div className="space-y-6">
                    <form onSubmit={handleForgotPasswordRequest} className="space-y-3">
                      <h2 className="text-sm font-semibold text-slate-100">
                        Step 1: Request Password Reset
                      </h2>
                      <div className="space-y-1.5">
                        <label htmlFor="forgot-id" className="block text-xs font-medium text-slate-300">
                          Login ID or Registered Email
                        </label>
                        <input
                          id="forgot-id"
                          type="text"
                          required
                          value={resetIdentifier}
                          onChange={(e) => setResetIdentifier(e.target.value)}
                          placeholder={cfg.badgeCode}
                          className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#E8B4B8] focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="rounded-lg border border-slate-700 bg-[#0D1528] hover:border-[#E8B4B8]/45 px-4 py-2 text-xs font-medium text-slate-200 cursor-pointer"
                      >
                        Log Reset Request
                      </button>
                    </form>

                    <form
                      onSubmit={handleRedeemResetToken}
                      className="space-y-3 pt-4 border-t border-slate-800"
                    >
                      <h2 className="text-sm font-semibold text-slate-100">
                        Step 2: Apply Administrator-Issued Reset Token
                      </h2>
                      <div className="space-y-1.5">
                        <label htmlFor="reset-token" className="block text-xs font-medium text-slate-300">
                          One-Time Reset Token
                        </label>
                        <input
                          id="reset-token"
                          type="text"
                          required
                          value={resetToken}
                          onChange={(e) => setResetToken(e.target.value)}
                          placeholder="Paste issued reset token"
                          className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3.5 py-2 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:border-[#E8B4B8] focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="reset-new-pw" className="block text-xs font-medium text-slate-300">
                          New Password (min 8 chars, letters + numbers)
                        </label>
                        <div className="relative">
                          <input
                            id="reset-new-pw"
                            type={showNewPassword ? 'text' : 'password'}
                            required
                            minLength={8}
                            autoComplete="new-password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="Enter new password"
                            className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3.5 py-2 pr-10 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#E8B4B8] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPassword((v) => !v)}
                            aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                          >
                            {showNewPassword ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={submitting}
                        className={`rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer ${primaryButtonClass}`}
                      >
                        Update Password & Revoke Old Sessions
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
