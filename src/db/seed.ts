import { count, eq, inArray, isNull, sql } from 'drizzle-orm';
import { generateLoginId, type AccountRole } from '../lib/security.ts';
import { db } from './index.ts';
import { updateExperimentAggregates } from './queries.ts';
import {
  departments,
  evaluationRubrics,
  examinationSessions,
  knowledgeGraphEdges,
  knowledgeGraphNodes,
  platformSettings,
  questions,
  researchCohorts,
  researchExperiments,
  rolePermissions,
  subjects,
  topics,
  userProfiles,
  users,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = runSeed().catch((err) => {
    seedPromise = null;
    throw err;
  });
  return seedPromise;
}

const DEFAULT_ROLE_PERMISSIONS: Array<{
  roleName: string;
  permissions: string[];
  description: string;
}> = [
  {
    roleName: 'student',
    permissions: [
      'viva:start',
      'viva:respond',
      'viva:finalize',
      'reports:read_own',
      'knowledge:read_own',
      'recommendations:update_own',
      'profile:update_own',
    ],
    description: 'Student portal access isolated to personal AI viva sessions, knowledge mastery, and reports.',
  },
  {
    roleName: 'faculty',
    permissions: [
      'subjects:read',
      'subjects:manage',
      'questions:manage',
      'rubrics:manage',
      'assessments:review_all',
      'evaluations:override',
      'workflow:inspect',
      'profile:update_own',
    ],
    description: 'Academic faculty access for curriculum, question banks, rubrics, and oral evaluation review.',
  },
  {
    roleName: 'admin',
    permissions: [
      'users:read',
      'users:create_standard',
      'users:manage_standard',
      'registrations:approve',
      'departments:manage',
      'subjects:manage',
      'audit:read',
      'settings:manage',
    ],
    description: 'Institutional administrator access (cannot provision or revoke Admin/Super Admin roles).',
  },
  {
    roleName: 'super_admin',
    permissions: [
      'users:read',
      'users:create_standard',
      'users:manage_standard',
      'users:manage_admins',
      'roles:assign_permissions',
      'registrations:approve',
      'departments:manage',
      'subjects:manage',
      'audit:read',
      'settings:manage',
    ],
    description: 'Root super-administrator with exclusive authority to provision admins and modify role permissions.',
  },
  {
    roleName: 'researcher',
    permissions: [
      'research:read_anonymized',
      'experiments:manage',
      'cohorts:manage',
      'datasets:export_anonymized',
      'knowledge:analyze_aggregate',
      'profile:update_own',
    ],
    description: 'Research portal access limited to de-identified participant cohorts, baselines, and metrics.',
  },
];

const DEFAULT_SETTINGS: Array<{
  settingKey: string;
  settingValue: Record<string, unknown>;
}> = [
  {
    settingKey: 'auth_policy',
    settingValue: {
      standardSessionHours: 2,
      rememberMeSessionHours: 24,
      maxFailedAttempts: 5,
      lockoutMinutes: 15,
      allowStudentSelfRegistration: true,
      requireApprovalForFacultyAndResearcher: true,
    },
  },
  {
    settingKey: 'viva_engine',
    settingValue: {
      defaultMode: 'adaptive',
      defaultDurationMinutes: 15,
      enableVoiceTranscription: true,
      autoFlagScoreThreshold: 60,
    },
  },
  {
    settingKey: 'research_anonymization',
    settingValue: {
      enforceStrictPiiStripping: true,
      anonymizedPrefix: 'ANON-VM',
      allowDatasetJsonExport: true,
    },
  },
];

const LEGACY_STATIC_GRAPH_KEYS = [
  'concept_base_condition',
  'concept_call_stack',
  'concept_tco_absence',
  'misconception_infinite_loop_eq',
  'concept_closures_legb',
  'concept_mutable_defaults',
  'concept_mro_c3',
  'misconception_super_parent',
  'concept_exception_chaining',
  'concept_hashability',
  'misconception_all_tuples_hashable',
];

async function normalizeLegacyPolicyLabels() {
  await db
    .update(platformSettings)
    .set({
      settingValue: {
        enforceStrictPiiStripping: true,
        anonymizedPrefix: 'ANON-VM',
        allowDatasetJsonExport: true,
      },
      updatedAt: new Date(),
    })
    .where(eq(platformSettings.settingKey, 'research_anonymization'));

  await db
    .update(users)
    .set({
      displayName: 'Guest Sandbox Learner',
      anonymizedId: 'ANON-VM-014',
      updatedAt: new Date(),
    })
    .where(eq(users.uid, 'research-sandbox-student'));

  const [sandboxRow] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.uid, 'research-sandbox-student'))
    .limit(1);

  if (sandboxRow) {
    await db
      .update(userProfiles)
      .set({
        designation: 'Sandbox Learner',
        academicCode: 'ANON-VM-014',
        updatedAt: new Date(),
      })
      .where(eq(userProfiles.userId, sandboxRow.id));
  }

  await db
    .update(researchExperiments)
    .set({
      methodology:
        'Randomized cross-over viva protocol on Python Programming comparing LangGraph adaptive branching (treatment) against static question-bank progression (control).',
    })
    .where(eq(researchExperiments.name, 'EXP-01: Dynamic Reasoning Pathway vs Fixed-Question Baseline'));
}

async function cleanupSampleAssessmentData() {
  // 1. Remove any seeded or demo sample examination sessions (preserves genuine user sessions where isSampleData = false)
  await db.delete(examinationSessions).where(eq(examinationSessions.isSampleData, true));

  // 2. Check if any genuine non-sample sessions exist
  const genuineSessionCountRows = await db
    .select({ total: count() })
    .from(examinationSessions)
    .where(eq(examinationSessions.isSampleData, false));
  const genuineSessionsCount = Number(genuineSessionCountRows[0]?.total ?? 0);

  if (genuineSessionsCount === 0) {
    // Fresh start: remove pre-seeded mock knowledge graph telemetry until real sessions create genuine concept nodes
    await db.delete(knowledgeGraphEdges);
    await db.delete(knowledgeGraphNodes);
  } else {
    // Only purge pre-seeded static node keys that were NOT dynamically discovered by genuine sessions
    await db
      .delete(knowledgeGraphNodes)
      .where(
        sql`${inArray(knowledgeGraphNodes.nodeKey, LEGACY_STATIC_GRAPH_KEYS)} AND COALESCE(${knowledgeGraphNodes.metadata}->>'dynamicallyDiscovered', 'false') <> 'true'`,
      );
    await db
      .delete(knowledgeGraphEdges)
      .where(inArray(knowledgeGraphEdges.sourceKey, LEGACY_STATIC_GRAPH_KEYS));
  }

  // 3. Recompute experiment aggregates solely from remaining genuine completed sessions
  await updateExperimentAggregates();
}

async function ensureGovernanceDefaults() {
  await normalizeLegacyPolicyLabels();
  await cleanupSampleAssessmentData();

  // 1. Default division
  await db
    .insert(departments)
    .values({
      code: 'CS-AI',
      name: 'Computer Science & AI Assessment Division',
      headName: 'Academic Assessment Board',
      description: 'Computer science and AI-assisted oral reasoning studies.',
    })
    .onConflictDoNothing();

  const [defaultDept] = await db
    .select()
    .from(departments)
    .where(eq(departments.code, 'CS-AI'))
    .limit(1);

  if (defaultDept) {
    await db
      .update(subjects)
      .set({ departmentId: defaultDept.id })
      .where(isNull(subjects.departmentId));
    await db
      .update(users)
      .set({ departmentId: defaultDept.id })
      .where(isNull(users.departmentId));
  }

  // 2. Role permissions & platform settings
  for (const rp of DEFAULT_ROLE_PERMISSIONS) {
    await db
      .insert(rolePermissions)
      .values(rp)
      .onConflictDoNothing();
  }

  for (const setting of DEFAULT_SETTINGS) {
    await db
      .insert(platformSettings)
      .values(setting)
      .onConflictDoNothing();
  }

  // 3. Backfill loginId & profile for any existing users lacking loginId
  const usersWithoutLoginId = await db
    .select()
    .from(users)
    .where(isNull(users.loginId));

  for (const existing of usersWithoutLoginId) {
    const role = (existing.role || 'student') as AccountRole;
    const assignedLoginId = generateLoginId(role, existing.id);
    await db
      .update(users)
      .set({
        loginId: assignedLoginId,
        accountStatus: existing.accountStatus || 'active',
        updatedAt: new Date(),
      })
      .where(eq(users.id, existing.id));

    await db
      .insert(userProfiles)
      .values({
        userId: existing.id,
        designation: existing.uid === 'research-sandbox-student' ? 'Sandbox Learner' : 'Learner',
        academicCode: existing.anonymizedId,
        specialization: 'Python & Systems Reasoning',
      })
      .onConflictDoNothing();
  }

  // 4. Default cohorts if experiments exist and cohorts empty
  const existingCohorts = await db.select({ total: count() }).from(researchCohorts);
  if ((existingCohorts[0]?.total ?? 0) === 0) {
    const [exp] = await db.select().from(researchExperiments).limit(1);
    await db
      .insert(researchCohorts)
      .values([
        {
          code: 'COHORT-VM-2027-A',
          name: 'Cohort A — Adaptive LangGraph Branching',
          experimentId: exp?.id ?? null,
          protocolArm: 'adaptive_pathway',
          targetSize: 30,
          status: 'active',
          documentationNotes: 'Treatment arm receiving dynamic reasoning depth probing and stability checks.',
        },
        {
          code: 'COHORT-VM-2027-B',
          name: 'Cohort B — Fixed-Sequence Control',
          experimentId: exp?.id ?? null,
          protocolArm: 'fixed_baseline',
          targetSize: 30,
          status: 'active',
          documentationNotes: 'Control arm completing static rubric-aligned viva sequences.',
        },
      ])
      .onConflictDoNothing();
  }

  return defaultDept ?? null;
}

async function runSeed(): Promise<void> {
  const defaultDept = await ensureGovernanceDefaults();

  const existingSubjects = await db.select({ total: count() }).from(subjects);
  if ((existingSubjects[0]?.total ?? 0) > 0) {
    return;
  }

  // 1. Seed initial guest sandbox profile (no password, no preloaded scores)
  const [sandboxUser] = await db
    .insert(users)
    .values({
      uid: 'research-sandbox-student',
      loginId: 'VM-STU-2027-0001',
      email: 'sandbox-student@vivamind.edu',
      displayName: 'Guest Sandbox Learner',
      role: 'student',
      accountStatus: 'active',
      departmentId: defaultDept?.id ?? null,
      researchConsent: true,
      anonymizedId: 'ANON-VM-014',
    })
    .onConflictDoNothing()
    .returning();

  const studentUserId = sandboxUser?.id ?? 1;

  await db
    .insert(userProfiles)
    .values({
      userId: studentUserId,
      designation: 'Sandbox Learner',
      academicCode: 'ANON-VM-014',
      specialization: 'Python & Core Computer Science',
    })
    .onConflictDoNothing();

  // 2. Seed Python Programming Subject
  const [pythonSubject] = await db
    .insert(subjects)
    .values({
      code: 'CS-PY-101',
      name: 'Python Programming',
      level: 'Core Track',
      departmentId: defaultDept?.id ?? null,
      description:
        'Python fundamentals, recursion & call stack semantics, object-oriented design, exception hierarchies, and internal data structure mechanics.',
    })
    .returning();

  // 3. Seed 5 Core Python Topics
  const insertedTopics = await db
    .insert(topics)
    .values([
      {
        subjectId: pythonSubject.id,
        name: 'Python Functions',
        slug: 'python-functions',
        description:
          'LEGB scoping, closures, late binding, mutable default arguments, *args/**kwargs, and decorators.',
        difficultyBaseline: 'intermediate',
        orderIndex: 1,
      },
      {
        subjectId: pythonSubject.id,
        name: 'Recursion',
        slug: 'recursion',
        description:
          'Base conditions, stack frame allocation, RecursionError limits, memoization, and structural recursion.',
        difficultyBaseline: 'intermediate',
        orderIndex: 2,
      },
      {
        subjectId: pythonSubject.id,
        name: 'Object-Oriented Programming',
        slug: 'object-oriented-programming',
        description:
          'C3 linearization (MRO), __new__ vs __init__, dunder protocols, descriptors, and composition vs inheritance.',
        difficultyBaseline: 'advanced',
        orderIndex: 3,
      },
      {
        subjectId: pythonSubject.id,
        name: 'Exception Handling',
        slug: 'exception-handling',
        description:
          'BaseException hierarchy, try/except/else/finally semantics, exception chaining (raise from), and context managers.',
        difficultyBaseline: 'intermediate',
        orderIndex: 4,
      },
      {
        subjectId: pythonSubject.id,
        name: 'Data Structures',
        slug: 'data-structures',
        description:
          'Hash table internals for dict/set, hashability invariants, list dynamic array resizing, and shallow vs deep copy.',
        difficultyBaseline: 'intermediate',
        orderIndex: 5,
      },
    ])
    .returning();

  const topicBySlug = Object.fromEntries(insertedTopics.map((t) => [t.slug, t]));

  // 4. Seed Default Evaluation Rubric
  await db.insert(evaluationRubrics).values({
    subjectId: pythonSubject.id,
    name: 'Oral Reasoning & Conceptual Mastery Rubric',
    isActive: true,
    criteria: [
      {
        key: 'conceptual',
        label: 'Conceptual Understanding',
        weight: 0.3,
        maxScore: 25,
        description:
          'Grasps underlying mental models, invariants, and why mechanisms behave the way they do.',
      },
      {
        key: 'logical',
        label: 'Logical Reasoning',
        weight: 0.25,
        maxScore: 25,
        description:
          'Constructs coherent cause-and-effect chains across edge cases and counterfactual scenarios.',
      },
      {
        key: 'technical',
        label: 'Technical Accuracy',
        weight: 0.25,
        maxScore: 25,
        description:
          'Uses accurate Python terminology, runtime semantics, and complexity/memory characteristics.',
      },
      {
        key: 'problemSolving',
        label: 'Problem-Solving & Transfer',
        weight: 0.2,
        maxScore: 25,
        description:
          'Transfers concepts to novel debugging, optimization, or architectural design scenarios.',
      },
    ],
  });

  // 5. Seed Question Bank across all 5 topics
  await db.insert(questions).values([
    {
      subjectId: pythonSubject.id,
      topicId: topicBySlug['recursion'].id,
      prompt: 'What is recursion in Python, and how does Python execute a recursive function call at runtime?',
      expectedConcepts: ['self-invocation', 'base condition', 'call stack frame', 'local namespace'],
      difficultyLevel: 'foundational',
      isStabilityProbe: false,
      createdBy: 'faculty',
    },
    {
      subjectId: pythonSubject.id,
      topicId: topicBySlug['recursion'].id,
      prompt: 'What happens in CPython if a recursive function lacks a reachable base condition?',
      expectedConcepts: ['unbounded stack growth', 'sys.getrecursionlimit', 'RecursionError'],
      difficultyLevel: 'intermediate',
      isStabilityProbe: false,
      createdBy: 'faculty',
    },
    {
      subjectId: pythonSubject.id,
      topicId: topicBySlug['recursion'].id,
      prompt: 'Why does Python not optimize tail recursion automatically, and how would you refactor a deep recursive traversal for production stability?',
      expectedConcepts: ['stack trace preservation', 'no tail call optimization', 'explicit stack or iteration'],
      difficultyLevel: 'advanced',
      isStabilityProbe: true,
      createdBy: 'faculty',
    },
    {
      subjectId: pythonSubject.id,
      topicId: topicBySlug['python-functions'].id,
      prompt: 'Why is using a mutable object such as a list as a default function argument dangerous in Python?',
      expectedConcepts: ['definition-time binding', 'shared mutable state', 'None sentinel pattern'],
      difficultyLevel: 'intermediate',
      isStabilityProbe: false,
      createdBy: 'faculty',
    },
    {
      subjectId: pythonSubject.id,
      topicId: topicBySlug['python-functions'].id,
      prompt: 'Explain how Python resolves variable names using the LEGB rule when a nested closure references an enclosing variable.',
      expectedConcepts: ['Local Enclosing Global Built-in', 'cell objects', 'nonlocal keyword'],
      difficultyLevel: 'intermediate',
      isStabilityProbe: true,
      createdBy: 'faculty',
    },
    {
      subjectId: pythonSubject.id,
      topicId: topicBySlug['object-oriented-programming'].id,
      prompt: 'How does Python determine which method to call in multiple inheritance, and what role does super() play?',
      expectedConcepts: ['MRO', 'C3 linearization', 'cooperative super()', '__mro__'],
      difficultyLevel: 'intermediate',
      isStabilityProbe: false,
      createdBy: 'faculty',
    },
    {
      subjectId: pythonSubject.id,
      topicId: topicBySlug['object-oriented-programming'].id,
      prompt: 'Distinguish between __new__ and __init__ in Python object lifecycle, and give a concrete scenario where overriding __new__ is necessary.',
      expectedConcepts: ['instance allocation', 'instance initialization', 'immutable subclassing or singleton'],
      difficultyLevel: 'advanced',
      isStabilityProbe: true,
      createdBy: 'faculty',
    },
    {
      subjectId: pythonSubject.id,
      topicId: topicBySlug['exception-handling'].id,
      prompt: 'In a try / except / else / finally block, when exactly does the else clause execute compared to finally?',
      expectedConcepts: ['else runs only when no exception', 'finally always runs', 'narrow try scope'],
      difficultyLevel: 'foundational',
      isStabilityProbe: false,
      createdBy: 'faculty',
    },
    {
      subjectId: pythonSubject.id,
      topicId: topicBySlug['exception-handling'].id,
      prompt: 'Why should custom exceptions inherit from Exception rather than BaseException, and how does "raise NewErr from orig" preserve diagnostic context?',
      expectedConcepts: ['KeyboardInterrupt/SystemExit isolation', '__cause__', 'explicit exception chaining'],
      difficultyLevel: 'advanced',
      isStabilityProbe: true,
      createdBy: 'faculty',
    },
    {
      subjectId: pythonSubject.id,
      topicId: topicBySlug['data-structures'].id,
      prompt: 'Why can a tuple be used as a dictionary key in Python while a list cannot, and are all tuples valid dictionary keys?',
      expectedConcepts: ['hashability invariant', '__hash__ and __eq__', 'tuple containing mutable element'],
      difficultyLevel: 'intermediate',
      isStabilityProbe: false,
      createdBy: 'faculty',
    },
    {
      subjectId: pythonSubject.id,
      topicId: topicBySlug['data-structures'].id,
      prompt: 'Explain the difference between shallow copy and deep copy when copying nested Python dictionaries containing lists.',
      expectedConcepts: ['object reference aliasing', 'copy.copy vs copy.deepcopy', 'nested mutation side effects'],
      difficultyLevel: 'intermediate',
      isStabilityProbe: true,
      createdBy: 'faculty',
    },
  ]);

  // 6. Seed Research Experiment Definition (starts at zero until genuine completed assessments exist)
  const [seededExperiment] = await db
    .insert(researchExperiments)
    .values({
      name: 'EXP-01: Dynamic Reasoning Pathway vs Fixed-Question Baseline',
      hypothesis:
        'Adaptive follow-up probing tailored to detected reasoning depth surfaces hidden conceptual misconceptions earlier than fixed question sequences.',
      methodology:
        'Randomized cross-over viva protocol on Python Programming comparing LangGraph adaptive branching (treatment) against static question-bank progression (control).',
      status: 'active',
      adaptiveSessionCount: 0,
      fixedSessionCount: 0,
      metricsSummary: {
        note: 'No empirical sessions recorded yet. Aggregates compute automatically from genuine user-generated assessments.',
        adaptiveAvgScore: 0,
        fixedAvgScore: 0,
        misconceptionsSurfacedPerSession: { adaptive: 0, fixed: 0 },
      },
    })
    .returning();

  await db
    .insert(researchCohorts)
    .values([
      {
        code: 'COHORT-VM-2027-A',
        name: 'Cohort A — Adaptive LangGraph Branching',
        experimentId: seededExperiment?.id ?? null,
        protocolArm: 'adaptive_pathway',
        targetSize: 30,
        status: 'active',
        documentationNotes: 'Treatment arm receiving dynamic reasoning depth probing and stability checks.',
      },
      {
        code: 'COHORT-VM-2027-B',
        name: 'Cohort B — Fixed-Sequence Control',
        experimentId: seededExperiment?.id ?? null,
        protocolArm: 'fixed_baseline',
        targetSize: 30,
        status: 'active',
        documentationNotes: 'Control arm completing static rubric-aligned viva sequences.',
      },
    ])
    .onConflictDoNothing();
}
