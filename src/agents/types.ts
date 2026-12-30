export type DifficultyLevel = 'foundational' | 'intermediate' | 'advanced' | 'transfer';
export type ReasoningDepth = 'surface' | 'procedural' | 'mechanistic' | 'transfer';
export type VivaMode = 'adaptive' | 'fixed';

export interface VivaTurnRecord {
  turnIndex: number;
  questionText: string;
  questionType: 'initial' | 'followup' | 'stability_probe';
  difficultyLevel: DifficultyLevel;
  responseText: string;
}

export interface ReasoningAnalysisOutput {
  identifiedConcepts: string[];
  logicalRelationships: Array<{
    from: string;
    relation: string;
    to: string;
  }>;
  reasoningDepth: ReasoningDepth;
  coherenceScore: number;
  strengths: string[];
  missingLinks: string[];
  summary: string;
}

export interface MisconceptionDetectionOutput {
  hasMisconception: boolean;
  misconceptions: Array<{
    conceptName: string;
    misconceptionTitle: string;
    description: string;
    evidenceQuote: string;
    severity: 'low' | 'medium' | 'high';
  }>;
  knowledgeGaps: string[];
}

export interface AdaptiveDifficultyOutput {
  nextDifficulty: DifficultyLevel;
  shouldTriggerStabilityProbe: boolean;
  targetConceptToProbe: string;
  pedagogicalDirective: string;
  rationale: string;
}

export interface ExaminerOutput {
  questionText: string;
  questionType: 'initial' | 'followup' | 'stability_probe';
  targetConcepts: string[];
  interviewerNote: string;
}

export interface EvaluationAgentOutput {
  totalScore: number;
  conceptualScore: number;
  logicalScore: number;
  technicalScore: number;
  problemSolvingScore: number;
  flaggedForFacultyReview: boolean;
  reviewReason: string;
  evidenceList: Array<{
    criterion: string;
    score: number;
    maxScore: number;
    quote: string;
    justification: string;
    flaggedForReview: boolean;
  }>;
}

export interface LearningRecommendationOutput {
  recommendations: Array<{
    title: string;
    rationale: string;
    priority: 'high' | 'medium' | 'low';
    practiceQuestions: Array<{
      question: string;
      hint: string;
      targetConcept: string;
      difficulty: DifficultyLevel;
    }>;
  }>;
}

export interface AgentTraceEntry {
  agentName: string;
  stepOrder: number;
  status: 'completed' | 'skipped' | 'error';
  latencyMs: number;
  inputSummary: Record<string, unknown>;
  outputData: Record<string, unknown>;
}
