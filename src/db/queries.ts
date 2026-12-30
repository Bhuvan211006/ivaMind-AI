import { desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { cosineSimilarity, formatAnonymizedStudentCode } from '../agents/rules.ts';
import type { DifficultyLevel } from '../agents/types.ts';
import {
  generateLoginId,
  isDemoAccount,
  maskEmailForDemoView,
  stripPiiFromResearchRow,
  type AccountRole,
} from '../lib/security.ts';
import { db } from './index.ts';
import {
  accountInvitations,
  agentExecutionRecords,
  auditLogs,
  authSessions,
  departments,
  evaluationRubrics,
  evaluations,
  examinationSessions,
  knowledgeGraphEdges,
  knowledgeGraphNodes,
  learningRecommendations,
  misconceptions,
  platformSettings,
  questions,
  researchCohorts,
  researchExperiments,
  roleAssignments,
  rolePermissions,
  studentResponses,
  subjects,
  topics,
  userProfiles,
  users,
  type RubricCriterion,
} from './schema.ts';

export async function allocateNextLoginId(role: AccountRole): Promise<string> {
  const prefix = generateLoginId(role, 1).slice(0, 12); // e.g. VM-STU-2027-
  const existingUsers = await db
    .select({ loginId: users.loginId })
    .from(users)
    .where(ilike(users.loginId, `${prefix}%`));
  const existingInvites = await db
    .select({ loginId: accountInvitations.loginId })
    .from(accountInvitations)
    .where(ilike(accountInvitations.loginId, `${prefix}%`));

  let maxNum = 0;
  for (const row of [...existingUsers, ...existingInvites]) {
    if (!row.loginId) continue;
    const match = row.loginId.match(/(\d+)$/);
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return generateLoginId(role, maxNum + 1);
}

export function sanitizeUserForClient(
  user: typeof users.$inferSelect,
  profile?: typeof userProfiles.$inferSelect | null,
  department?: typeof departments.$inferSelect | null,
) {
  return {
    id: user.id,
    uid: user.uid,
    loginId: user.loginId,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    accountStatus: user.accountStatus,
    isSuperAdmin: user.isSuperAdmin,
    departmentId: user.departmentId,
    departmentName: department?.name ?? null,
    researchConsent: user.researchConsent,
    anonymizedId: user.anonymizedId,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    isDemoAccount: isDemoAccount(user),
    profile: profile
      ? {
          phone: profile.phone,
          bio: profile.bio,
          designation: profile.designation,
          academicCode: profile.academicCode,
          specialization: profile.specialization,
          preferredVoiceInput: profile.preferredVoiceInput,
        }
      : null,
  };
}

export async function findUserByLoginIdOrEmail(identifier: string) {
  const clean = identifier.trim().toLowerCase();
  if (!clean) return null;
  const rows = await db
    .select()
    .from(users)
    .where(or(ilike(users.loginId, clean), ilike(users.email, clean)))
    .limit(1);
  return rows[0] ?? null;
}

export async function findUserWithProfile(userId: number) {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return null;
  const [profile] = await db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.userId, user.id))
    .limit(1);
  const dept = user.departmentId
    ? (
        await db
          .select()
          .from(departments)
          .where(eq(departments.id, user.departmentId))
          .limit(1)
      )[0] ?? null
    : null;
  return sanitizeUserForClient(user, profile ?? null, dept);
}

export async function hasSuperAdmin(): Promise<boolean> {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(or(eq(users.role, 'super_admin'), eq(users.isSuperAdmin, true)))
    .limit(1);
  return rows.length > 0;
}

export async function createAuditLog(params: {
  actorUserId?: number | null;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}) {
  try {
    await db.insert(auditLogs).values({
      actorUserId: params.actorUserId ?? null,
      actorEmail: params.actorEmail ?? 'system',
      actorRole: params.actorRole ?? 'system',
      action: params.action,
      targetType: params.targetType ?? 'system',
      targetId: params.targetId ?? '',
      details: params.details ?? {},
      ipAddress: params.ipAddress ?? '',
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  displayName?: string;
}) {
  try {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, params.uid))
      .limit(1);

    if (existing[0]) {
      const needsLoginId = !existing[0].loginId;
      const nextLoginId = needsLoginId
        ? await allocateNextLoginId((existing[0].role || 'student') as AccountRole)
        : existing[0].loginId;

      const [updated] = await db
        .update(users)
        .set({
          email: params.email,
          displayName: params.displayName || existing[0].displayName,
          loginId: nextLoginId,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing[0].id))
        .returning();

      await db
        .insert(userProfiles)
        .values({
          userId: updated.id,
          academicCode: updated.anonymizedId,
        })
        .onConflictDoNothing();

      return updated;
    }

    // Check if Firebase email matches a pre-provisioned account in PostgreSQL
    const byEmail = await db
      .select()
      .from(users)
      .where(ilike(users.email, params.email.trim()))
      .limit(1);

    if (byEmail[0]) {
      const [linked] = await db
        .update(users)
        .set({
          uid: params.uid,
          displayName: params.displayName || byEmail[0].displayName,
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(users.id, byEmail[0].id))
        .returning();
      return linked;
    }

    const tempCode = `ANON-VM-${Math.floor(1000 + Math.random() * 9000)}`;
    const nextLoginId = await allocateNextLoginId('student');
    const [defaultDept] = await db.select().from(departments).limit(1);

    const [inserted] = await db
      .insert(users)
      .values({
        uid: params.uid,
        loginId: nextLoginId,
        email: params.email.trim().toLowerCase(),
        displayName: params.displayName || 'VivaMind Learner',
        role: 'student',
        accountStatus: 'active',
        departmentId: defaultDept?.id ?? null,
        researchConsent: true,
        anonymizedId: tempCode,
        lastLoginAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: params.email.trim().toLowerCase() },
      })
      .returning();

    const deterministicAnon = formatAnonymizedStudentCode(inserted.id);
    const [finalUser] = await db
      .update(users)
      .set({ anonymizedId: deterministicAnon })
      .where(eq(users.id, inserted.id))
      .returning();

    await db
      .insert(userProfiles)
      .values({
        userId: finalUser.id,
        designation: 'Learner',
        academicCode: finalUser.anonymizedId,
      })
      .onConflictDoNothing();

    return finalUser;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getBootstrapData(userId: number) {
  try {
    const [
      allSubjects,
      allTopics,
      allRubrics,
      allQuestions,
      userSessions,
      allEvals,
      userMisconceptions,
      userRecommendations,
      experiments,
      kgNodes,
      kgEdges,
    ] = await Promise.all([
      db.select().from(subjects),
      db.select().from(topics).orderBy(topics.orderIndex),
      db.select().from(evaluationRubrics),
      db.select().from(questions).orderBy(desc(questions.createdAt)),
      db
        .select()
        .from(examinationSessions)
        .where(eq(examinationSessions.userId, userId))
        .orderBy(desc(examinationSessions.startedAt)),
      db.select().from(evaluations),
      db
        .select()
        .from(misconceptions)
        .where(eq(misconceptions.userId, userId))
        .orderBy(desc(misconceptions.detectedAt)),
      db
        .select()
        .from(learningRecommendations)
        .where(eq(learningRecommendations.userId, userId))
        .orderBy(desc(learningRecommendations.createdAt)),
      db.select().from(researchExperiments),
      db.select().from(knowledgeGraphNodes),
      db.select().from(knowledgeGraphEdges),
    ]);

    const evalBySession = new Map(allEvals.map((e) => [e.sessionId, e]));
    const topicById = new Map(allTopics.map((t) => [t.id, t]));
    const subjectById = new Map(allSubjects.map((s) => [s.id, s]));

    const enrichedSessions = userSessions.map((s) => ({
      ...s,
      topicName: topicById.get(s.topicId)?.name ?? 'Topic',
      subjectName: subjectById.get(s.subjectId)?.name ?? 'Subject',
      evaluation: evalBySession.get(s.id) ?? null,
    }));

    const examinedTopicIds = new Set(
      userSessions
        .filter((s) => s.questionCount > 0 || s.status === 'completed')
        .map((s) => s.topicId),
    );
    const scopedNodes =
      examinedTopicIds.size === 0
        ? []
        : kgNodes.filter((n) => {
            const ownerId = (n.metadata as Record<string, unknown> | null)?.ownerUserId;
            if (typeof ownerId === 'number') {
              return ownerId === userId;
            }
            return n.topicId !== null && examinedTopicIds.has(n.topicId);
          });
    const scopedKeys = new Set(scopedNodes.map((n) => n.nodeKey));
    const scopedEdges = kgEdges.filter(
      (e) => scopedKeys.has(e.sourceKey) && scopedKeys.has(e.targetKey),
    );

    return {
      subjects: allSubjects,
      topics: allTopics,
      rubrics: allRubrics,
      questions: allQuestions.map((q) => ({
        ...q,
        embedding: undefined,
      })),
      sessions: enrichedSessions,
      misconceptions: userMisconceptions.map((m) => ({
        ...m,
        topicName: topicById.get(m.topicId)?.name ?? 'Topic',
      })),
      recommendations: userRecommendations.map((r) => ({
        ...r,
        topicName: topicById.get(r.topicId)?.name ?? 'Topic',
      })),
      experiments,
      knowledgeGraph: {
        nodes: scopedNodes.map((n) => ({ ...n, embedding: undefined })),
        edges: scopedEdges,
      },
    };
  } catch (error) {
    console.error('Bootstrap query failed:', error);
    throw new Error('Failed to load VivaMind AI workspace data.', { cause: error });
  }
}

export async function getSessionDetails(sessionId: number, userId: number, allowAnyForFaculty = false) {
  try {
    const [session] = await db
      .select()
      .from(examinationSessions)
      .where(eq(examinationSessions.id, sessionId))
      .limit(1);

    if (!session) return null;
    if (!allowAnyForFaculty && session.userId !== userId) {
      return 'FORBIDDEN' as const;
    }

    const [subject] = await db
      .select()
      .from(subjects)
      .where(eq(subjects.id, session.subjectId))
      .limit(1);
    const [topic] = await db
      .select()
      .from(topics)
      .where(eq(topics.id, session.topicId))
      .limit(1);
    const responses = await db
      .select()
      .from(studentResponses)
      .where(eq(studentResponses.sessionId, session.id))
      .orderBy(studentResponses.turnIndex);
    const agentTraces = await db
      .select()
      .from(agentExecutionRecords)
      .where(eq(agentExecutionRecords.sessionId, session.id))
      .orderBy(agentExecutionRecords.id);
    const [evaluation] = await db
      .select()
      .from(evaluations)
      .where(eq(evaluations.sessionId, session.id))
      .limit(1);
    const sessionMisconceptions = await db
      .select()
      .from(misconceptions)
      .where(eq(misconceptions.sessionId, session.id));
    const sessionRecommendations = await db
      .select()
      .from(learningRecommendations)
      .where(eq(learningRecommendations.sessionId, session.id));

    return {
      session,
      subject,
      topic,
      responses,
      agentTraces,
      evaluation: evaluation ?? null,
      misconceptions: sessionMisconceptions,
      recommendations: sessionRecommendations,
    };
  } catch (error) {
    console.error('Session detail query failed:', error);
    throw new Error('Failed to load session details.', { cause: error });
  }
}

export async function findSemanticCandidateQuestion(params: {
  topicId: number;
  queryEmbedding: number[] | null;
  askedQuestions: string[];
  preferredDifficulty: DifficultyLevel;
}) {
  try {
    const bank = await db
      .select()
      .from(questions)
      .where(eq(questions.topicId, params.topicId));

    const askedSet = new Set(params.askedQuestions.map((q) => q.trim().toLowerCase()));
    const available = bank.filter((q) => !askedSet.has(q.prompt.trim().toLowerCase()));
    if (available.length === 0) return null;

    if (params.queryEmbedding) {
      const scored = available
        .map((q) => ({
          question: q,
          sim: q.embedding ? cosineSimilarity(params.queryEmbedding!, q.embedding) : 0,
        }))
        .sort((a, b) => b.sim - a.sim);
      if (scored[0] && scored[0].sim > 0) {
        return scored[0].question;
      }
    }

    const diffMatch = available.find((q) => q.difficultyLevel === params.preferredDifficulty);
    return diffMatch ?? available[0];
  } catch (error) {
    console.error('Semantic retrieval failed:', error);
    return null;
  }
}

export async function updateExperimentAggregates() {
  try {
    const allSessions = await db.select().from(examinationSessions);
    const allEvals = await db.select().from(evaluations);
    const allMisc = await db.select().from(misconceptions);

    const completed = allSessions.filter((s) => s.status === 'completed');
    const adaptive = completed.filter((s) => s.mode === 'adaptive');
    const fixed = completed.filter((s) => s.mode === 'fixed');
    const evalMap = new Map(allEvals.map((e) => [e.sessionId, e.totalScore]));

    const avg = (list: typeof completed) => {
      const scores = list
        .map((s) => evalMap.get(s.id))
        .filter((v): v is number => typeof v === 'number');
      if (scores.length === 0) return 0;
      return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    };

    const adaptiveMiscCount = adaptive.reduce(
      (sum, s) => sum + allMisc.filter((m) => m.sessionId === s.id).length,
      0,
    );
    const fixedMiscCount = fixed.reduce(
      (sum, s) => sum + allMisc.filter((m) => m.sessionId === s.id).length,
      0,
    );

    const [exp] = await db.select().from(researchExperiments).limit(1);
    if (exp) {
      await db
        .update(researchExperiments)
        .set({
          adaptiveSessionCount: adaptive.length,
          fixedSessionCount: fixed.length,
          metricsSummary: {
            note: 'Live observational aggregates from pilot sessions. Hypotheses remain unproven until controlled cohort evaluation completes.',
            adaptiveAvgScore: avg(adaptive),
            fixedAvgScore: avg(fixed),
            misconceptionsSurfacedPerSession: {
              adaptive: adaptive.length ? Number((adaptiveMiscCount / adaptive.length).toFixed(2)) : 0,
              fixed: fixed.length ? Number((fixedMiscCount / fixed.length).toFixed(2)) : 0,
            },
          },
        })
        .where(eq(researchExperiments.id, exp.id));
    }
  } catch (error) {
    console.error('Failed updating experiment aggregates:', error);
  }
}

export async function getFacultyReviewList(options?: { demoViewer?: boolean }) {
  try {
    const sessions = await db
      .select()
      .from(examinationSessions)
      .orderBy(desc(examinationSessions.startedAt));
    const allUsers = await db.select().from(users);
    const allTopics = await db.select().from(topics);
    const allEvals = await db.select().from(evaluations);
    const allMisc = await db.select().from(misconceptions);

    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const topicMap = new Map(allTopics.map((t) => [t.id, t]));
    const evalMap = new Map(allEvals.map((e) => [e.sessionId, e]));

    return sessions.map((s) => {
      const owner = userMap.get(s.userId);
      const isIsolatedSample = s.isSampleData || isDemoAccount(owner) || owner?.uid === 'research-sandbox-student';
      const hideRealPii = Boolean(options?.demoViewer) && !isIsolatedSample;
      return {
        ...s,
        studentAnonymizedId: owner?.anonymizedId ?? 'ANON',
        studentDisplayName: hideRealPii
          ? `Assessment Participant (${owner?.anonymizedId ?? 'ANON'})`
          : (owner?.displayName ?? 'Student'),
        studentLoginId: hideRealPii ? null : (owner?.loginId ?? null),
        topicName: topicMap.get(s.topicId)?.name ?? 'Topic',
        evaluation: evalMap.get(s.id) ?? null,
        misconceptionCount: allMisc.filter((m) => m.sessionId === s.id).length,
      };
    });
  } catch (error) {
    console.error('Faculty review list failed:', error);
    throw new Error('Failed to load faculty review sessions.', { cause: error });
  }
}

export async function getAdminGovernanceData(options?: { demoViewer?: boolean }) {
  const [
    allUsers,
    allProfiles,
    allDepts,
    allSubjects,
    allPermissions,
    allAssignments,
    recentAudits,
    allSettings,
    activeSessions,
  ] = await Promise.all([
    db.select().from(users).orderBy(desc(users.createdAt)),
    db.select().from(userProfiles),
    db.select().from(departments).orderBy(departments.code),
    db.select().from(subjects).orderBy(subjects.code),
    db.select().from(rolePermissions),
    db.select().from(roleAssignments).orderBy(desc(roleAssignments.assignedAt)),
    db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(120),
    db.select().from(platformSettings),
    db
      .select()
      .from(authSessions)
      .where(isNull(authSessions.revokedAt))
      .orderBy(desc(authSessions.createdAt))
      .limit(100),
  ]);

  const profileMap = new Map(allProfiles.map((p) => [p.userId, p]));
  const deptMap = new Map(allDepts.map((d) => [d.id, d]));
  const demoViewer = Boolean(options?.demoViewer);

  const visibleUsers = demoViewer
    ? allUsers.filter((u) => u.role !== 'super_admin' && !u.isSuperAdmin)
    : allUsers;

  const sanitizedUsers = visibleUsers.map((u) => {
    const sanitized = sanitizeUserForClient(
      u,
      profileMap.get(u.id) ?? null,
      u.departmentId ? deptMap.get(u.departmentId) ?? null : null,
    );
    if (demoViewer && !isDemoAccount(u) && u.uid !== 'research-sandbox-student') {
      return {
        ...sanitized,
        email: maskEmailForDemoView(sanitized.email),
        displayName: `Portal ${u.role.charAt(0).toUpperCase() + u.role.slice(1)} (${u.anonymizedId})`,
        profile: null,
      };
    }
    return sanitized;
  });

  const sanitizedAudits = demoViewer
    ? recentAudits.map((log) => ({
        ...log,
        actorEmail:
          log.actorEmail.endsWith('.demo') || log.actorEmail === 'system'
            ? log.actorEmail
            : maskEmailForDemoView(log.actorEmail),
        ipAddress: log.ipAddress ? 'protected' : '',
      }))
    : recentAudits;

  return {
    users: sanitizedUsers,
    departments: allDepts,
    subjects: allSubjects,
    rolePermissions: allPermissions,
    roleAssignments: allAssignments,
    auditLogs: sanitizedAudits,
    platformSettings: allSettings,
    activeSessionCount: activeSessions.filter((s) => s.expiresAt > new Date()).length,
  };
}

export async function getResearcherAnonymizedData() {
  const [
    allSessions,
    allUsers,
    allTopics,
    allEvals,
    allMisc,
    experiments,
    cohorts,
    kgNodes,
    kgEdges,
  ] = await Promise.all([
    db.select().from(examinationSessions).orderBy(desc(examinationSessions.startedAt)),
    db.select({ id: users.id, anonymizedId: users.anonymizedId, researchConsent: users.researchConsent }).from(users),
    db.select().from(topics).orderBy(topics.orderIndex),
    db.select().from(evaluations),
    db.select().from(misconceptions),
    db.select().from(researchExperiments).orderBy(desc(researchExperiments.createdAt)),
    db.select().from(researchCohorts).orderBy(desc(researchCohorts.createdAt)),
    db.select().from(knowledgeGraphNodes),
    db.select().from(knowledgeGraphEdges),
  ]);

  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const topicMap = new Map(allTopics.map((t) => [t.id, t]));
  const evalMap = new Map(allEvals.map((e) => [e.sessionId, e]));

  const records = allSessions
    .filter((s) => s.researchConsent)
    .map((s) => {
      const ev = evalMap.get(s.id) ?? null;
      return stripPiiFromResearchRow({
        id: s.id,
        studentAnonymizedId: userMap.get(s.userId)?.anonymizedId ?? 'ANON-PARTICIPANT',
        topicName: topicMap.get(s.topicId)?.name ?? 'Topic',
        mode: s.mode,
        experimentGroup: s.experimentGroup,
        status: s.status,
        questionCount: s.questionCount,
        isSampleData: s.isSampleData,
        evaluation: ev ? (ev as unknown as Record<string, unknown>) : null,
        misconceptionCount: allMisc.filter((m) => m.sessionId === s.id).length,
        startedAt: s.startedAt,
        endedAt: s.endedAt,
      });
    });

  const topicBreakdown = allTopics.map((topic) => {
    const topicSessions = records.filter((r) => r.topicName === topic.name);
    const scored = topicSessions.filter((r) => typeof r.totalScore === 'number');
    const avgScore = scored.length
      ? Math.round(scored.reduce((a, b) => a + (b.totalScore ?? 0), 0) / scored.length)
      : 0;
    const topicMisc = allMisc.filter((m) => m.topicId === topic.id).length;
    return {
      topicId: topic.id,
      topicName: topic.name,
      sessionCount: topicSessions.length,
      avgScore,
      misconceptionCount: topicMisc,
    };
  });

  const misconceptionStats = Object.values(
    allMisc.reduce<
      Record<
        string,
        {
          misconceptionTitle: string;
          conceptName: string;
          severity: string;
          occurrences: number;
          resolvedCount: number;
        }
      >
    >((acc, m) => {
      const key = m.misconceptionTitle;
      if (!acc[key]) {
        acc[key] = {
          misconceptionTitle: m.misconceptionTitle,
          conceptName: m.conceptName,
          severity: m.severity,
          occurrences: 0,
          resolvedCount: 0,
        };
      }
      acc[key].occurrences += 1;
      if (m.resolved) acc[key].resolvedCount += 1;
      return acc;
    }, {}),
  );

  return {
    records,
    experiments,
    cohorts,
    topicBreakdown,
    misconceptionStats,
    knowledgeGraph: {
      nodes: kgNodes.map((n) => ({
        id: n.id,
        topicId: n.topicId,
        nodeKey: n.nodeKey,
        label: n.label,
        nodeType: n.nodeType,
        masteryScore: n.masteryScore,
        stabilityScore: n.stabilityScore,
      })),
      edges: kgEdges,
    },
  };
}

export async function updateRubricCriteria(rubricId: number, criteria: RubricCriterion[]) {
  try {
    const [updated] = await db
      .update(evaluationRubrics)
      .set({ criteria, updatedAt: new Date() })
      .where(eq(evaluationRubrics.id, rubricId))
      .returning();
    return updated;
  } catch (error) {
    console.error('Failed updating rubric:', error);
    throw new Error('Failed to update evaluation rubric.', { cause: error });
  }
}

export async function upsertDynamicKnowledgeConcept(params: {
  userId?: number;
  subjectId: number;
  topicId: number;
  conceptName: string;
  isMisconception?: boolean;
  deltaMastery: number;
  embedding?: number[] | null;
}) {
  try {
    const slug = params.conceptName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 48);
    const ownerSuffix = params.userId ? `_u${params.userId}` : '';
    const nodeKey = `${params.isMisconception ? 'misconception' : 'concept'}_${slug}${ownerSuffix}`;
    const existing = await db
      .select()
      .from(knowledgeGraphNodes)
      .where(eq(knowledgeGraphNodes.nodeKey, nodeKey))
      .limit(1);

    if (existing[0]) {
      const nextMastery = Math.max(
        0.1,
        Math.min(0.99, Number((existing[0].masteryScore + params.deltaMastery).toFixed(2))),
      );
      await db
        .update(knowledgeGraphNodes)
        .set({
          masteryScore: nextMastery,
          stabilityScore: Math.max(
            0.1,
            Math.min(0.99, Number((existing[0].stabilityScore + params.deltaMastery * 0.7).toFixed(2))),
          ),
        })
        .where(eq(knowledgeGraphNodes.id, existing[0].id));
    } else {
      const formattedLabel = params.conceptName.replace(/\b[a-z]/g, (c) => c.toUpperCase());
      await db.insert(knowledgeGraphNodes).values({
        subjectId: params.subjectId,
        topicId: params.topicId,
        nodeKey,
        label: formattedLabel,
        nodeType: params.isMisconception ? 'misconception' : 'concept',
        masteryScore: params.isMisconception ? 0.35 : 0.65,
        stabilityScore: params.isMisconception ? 0.3 : 0.55,
        embedding: params.embedding ?? null,
        metadata: {
          dynamicallyDiscovered: true,
          ...(params.userId ? { ownerUserId: params.userId } : {}),
        },
      });
    }
  } catch (error) {
    console.warn('Knowledge graph node update skipped:', error);
  }
}

export async function verifyDatabaseHealth() {
  await db.execute(sql`SELECT 1`);
}
