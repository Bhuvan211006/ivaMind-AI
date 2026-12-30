export type PrimaryNavKey =
  | 'home'
  | 'about'
  | 'technology'
  | 'resources'
  | 'platform'
  | 'agents'
  | 'how-it-works'
  | 'contact';

export type NavSubItemIconKey =
  | 'flask'
  | 'git-branch'
  | 'sparkles'
  | 'sliders'
  | 'milestone'
  | 'book-open'
  | 'help-circle'
  | 'shield-check'
  | 'scale'
  | 'compass'
  | 'layers'
  | 'layout-dashboard'
  | 'mic'
  | 'network'
  | 'file-chart'
  | 'message-square'
  | 'cpu'
  | 'alert-triangle'
  | 'gauge'
  | 'clipboard-check'
  | 'lightbulb';

export interface HomepageNavSubItem {
  label: string;
  href: string;
  description: string;
  icon: NavSubItemIconKey;
  platformTab?: 'dashboard' | 'viva' | 'knowledge' | 'reports' | 'faculty';
  agentId?: string;
}

export interface HomepageNavLink {
  key: PrimaryNavKey;
  label: string;
  href: string;
  dropdownItems?: HomepageNavSubItem[];
}

export interface PortalSelectorOption {
  role: 'student' | 'faculty' | 'admin' | 'researcher';
  label: string;
  href: string;
  subtitle: string;
}

export const RESOURCES_DROPDOWN_ITEMS: HomepageNavSubItem[] = [
  {
    label: 'Research Overview',
    href: '#research',
    description: 'Four experimental capabilities under active study',
    icon: 'flask',
  },
  {
    label: 'Research Methodology',
    href: '#methodology',
    description: 'Controlled Adaptive Pathway vs. Fixed-Question Baseline protocol',
    icon: 'git-branch',
  },
  {
    label: 'Research Innovations',
    href: '#adaptive-intelligence',
    description: 'Dynamic reasoning pathways and knowledge stability probing',
    icon: 'sparkles',
  },
  {
    label: 'Assessment Framework',
    href: '#assessment-framework',
    description: 'Proposed five-dimension cognitive rubric weight model',
    icon: 'sliders',
  },
  {
    label: 'Research Roadmap',
    href: '#roadmap',
    description: 'Phased progression from working system to empirical trials',
    icon: 'milestone',
  },
  {
    label: 'Documentation',
    href: '#technology',
    description: 'Full-stack infrastructure, API boundaries, and data schema',
    icon: 'book-open',
  },
  {
    label: 'Frequently Asked Questions',
    href: '#faq',
    description: 'Answers on adaptive vivas, scoring, and curriculum scope',
    icon: 'help-circle',
  },
  {
    label: 'Security & Privacy',
    href: '#security',
    description: 'Server-side secrets, Drizzle SQL safety, and portal isolation',
    icon: 'shield-check',
  },
  {
    label: 'Responsible AI',
    href: '#responsible-ai',
    description: 'Reasoning-only grading and mandatory faculty uncertainty review',
    icon: 'scale',
  },
  {
    label: 'User Guide',
    href: '#use-cases',
    description: 'Workflows for learners, faculty, assessment teams, and researchers',
    icon: 'compass',
  },
];

export const PLATFORM_DROPDOWN_ITEMS: HomepageNavSubItem[] = [
  {
    label: 'Platform Overview',
    href: '#platform',
    description: 'Architecture of connected assessment modules',
    icon: 'layers',
    platformTab: 'dashboard',
  },
  {
    label: 'Student Assessment',
    href: '#platform',
    description: 'Longitudinal mastery telemetry and learning activity tracker',
    icon: 'layout-dashboard',
    platformTab: 'dashboard',
  },
  {
    label: 'Adaptive AI Viva',
    href: '#platform',
    description: 'Live oral questioning with SSE streaming and Web Speech input',
    icon: 'mic',
    platformTab: 'viva',
  },
  {
    label: 'Knowledge Intelligence',
    href: '#knowledge-intelligence',
    description: 'Interactive React Flow concept graph and stability scoring',
    icon: 'network',
    platformTab: 'knowledge',
  },
  {
    label: 'Evaluation & Reports',
    href: '#explainable-evaluation',
    description: 'Verbatim evidence rubric scorecards and PDF export',
    icon: 'file-chart',
    platformTab: 'reports',
  },
];

export const AGENT_DROPDOWN_ITEMS: HomepageNavSubItem[] = [
  {
    label: 'Examiner Agent',
    href: '#agent-examiner-agent',
    description: 'Subject-aware inquiry and non-repetitive contextual follow-ups',
    icon: 'message-square',
    agentId: 'agent-examiner-agent',
  },
  {
    label: 'Reasoning Analysis Agent',
    href: '#agent-reasoning-analysis-agent',
    description: 'Extracts causal mechanisms, concepts, and reasoning depth',
    icon: 'cpu',
    agentId: 'agent-reasoning-analysis-agent',
  },
  {
    label: 'Misconception Detection Agent',
    href: '#agent-misconception-detection-agent',
    description: 'Identifies flawed mental models with verbatim transcript quotes',
    icon: 'alert-triangle',
    agentId: 'agent-misconception-detection-agent',
  },
  {
    label: 'Adaptive Difficulty Agent',
    href: '#agent-adaptive-difficulty-agent',
    description: 'Calibrates complexity and schedules knowledge stability probes',
    icon: 'gauge',
    agentId: 'agent-adaptive-difficulty-agent',
  },
  {
    label: 'Evaluation Agent',
    href: '#agent-evaluation-agent',
    description: 'Computes criterion-level rubric scores with uncertainty flags',
    icon: 'clipboard-check',
    agentId: 'agent-evaluation-agent',
  },
  {
    label: 'Learning Recommendation Agent',
    href: '#agent-learning-recommendation-agent',
    description: 'Generates targeted study pathways and practice prompts',
    icon: 'lightbulb',
    agentId: 'agent-learning-recommendation-agent',
  },
];

export const HOMEPAGE_NAV_LINKS: HomepageNavLink[] = [
  { key: 'home', label: 'Home', href: '#hero' },
  { key: 'about', label: 'About', href: '#about' },
  { key: 'technology', label: 'Technology', href: '#technology' },
  {
    key: 'resources',
    label: 'Resources',
    href: '#research',
    dropdownItems: RESOURCES_DROPDOWN_ITEMS,
  },
  {
    key: 'platform',
    label: 'Platform',
    href: '#platform',
    dropdownItems: PLATFORM_DROPDOWN_ITEMS,
  },
  {
    key: 'agents',
    label: 'AI Agents',
    href: '#agents',
    dropdownItems: AGENT_DROPDOWN_ITEMS,
  },
  { key: 'how-it-works', label: 'How It Works', href: '#how-it-works' },
  { key: 'contact', label: 'Contact', href: '#contact' },
];

export const PORTAL_SELECTOR_OPTIONS: PortalSelectorOption[] = [
  {
    role: 'student',
    label: 'Student Portal',
    href: '/login/student',
    subtitle: 'AI Viva Room, Mastery Graph & Reports',
  },
  {
    role: 'faculty',
    label: 'Faculty Portal',
    href: '/login/faculty',
    subtitle: 'Rubrics, Score Overrides & Traces',
  },
  {
    role: 'admin',
    label: 'Administrator Portal',
    href: '/login/admin',
    subtitle: 'User Governance & Security Audit',
  },
  {
    role: 'researcher',
    label: 'Researcher Portal',
    href: '/login/researcher',
    subtitle: 'Anonymized Cohorts & Exports',
  },
];

export function resolveActiveNavSection(sectionId: string): PrimaryNavKey {
  switch (sectionId) {
    case 'hero':
      return 'home';
    case 'about':
    case 'vision':
    case 'why-choose':
      return 'about';
    case 'technology':
      return 'technology';
    case 'research':
    case 'methodology':
    case 'adaptive-intelligence':
    case 'assessment-framework':
    case 'roadmap':
    case 'faq':
    case 'security':
    case 'responsible-ai':
    case 'use-cases':
      return 'resources';
    case 'key-features':
    case 'platform':
    case 'knowledge-intelligence':
    case 'explainable-evaluation':
      return 'platform';
    case 'agents':
      return 'agents';
    case 'how-it-works':
      return 'how-it-works';
    case 'final-cta':
    case 'contact':
      return 'contact';
    default:
      return 'home';
  }
}

export interface AgentOverviewCard {
  order: string;
  name: string;
  responsibility: string;
  collaboration: string;
}

export interface WorkflowPipelineStep {
  step: string;
  actor: string;
  title: string;
  detail: string;
}

export interface ProposedRubricDimension {
  criterion: string;
  weightPercent: number;
  focus: string;
}

export interface TechnologyLayerItem {
  layer: string;
  stack: string;
  role: string;
}

export interface UseCaseProfile {
  audience: string;
  summary: string;
  outcomes: string[];
}

export interface RoadmapStage {
  stage: string;
  title: string;
  statusLabel: string;
  description: string;
}

export interface FaqEntry {
  id: string;
  question: string;
  answer: string;
}

export const SIX_AGENT_PROFILES: AgentOverviewCard[] = [
  {
    order: '01',
    name: 'Examiner Agent',
    responsibility:
      'Formulates subject-specific viva questions and contextual follow-ups across multi-turn dialogue.',
    collaboration:
      'Applies difficulty tiers from Adaptive Difficulty while filtering out previously asked bank prompts.',
  },
  {
    order: '02',
    name: 'Reasoning Analysis Agent',
    responsibility:
      'Extracts articulated concepts, causal mechanisms, and reasoning depth from student responses.',
    collaboration:
      'Passes structured concept links and logical gaps downstream to Misconception and Adaptive agents.',
  },
  {
    order: '03',
    name: 'Misconception Detection Agent',
    responsibility:
      'Isolates flawed mental models and boundary-case errors paired with verbatim transcript quotes.',
    collaboration:
      'Maps confirmed gaps to curriculum topics and persists recurring misconception history.',
  },
  {
    order: '04',
    name: 'Adaptive Difficulty Agent',
    responsibility:
      'Calibrates question complexity dynamically based on mechanistic depth, gaps, and turn progress.',
    collaboration:
      'Selects escalation, scaffolding, or knowledge stability re-probing before routing back to Examiner.',
  },
  {
    order: '05',
    name: 'Evaluation Agent',
    responsibility:
      'Scores completed vivas against faculty rubrics with verbatim evidence and uncertainty flags.',
    collaboration:
      'Combines transcript reasoning and misconception logs into auditable faculty scorecards.',
  },
  {
    order: '06',
    name: 'Learning Recommendation Agent',
    responsibility:
      'Builds targeted study pathways, prerequisite reviews, and practice prompts for open gaps.',
    collaboration:
      'Prioritizes post-viva revision tasks from rubric weaknesses and confirmed misconceptions.',
  },
];

export const WORKFLOW_STEPS: WorkflowPipelineStep[] = [
  {
    step: '01',
    actor: 'Student & Setup',
    title: 'Start Examination',
    detail:
      'Selects subject, topic, difficulty tier, duration, and study mode (Adaptive or Fixed Baseline).',
  },
  {
    step: '02',
    actor: 'Examiner Agent',
    title: 'Generate Question',
    detail:
      'Retrieves semantic context via pgvector and opens with a curriculum-aligned oral prompt.',
  },
  {
    step: '03',
    actor: 'Voice or Text',
    title: 'Student Responds',
    detail:
      'Explains mechanisms, trade-offs, and edge cases via typing or live Web Speech API dictation.',
  },
  {
    step: '04',
    actor: 'Reasoning Agent',
    title: 'Analyze Reasoning',
    detail:
      'Extracts conceptual links, causal coherence, and missing logical steps in structured JSON.',
  },
  {
    step: '05',
    actor: 'Misconception Agent',
    title: 'Detect Gaps',
    detail:
      'Flags faulty mental models with severity levels and exact evidence quotes from the answer.',
  },
  {
    step: '06',
    actor: 'Adaptive Agent',
    title: 'Calibrate Next Turn',
    detail:
      'Adjusts difficulty up or down or triggers a stability probe before invoking the Examiner.',
  },
  {
    step: '07',
    actor: 'Evaluation Agent',
    title: 'Score With Evidence',
    detail:
      'Computes criterion rubric scores, binds transcript quotes, and flags uncertain cases for review.',
  },
  {
    step: '08',
    actor: 'Recommendation Agent',
    title: 'Plan Remediation',
    detail:
      'Generates prioritized revision steps and targeted practice prompts for unresolved gaps.',
  },
];

export const PROPOSED_RUBRIC_WEIGHTS: ProposedRubricDimension[] = [
  {
    criterion: 'Conceptual Understanding',
    weightPercent: 30,
    focus: 'Mental model accuracy, invariants, and foundational principles.',
  },
  {
    criterion: 'Logical Reasoning',
    weightPercent: 25,
    focus: 'Coherence of causal chains and step-by-step justification.',
  },
  {
    criterion: 'Technical Accuracy',
    weightPercent: 20,
    focus: 'Precision of terminology, semantics, and edge-case handling.',
  },
  {
    criterion: 'Problem Solving',
    weightPercent: 15,
    focus: 'Constraint decomposition, failure diagnosis, and trade-off analysis.',
  },
  {
    criterion: 'Application',
    weightPercent: 10,
    focus: 'Transfer of core mechanisms to practical engineering tasks.',
  },
];

export const TECH_STACK_ITEMS: TechnologyLayerItem[] = [
  {
    layer: 'Frontend',
    stack: 'React, TypeScript, Vite',
    role: 'Modular SPA with Tailwind CSS, Recharts mastery charts, React Flow graphs, and Web Speech input.',
  },
  {
    layer: 'AI Inference',
    stack: 'Gemini Interactions API',
    role: 'Server-side structured JSON inference driving every agent turn and semantic embedding.',
  },
  {
    layer: 'Orchestration',
    stack: 'LangGraph',
    role: 'Stateful multi-agent graph managing transitions, difficulty routing, and trace logs.',
  },
  {
    layer: 'Vector Storage',
    stack: 'PostgreSQL & pgvector',
    role: 'Relational transcripts paired with semantic vector search to prevent repeated questions.',
  },
  {
    layer: 'Infrastructure',
    stack: 'Google Cloud SQL',
    role: 'Managed regional PostgreSQL persistence with resilient scaling and isolated access.',
  },
  {
    layer: 'Authentication',
    stack: 'Firebase Admin',
    role: 'Server-verified Bearer authentication for role portals alongside an isolated guest sandbox.',
  },
  {
    layer: 'Data Layer',
    stack: 'Drizzle ORM',
    role: 'Type-safe parameterized SQL schema and relational queries protecting against injection.',
  },
  {
    layer: 'Streaming',
    stack: 'Server-Sent Events',
    role: 'Real-time incremental agent status streaming directly to the live AI Viva Room.',
  },
];

export const USE_CASE_GROUPS: UseCaseProfile[] = [
  {
    audience: 'Students & Independent Learners',
    summary:
      'Practice authentic technical oral examinations with immediate diagnostic reasoning feedback.',
    outcomes: [
      'Spot hidden conceptual gaps early before formal oral assessments.',
      'Respond via voice or text without presentation-style bias.',
      'Follow targeted revision tasks tied to weak prerequisites.',
    ],
  },
  {
    audience: 'Faculty & Technical Mentors',
    summary:
      'Scale individualized oral testing while keeping complete rubric control and final authority.',
    outcomes: [
      'Configure subject rubrics plus adaptive or fixed prompt banks.',
      'Audit verbatim learner quotes attached to each rubric score.',
      'Review and override uncertain evaluations in one workspace.',
    ],
  },
  {
    audience: 'Assessment & Curriculum Teams',
    summary:
      'Standardize formative oral competency tracking across engineering and computer science tracks.',
    outcomes: [
      'Monitor topic mastery longitudinally across prerequisite graphs.',
      'Provide accessible oral exam preparation with structured rubrics.',
      'Enforce strict data governance and consistent evaluation policy.',
    ],
  },
  {
    audience: 'AI & Assessment Researchers',
    summary:
      'Evaluate adaptive versus fixed questioning protocols using reproducible multi-agent state logs.',
    outcomes: [
      'Compare adaptive reasoning runs against fixed baseline cohorts.',
      'Replay LangGraph execution graphs and structured JSON states.',
      'Export anonymized JSON and CSV datasets with consent records.',
    ],
  },
];

export const ROADMAP_PHASES: RoadmapStage[] = [
  {
    stage: 'Phase 01',
    title: 'Working Platform',
    statusLabel: 'Implemented',
    description:
      'Live six-agent LangGraph pipeline, Gemini API, Cloud SQL pgvector, AI Viva Room with Web Speech, Knowledge Graph, PDF reports, and Faculty Trace Inspector.',
  },
  {
    stage: 'Phase 02',
    title: 'Pilot Cohort Study',
    statusLabel: 'In Preparation',
    description:
      'Controlled Python Programming study comparing Adaptive Reasoning Pathways against Fixed-Question Baselines with anonymized participant IDs.',
  },
  {
    stage: 'Phase 03',
    title: 'Reliability Validation',
    statusLabel: 'Planned Study',
    description:
      'Inter-rater validation comparing Evaluation Agent evidence scores and uncertainty flags against human faculty examiners.',
  },
  {
    stage: 'Phase 04',
    title: 'Curriculum Expansion',
    statusLabel: 'Research Horizon',
    description:
      'Broader systems, algorithms, and database topics alongside multilingual voice support and stability decay modeling.',
  },
];

export const FAQ_ITEMS: FaqEntry[] = [
  {
    id: 'what-is-vivamind',
    question: 'What is VivaMind AI?',
    answer:
      'VivaMind AI is an independent AI innovation and research project advancing multi-agent adaptive oral assessment, reasoning analysis, misconception detection, explainable evaluation, knowledge intelligence, and responsible AI.',
  },
  {
    id: 'how-adaptive-viva-works',
    question: 'How does the adaptive viva work?',
    answer:
      'Each response passes through a LangGraph pipeline: Reasoning Analysis extracts causal links, Misconception Detection checks gaps with transcript quotes, Adaptive Difficulty adjusts complexity or probes stability, and the Examiner crafts a contextual follow-up.',
  },
  {
    id: 'what-are-six-agents',
    question: 'What are the six agents?',
    answer:
      'The six specialized roles are Examiner, Reasoning Analysis, Misconception Detection, Adaptive Difficulty, Evaluation, and Learning Recommendation—coordinating through validated JSON state transitions.',
  },
  {
    id: 'how-answer-evaluated',
    question: 'How is an answer evaluated?',
    answer:
      'Answers are judged strictly on conceptual understanding, logical flow, technical accuracy, and application—never on accent, confidence, or phrasing style. Every criterion score attaches a verbatim transcript quote.',
  },
  {
    id: 'faculty-review-assessments',
    question: 'Can faculty review assessments?',
    answer:
      'Yes. Borderline or ambiguous responses trigger automatic uncertainty flags, and faculty can inspect transcripts, agent JSON traces, and rubric evidence to record audited score overrides.',
  },
  {
    id: 'research-experiments',
    question: 'Does it support research experiments?',
    answer:
      'Yes. Built-in protocol arms compare Adaptive Reasoning Pathways against Fixed-Question Baselines, with anonymized cohort export in JSON and CSV formats.',
  },
  {
    id: 'student-data-protected',
    question: 'How is learner information protected?',
    answer:
      'API keys and Cloud SQL credentials remain strictly server-side. Authenticated portals verify Firebase Admin tokens, SQL uses parameterized Drizzle ORM queries, and research exports rely on anonymized IDs.',
  },
  {
    id: 'subjects-supported',
    question: 'What subjects are supported?',
    answer:
      'The working showcase targets Python Programming—Functions, Recursion, OOP, Exception Handling, and Data Structures—while faculty can add custom subjects, question banks, and rubrics.',
  },
];

export interface SideNavDotSection {
  id: string;
  label: string;
  navKey: PrimaryNavKey;
}

export const HOMEPAGE_SIDE_DOT_SECTIONS: SideNavDotSection[] = [
  { id: 'hero', label: 'Home', navKey: 'home' },
  { id: 'about', label: 'About VivaMind AI', navKey: 'about' },
  { id: 'technology', label: 'Technology', navKey: 'technology' },
  { id: 'how-it-works', label: 'How It Works', navKey: 'how-it-works' },
  { id: 'key-features', label: 'Key Features', navKey: 'platform' },
  { id: 'why-choose', label: 'Why Choose VivaMind AI', navKey: 'resources' },
  { id: 'final-cta', label: 'Get Started', navKey: 'contact' },
  { id: 'contact', label: 'Contact', navKey: 'contact' },
];

export const HOMEPAGE_SECTION_ORDER = [
  'Navigation',
  'Hero',
  'Introduction',
  'Vision and Mission',
  'Platform Overview',
  'Six AI Agents',
  'How It Works',
  'Adaptive Intelligence',
  'Knowledge Intelligence',
  'Explainable Evaluation',
  'Research and Innovation',
  'Research Methodology',
  'Assessment Framework',
  'Technology Architecture',
  'Use Cases',
  'Security and Responsible AI',
  'Research Roadmap',
  'FAQ',
  'Final CTA',
  'Footer',
] as const;

export function getTotalProposedRubricWeight(): number {
  return PROPOSED_RUBRIC_WEIGHTS.reduce((sum, item) => sum + item.weightPercent, 0);
}
