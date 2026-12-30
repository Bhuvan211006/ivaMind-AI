import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  vector,
} from 'drizzle-orm/pg-core';

export interface RubricCriterion {
  key: string;
  label: string;
  weight: number;
  maxScore: number;
  description: string;
}

export interface EvidenceItem {
  criterion: string;
  score: number;
  maxScore: number;
  quote: string;
  justification: string;
  flaggedForReview: boolean;
}

export interface PracticeQuestionItem {
  question: string;
  hint: string;
  targetConcept: string;
  difficulty: string;
}

export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  headName: text('head_name').notNull().default('Department Chair'),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    loginId: text('login_id'),
    email: text('email').notNull(),
    displayName: text('display_name').notNull().default('Research Student'),
    role: text('role').notNull().default('student'),
    accountStatus: text('account_status').notNull().default('active'),
    isSuperAdmin: boolean('is_super_admin').notNull().default(false),
    departmentId: integer('department_id').references(() => departments.id, {
      onDelete: 'set null',
    }),
    passwordHash: text('password_hash'),
    failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
    lockedUntil: timestamp('locked_until'),
    lastLoginAt: timestamp('last_login_at'),
    researchConsent: boolean('research_consent').notNull().default(true),
    anonymizedId: text('anonymized_id').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_users_login_id').on(table.loginId),
    index('idx_users_email').on(table.email),
    index('idx_users_role_status').on(table.role, table.accountStatus),
  ],
);

export const userProfiles = pgTable('user_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  phone: text('phone').notNull().default(''),
  bio: text('bio').notNull().default(''),
  designation: text('designation').notNull().default(''),
  academicCode: text('academic_code').notNull().default(''),
  specialization: text('specialization').notNull().default(''),
  preferredVoiceInput: boolean('preferred_voice_input').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const rolePermissions = pgTable('role_permissions', {
  id: serial('id').primaryKey(),
  roleName: text('role_name').notNull().unique(),
  permissions: jsonb('permissions').$type<string[]>().notNull(),
  description: text('description').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const roleAssignments = pgTable(
  'role_assignments',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    roleName: text('role_name').notNull(),
    assignedByUserId: integer('assigned_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    isActive: boolean('is_active').notNull().default(true),
    assignedAt: timestamp('assigned_at').defaultNow().notNull(),
    revokedAt: timestamp('revoked_at'),
  },
  (table) => [index('idx_role_assignments_user').on(table.userId, table.isActive)],
);

export const authSessions = pgTable(
  'auth_sessions',
  {
    id: serial('id').primaryKey(),
    tokenHash: text('token_hash').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    portalRole: text('portal_role').notNull(),
    rememberMe: boolean('remember_me').notNull().default(false),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    userAgent: text('user_agent').notNull().default(''),
    ipAddress: text('ip_address').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_auth_sessions_user').on(table.userId, table.expiresAt)],
);

export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    createdByUserId: integer('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_reset_tokens_user').on(table.userId)],
);

export const accountInvitations = pgTable(
  'account_invitations',
  {
    id: serial('id').primaryKey(),
    email: text('email').notNull(),
    loginId: text('login_id').notNull().unique(),
    role: text('role').notNull(),
    departmentId: integer('department_id').references(() => departments.id, {
      onDelete: 'set null',
    }),
    tokenHash: text('token_hash').notNull().unique(),
    status: text('status').notNull().default('pending'),
    invitedByUserId: integer('invited_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_invitations_email').on(table.email)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUserId: integer('actor_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    actorEmail: text('actor_email').notNull().default('anonymous'),
    actorRole: text('actor_role').notNull().default('guest'),
    action: text('action').notNull(),
    targetType: text('target_type').notNull().default('system'),
    targetId: text('target_id').notNull().default(''),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    ipAddress: text('ip_address').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_audit_logs_created').on(table.createdAt),
    index('idx_audit_logs_action').on(table.action),
  ],
);

export const platformSettings = pgTable('platform_settings', {
  id: serial('id').primaryKey(),
  settingKey: text('setting_key').notNull().unique(),
  settingValue: jsonb('setting_value').$type<Record<string, unknown>>().notNull(),
  updatedByUserId: integer('updated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const subjects = pgTable('subjects', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  level: text('level').notNull().default('Core Track'),
  description: text('description').notNull(),
  departmentId: integer('department_id').references(() => departments.id, {
    onDelete: 'set null',
  }),
  facultyOwnerId: integer('faculty_owner_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const topics = pgTable('topics', {
  id: serial('id').primaryKey(),
  subjectId: integer('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull(),
  difficultyBaseline: text('difficulty_baseline').notNull().default('intermediate'),
  orderIndex: integer('order_index').notNull().default(0),
});

export const evaluationRubrics = pgTable('evaluation_rubrics', {
  id: serial('id').primaryKey(),
  subjectId: integer('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  criteria: jsonb('criteria').$type<RubricCriterion[]>().notNull(),
  isActive: boolean('is_active').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const questions = pgTable('questions', {
  id: serial('id').primaryKey(),
  subjectId: integer('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  topicId: integer('topic_id')
    .references(() => topics.id, { onDelete: 'cascade' })
    .notNull(),
  prompt: text('prompt').notNull(),
  expectedConcepts: jsonb('expected_concepts').$type<string[]>().notNull(),
  difficultyLevel: text('difficulty_level').notNull().default('intermediate'),
  isStabilityProbe: boolean('is_stability_probe').notNull().default(false),
  embedding: vector('embedding', { dimensions: 768 }),
  createdBy: text('created_by').notNull().default('faculty'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const examinationSessions = pgTable('examination_sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  subjectId: integer('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  topicId: integer('topic_id')
    .references(() => topics.id, { onDelete: 'cascade' })
    .notNull(),
  mode: text('mode').notNull().default('adaptive'),
  difficultySetting: text('difficulty_setting').notNull().default('adaptive'),
  durationMinutes: integer('duration_minutes').notNull().default(15),
  status: text('status').notNull().default('active'),
  currentDifficulty: text('current_difficulty').notNull().default('foundational'),
  questionCount: integer('question_count').notNull().default(0),
  researchConsent: boolean('research_consent').notNull().default(true),
  experimentGroup: text('experiment_group').notNull().default('adaptive_pathway'),
  isSampleData: boolean('is_sample_data').notNull().default(false),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  endedAt: timestamp('ended_at'),
});

export const studentResponses = pgTable('student_responses', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id')
    .references(() => examinationSessions.id, { onDelete: 'cascade' })
    .notNull(),
  turnIndex: integer('turn_index').notNull(),
  questionText: text('question_text').notNull(),
  questionType: text('question_type').notNull().default('initial'),
  difficultyLevel: text('difficulty_level').notNull().default('foundational'),
  responseText: text('response_text').notNull(),
  responseDurationSec: integer('response_duration_sec').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const agentExecutionRecords = pgTable('agent_execution_records', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id')
    .references(() => examinationSessions.id, { onDelete: 'cascade' })
    .notNull(),
  responseId: integer('response_id').references(() => studentResponses.id, {
    onDelete: 'cascade',
  }),
  agentName: text('agent_name').notNull(),
  stepOrder: integer('step_order').notNull(),
  status: text('status').notNull().default('completed'),
  inputSummary: jsonb('input_summary').$type<Record<string, unknown>>().notNull(),
  outputData: jsonb('output_data').$type<Record<string, unknown>>().notNull(),
  latencyMs: integer('latency_ms').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const evaluations = pgTable('evaluations', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id')
    .references(() => examinationSessions.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  totalScore: integer('total_score').notNull(),
  conceptualScore: integer('conceptual_score').notNull(),
  logicalScore: integer('logical_score').notNull(),
  technicalScore: integer('technical_score').notNull(),
  problemSolvingScore: integer('problem_solving_score').notNull(),
  evidenceList: jsonb('evidence_list').$type<EvidenceItem[]>().notNull(),
  flaggedForFacultyReview: boolean('flagged_for_faculty_review').notNull().default(false),
  facultyOverrideScore: integer('faculty_override_score'),
  facultyNotes: text('faculty_notes'),
  reviewedBy: text('reviewed_by'),
  reviewedAt: timestamp('reviewed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const misconceptions = pgTable('misconceptions', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id')
    .references(() => examinationSessions.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  topicId: integer('topic_id')
    .references(() => topics.id, { onDelete: 'cascade' })
    .notNull(),
  conceptName: text('concept_name').notNull(),
  misconceptionTitle: text('misconception_title').notNull(),
  description: text('description').notNull(),
  evidenceQuote: text('evidence_quote').notNull(),
  severity: text('severity').notNull().default('medium'),
  resolved: boolean('resolved').notNull().default(false),
  detectedAt: timestamp('detected_at').defaultNow().notNull(),
});

export const knowledgeGraphNodes = pgTable('knowledge_graph_nodes', {
  id: serial('id').primaryKey(),
  subjectId: integer('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  topicId: integer('topic_id').references(() => topics.id, { onDelete: 'set null' }),
  nodeKey: text('node_key').notNull().unique(),
  label: text('label').notNull(),
  nodeType: text('node_type').notNull().default('concept'),
  masteryScore: real('mastery_score').notNull().default(0.5),
  stabilityScore: real('stability_score').notNull().default(0.5),
  embedding: vector('embedding', { dimensions: 768 }),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
});

export const knowledgeGraphEdges = pgTable('knowledge_graph_edges', {
  id: serial('id').primaryKey(),
  subjectId: integer('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  sourceKey: text('source_key').notNull(),
  targetKey: text('target_key').notNull(),
  relationshipType: text('relationship_type').notNull().default('relates_to'),
  weight: real('weight').notNull().default(1.0),
});

export const learningRecommendations = pgTable('learning_recommendations', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id')
    .references(() => examinationSessions.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  topicId: integer('topic_id')
    .references(() => topics.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  rationale: text('rationale').notNull(),
  priority: text('priority').notNull().default('high'),
  practiceQuestions: jsonb('practice_questions').$type<PracticeQuestionItem[]>().notNull(),
  completed: boolean('completed').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const researchExperiments = pgTable('research_experiments', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  hypothesis: text('hypothesis').notNull(),
  methodology: text('methodology').notNull(),
  status: text('status').notNull().default('active'),
  adaptiveSessionCount: integer('adaptive_session_count').notNull().default(0),
  fixedSessionCount: integer('fixed_session_count').notNull().default(0),
  metricsSummary: jsonb('metrics_summary').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const researchCohorts = pgTable('research_cohorts', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  experimentId: integer('experiment_id').references(() => researchExperiments.id, {
    onDelete: 'set null',
  }),
  protocolArm: text('protocol_arm').notNull().default('crossover'),
  targetSize: integer('target_size').notNull().default(30),
  status: text('status').notNull().default('recruiting'),
  documentationNotes: text('documentation_notes').notNull().default(''),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(userProfiles),
  department: one(departments, {
    fields: [users.departmentId],
    references: [departments.id],
  }),
  roleAssignments: many(roleAssignments),
  sessions: many(examinationSessions),
}));

export const subjectsRelations = relations(subjects, ({ one, many }) => ({
  department: one(departments, {
    fields: [subjects.departmentId],
    references: [departments.id],
  }),
  topics: many(topics),
  questions: many(questions),
  rubrics: many(evaluationRubrics),
}));

export const topicsRelations = relations(topics, ({ one, many }) => ({
  subject: one(subjects, {
    fields: [topics.subjectId],
    references: [subjects.id],
  }),
  questions: many(questions),
}));

export const sessionsRelations = relations(examinationSessions, ({ one, many }) => ({
  user: one(users, {
    fields: [examinationSessions.userId],
    references: [users.id],
  }),
  subject: one(subjects, {
    fields: [examinationSessions.subjectId],
    references: [subjects.id],
  }),
  topic: one(topics, {
    fields: [examinationSessions.topicId],
    references: [topics.id],
  }),
  responses: many(studentResponses),
  agentRecords: many(agentExecutionRecords),
  evaluation: one(evaluations),
  misconceptions: many(misconceptions),
  recommendations: many(learningRecommendations),
}));
