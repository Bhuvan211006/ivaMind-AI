import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  ClipboardCheck,
  Compass,
  Cpu,
  FileBarChart2,
  FlaskConical,
  Gauge,
  GitBranch,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Lightbulb,
  MessageSquare,
  Mic,
  Milestone,
  Network,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { HomepageNavSubItem, NavSubItemIconKey } from './homepageData';

export type SidePanelMenuKey = 'resources' | 'platform' | 'agents';

const SUB_ITEM_ICON_MAP: Record<NavSubItemIconKey, typeof Layers> = {
  flask: FlaskConical,
  'git-branch': GitBranch,
  sparkles: Sparkles,
  sliders: SlidersHorizontal,
  milestone: Milestone,
  'book-open': BookOpen,
  'help-circle': HelpCircle,
  'shield-check': ShieldCheck,
  scale: Scale,
  compass: Compass,
  layers: Layers,
  'layout-dashboard': LayoutDashboard,
  mic: Mic,
  network: Network,
  'file-chart': FileBarChart2,
  'message-square': MessageSquare,
  cpu: Cpu,
  'alert-triangle': AlertTriangle,
  gauge: Gauge,
  'clipboard-check': ClipboardCheck,
  lightbulb: Lightbulb,
};

export const SIDE_PANEL_METADATA: Record<
  SidePanelMenuKey,
  { title: string; subtitle: string }
> = {
  resources: {
    title: 'Resources',
    subtitle: 'Research documentation, methodology, security & user guides',
  },
  platform: {
    title: 'Platform',
    subtitle: 'Connected assessment workspace modules & live evaluation tools',
  },
  agents: {
    title: 'AI Agents',
    subtitle: 'Six specialized LangGraph agents coordinating every oral exam turn',
  },
};

interface NavbarSidePanelProps {
  renderedPanel: SidePanelMenuKey | null;
  isOpen: boolean;
  items: HomepageNavSubItem[];
  activeSubItemLabel?: string | null;
  onSelectItem: (panelKey: SidePanelMenuKey, item: HomepageNavSubItem) => void;
  onClose: () => void;
}

export function NavbarSidePanel({
  renderedPanel,
  isOpen,
  items,
  activeSubItemLabel,
  onSelectItem,
  onClose,
}: NavbarSidePanelProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      closeBtnRef.current?.focus({ preventScroll: true });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [isOpen, renderedPanel]);

  if (!renderedPanel) return null;

  const meta = SIDE_PANEL_METADATA[renderedPanel];

  return (
    <div
      className={`fixed inset-0 z-[60] ${isOpen ? 'pointer-events-auto' : 'pointer-events-none'}`}
      aria-hidden={!isOpen}
    >
      {/* Dimmed backdrop overlay: clicking anywhere outside closes the side panel */}
      <div
        data-testid="side-menu-backdrop"
        onPointerDown={(e) => {
          e.stopPropagation();
        }}
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        style={{ opacity: isOpen ? 1 : 0 }}
        className="fixed inset-0 z-0 bg-[#04060E]/78 transition-opacity duration-250 ease-out"
      />

      {/* Consistent Interactive Slide-Out Side Panel */}
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${meta.title} navigation menu`}
        data-side-panel={renderedPanel}
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          transform: isOpen ? 'translate3d(0, 0, 0)' : 'translate3d(100%, 0, 0)',
        }}
        className="fixed top-0 right-0 z-10 h-full w-[350px] sm:w-[400px] max-w-[92vw] border-l border-[#E0A393]/20 bg-gradient-to-b from-[#0E0B18]/98 via-[#080B18]/98 to-[#130A16]/98 shadow-[-20px_0_60px_rgba(2,6,23,0.9)] flex flex-col transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform"
      >
        {/* Subtle Burgundy & Rose Gold top ambient highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 h-44 w-64 rounded-full bg-[radial-gradient(circle,rgba(156,28,72,0.28),rgba(224,163,147,0.08)_50%,transparent_75%)] blur-2xl"
        />

        {/* Panel Header */}
        <div className="relative flex items-start justify-between gap-4 border-b border-slate-800/85 px-5 py-5 sm:px-6">
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-mono text-[#E2A696]">
              VivaMind AI · {items.length} Destinations
            </p>
            <h2 className="font-display text-xl font-semibold tracking-tight text-slate-50">
              {meta.title}
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">{meta.subtitle}</p>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            aria-label={`Close ${meta.title} menu`}
            onClick={onClose}
            className="rounded-lg border border-slate-700/80 bg-[#121324] p-2 text-slate-300 hover:border-[#E0A393]/50 hover:text-[#F5CFC4] transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0A393]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Vertical Options List (Identical Spacing, Typography & Icon Size Across All Three Panels) */}
        <nav
          aria-label={`${meta.title} destinations`}
          className="relative flex-1 overflow-y-auto px-4 py-4 sm:px-5 space-y-2"
        >
          {items.map((sub) => {
            const SubIcon = SUB_ITEM_ICON_MAP[sub.icon];
            const isSelected = activeSubItemLabel === sub.label;
            return (
              <a
                key={sub.label}
                href={sub.href}
                aria-current={isSelected ? 'true' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  onSelectItem(renderedPanel, sub);
                }}
                className={`w-full flex items-start gap-3.5 rounded-xl border px-3.5 py-3 text-left transition-all duration-150 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0A393] ${
                  isSelected
                    ? 'border-[#E0A393]/55 bg-gradient-to-r from-[#6B1839]/40 via-[#4B132C]/25 to-[#E0A393]/10 shadow-[0_6px_20px_rgba(136,24,64,0.22)]'
                    : 'border-slate-800/75 bg-[#0D1222]/85 hover:border-[#E0A393]/35 hover:bg-[#161224]/95'
                }`}
              >
                <span
                  className={`h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                    isSelected
                      ? 'border-[#E0A393]/50 bg-[#6B1839]/45 text-[#F6D2C6]'
                      : 'border-slate-700/70 bg-[#12182C] text-violet-300 group-hover:border-[#E0A393]/40 group-hover:text-[#F0BEB0]'
                  }`}
                >
                  <SubIcon className="h-4 w-4" aria-hidden="true" />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`text-sm font-medium leading-snug transition-colors ${
                        isSelected
                          ? 'text-[#F8DAD0]'
                          : 'text-slate-100 group-hover:text-[#F4C8BA]'
                      }`}
                    >
                      {sub.label}
                    </p>
                    <ArrowUpRight
                      className={`h-3.5 w-3.5 shrink-0 transition-all ${
                        isSelected
                          ? 'text-[#E0A393] opacity-100'
                          : 'text-slate-500 opacity-0 group-hover:opacity-100 group-hover:text-[#E0A393]'
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed mt-0.5">
                    {sub.description}
                  </p>
                </div>
              </a>
            );
          })}
        </nav>

        {/* Subtle Panel Footer */}
        <div className="relative border-t border-slate-800/80 px-5 py-3.5 flex items-center justify-between gap-3 text-[11px] text-slate-400">
          <span>Click any item to navigate</span>
          <span className="font-mono text-[#E2A696]">Esc to close</span>
        </div>
      </aside>
    </div>
  );
}
