import {
  ArrowRight,
  BrainCircuit,
  ChevronDown,
  FlaskConical,
  GraduationCap,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import type { User } from '../lib/firebase';
import type { AppUser, PortalRoleKey } from '../types/app';
import {
  HOMEPAGE_NAV_LINKS,
  PORTAL_SELECTOR_OPTIONS,
  type HomepageNavSubItem,
  type PrimaryNavKey,
} from './homepageData';
import { NavbarSidePanel, type SidePanelMenuKey } from './NavbarSidePanel';
import type { WorkspaceTargetView } from './PublicHomepage';

interface HomepageNavbarProps {
  activeNavKey: PrimaryNavKey;
  activeSubItemLabel?: string | null;
  isLoggedIn: boolean;
  authenticatedUser?: AppUser | null;
  firebaseUser?: User | null;
  onSelectSection: (
    href: string,
    options?: {
      platformTab?: WorkspaceTargetView;
      agentId?: string;
      navKey?: PrimaryNavKey;
      subItemLabel?: string | null;
    },
  ) => void;
  onNavigatePortal: (role: PortalRoleKey) => void;
  onGetStarted: () => void;
  onOpenDashboard: () => void;
  onSignOut: () => Promise<void>;
}

const PORTAL_ICON_MAP: Record<PortalRoleKey, { icon: typeof GraduationCap; accent: string }> = {
  student: { icon: GraduationCap, accent: 'text-cyan-400' },
  faculty: { icon: UserCheck, accent: 'text-blue-400' },
  admin: { icon: ShieldCheck, accent: 'text-amber-400' },
  researcher: { icon: FlaskConical, accent: 'text-emerald-400' },
};

function isSidePanelKey(key: PrimaryNavKey): key is SidePanelMenuKey {
  return key === 'resources' || key === 'platform' || key === 'agents';
}

export function HomepageNavbar({
  activeNavKey,
  activeSubItemLabel,
  isLoggedIn,
  authenticatedUser,
  firebaseUser,
  onSelectSection,
  onNavigatePortal,
  onGetStarted,
  onOpenDashboard,
  onSignOut,
}: HomepageNavbarProps) {
  const [renderedSidePanel, setRenderedSidePanel] = useState<SidePanelMenuKey | null>(null);
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(false);
  const [signInMenuOpen, setSignInMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedMobileGroup, setExpandedMobileGroup] = useState<string | null>('signin');

  const headerRef = useRef<HTMLElement | null>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const panelCloseTimerRef = useRef<number | null>(null);

  const clearPanelCloseTimer = useCallback(() => {
    if (panelCloseTimerRef.current !== null) {
      window.clearTimeout(panelCloseTimerRef.current);
      panelCloseTimerRef.current = null;
    }
  }, []);

  const closeSidePanel = useCallback(
    (restoreFocus = false) => {
      clearPanelCloseTimer();
      const previousPanel = renderedSidePanel;
      setIsSidePanelOpen(false);
      panelCloseTimerRef.current = window.setTimeout(() => {
        setRenderedSidePanel(null);
      }, 300);
      if (restoreFocus && previousPanel) {
        triggerRefs.current[previousPanel]?.focus({ preventScroll: true });
      }
    },
    [clearPanelCloseTimer, renderedSidePanel],
  );

  const openOrToggleSidePanel = useCallback(
    (panelId: SidePanelMenuKey) => {
      setSignInMenuOpen(false);
      setMobileMenuOpen(false);
      clearPanelCloseTimer();

      if (renderedSidePanel === panelId && isSidePanelOpen) {
        closeSidePanel(false);
        return;
      }

      if (renderedSidePanel && renderedSidePanel !== panelId && isSidePanelOpen) {
        setRenderedSidePanel(panelId);
        return;
      }

      setRenderedSidePanel(panelId);
      requestAnimationFrame(() => {
        setIsSidePanelOpen(true);
      });
    },
    [clearPanelCloseTimer, closeSidePanel, isSidePanelOpen, renderedSidePanel],
  );

  useEffect(() => {
    return () => clearPanelCloseTimer();
  }, [clearPanelCloseTimer]);

  // Close Sign In dropdown & side panels cleanly on outside pointer click or Escape
  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (
        signInMenuOpen &&
        headerRef.current &&
        !headerRef.current.contains(e.target as Node)
      ) {
        setSignInMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isSidePanelOpen) {
        e.preventDefault();
        closeSidePanel(true);
      } else if (signInMenuOpen) {
        setSignInMenuOpen(false);
        triggerRefs.current['signin']?.focus();
      } else if (mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [signInMenuOpen, isSidePanelOpen, mobileMenuOpen, closeSidePanel]);

  const handleSignInTriggerKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSignInMenuOpen(true);
      requestAnimationFrame(() => {
        const menuEl = headerRef.current?.querySelector<HTMLElement>(
          '[data-menu-id="signin"] [role="menuitem"]',
        );
        menuEl?.focus();
      });
    }
  };

  const handleSignInMenuKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    );
    if (items.length === 0) return;
    const currentIndex = items.indexOf(document.activeElement as HTMLElement);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(currentIndex + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setSignInMenuOpen(false);
      triggerRefs.current['signin']?.focus();
    } else if (e.key === 'Tab') {
      setSignInMenuOpen(false);
    }
  };

  const handleSubItemActivate = (panelKey: SidePanelMenuKey, item: HomepageNavSubItem) => {
    closeSidePanel(false);
    setMobileMenuOpen(false);
    onSelectSection(item.href, {
      platformTab: item.platformTab,
      agentId: item.agentId,
      navKey: panelKey,
      subItemLabel: item.label,
    });
  };

  const handlePortalActivate = (role: PortalRoleKey) => {
    setSignInMenuOpen(false);
    closeSidePanel(false);
    setMobileMenuOpen(false);
    onNavigatePortal(role);
  };

  const activeSidePanelItems: HomepageNavSubItem[] =
    (renderedSidePanel
      ? HOMEPAGE_NAV_LINKS.find((link) => link.key === renderedSidePanel)?.dropdownItems
      : undefined) ?? [];

  const renderPortalDropdownPanel = () => (
    <div className="absolute right-0 top-full pt-2 z-50">
      <div
        data-menu-id="signin"
        role="menu"
        aria-label="Portal role selector"
        onKeyDown={handleSignInMenuKeyDown}
        className="w-72 rounded-xl border border-slate-700/90 bg-[#0A1022] shadow-[0_20px_50px_rgba(2,6,23,0.92)] p-2 origin-top-right animate-[fadeIn_150ms_ease-out]"
      >
        {isLoggedIn && (
          <div className="px-3 py-2 mb-1.5 rounded-lg bg-[#111932] border border-slate-800">
            <p className="text-[11px] text-cyan-300 font-medium truncate">
              {authenticatedUser?.displayName || firebaseUser?.email || 'Authenticated Session'}
            </p>
            <p className="text-[11px] text-slate-400 font-mono truncate">
              {authenticatedUser?.loginId || authenticatedUser?.role || 'Active Portal'}
            </p>
          </div>
        )}
        <p className="px-3 py-1 text-[11px] font-medium text-slate-400">
          {isLoggedIn ? 'Switch Role Portal' : 'Select Role Login Portal'}
        </p>
        <div className="flex flex-col space-y-0.5 mt-1">
          {PORTAL_SELECTOR_OPTIONS.map((opt) => {
            const { icon: Icon, accent } = PORTAL_ICON_MAP[opt.role];
            return (
              <a
                key={opt.role}
                role="menuitem"
                href={opt.href}
                onClick={(e) => {
                  e.preventDefault();
                  handlePortalActivate(opt.role);
                }}
                className="w-full flex items-start gap-3 rounded-lg px-3 py-2 text-left hover:bg-slate-800/75 focus-visible:bg-slate-800/75 focus-visible:outline-none transition-colors cursor-pointer group"
              >
                <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${accent}`} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-100 group-hover:text-cyan-300 transition-colors">
                    {opt.label}
                  </p>
                  <p className="text-[11px] text-slate-400 leading-snug">{opt.subtitle}</p>
                </div>
              </a>
            );
          })}
        </div>
        {isLoggedIn && (
          <div className="mt-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setSignInMenuOpen(false);
                onSignOut();
              }}
              className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-950/40 focus-visible:bg-rose-950/40 focus-visible:outline-none transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <header
        ref={headerRef}
        className="sticky top-0 z-40 border-b border-[#E0A393]/12 bg-[#070B16]/88 backdrop-blur-md"
      >
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 xl:gap-5">
          {/* VivaMind AI Logo (Left) */}
          <a
            href="#hero"
            onClick={(e) => {
              e.preventDefault();
              setSignInMenuOpen(false);
              closeSidePanel(false);
              setMobileMenuOpen(false);
              onSelectSection('#hero', { navKey: 'home', subItemLabel: null });
            }}
            className="flex items-center gap-2 font-display text-base xl:text-lg font-semibold tracking-tight text-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-md px-1 py-0.5"
          >
            <BrainCircuit className="h-5 w-5 text-violet-400 shrink-0" aria-hidden="true" />
            <span>VivaMind AI</span>
          </a>

          {/* Main Navigation Items (1–8 in exact single-row order) */}
          <nav
            aria-label="Primary homepage navigation"
            className="hidden lg:flex items-center lg:gap-1.5 xl:gap-3.5 2xl:gap-5"
          >
            {HOMEPAGE_NAV_LINKS.map((item) => {
              const isSidePanelTrigger = isSidePanelKey(item.key);
              const isPanelOpenForThis =
                isSidePanelTrigger && renderedSidePanel === item.key && isSidePanelOpen;
              const isActive = activeNavKey === item.key || isPanelOpenForThis;

              if (!isSidePanelTrigger) {
                return (
                  <a
                    key={item.key}
                    href={item.href}
                    aria-current={isActive ? 'location' : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      setSignInMenuOpen(false);
                      closeSidePanel(false);
                      onSelectSection(item.href, { navKey: item.key, subItemLabel: null });
                    }}
                    className={`relative px-1.5 py-2 lg:text-[12.5px] xl:text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-md ${
                      isActive
                        ? 'text-cyan-300'
                        : 'text-slate-300 hover:text-cyan-300'
                    }`}
                  >
                    <span>{item.label}</span>
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-x-1.5 -bottom-0.5 h-0.5 rounded-full bg-gradient-to-r from-[#E0A393] to-cyan-400 transition-transform duration-150 ${
                        isActive ? 'scale-x-100' : 'scale-x-0'
                      }`}
                    />
                  </a>
                );
              }

              const menuId = item.key as SidePanelMenuKey;
              return (
                <button
                  key={item.key}
                  ref={(el) => {
                    triggerRefs.current[menuId] = el;
                  }}
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={isPanelOpenForThis}
                  aria-current={activeNavKey === item.key ? 'location' : undefined}
                  onClick={() => openOrToggleSidePanel(menuId)}
                  className={`relative inline-flex items-center gap-1 px-2 py-2 lg:text-[12.5px] xl:text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0A393] rounded-md ${
                    isPanelOpenForThis
                      ? 'text-[#F5CFC4] bg-[#6B1839]/25'
                      : isActive
                        ? 'text-cyan-300'
                        : 'text-slate-300 hover:text-[#F5CFC4]'
                  }`}
                >
                  <span>{item.label}</span>
                  <ChevronDown
                    data-nav-arrow={menuId}
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      isPanelOpenForThis ? 'rotate-180 text-[#F5CFC4]' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-1.5 -bottom-0.5 h-0.5 rounded-full bg-gradient-to-r from-[#E0A393] to-cyan-400 transition-transform duration-150 ${
                      isActive ? 'scale-x-100' : 'scale-x-0'
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          {/* Sign In Role Selector & Get Started CTA (Right Desktop) */}
          <div className="hidden lg:flex items-center lg:gap-2 xl:gap-2.5 shrink-0">
            <div className="relative">
              <button
                ref={(el) => {
                  triggerRefs.current['signin'] = el;
                }}
                type="button"
                aria-haspopup="menu"
                aria-expanded={signInMenuOpen}
                onClick={() => {
                  closeSidePanel(false);
                  setSignInMenuOpen((v) => !v);
                }}
                onKeyDown={handleSignInTriggerKeyDown}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0E1526] lg:px-2.5 xl:px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <LogIn className="h-3.5 w-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                <span>{isLoggedIn ? 'Portals' : 'Sign In'}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
                    signInMenuOpen ? 'rotate-180 text-cyan-300' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
              {signInMenuOpen && renderPortalDropdownPanel()}
            </div>

            {isLoggedIn ? (
              <button
                type="button"
                onClick={() => {
                  setSignInMenuOpen(false);
                  closeSidePanel(false);
                  onOpenDashboard();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 lg:px-3 xl:px-4 py-2 text-xs font-medium text-white hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
              >
                <span>Open Portal</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSignInMenuOpen(false);
                  closeSidePanel(false);
                  onGetStarted();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 lg:px-3 xl:px-4 py-2 text-xs font-medium text-white hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
              >
                <span>Get Started</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Tablet & Mobile Right Controls */}
          <div className="flex lg:hidden items-center gap-2 shrink-0">
            <div className="hidden md:block relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={signInMenuOpen}
                onClick={() => {
                  closeSidePanel(false);
                  setSignInMenuOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0E1526] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                <span>{isLoggedIn ? 'Portals' : 'Sign In'}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
                    signInMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
              {signInMenuOpen && renderPortalDropdownPanel()}
            </div>

            <button
              type="button"
              onClick={() => {
                setSignInMenuOpen(false);
                closeSidePanel(false);
                if (isLoggedIn) {
                  onOpenDashboard();
                } else {
                  onGetStarted();
                }
              }}
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-violet-500 transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>{isLoggedIn ? 'Open Portal' : 'Get Started'}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => {
                setSignInMenuOpen(false);
                closeSidePanel(false);
                setMobileMenuOpen((v) => !v);
              }}
              className="rounded-lg border border-slate-800 p-2 text-slate-200 hover:bg-slate-800/60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Tablet & Mobile Expandable Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-800 bg-[#0A1020] max-h-[calc(100vh-4rem)] overflow-y-auto px-4 py-5 space-y-4">
            <nav aria-label="Mobile navigation sections" className="flex flex-col space-y-1.5">
              {HOMEPAGE_NAV_LINKS.map((item) => {
                const isSidePanelTrigger = isSidePanelKey(item.key);
                const isPanelOpenForThis =
                  isSidePanelTrigger && renderedSidePanel === item.key && isSidePanelOpen;
                const isActive = activeNavKey === item.key || isPanelOpenForThis;

                if (!isSidePanelTrigger) {
                  return (
                    <a
                      key={item.key}
                      href={item.href}
                      onClick={(e) => {
                        e.preventDefault();
                        setMobileMenuOpen(false);
                        onSelectSection(item.href, { navKey: item.key, subItemLabel: null });
                      }}
                      className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? 'border-cyan-500/40 bg-cyan-950/20 text-cyan-300'
                          : 'border-slate-800/80 bg-[#0E1526] text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      <span>{item.label}</span>
                    </a>
                  );
                }

                const menuId = item.key as SidePanelMenuKey;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={isPanelOpenForThis}
                    onClick={() => openOrToggleSidePanel(menuId)}
                    className={`w-full flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                      isPanelOpenForThis
                        ? 'border-[#E0A393]/55 bg-[#6B1839]/30 text-[#F5CFC4]'
                        : isActive
                          ? 'border-cyan-500/40 bg-cyan-950/20 text-cyan-300'
                          : 'border-slate-800/80 bg-[#0E1526] text-slate-200 hover:border-[#E0A393]/35'
                    }`}
                  >
                    <span>{item.label}</span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-200 ${
                        isPanelOpenForThis ? 'rotate-180 text-[#F5CFC4]' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </nav>

            {/* All 4 Role Login Portals on Mobile */}
            <div className="rounded-lg border border-slate-800/80 bg-[#0E1526] overflow-hidden">
              <button
                type="button"
                aria-expanded={expandedMobileGroup === 'signin'}
                onClick={() =>
                  setExpandedMobileGroup((prev) => (prev === 'signin' ? null : 'signin'))
                }
                className="w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium text-slate-100 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <LogIn className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                  <span>{isLoggedIn ? 'Role Portals & Account' : 'Sign In Portals'}</span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-slate-400 transition-transform duration-150 ${
                    expandedMobileGroup === 'signin' ? 'rotate-180 text-cyan-300' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
              <div
                className={`${
                  expandedMobileGroup === 'signin'
                    ? 'flex flex-col space-y-1.5'
                    : 'hidden'
                } border-t border-slate-800/80 bg-[#080D1B] p-2`}
              >
                {PORTAL_SELECTOR_OPTIONS.map((opt) => {
                  const { icon: Icon, accent } = PORTAL_ICON_MAP[opt.role];
                  return (
                    <a
                      key={opt.role}
                      href={opt.href}
                      onClick={(e) => {
                        e.preventDefault();
                        handlePortalActivate(opt.role);
                      }}
                      className="flex items-center gap-2.5 rounded-md border border-slate-800/70 bg-[#0C1324] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/40"
                    >
                      <Icon className={`h-4 w-4 shrink-0 ${accent}`} aria-hidden="true" />
                      <span>{opt.label}</span>
                    </a>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {isLoggedIn ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onSignOut();
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#0E1526] px-4 py-2.5 text-xs font-medium text-slate-200 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenDashboard();
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-medium text-white cursor-pointer"
                  >
                    <span>Open Portal</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onGetStarted();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-violet-600 hover:bg-violet-500 px-4 py-3 text-sm font-medium text-white cursor-pointer"
                >
                  <span>Get Started</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Unified Slide-Out Interactive Side Panel for Resources, Platform & AI Agents */}
      <NavbarSidePanel
        renderedPanel={renderedSidePanel}
        isOpen={isSidePanelOpen}
        items={activeSidePanelItems}
        activeSubItemLabel={activeSubItemLabel}
        onSelectItem={handleSubItemActivate}
        onClose={() => closeSidePanel(true)}
      />
    </>
  );
}
