import {
  ArrowRight,
  BrainCircuit,
  ChevronDown,
  FileBarChart2,
  FlaskConical,
  LayoutDashboard,
  Lock,
  MessageSquareCode,
  Network,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from '../lib/firebase';
import type { AppUser, BootstrapPayload, PortalRoleKey } from '../types/app';
import {
  FAQ_ITEMS,
  getTotalProposedRubricWeight,
  PROPOSED_RUBRIC_WEIGHTS,
  resolveActiveNavSection,
  ROADMAP_PHASES,
  SIX_AGENT_PROFILES,
  TECH_STACK_ITEMS,
  USE_CASE_GROUPS,
  WORKFLOW_STEPS,
  type PrimaryNavKey,
} from './homepageData';
import { AnimatedHomepageBackdrop } from './AnimatedHomepageBackdrop';
import { HomepageNavbar } from './HomepageNavbar';
import { NeuralHeroCanvas } from './NeuralHeroCanvas';
import { ScrollReveal } from './ScrollReveal';
import { SideSectionNav } from './SideSectionNav';
import { Tilt3DCard } from './Tilt3DCard';

export type WorkspaceTargetView =
  | 'dashboard'
  | 'viva'
  | 'knowledge'
  | 'reports'
  | 'faculty';

interface PublicHomepageProps {
  data: BootstrapPayload | null;
  firebaseUser: User | null;
  authenticatedUser?: AppUser | null;
  onEnterWorkspace: (view: WorkspaceTargetView) => void;
  onNavigatePortal: (role: PortalRoleKey) => void;
  onGetStarted: () => void;
  onSignIn?: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

type PlatformPreviewTab = WorkspaceTargetView;

function resolveSideDotId(sectionId: string): string {
  switch (sectionId) {
    case 'hero':
      return 'hero';
    case 'about':
      return 'about';
    case 'technology':
      return 'technology';
    case 'how-it-works':
      return 'how-it-works';
    case 'key-features':
    case 'platform':
    case 'agents':
    case 'adaptive-intelligence':
    case 'knowledge-intelligence':
    case 'explainable-evaluation':
      return 'key-features';
    case 'why-choose':
    case 'vision':
    case 'use-cases':
    case 'security':
    case 'responsible-ai':
    case 'research':
    case 'methodology':
    case 'assessment-framework':
    case 'roadmap':
    case 'faq':
      return 'why-choose';
    case 'final-cta':
      return 'final-cta';
    case 'contact':
      return 'contact';
    default:
      if (sectionId.startsWith('agent-')) return 'key-features';
      return 'hero';
  }
}

export function PublicHomepage({
  data,
  firebaseUser,
  authenticatedUser,
  onEnterWorkspace,
  onNavigatePortal,
  onGetStarted,
  onSignOut,
}: PublicHomepageProps) {
  const isLoggedIn = Boolean(authenticatedUser || firebaseUser);
  const [activeNavKey, setActiveNavKey] = useState<PrimaryNavKey>('home');
  const [activeDotSectionId, setActiveDotSectionId] = useState<string>('hero');
  const [activeSubItemLabel, setActiveSubItemLabel] = useState<string | null>(null);
  const [highlightedAgentId, setHighlightedAgentId] = useState<string | null>(null);
  const [activePlatformTab, setActivePlatformTab] =
    useState<PlatformPreviewTab>('dashboard');
  const [openFaqId, setOpenFaqId] = useState<string>(FAQ_ITEMS[0].id);
  const scrollLockUntilRef = useRef<number>(0);

  const sessionCount = data?.sessions.length ?? 0;
  const topicNames =
    data?.topics.map((t) => t.name) ?? [
      'Python Functions',
      'Recursion',
      'Object-Oriented Programming',
      'Exception Handling',
      'Data Structures',
    ];
  const graphNodeCount = data?.knowledgeGraph.nodes.length ?? 0;
  const graphEdgeCount = data?.knowledgeGraph.edges.length ?? 0;
  const misconceptionCount = data?.misconceptions.length ?? 0;
  const experimentCount = data?.experiments.length ?? 0;
  const latestEvaluated = data?.sessions.find((s) => s.evaluation);

  const platformModules: Array<{
    id: PlatformPreviewTab;
    label: string;
    icon: typeof LayoutDashboard;
    headline: string;
    description: string;
    highlights: Array<{ label: string; value: string }>;
  }> = [
    {
      id: 'dashboard',
      label: 'Student Dashboard',
      icon: LayoutDashboard,
      headline: 'Longitudinal Viva & Mastery Telemetry',
      description:
        'Aggregates completed oral examinations, subject readiness trajectories, and AI-prioritized study tasks directly from Cloud SQL.',
      highlights: [
        { label: 'Recorded Sessions', value: data ? String(sessionCount) : 'Live DB' },
        {
          label: 'Active Subject',
          value: data?.subjects[0]?.name ?? 'Python Programming',
        },
        { label: 'Curriculum Topics', value: String(topicNames.length) },
      ],
    },
    {
      id: 'viva',
      label: 'AI Viva Room',
      icon: MessageSquareCode,
      headline: 'Adaptive Oral Examination & Web Speech Input',
      description:
        'Conducts real-time oral questioning with SSE streaming progress across LangGraph nodes, selectable study protocols, and live microphone transcription.',
      highlights: [
        { label: 'Available Modes', value: 'Adaptive / Fixed' },
        { label: 'Voice Input', value: 'Web Speech API' },
        { label: 'Agent Streaming', value: 'Server-Sent Events' },
      ],
    },
    {
      id: 'knowledge',
      label: 'Knowledge Intelligence',
      icon: Network,
      headline: 'Concept Graph, Mastery & Gap Tracking',
      description:
        'Maps prerequisite dependencies, stability scores, and recurring conceptual gaps in an interactive React Flow topology.',
      highlights: [
        { label: 'Mapped Nodes', value: data ? String(graphNodeCount) : 'Dynamic' },
        { label: 'Concept Links', value: data ? String(graphEdgeCount) : 'Dynamic' },
        {
          label: 'Tracked Misconceptions',
          value: data ? String(misconceptionCount) : 'Live Logs',
        },
      ],
    },
    {
      id: 'reports',
      label: 'Evaluation & Reports',
      icon: FileBarChart2,
      headline: 'Evidence-Backed Rubrics & PDF Reports',
      description:
        'Presents criterion-level scores anchored to verbatim transcript quotes, uncertainty indicators, and downloadable PDF evaluation transcripts.',
      highlights: [
        {
          label: 'Latest Rubric Score',
          value: latestEvaluated?.evaluation
            ? `${latestEvaluated.evaluation.totalScore}/100`
            : '0 Recorded',
        },
        { label: 'Evidence Grounding', value: 'Verbatim Quotes' },
        { label: 'Export Format', value: 'Structured PDF' },
      ],
    },
    {
      id: 'faculty',
      label: 'Faculty Research Portal',
      icon: FlaskConical,
      headline: 'Question Bank, Overrides & LangGraph Inspector',
      description:
        'Equips faculty and researchers to curate prompt banks, tune rubrics, override flagged scores, export anonymized cohorts, and replay LangGraph traces.',
      highlights: [
        { label: 'Question Bank', value: data ? `${data.questions.length} Prompts` : 'Curated' },
        { label: 'Protocol Studies', value: data ? String(experimentCount) : 'Tracked' },
        { label: 'Workflow View', value: '6-Agent JSON Replay' },
      ],
    },
  ];

  const activeModule =
    platformModules.find((m) => m.id === activePlatformTab) ?? platformModules[0];

  const scrollToSection = useCallback((href: string) => {
    const id = href.replace(/^#/, '');
    if (id === 'hero') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleSelectSection = useCallback(
    (
      href: string,
      options?: {
        platformTab?: WorkspaceTargetView;
        agentId?: string;
        navKey?: PrimaryNavKey;
        subItemLabel?: string | null;
      },
    ) => {
      if (options?.platformTab) {
        setActivePlatformTab(options.platformTab);
      }
      if (options?.agentId) {
        setHighlightedAgentId(options.agentId);
      } else {
        setHighlightedAgentId(null);
      }
      if (options && 'subItemLabel' in options) {
        setActiveSubItemLabel(options.subItemLabel ?? null);
      } else {
        setActiveSubItemLabel(null);
      }
      const id = href.replace(/^#/, '');
      scrollLockUntilRef.current = performance.now() + 750;
      setActiveNavKey(options?.navKey ?? resolveActiveNavSection(id));
      setActiveDotSectionId(resolveSideDotId(id));
      requestAnimationFrame(() => {
        scrollToSection(href);
      });
    },
    [scrollToSection],
  );

  const handleSelectSideDot = useCallback(
    (sectionId: string, navKey: PrimaryNavKey) => {
      handleSelectSection(`#${sectionId}`, {
        navKey,
        subItemLabel: null,
      });
    },
    [handleSelectSection],
  );

  useEffect(() => {
    if (!highlightedAgentId) return;
    const timer = window.setTimeout(() => setHighlightedAgentId(null), 3500);
    return () => window.clearTimeout(timer);
  }, [highlightedAgentId]);

  useEffect(() => {
    const trackedIds = [
      'hero',
      'about',
      'technology',
      'how-it-works',
      'key-features',
      'platform',
      'agents',
      'adaptive-intelligence',
      'knowledge-intelligence',
      'explainable-evaluation',
      'why-choose',
      'vision',
      'use-cases',
      'security',
      'research',
      'methodology',
      'assessment-framework',
      'roadmap',
      'faq',
      'final-cta',
      'contact',
    ];

    const dotTrackIds = [
      'hero',
      'about',
      'technology',
      'how-it-works',
      'key-features',
      'why-choose',
      'final-cta',
      'contact',
    ];

    const updateActiveOnScroll = () => {
      if (performance.now() < scrollLockUntilRef.current) return;

      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight;
      const winHeight = window.innerHeight;

      if (scrollTop < 90) {
        setActiveNavKey('home');
        setActiveDotSectionId('hero');
        return;
      }

      if (scrollTop + winHeight >= docHeight - 40) {
        setActiveNavKey('contact');
        setActiveDotSectionId('contact');
        return;
      }

      let currentSectionId = 'hero';
      for (const id of trackedIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= 170) {
          currentSectionId = id;
        }
      }

      let currentDotId = 'hero';
      for (const id of dotTrackIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= winHeight * 0.45) {
          currentDotId = id;
        }
      }

      setActiveNavKey(resolveActiveNavSection(currentSectionId));
      setActiveDotSectionId(currentDotId);
    };

    window.addEventListener('scroll', updateActiveOnScroll, { passive: true });
    updateActiveOnScroll();
    return () => window.removeEventListener('scroll', updateActiveOnScroll);
  }, []);

  return (
    <div className="min-h-screen bg-[#070914] text-slate-100 relative overflow-x-clip">
      {/* Full-homepage animated Burgundy, Rose Gold & dark backdrop with particles, 3D shapes & parallax */}
      <AnimatedHomepageBackdrop />

      {/* 01. NAVIGATION BAR */}
      <HomepageNavbar
        activeNavKey={activeNavKey}
        activeSubItemLabel={activeSubItemLabel}
        isLoggedIn={isLoggedIn}
        authenticatedUser={authenticatedUser}
        firebaseUser={firebaseUser}
        onSelectSection={handleSelectSection}
        onNavigatePortal={onNavigatePortal}
        onGetStarted={onGetStarted}
        onOpenDashboard={() => onEnterWorkspace('dashboard')}
        onSignOut={onSignOut}
      />

      {/* Right Fixed Side Section Navigation Dots */}
      <SideSectionNav
        activeSectionId={activeDotSectionId}
        onSelectSection={handleSelectSideDot}
      />

      <main className="relative z-10">
        {/* 02. HERO SECTION */}
        <section
          id="hero"
          className="scroll-mt-20 max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-16 lg:pb-20"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between space-y-8 animate-[fadeIn_500ms_ease-out]">
              <div className="space-y-6">
                <p className="text-xs font-medium text-cyan-400">
                  Independent AI Innovation &amp; Research Project · Multi-Agent Oral Assessment
                </p>

                <h1
                  className="font-display font-semibold tracking-tight text-slate-50 leading-[1.08]"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.65rem)' }}
                >
                  Beyond Correct Answers. Understand the Thinking.
                </h1>

                <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                  An intelligent multi-agent AI assessment ecosystem transforming traditional oral
                  examinations into adaptive, reasoning-driven learning experiences.
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <button
                    type="button"
                    onClick={() => onEnterWorkspace('viva')}
                    className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-5 py-3 text-sm font-medium text-white shadow-[0_8px_24px_rgba(124,58,237,0.32)] hover:bg-violet-500 hover:-translate-y-0.5 hover:shadow-[0_14px_32px_rgba(124,58,237,0.45)] active:translate-y-0 transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Start Your Viva</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectSection('#platform', { navKey: 'platform' })}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0E1526]/90 px-5 py-3 text-sm font-medium text-slate-100 hover:border-cyan-400 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(34,211,238,0.12)] active:translate-y-0 transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Explore the Platform</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-6 border-t border-slate-800/80 text-xs">
                <div>
                  <p className="font-mono tabular-nums text-sm font-semibold text-slate-100">
                    6 Coordinated Agents
                  </p>
                  <p className="text-slate-400 mt-1">LangGraph stateful execution</p>
                </div>
                <div>
                  <p className="font-mono tabular-nums text-sm font-semibold text-slate-100">
                    Verbatim Evidence
                  </p>
                  <p className="text-slate-400 mt-1">Auditable rubric scoring</p>
                </div>
                <div>
                  <p className="font-mono tabular-nums text-sm font-semibold text-slate-100">
                    Python Topics Live
                  </p>
                  <p className="text-slate-400 mt-1">5 core technical domains</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 animate-[fadeIn_650ms_ease-out]">
              <NeuralHeroCanvas />
            </div>
          </div>
        </section>

        {/* 03. ABOUT VIVAMIND AI */}
        <section
          id="about"
          className="scroll-mt-20 border-t border-[#E0A393]/12 bg-gradient-to-b from-[#090B17]/60 via-[#110A16]/48 to-[#080B16]/60 py-16 lg:py-20"
        >
          <ScrollReveal>
            <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
              <div className="lg:col-span-5 space-y-3">
                <p className="text-xs font-medium text-cyan-400">01 · About VivaMind AI</p>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50">
                  What VivaMind AI Is
                </h2>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Evaluating how learners think—never simply whether they recall a textbook term.
                </p>
              </div>

              <div className="lg:col-span-7 space-y-4 text-base text-slate-300 leading-relaxed">
                <p>
                  VivaMind AI is an independent AI innovation and research project focused on
                  multi-agent AI, adaptive oral assessment, reasoning analysis, misconception
                  detection, explainable evaluation, knowledge intelligence, research
                  experimentation, and responsible AI.
                </p>
                <p>
                  Built as a reproducible oral assessment testbed, six specialized agents coordinate
                  in real time to examine causal reasoning chains, surface conceptual gaps, and pair
                  every rubric mark with verbatim transcript evidence and human review controls.
                </p>
              </div>
            </div>
          </ScrollReveal>
        </section>

        {/* 04. TECHNOLOGY */}
        <section
          id="technology"
          className="scroll-mt-20 border-t border-[#E0A393]/12 bg-[#070A15]/40 py-16 lg:py-20"
        >
          <ScrollReveal>
            <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
              <div className="max-w-3xl space-y-3">
                <p className="text-xs font-medium text-cyan-400">02 · Technology</p>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50">
                  Full-Stack Modular Infrastructure
                </h2>
                <p className="text-slate-300 leading-relaxed">
                  Clean server-side AI boundaries, typed Cloud SQL persistence, and low-latency
                  event streaming.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
                {TECH_STACK_ITEMS.map((item) => (
                  <Tilt3DCard
                    key={item.layer}
                    className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-5 flex flex-col gap-3"
                  >
                    <div className="space-y-1.5">
                      <p className="text-xs font-mono text-cyan-400">{item.layer}</p>
                      <h3 className="text-base font-semibold text-slate-100">{item.stack}</h3>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{item.role}</p>
                  </Tilt3DCard>
                ))}
              </div>
            </div>
          </ScrollReveal>
        </section>

        {/* 05. HOW IT WORKS */}
        <section
          id="how-it-works"
          className="scroll-mt-20 border-t border-[#E0A393]/12 bg-gradient-to-b from-[#090B17]/60 via-[#110A16]/48 to-[#080B16]/60 py-16 lg:py-20"
        >
          <ScrollReveal>
            <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
              <div className="max-w-3xl space-y-3">
                <p className="text-xs font-medium text-cyan-400">03 · How It Works</p>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50">
                  End-to-End Multi-Agent Examination Loop
                </h2>
                <p className="text-slate-300 leading-relaxed">
                  Every response flows through an auditable eight-stage cycle from oral question to
                  personalized remediation.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
                {WORKFLOW_STEPS.map((item) => (
                  <Tilt3DCard
                    key={item.step}
                    className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-5 flex flex-col gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono tabular-nums font-semibold text-cyan-400">
                          Step {item.step}
                        </span>
                        <span className="text-slate-400 truncate">{item.actor}</span>
                      </div>
                      <h3 className="text-base font-semibold text-slate-100">{item.title}</h3>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{item.detail}</p>
                  </Tilt3DCard>
                ))}
              </div>
            </div>
          </ScrollReveal>
        </section>

        {/* 06. KEY FEATURES */}
        <section
          id="key-features"
          className="scroll-mt-20 border-t border-[#E0A393]/12 bg-[#070A15]/40 py-16 lg:py-20"
        >
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
            <ScrollReveal>
              <div className="max-w-3xl space-y-3">
                <p className="text-xs font-medium text-cyan-400">04 · Key Features</p>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50">
                  Connected Modules, Six AI Agents &amp; Deep Diagnostics
                </h2>
                <p className="text-slate-300 leading-relaxed">
                  Explore live operational portals, modular LangGraph roles, adaptive probing,
                  concept graphs, and evidence-grounded rubric scoring.
                </p>
              </div>
            </ScrollReveal>

            {/* Platform Overview Interactive Explorer */}
            <ScrollReveal>
              <div id="platform" className="scroll-mt-24 space-y-8">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-2">
                    <h3 className="text-xl sm:text-2xl font-semibold text-slate-50">
                      Five Connected Platform Modules
                    </h3>
                    <p className="text-sm text-slate-400">
                      Inspect live workspace telemetry and launch directly into any module.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onEnterWorkspace(activeModule.id)}
                    className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-medium text-white shadow-[0_6px_18px_rgba(124,58,237,0.3)] hover:bg-violet-500 hover:-translate-y-0.5 transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
                  >
                    <span>Open {activeModule.label}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  <div
                    role="tablist"
                    aria-label="VivaMind AI platform modules"
                    className="lg:col-span-4 flex flex-col gap-2.5"
                  >
                    {platformModules.map((mod) => {
                      const Icon = mod.icon;
                      const selected = mod.id === activeModule.id;
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          role="tab"
                          aria-selected={selected}
                          onClick={() => setActivePlatformTab(mod.id)}
                          className={`flex-1 w-full text-left rounded-xl border px-4 py-3.5 transition-all duration-200 flex items-center gap-3 cursor-pointer ${
                            selected
                              ? 'border-violet-500 bg-violet-950/35 text-slate-50 shadow-[0_8px_24px_rgba(124,58,237,0.2)]'
                              : 'border-slate-800/80 bg-[#0C1324]/85 text-slate-300 hover:border-slate-700 hover:translate-x-1'
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              selected ? 'text-cyan-400' : 'text-slate-400'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="text-sm font-medium">{mod.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="lg:col-span-8 h-full rounded-xl border border-slate-800/90 bg-gradient-to-br from-[#0D1529]/95 via-[#0C1324]/95 to-[#121633]/90 p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-[0_20px_50px_rgba(2,6,23,0.65)] relative overflow-hidden">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-24 -right-24 h-56 w-56 rounded-full bg-cyan-500/8 blur-3xl"
                    />
                    <div className="relative space-y-3">
                      <p className="text-xs font-medium text-cyan-400">
                        Active Workspace Module · {activeModule.label}
                      </p>
                      <h4 className="text-xl sm:text-2xl font-semibold text-slate-50">
                        {activeModule.headline}
                      </h4>
                      <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                        {activeModule.description}
                      </p>
                    </div>

                    <div className="relative grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-slate-800/80 pt-5">
                      {activeModule.highlights.map((item) => (
                        <div key={item.label}>
                          <p className="text-xs text-slate-400">{item.label}</p>
                          <p className="text-sm font-mono tabular-nums font-medium text-slate-100 mt-1">
                            {item.value}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="relative border-t border-slate-800/80 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
                      <span>
                        Demonstration Scope: {topicNames.slice(0, 5).join(' · ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => onEnterWorkspace(activeModule.id)}
                        className="text-cyan-400 hover:text-cyan-300 font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <span>Launch module</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </ScrollReveal>

            {/* Six Specialized AI Agents */}
            <ScrollReveal>
              <div id="agents" className="scroll-mt-24 border-t border-slate-800/60 pt-14 space-y-8">
                <div className="max-w-3xl space-y-2">
                  <h3 className="text-xl sm:text-2xl font-semibold text-slate-50">
                    Six Specialized AI Agents
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Distinct responsibilities coordinated via schema-validated JSON payloads inside
                    LangGraph rather than one monolithic prompt.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
                  {SIX_AGENT_PROFILES.map((agent) => {
                    const agentId = `agent-${agent.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
                    const isHighlighted = highlightedAgentId === agentId;
                    return (
                      <Tilt3DCard
                        key={agent.name}
                        id={agentId}
                        className={`scroll-mt-24 h-full rounded-xl border bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col justify-between gap-5 ${
                          isHighlighted
                            ? 'border-cyan-400 ring-2 ring-cyan-400/30 shadow-lg shadow-cyan-950/40'
                            : 'border-slate-800/80'
                        }`}
                      >
                        <div className="space-y-2.5">
                          <p className="text-xs font-mono tabular-nums text-cyan-400">
                            Agent {agent.order}
                          </p>
                          <h4 className="text-lg font-semibold text-slate-50">{agent.name}</h4>
                          <p className="text-sm text-slate-300 leading-relaxed">
                            {agent.responsibility}
                          </p>
                        </div>
                        <div className="border-t border-slate-800/70 pt-3">
                          <p className="text-xs font-medium text-violet-300">Pipeline Handoff</p>
                          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                            {agent.collaboration}
                          </p>
                        </div>
                      </Tilt3DCard>
                    );
                  })}
                </div>
              </div>
            </ScrollReveal>

            {/* Adaptive Intelligence */}
            <ScrollReveal>
              <div
                id="adaptive-intelligence"
                className="scroll-mt-24 border-t border-slate-800/60 pt-14 space-y-8"
              >
                <div className="max-w-3xl space-y-2">
                  <h3 className="text-xl sm:text-2xl font-semibold text-slate-50">
                    Adaptive Intelligence &amp; State Continuity
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Dynamic questioning guided by live reasoning signals, pgvector retrieval, and
                    checkpointed state history.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-5 flex flex-col gap-2.5">
                    <h4 className="text-base font-semibold text-slate-100">Contextual Follow-Ups</h4>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Follow-up inquiries target the exact mechanisms and partial claims a learner
                      just stated.
                    </p>
                  </Tilt3DCard>
                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-5 flex flex-col gap-2.5">
                    <h4 className="text-base font-semibold text-slate-100">
                      Difficulty Calibration
                    </h4>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Escalates toward edge cases on deep mastery or scaffolds fundamentals when gaps
                      appear.
                    </p>
                  </Tilt3DCard>
                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-5 flex flex-col gap-2.5">
                    <h4 className="text-base font-semibold text-slate-100">
                      Anti-Repetition Filtering
                    </h4>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Vector similarity checks covered topics so the examiner never recycles stale
                      prompts.
                    </p>
                  </Tilt3DCard>
                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-5 flex flex-col gap-2.5">
                    <h4 className="text-base font-semibold text-slate-100">
                      Deterministic State Logs
                    </h4>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Checkpoints every intermediate agent transition in Cloud SQL for faculty trace
                      replay.
                    </p>
                  </Tilt3DCard>
                </div>
              </div>
            </ScrollReveal>

            {/* Knowledge Intelligence */}
            <ScrollReveal>
              <div
                id="knowledge-intelligence"
                className="scroll-mt-24 border-t border-slate-800/60 pt-14 space-y-8"
              >
                <div className="max-w-3xl space-y-2">
                  <h3 className="text-xl sm:text-2xl font-semibold text-slate-50">
                    Knowledge Intelligence &amp; Concept Graph
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Exam findings accumulate into an interactive graph linking prerequisites,
                    mastery, and conceptual gaps.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <h4 className="text-base font-semibold text-slate-100">
                        Prerequisite Topology Graph
                      </h4>
                      <p className="text-sm text-slate-400 leading-relaxed">
                        Connects foundational Python execution rules to recursion, OOP, and data
                        structures.
                      </p>
                    </div>
                    <p className="text-xs font-mono text-cyan-400 border-t border-slate-800/70 pt-3">
                      React Flow Topology
                    </p>
                  </Tilt3DCard>

                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <h4 className="text-base font-semibold text-slate-100">
                        Mastery &amp; Stability Scoring
                      </h4>
                      <p className="text-sm text-slate-400 leading-relaxed">
                        Distinguishes brief surface recall from durable understanding verified across
                        transfer probes.
                      </p>
                    </div>
                    <p className="text-xs font-mono text-violet-300 border-t border-slate-800/70 pt-3">
                      Mastery + Stability
                    </p>
                  </Tilt3DCard>

                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <h4 className="text-base font-semibold text-slate-100">
                        Persistent Misconception Ledger
                      </h4>
                      <p className="text-sm text-slate-400 leading-relaxed">
                        Indexes unresolved mental-model bugs by severity with verbatim quotes and
                        repair status.
                      </p>
                    </div>
                    <p className="text-xs font-mono text-amber-300 border-t border-slate-800/70 pt-3">
                      Evidence-Indexed
                    </p>
                  </Tilt3DCard>
                </div>
              </div>
            </ScrollReveal>

            {/* Explainable Evaluation */}
            <ScrollReveal>
              <div
                id="explainable-evaluation"
                className="scroll-mt-24 border-t border-slate-800/60 pt-14 space-y-8"
              >
                <div className="max-w-3xl space-y-2">
                  <h3 className="text-xl sm:text-2xl font-semibold text-slate-50">
                    Explainable &amp; Auditable Evaluation
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Every rubric mark binds to transcript evidence with explicit uncertainty review
                    escalation.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-5 flex flex-col gap-2.5">
                    <h4 className="text-base font-semibold text-slate-100">Criterion-Wise Marks</h4>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Breaks performance into explicit sub-scores across conceptual, logical, and
                      technical criteria.
                    </p>
                  </Tilt3DCard>
                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-5 flex flex-col gap-2.5">
                    <h4 className="text-base font-semibold text-slate-100">
                      Verbatim Quote Grounding
                    </h4>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Attaches exact student transcript snippets explaining why marks were earned or
                      deducted.
                    </p>
                  </Tilt3DCard>
                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-5 flex flex-col gap-2.5">
                    <h4 className="text-base font-semibold text-slate-100">Uncertainty Flags</h4>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Flags ambiguous or borderline explanations automatically rather than guessing with
                      false precision.
                    </p>
                  </Tilt3DCard>
                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-5 flex flex-col gap-2.5">
                    <h4 className="text-base font-semibold text-slate-100">Faculty Score Override</h4>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Instructors inspect traces and record audited final marks with moderation
                      rationale.
                    </p>
                  </Tilt3DCard>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* 07. WHY CHOOSE VIVAMIND AI */}
        <section
          id="why-choose"
          className="scroll-mt-20 border-t border-[#E0A393]/12 bg-gradient-to-b from-[#090B17]/60 via-[#110A16]/48 to-[#080B16]/60 py-16 lg:py-20"
        >
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
            <ScrollReveal>
              <div className="max-w-3xl space-y-3">
                <p className="text-xs font-medium text-cyan-400">05 · Why Choose VivaMind AI</p>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50">
                  Pedagogical Rigor, Equity &amp; Research Integrity
                </h2>
                <p className="text-slate-300 leading-relaxed">
                  Engineered for transparent academic evaluation, role-based security, and
                  reproducible educational research.
                </p>
              </div>
            </ScrollReveal>

            {/* Vision & Core Differentiators */}
            <ScrollReveal>
              <div id="vision" className="scroll-mt-24 space-y-8">
                <h3 className="text-xl sm:text-2xl font-semibold text-slate-50">
                  Core Principles
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col gap-3">
                    <h4 className="text-lg font-semibold text-slate-100">Conceptual Transparency</h4>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Every observation traces to verbatim student wording, eliminating opaque
                      black-box grading.
                    </p>
                  </Tilt3DCard>
                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col gap-3">
                    <h4 className="text-lg font-semibold text-slate-100">Adaptive Pedagogy</h4>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Probes edge cases when understanding is solid and provides structured
                      scaffolding when gaps surface.
                    </p>
                  </Tilt3DCard>
                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col gap-3">
                    <h4 className="text-lg font-semibold text-slate-100">Equitable Oral Inquiry</h4>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Judges causal logic strictly, disregarding accent, spoken hesitation, or writing
                      polish.
                    </p>
                  </Tilt3DCard>
                </div>
              </div>
            </ScrollReveal>

            {/* Use Cases Across Academic Roles */}
            <ScrollReveal>
              <div id="use-cases" className="scroll-mt-24 border-t border-slate-800/60 pt-14 space-y-8">
                <div className="max-w-3xl space-y-2">
                  <h3 className="text-xl sm:text-2xl font-semibold text-slate-50">
                    Built for Every Stakeholder
                  </h3>
                  <p className="text-sm text-slate-400">
                    Dedicated capabilities across students, faculty instructors, departments, and
                    researchers.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
                  {USE_CASE_GROUPS.map((group) => (
                    <Tilt3DCard
                      key={group.audience}
                      className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <h4 className="text-lg font-semibold text-slate-100">{group.audience}</h4>
                        <p className="text-sm text-slate-400 leading-relaxed">{group.summary}</p>
                      </div>
                      <ul className="space-y-2 border-t border-slate-800/70 pt-3 text-xs text-slate-300">
                        {group.outcomes.map((outcome) => (
                          <li key={outcome} className="leading-relaxed">
                            · {outcome}
                          </li>
                        ))}
                      </ul>
                    </Tilt3DCard>
                  ))}
                </div>
              </div>
            </ScrollReveal>

            {/* Security & Responsible AI */}
            <ScrollReveal>
              <div id="security" className="scroll-mt-24 border-t border-slate-800/60 pt-14 space-y-8">
                <div className="max-w-3xl space-y-2">
                  <h3 className="text-xl sm:text-2xl font-semibold text-slate-50">
                    Security &amp; Responsible AI Safeguards
                  </h3>
                  <p className="text-sm text-slate-400">
                    Strict boundaries protect credentials, database queries, and human academic
                    oversight.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col gap-3">
                    <div className="flex items-center gap-2 text-cyan-400 text-xs font-medium">
                      <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Server-Side Secrets &amp; Parameterized SQL</span>
                    </div>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Gemini keys and Cloud SQL credentials stay server-side; every SQL query is
                      parameterized via Drizzle ORM.
                    </p>
                  </Tilt3DCard>

                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col gap-3">
                    <div className="flex items-center gap-2 text-cyan-400 text-xs font-medium">
                      <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Portal Auth &amp; Sandbox Isolation</span>
                    </div>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Role portals verify Firebase Admin tokens on the server while guest previews run
                      in an isolated sandbox.
                    </p>
                  </Tilt3DCard>

                  <Tilt3DCard
                    id="responsible-ai"
                    className="scroll-mt-24 h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col gap-3"
                  >
                    <div className="flex items-center gap-2 text-violet-300 text-xs font-medium">
                      <BrainCircuit className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Uncertainty Escalation &amp; Faculty Review</span>
                    </div>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Grading evaluates conceptual logic only; uncertain outputs flag automatically for
                      faculty override.
                    </p>
                  </Tilt3DCard>
                </div>
              </div>
            </ScrollReveal>

            {/* Research Capabilities & Experimental Design */}
            <ScrollReveal>
              <div id="research" className="scroll-mt-24 border-t border-slate-800/60 pt-14 space-y-8">
                <div className="max-w-3xl space-y-2">
                  <h3 className="text-xl sm:text-2xl font-semibold text-slate-50">
                    Experimental Research Instrumentation
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Implemented capabilities under active empirical evaluation—formal study findings
                    remain open hypotheses pending faculty-reviewed cohort trials.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="font-mono text-cyan-400">Proposal 01</span>
                        <span className="text-slate-400">Implemented · Hypothesis Open</span>
                      </div>
                      <h4 className="text-lg font-semibold text-slate-100">
                        Dynamic Reasoning Pathway
                      </h4>
                    </div>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Tests whether adaptive follow-ups conditioned on real-time reasoning uncover
                      concealed gaps better than fixed scripts.
                    </p>
                  </Tilt3DCard>

                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="font-mono text-cyan-400">Proposal 02</span>
                        <span className="text-slate-400">Implemented · Hypothesis Open</span>
                      </div>
                      <h4 className="text-lg font-semibold text-slate-100">
                        Concept Relationship Mapping
                      </h4>
                    </div>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Models prerequisite graphs and recurring gaps to test whether graph-guided
                      study plans speed up conceptual repair.
                    </p>
                  </Tilt3DCard>

                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="font-mono text-cyan-400">Proposal 03</span>
                        <span className="text-slate-400">Implemented · Hypothesis Open</span>
                      </div>
                      <h4 className="text-lg font-semibold text-slate-100">
                        Explainable Evaluation Engine
                      </h4>
                    </div>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Evaluates inter-rater reliability between human examiners and verbatim-evidence
                      AI rubrics with uncertainty flags.
                    </p>
                  </Tilt3DCard>

                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="font-mono text-cyan-400">Proposal 04</span>
                        <span className="text-slate-400">Implemented · Hypothesis Open</span>
                      </div>
                      <h4 className="text-lg font-semibold text-slate-100">
                        Knowledge Stability Testing
                      </h4>
                    </div>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Re-probes previously passed concepts in altered contexts later in the viva to
                      separate rote recall from stable mastery.
                    </p>
                  </Tilt3DCard>
                </div>
              </div>
            </ScrollReveal>

            {/* Methodology */}
            <ScrollReveal>
              <div
                id="methodology"
                className="scroll-mt-24 border-t border-slate-800/60 pt-14 space-y-8"
              >
                <div className="max-w-3xl space-y-2">
                  <h3 className="text-xl sm:text-2xl font-semibold text-slate-50">
                    Controlled Experimental Methodology
                  </h3>
                  <p className="text-sm text-slate-400">
                    Built-in protocol arms let faculty compare Adaptive Pathways against Fixed
                    Baselines on shared curriculum banks.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col gap-2.5">
                    <h4 className="text-base font-semibold text-slate-100">Comparative Arms</h4>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Assigns sessions cleanly to Adaptive Reasoning or Fixed-Question Baseline using
                      identical Python Programming topic pools.
                    </p>
                  </Tilt3DCard>
                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col gap-2.5">
                    <h4 className="text-base font-semibold text-slate-100">Core Study Metrics</h4>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Tracks misconception discovery rate, causal depth elicitation, and retention
                      under late-session stability probes.
                    </p>
                  </Tilt3DCard>
                  <Tilt3DCard className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-6 flex flex-col gap-2.5">
                    <h4 className="text-base font-semibold text-slate-100">
                      Cohort Anonymization
                    </h4>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Supports consenting cohorts with anonymized participant identifiers and blinded
                      faculty review logs.
                    </p>
                  </Tilt3DCard>
                </div>
              </div>
            </ScrollReveal>

            {/* Assessment Framework */}
            <ScrollReveal>
              <div
                id="assessment-framework"
                className="scroll-mt-24 border-t border-slate-800/60 pt-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start"
              >
                <div className="lg:col-span-5 flex flex-col gap-5">
                  <div className="space-y-3">
                    <h3 className="text-xl sm:text-2xl font-semibold text-slate-50">
                      Proposed Multi-Dimensional Rubric
                    </h3>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      These baseline weights represent our proposed evaluation model under faculty
                      study—not empirical findings. Instructors can customize live weights inside the
                      Faculty Portal.
                    </p>
                  </div>
                  <p className="text-xs font-mono text-amber-300 rounded-lg border border-amber-500/30 bg-amber-950/20 px-3.5 py-2.5">
                    Proposed Rubric Weights ({getTotalProposedRubricWeight()}% Allocation) — Not
                    Empirical Findings
                  </p>
                </div>

                <div className="lg:col-span-7 rounded-xl border border-slate-800/90 bg-gradient-to-br from-[#0D1529]/95 to-[#0B1120]/95 p-6 flex flex-col gap-4 shadow-[0_18px_44px_rgba(2,6,23,0.6)]">
                  {PROPOSED_RUBRIC_WEIGHTS.map((dim) => (
                    <div key={dim.criterion} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-4 text-sm">
                        <span className="font-medium text-slate-100">{dim.criterion}</span>
                        <span className="font-mono tabular-nums text-cyan-300 font-semibold">
                          {dim.weightPercent}%
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400"
                          style={{ width: `${dim.weightPercent}%` }}
                        />
                      </div>
                      <p className="text-xs text-slate-400">{dim.focus}</p>
                    </div>
                  ))}
                </div>
              </div>
            </ScrollReveal>

            {/* Research Roadmap */}
            <ScrollReveal>
              <div id="roadmap" className="scroll-mt-24 border-t border-slate-800/60 pt-14 space-y-8">
                <div className="max-w-3xl space-y-2">
                  <h3 className="text-xl sm:text-2xl font-semibold text-slate-50">
                    Research &amp; Validation Roadmap
                  </h3>
                  <p className="text-sm text-slate-400">
                    Phased progression from operational software platform to controlled cohort
                    validation.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
                  {ROADMAP_PHASES.map((phase) => (
                    <Tilt3DCard
                      key={phase.stage}
                      className="h-full rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0E162B]/90 to-[#0B1120]/95 p-5 flex flex-col gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono text-cyan-400">{phase.stage}</span>
                          <span className="text-slate-400">{phase.statusLabel}</span>
                        </div>
                        <h4 className="text-base font-semibold text-slate-100">{phase.title}</h4>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">{phase.description}</p>
                    </Tilt3DCard>
                  ))}
                </div>
              </div>
            </ScrollReveal>

            {/* Frequently Asked Questions */}
            <ScrollReveal>
              <div
                id="faq"
                className="scroll-mt-24 border-t border-slate-800/60 pt-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start"
              >
                <div className="lg:col-span-4 space-y-3">
                  <h3 className="text-xl sm:text-2xl font-semibold text-slate-50">
                    Frequently Asked Questions
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Key answers covering adaptive questioning, six-agent evaluation, faculty controls,
                    and data privacy.
                  </p>
                </div>

                <div className="lg:col-span-8 space-y-3">
                  {FAQ_ITEMS.map((item) => {
                    const isOpen = openFaqId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-800/80 bg-[#0C1324]/85 overflow-hidden transition-colors hover:border-slate-700"
                      >
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setOpenFaqId(isOpen ? '' : item.id)}
                          className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-900/40 transition-colors cursor-pointer"
                        >
                          <span className="text-sm sm:text-base font-medium text-slate-100">
                            {item.question}
                          </span>
                          <ChevronDown
                            className={`h-4 w-4 text-cyan-400 shrink-0 transition-transform duration-200 ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                        {isOpen && (
                          <div className="px-5 pb-4 pt-2 border-t border-slate-800/60 text-sm text-slate-300 leading-relaxed animate-[fadeIn_180ms_ease-out]">
                            {item.answer}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* 08. CALL TO ACTION */}
        <section
          id="final-cta"
          className="scroll-mt-20 border-t border-[#E0A393]/12 bg-[#070A15]/40 py-16 lg:py-20"
        >
          <ScrollReveal>
            <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8">
              <div className="relative overflow-hidden rounded-2xl border border-[#E0A393]/20 bg-gradient-to-br from-[#160B18]/92 via-[#0B1122]/94 to-[#140F28]/92 px-6 py-12 sm:px-12 sm:py-16 text-center space-y-6 shadow-[0_24px_64px_rgba(2,6,23,0.75)]">
                {/* 3D ambient orbital highlight rings inside CTA banner */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 h-64 w-96 rounded-full bg-[radial-gradient(circle,rgba(156,28,72,0.28),rgba(224,163,147,0.12)_50%,transparent_75%)] blur-3xl"
                />
                <div className="relative space-y-4">
                  <p className="text-xs font-medium text-cyan-400">06 · Get Started</p>
                  <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-50">
                    Ready to Understand Beyond the Answer?
                  </h2>
                  <p className="text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
                    Launch an adaptive Python Programming oral examination in the live AI Viva Room
                    or inspect multi-agent LangGraph traces in the Faculty Research Portal.
                  </p>
                </div>
                <div className="relative flex flex-wrap items-center justify-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => onEnterWorkspace('viva')}
                    className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-6 py-3 text-sm font-medium text-white shadow-[0_8px_24px_rgba(124,58,237,0.35)] hover:bg-violet-500 hover:-translate-y-0.5 hover:shadow-[0_14px_32px_rgba(124,58,237,0.5)] active:translate-y-0 transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Start Your Viva</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEnterWorkspace('faculty')}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0E1526] px-6 py-3 text-sm font-medium text-slate-100 hover:border-cyan-400 hover:-translate-y-0.5 transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Explore Research</span>
                  </button>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </section>
      </main>

      {/* 09. FOOTER */}
      <footer
        id="contact"
        className="scroll-mt-20 relative z-10 border-t border-slate-800/80 bg-[#060913] py-14"
      >
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-4 space-y-3">
            <div className="flex items-center gap-2.5">
              <BrainCircuit className="h-5 w-5 text-violet-400 shrink-0" aria-hidden="true" />
              <span className="font-display text-base font-semibold text-slate-50">
                VivaMind AI
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Beyond Correct Answers. Understand the Thinking. An independent AI innovation and
              research project advancing multi-agent adaptive oral assessment, reasoning analysis,
              misconception detection, explainable evaluation, knowledge intelligence, and
              responsible AI.
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">
              Responsible AI Notice: Automated scores are formative research aids subject to final
              human faculty review and are evaluated strictly on conceptual reasoning.
            </p>
          </div>

          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold text-slate-200">Role Portals</h3>
            <ul className="space-y-2 text-xs text-slate-400">
              <li>
                <a
                  href="/login/student"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePortal('student');
                  }}
                  className="hover:text-cyan-300 cursor-pointer"
                >
                  Student Login
                </a>
              </li>
              <li>
                <a
                  href="/login/faculty"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePortal('faculty');
                  }}
                  className="hover:text-cyan-300 cursor-pointer"
                >
                  Faculty Login
                </a>
              </li>
              <li>
                <a
                  href="/login/admin"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePortal('admin');
                  }}
                  className="hover:text-cyan-300 cursor-pointer"
                >
                  Administrator Login
                </a>
              </li>
              <li>
                <a
                  href="/login/researcher"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePortal('researcher');
                  }}
                  className="hover:text-cyan-300 cursor-pointer"
                >
                  Researcher Login
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('viva')}
                  className="hover:text-cyan-300 cursor-pointer"
                >
                  AI Viva Sandbox
                </button>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold text-slate-200">Research &amp; Governance</h3>
            <ul className="space-y-2 text-xs text-slate-400">
              <li>
                <a
                  href="#research"
                  onClick={(e) => {
                    e.preventDefault();
                    handleSelectSection('#research', { navKey: 'resources' });
                  }}
                  className="hover:text-cyan-300"
                >
                  Research &amp; Innovation
                </a>
              </li>
              <li>
                <a
                  href="#methodology"
                  onClick={(e) => {
                    e.preventDefault();
                    handleSelectSection('#methodology', { navKey: 'resources' });
                  }}
                  className="hover:text-cyan-300"
                >
                  Experimental Methodology
                </a>
              </li>
              <li>
                <a
                  href="#assessment-framework"
                  onClick={(e) => {
                    e.preventDefault();
                    handleSelectSection('#assessment-framework', { navKey: 'resources' });
                  }}
                  className="hover:text-cyan-300"
                >
                  Proposed Rubric Weights
                </a>
              </li>
              <li>
                <a
                  href="#roadmap"
                  onClick={(e) => {
                    e.preventDefault();
                    handleSelectSection('#roadmap', { navKey: 'resources' });
                  }}
                  className="hover:text-cyan-300"
                >
                  Research Roadmap
                </a>
              </li>
              <li>
                <a
                  href="#faq"
                  onClick={(e) => {
                    e.preventDefault();
                    handleSelectSection('#faq', { navKey: 'resources' });
                  }}
                  className="hover:text-cyan-300"
                >
                  Documentation &amp; FAQ
                </a>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold text-slate-200">Technology &amp; Contact</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              React · TypeScript · Vite · Gemini Interactions API · LangGraph · PostgreSQL &amp;
              pgvector · Cloud SQL · Firebase Admin · Drizzle ORM · SSE
            </p>
            <div className="text-xs text-slate-400 space-y-1 pt-1">
              <p>
                <a
                  href="#security"
                  onClick={(e) => {
                    e.preventDefault();
                    handleSelectSection('#security', { navKey: 'resources' });
                  }}
                  className="text-cyan-400 hover:text-cyan-300"
                >
                  Security &amp; Responsible AI Specification
                </a>
              </p>
              <p>Independent AI Innovation &amp; Research Project · Multi-Agent Oral Assessment</p>
            </div>
          </div>
        </div>

        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 mt-10 pt-6 border-t border-slate-800/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} VivaMind AI Research Platform. All rights reserved.</p>
          <p>Formative Multi-Agent Oral Assessment Architecture</p>
        </div>
      </footer>
    </div>
  );
}
