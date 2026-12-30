import { runStructuredAgent } from '../lib/gemini.ts';
import { computeNextDifficulty, shouldProbeStability } from './rules.ts';
import type {
  AdaptiveDifficultyOutput,
  DifficultyLevel,
  MisconceptionDetectionOutput,
  ReasoningAnalysisOutput,
  VivaMode,
} from './types.ts';

const ADAPTIVE_SCHEMA = {
  type: 'object',
  properties: {
    targetConceptToProbe: { type: 'string' },
    pedagogicalDirective: { type: 'string' },
    rationale: { type: 'string' },
  },
  required: ['targetConceptToProbe', 'pedagogicalDirective', 'rationale'],
};

export async function runAdaptiveDifficultyAgent(params: {
  topicName: string;
  mode: VivaMode;
  currentDifficulty: DifficultyLevel;
  turnCount: number;
  previouslyTestedConcepts: string[];
  askedQuestions: string[];
  reasoningAnalysis: ReasoningAnalysisOutput;
  misconceptions: MisconceptionDetectionOutput;
}): Promise<AdaptiveDifficultyOutput> {
  const hasHighSeverity = params.misconceptions.misconceptions.some(
    (m) => m.severity === 'high',
  );

  const nextDifficulty = computeNextDifficulty({
    currentDifficulty: params.currentDifficulty,
    coherenceScore: params.reasoningAnalysis.coherenceScore,
    reasoningDepth: params.reasoningAnalysis.reasoningDepth,
    hasHighSeverityMisconception: hasHighSeverity,
    mode: params.mode,
  });

  const triggerStability = shouldProbeStability({
    turnCount: params.turnCount,
    mode: params.mode,
    previouslyTestedConceptsCount: params.previouslyTestedConcepts.length,
    coherenceScore: params.reasoningAnalysis.coherenceScore,
  });

  if (params.mode === 'fixed') {
    return {
      nextDifficulty,
      shouldTriggerStabilityProbe: false,
      targetConceptToProbe: params.topicName,
      pedagogicalDirective:
        'Fixed-question research control mode: advance sequentially to the next unasked question-bank item without adaptive branching.',
      rationale: 'Control arm maintains standardized question progression for experimental comparison.',
    };
  }

  const prompt = `Topic: ${params.topicName}
Turn Count Completed: ${params.turnCount}
Computed Next Difficulty: ${nextDifficulty}
Trigger Knowledge Stability Probe: ${triggerStability}
Previously Tested Concepts: ${params.previouslyTestedConcepts.join(', ') || 'None'}
Reasoning Depth: ${params.reasoningAnalysis.reasoningDepth} (Coherence ${params.reasoningAnalysis.coherenceScore}/100)
Missing Links: ${params.reasoningAnalysis.missingLinks.join('; ') || 'None'}
Detected Misconceptions: ${params.misconceptions.misconceptions.map((m) => m.misconceptionTitle).join('; ') || 'None'}
Already Asked Questions: ${params.askedQuestions.join(' | ')}

Determine the exact pedagogical focus for the next viva question without repeating prior angles.`;

  const aiPlan = await runStructuredAgent<{
    targetConceptToProbe: string;
    pedagogicalDirective: string;
    rationale: string;
  }>({
    systemInstruction:
      'You are the Adaptive Difficulty Agent. Plan the next pedagogical step in an adaptive oral viva. ' +
      'If misconceptions were detected, direct the Examiner to surface and challenge that misconception via a concrete scenario. ' +
      'If Trigger Knowledge Stability Probe is true, select a previously tested concept and direct the Examiner to test transfer in a fresh context. ' +
      'Never repeat previously asked questions.',
    prompt,
    schema: ADAPTIVE_SCHEMA,
    thinkingLevel: 'low',
  });

  return {
    nextDifficulty,
    shouldTriggerStabilityProbe: triggerStability,
    ...aiPlan,
  };
}
