import type { DifficultyLevel, ReasoningDepth } from './types';

const DIFFICULTY_LADDER: DifficultyLevel[] = [
  'foundational',
  'intermediate',
  'advanced',
  'transfer',
];

export function computeNextDifficulty(params: {
  currentDifficulty: DifficultyLevel;
  coherenceScore: number;
  reasoningDepth: ReasoningDepth;
  hasHighSeverityMisconception: boolean;
  mode: 'adaptive' | 'fixed';
}): DifficultyLevel {
  if (params.mode === 'fixed') {
    return params.currentDifficulty;
  }

  const currentIdx = DIFFICULTY_LADDER.indexOf(params.currentDifficulty);
  const safeIdx = currentIdx === -1 ? 0 : currentIdx;

  if (params.hasHighSeverityMisconception || params.coherenceScore < 45) {
    return DIFFICULTY_LADDER[Math.max(0, safeIdx - 1)];
  }

  if (
    params.coherenceScore >= 78 &&
    (params.reasoningDepth === 'mechanistic' || params.reasoningDepth === 'transfer')
  ) {
    return DIFFICULTY_LADDER[Math.min(DIFFICULTY_LADDER.length - 1, safeIdx + 1)];
  }

  if (params.coherenceScore >= 65 && safeIdx === 0) {
    return 'intermediate';
  }

  return DIFFICULTY_LADDER[safeIdx];
}

export function shouldProbeStability(params: {
  turnCount: number;
  mode: 'adaptive' | 'fixed';
  previouslyTestedConceptsCount: number;
  coherenceScore: number;
}): boolean {
  if (params.mode === 'fixed') return false;
  return (
    params.turnCount >= 2 &&
    params.turnCount % 2 === 0 &&
    params.previouslyTestedConceptsCount > 0 &&
    params.coherenceScore >= 55
  );
}

export function clampRubricScores(scores: {
  conceptualScore: number;
  logicalScore: number;
  technicalScore: number;
  problemSolvingScore: number;
}): {
  conceptualScore: number;
  logicalScore: number;
  technicalScore: number;
  problemSolvingScore: number;
  totalScore: number;
} {
  const clamp = (n: number) => Math.max(0, Math.min(25, Math.round(Number.isFinite(n) ? n : 0)));
  const conceptualScore = clamp(scores.conceptualScore);
  const logicalScore = clamp(scores.logicalScore);
  const technicalScore = clamp(scores.technicalScore);
  const problemSolvingScore = clamp(scores.problemSolvingScore);
  return {
    conceptualScore,
    logicalScore,
    technicalScore,
    problemSolvingScore,
    totalScore: conceptualScore + logicalScore + technicalScore + problemSolvingScore,
  };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function formatAnonymizedStudentCode(userId: number): string {
  const padded = String(userId).padStart(4, '0');
  return `ANON-VM-${padded}`;
}

export function selectNonRepetitiveQuestion<T extends { prompt: string; difficultyLevel: string }>(
  bank: T[],
  askedQuestions: string[],
  preferredDifficulty: DifficultyLevel,
): T | null {
  const normalizedAsked = new Set(askedQuestions.map((q) => q.trim().toLowerCase()));
  const unasked = bank.filter((q) => !normalizedAsked.has(q.prompt.trim().toLowerCase()));
  if (unasked.length === 0) return null;
  const exactMatch = unasked.find((q) => q.difficultyLevel === preferredDifficulty);
  return exactMatch ?? unasked[0];
}
