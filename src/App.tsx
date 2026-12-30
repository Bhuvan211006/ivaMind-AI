import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AdminPortalShell } from './components/portals/AdminPortalShell';
import { FacultyPortalShell } from './components/portals/FacultyPortalShell';
import { ResearcherPortalShell } from './components/portals/ResearcherPortalShell';
import { StudentPortalShell, type StudentTabId } from './components/portals/StudentPortalShell';
import { PublicHomepage, type WorkspaceTargetView } from './components/PublicHomepage';
import { RoleLoginPage } from './components/RoleLoginPage';
import {
  apiFetch,
  auth,
  logOut,
  onAuthStateChanged,
  signInWithGoogle,
  type User,
} from './lib/firebase';
import type { AppUser, BootstrapPayload, PortalRoleKey } from './types/app';

type AppRoute =
  | { kind: 'home' }
  | { kind: 'login'; portal: PortalRoleKey; initialMode?: 'signin' | 'register' }
  | { kind: 'dashboard'; portal: PortalRoleKey; initialStudentTab?: StudentTabId };

function getPortalForUserRole(role: string): PortalRoleKey {
  if (role === 'super_admin' || role === 'admin') return 'admin';
  if (role === 'faculty') return 'faculty';
  if (role === 'researcher') return 'researcher';
  return 'student';
}

function parseRouteFromLocation(): AppRoute {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);

  const loginMode = params.get('mode') === 'register' ? 'register' : 'signin';
  if (path === '/login/student') return { kind: 'login', portal: 'student', initialMode: loginMode };
  if (path === '/login/faculty') return { kind: 'login', portal: 'faculty', initialMode: loginMode };
  if (path === '/login/admin') return { kind: 'login', portal: 'admin' };
  if (path === '/login/researcher') return { kind: 'login', portal: 'researcher', initialMode: loginMode };

  if (path === '/student/dashboard') return { kind: 'dashboard', portal: 'student' };
  if (path === '/faculty/dashboard') return { kind: 'dashboard', portal: 'faculty' };
  if (path === '/admin/dashboard') return { kind: 'dashboard', portal: 'admin' };
  if (path === '/researcher/dashboard') return { kind: 'dashboard', portal: 'researcher' };

  const viewParam = params.get('view');
  if (params.get('autostart') === '1' || viewParam === 'viva') {
    return { kind: 'dashboard', portal: 'student', initialStudentTab: 'viva' };
  }
  if (viewParam === 'dashboard') {
    return { kind: 'dashboard', portal: 'student', initialStudentTab: 'overview' };
  }
  if (viewParam === 'knowledge') {
    return { kind: 'dashboard', portal: 'student', initialStudentTab: 'knowledge' };
  }
  if (viewParam === 'reports') {
    return { kind: 'dashboard', portal: 'student', initialStudentTab: 'reports' };
  }
  if (viewParam === 'faculty') {
    return { kind: 'dashboard', portal: 'faculty' };
  }

  return { kind: 'home' };
}

function routeToPath(route: AppRoute): string {
  if (route.kind === 'home') return '/';
  if (route.kind === 'login') {
    return route.initialMode === 'register' && route.portal !== 'admin'
      ? `/login/${route.portal}?mode=register`
      : `/login/${route.portal}`;
  }
  return `/${route.portal}/dashboard`;
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseRouteFromLocation());
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authenticatedUser, setAuthenticatedUser] = useState<AppUser | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);

  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const navigateRoute = useCallback((nextRoute: AppRoute, replace = false) => {
    setRoute(nextRoute);
    const nextPath = routeToPath(nextRoute);
    if (window.location.pathname !== nextPath || window.location.search) {
      if (replace) {
        window.history.replaceState(null, '', nextPath);
      } else {
        window.history.pushState(null, '', nextPath);
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRouteFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Listen to Firebase client state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Restore server-verified session cookie or bearer auth if active
  const refreshAuthenticatedUser = useCallback(async () => {
    try {
      const resp = await apiFetch('/api/auth/session');
      if (resp.ok) {
        const json = await resp.json();
        setAuthenticatedUser(json.authenticated ? (json.user ?? null) : null);
      } else {
        setAuthenticatedUser(null);
      }
    } catch {
      setAuthenticatedUser(null);
    } finally {
      setSessionChecked(true);
    }
  }, []);

  useEffect(() => {
    if (authReady) {
      refreshAuthenticatedUser();
    }
  }, [authReady, firebaseUser, refreshAuthenticatedUser]);

  const loadBootstrap = useCallback(async () => {
    setError(null);
    try {
      const resp = await apiFetch('/api/bootstrap');
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json.error || 'Failed to connect to VivaMind AI backend.');
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load application data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && sessionChecked) {
      loadBootstrap();
    }
  }, [authReady, sessionChecked, authenticatedUser, loadBootstrap]);

  // Strict frontend RBAC route protection (mirrors authoritative server checks)
  useEffect(() => {
    if (!sessionChecked) return;
    if (route.kind !== 'dashboard') return;

    if (route.portal === 'student') {
      if (authenticatedUser && getPortalForUserRole(authenticatedUser.role) !== 'student') {
        navigateRoute(
          { kind: 'dashboard', portal: getPortalForUserRole(authenticatedUser.role) },
          true,
        );
      }
      return;
    }

    // Protected portals: faculty, admin, researcher require authenticated session matching portal
    if (!authenticatedUser) {
      navigateRoute({ kind: 'login', portal: route.portal }, true);
      return;
    }

    const userPortal = getPortalForUserRole(authenticatedUser.role);
    const allowed =
      userPortal === route.portal ||
      userPortal === 'admin'; // admin/super_admin can also inspect faculty/researcher if permitted
    if (!allowed) {
      navigateRoute({ kind: 'dashboard', portal: userPortal }, true);
    }
  }, [route, authenticatedUser, sessionChecked, navigateRoute]);

  const handleToggleRecommendation = async (id: number, completed: boolean) => {
    const resp = await apiFetch(`/api/recommendations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ completed }),
    });
    if (resp.ok) {
      await loadBootstrap();
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  };

  const handleSignOut = async (redirectPortal?: PortalRoleKey) => {
    await logOut();
    setAuthenticatedUser(null);
    await loadBootstrap();
    if (redirectPortal) {
      navigateRoute({ kind: 'login', portal: redirectPortal });
    } else {
      navigateRoute({ kind: 'home' });
    }
  };

  const handleEnterWorkspace = (targetView: WorkspaceTargetView) => {
    if (targetView === 'faculty') {
      if (authenticatedUser && ['faculty', 'admin', 'super_admin'].includes(authenticatedUser.role)) {
        navigateRoute({ kind: 'dashboard', portal: 'faculty' });
      } else {
        navigateRoute({ kind: 'login', portal: 'faculty' });
      }
      return;
    }

    if (authenticatedUser) {
      const assignedPortal = getPortalForUserRole(authenticatedUser.role);
      if (assignedPortal !== 'student') {
        navigateRoute({ kind: 'dashboard', portal: assignedPortal });
        return;
      }
    }

    const tabMap: Record<Exclude<WorkspaceTargetView, 'faculty'>, StudentTabId> = {
      dashboard: 'overview',
      viva: 'viva',
      knowledge: 'knowledge',
      reports: 'reports',
    };
    navigateRoute({
      kind: 'dashboard',
      portal: 'student',
      initialStudentTab: tabMap[targetView],
    });
  };

  if (route.kind === 'login') {
    return (
      <RoleLoginPage
        portalRole={route.portal}
        initialMode={route.initialMode}
        onNavigateHome={() => navigateRoute({ kind: 'home' })}
        onNavigatePortal={(p) => navigateRoute({ kind: 'login', portal: p })}
        onAuthenticated={async (user) => {
          setAuthenticatedUser(user);
          await loadBootstrap();
          navigateRoute({ kind: 'dashboard', portal: getPortalForUserRole(user.role) });
        }}
      />
    );
  }

  if (route.kind === 'dashboard') {
    if (!sessionChecked && route.portal !== 'student') {
      return (
        <div className="min-h-screen bg-[#070B16] text-slate-300 flex items-center justify-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
          <span className="text-sm">Verifying portal session...</span>
        </div>
      );
    }

    const userPortal = authenticatedUser ? getPortalForUserRole(authenticatedUser.role) : null;
    const isAdminUser = userPortal === 'admin';

    if (route.portal === 'faculty' && authenticatedUser && (userPortal === 'faculty' || isAdminUser)) {
      return (
        <FacultyPortalShell
          onNavigateHome={() => navigateRoute({ kind: 'home' })}
          onSignOut={() => handleSignOut('faculty')}
        />
      );
    }

    if (route.portal === 'admin' && authenticatedUser && isAdminUser) {
      return (
        <AdminPortalShell
          onNavigateHome={() => navigateRoute({ kind: 'home' })}
          onSignOut={() => handleSignOut('admin')}
        />
      );
    }

    if (route.portal === 'researcher' && authenticatedUser && (userPortal === 'researcher' || isAdminUser)) {
      return (
        <ResearcherPortalShell
          onNavigateHome={() => navigateRoute({ kind: 'home' })}
          onSignOut={() => handleSignOut('researcher')}
        />
      );
    }

    if (route.portal !== 'student') {
      return (
        <div className="min-h-screen bg-[#070B16] text-slate-300 flex items-center justify-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
          <span className="text-sm">Redirecting to authorized portal...</span>
        </div>
      );
    }

    return (
      <StudentPortalShell
        data={data}
        loading={loading}
        error={error}
        initialTab={route.initialStudentTab ?? 'overview'}
        onRefresh={loadBootstrap}
        onNavigateHome={() => navigateRoute({ kind: 'home' })}
        onNavigateLogin={() => navigateRoute({ kind: 'login', portal: 'student' })}
        onSignOut={() => handleSignOut('student')}
        onToggleRecommendation={handleToggleRecommendation}
      />
    );
  }

  return (
    <PublicHomepage
      data={data}
      firebaseUser={firebaseUser}
      authenticatedUser={authenticatedUser}
      onEnterWorkspace={handleEnterWorkspace}
      onNavigatePortal={(p) => navigateRoute({ kind: 'login', portal: p })}
      onGetStarted={() =>
        navigateRoute({ kind: 'login', portal: 'student', initialMode: 'register' })
      }
      onSignIn={handleGoogleSignIn}
      onSignOut={() => handleSignOut()}
    />
  );
}
