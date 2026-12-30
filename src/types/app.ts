export type AccountRole = 'student' | 'faculty' | 'admin' | 'super_admin' | 'researcher';
export type PortalRoleKey = 'student' | 'faculty' | 'admin' | 'researcher';
export type AccountStatus = 'active' | 'pending_approval' | 'suspended' | 'deactivated';

export interface UserProfileMeta {
  phone: string;
  bio: string;
  designation: string;
  academicCode: string;
  specialization: string;
  preferredVoiceInput: boolean;
}

export interface AppUser {
  id: number;
  uid: string;
  loginId?: string | null;
  email: string;
  displayName: string;
  role: string;
  accountStatus?: string;
  isSuperAdmin?: boolean;
  departmentId?: number | null;
  departmentName?: string | null;
  researchConsent: boolean;
  anonymizedId: string;
  lastLoginAt?: string | null;
  createdAt?: string;
  isDemoAccount?: boolean;
  profile?: UserProfileMeta | null;
}

export interface DepartmentRecord {
  id: number;
  code: string;
  name: string;
  headName: string;
  description: string;
  createdAt: string;
}

export interface RolePermissionRecord {
  id: number;
  roleName: string;
  permissions: string[];
  description: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: number;
  actorUserId: number | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  ipAddress: string;
  createdAt: string;
}

export interface PlatformSettingRecord {
  id: number;
  settingKey: string;
  settingValue: Record<string, unknown>;
  updatedAt: string;
}

export interface ResearchCohortRecord {
  id: number;
  code: string;
  name: string;
  experimentId: number | null;
  protocolArm: string;
  targetSize: number;
  status: string;
  documentationNotes: string;
  createdAt: string;
}

export interface Subject {
  id: number;
  code: string;
  name: string;
  level: string;
  description: string;
  departmentId?: number | null;
}

export interface Topic {
  id: number;
  subjectId: number;
  name: string;
  slug: string;
  description: string;
  difficultyBaseline: string;
  orderIndex: number;
}

export interface RubricCriterion {
  key: string;
  label: string;
  weight: number;
  maxScore: number;
  description: string;
}

export interface EvaluationRubric {
  id: number;
  subjectId: number;
  name: string;
  criteria: RubricCriterion[];
  isActive: boolean;
  updatedAt: string;
}

export interface BankQuestion {
  id: number;
  subjectId: number;
  topicId: number;
  prompt: string;
  expectedConcepts: string[];
  difficultyLevel: string;
  isStabilityProbe: boolean;
  createdBy: string;
  createdAt: string;
}

export interface EvidenceItem {
  criterion: string;
  score: number;
  maxScore: number;
  quote: string;
  justification: string;
  flaggedForReview: boolean;
}

export interface EvaluationRecord {
  id: number;
  sessionId: number;
  totalScore: number;
  conceptualScore: number;
  logicalScore: number;
  technicalScore: number;
  problemSolvingScore: number;
  evidenceList: EvidenceItem[];
  flaggedForFacultyReview: boolean;
  facultyOverrideScore: number | null;
  facultyNotes: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

export interface VivaSessionSummary {
  id: number;
  userId: number;
  subjectId: number;
  topicId: number;
  topicName: string;
  subjectName: string;
  mode: 'adaptive' | 'fixed';
  difficultySetting: string;
  durationMinutes: number;
  status: 'active' | 'completed';
  currentDifficulty: string;
  questionCount: number;
  researchConsent: boolean;
  experimentGroup: string;
  isSampleData: boolean;
  startedAt: string;
  endedAt: string | null;
  evaluation: EvaluationRecord | null;
}

export interface MisconceptionRecord {
  id: number;
  sessionId: number;
  topicId: number;
  topicName?: string;
  conceptName: string;
  misconceptionTitle: string;
  description: string;
  evidenceQuote: string;
  severity: 'low' | 'medium' | 'high';
  resolved: boolean;
  detectedAt: string;
}

export interface PracticeQuestionItem {
  question: string;
  hint: string;
  targetConcept: string;
  difficulty: string;
}

export interface RecommendationRecord {
  id: number;
  sessionId: number;
  topicId: number;
  topicName?: string;
  title: string;
  rationale: string;
  priority: 'high' | 'medium' | 'low';
  practiceQuestions: PracticeQuestionItem[];
  completed: boolean;
}

export interface KnowledgeNode {
  id: number;
  subjectId: number;
  topicId: number | null;
  nodeKey: string;
  label: string;
  nodeType: 'concept' | 'misconception' | 'skill';
  masteryScore: number;
  stabilityScore: number;
  metadata: Record<string, unknown>;
}

export interface KnowledgeEdge {
  id: number;
  subjectId: number;
  sourceKey: string;
  targetKey: string;
  relationshipType: string;
  weight: number;
}

export interface ResearchExperiment {
  id: number;
  name: string;
  hypothesis: string;
  methodology: string;
  status: string;
  adaptiveSessionCount: number;
  fixedSessionCount: number;
  metricsSummary: {
    note?: string;
    adaptiveAvgScore?: number;
    fixedAvgScore?: number;
    misconceptionsSurfacedPerSession?: {
      adaptive: number;
      fixed: number;
    };
  };
}

export interface FacultySessionRow {
  id: number;
  studentAnonymizedId: string;
  studentDisplayName?: string;
  studentLoginId?: string | null;
  topicId: number;
  topicName: string;
  mode: 'adaptive' | 'fixed';
  status: string;
  questionCount: number;
  isSampleData: boolean;
  startedAt: string;
  evaluation: EvaluationRecord | null;
  misconceptionCount: number;
}

export interface AdminOverviewPayload {
  currentUser: AppUser;
  users: AppUser[];
  departments: DepartmentRecord[];
  subjects: Subject[];
  rolePermissions: RolePermissionRecord[];
  auditLogs: AuditLogRecord[];
  platformSettings: PlatformSettingRecord[];
  activeSessionCount: number;
}

export interface ResearcherOverviewPayload {
  user: AppUser;
  records: Array<{
    sessionId: number;
    anonymizedParticipantId: string;
    topicName: string;
    experimentalMethod: string;
    experimentGroup: string;
    status: string;
    questionCount: number;
    isSampleBaseline: boolean;
    totalScore: number | null;
    facultyOverrideScore: number | null;
    misconceptionsDetected: number;
    startedAt: string;
    endedAt: string | null;
  }>;
  experiments: ResearchExperiment[];
  cohorts: ResearchCohortRecord[];
  topicBreakdown: Array<{
    topicId: number;
    topicName: string;
    sessionCount: number;
    avgScore: number;
    misconceptionCount: number;
  }>;
  misconceptionStats: Array<{
    misconceptionTitle: string;
    conceptName: string;
    severity: string;
    occurrences: number;
    resolvedCount: number;
  }>;
  knowledgeGraph: {
    nodes: Array<Omit<KnowledgeNode, 'subjectId' | 'metadata'>>;
    edges: KnowledgeEdge[];
  };
}

export interface BootstrapPayload {
  user: AppUser;
  isSandbox: boolean;
  geminiConfigured: boolean;
  subjects: Subject[];
  topics: Topic[];
  rubrics: EvaluationRubric[];
  questions: BankQuestion[];
  sessions: VivaSessionSummary[];
  misconceptions: MisconceptionRecord[];
  recommendations: RecommendationRecord[];
  experiments: ResearchExperiment[];
  knowledgeGraph: {
    nodes: KnowledgeNode[];
    edges: KnowledgeEdge[];
  };
  facultySessions: FacultySessionRow[];
}

export interface SessionDetailPayload {
  session: VivaSessionSummary;
  subject: Subject;
  topic: Topic;
  responses: Array<{
    id: number;
    turnIndex: number;
    questionText: string;
    questionType: string;
    difficultyLevel: string;
    responseText: string;
    responseDurationSec: number;
  }>;
  agentTraces: Array<{
    id: number;
    agentName: string;
    stepOrder: number;
    status: string;
    latencyMs: number;
    inputSummary: Record<string, unknown>;
    outputData: Record<string, unknown>;
  }>;
  evaluation: EvaluationRecord | null;
  misconceptions: MisconceptionRecord[];
  recommendations: RecommendationRecord[];
}
