import { runStructuredAgent } from '../lib/gemini.ts';
import type { EvaluationAgentOutput, LearningRecommendationOutput } from './types.ts';

const RECOMMENDATION_SCHEMA = {
  type: 'object',
  properties: {
    recommendations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          rationale: { type: 'string' },
          priority: { type: 'string', enum: ['high', 'medium', 'low'] },
          practiceQuestions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                hint: { type: 'string' },
                targetConcept: { type: 'string' },
                difficulty: {
                  type: 'string',
                  enum: ['foundational', 'intermediate', 'advanced', 'transfer'],
                },
              },
              required: ['question', 'hint', 'targetConcept', 'difficulty'],
            },
          },
        },
        required: ['title', 'rationale', 'priority', 'practiceQuestions'],
      },
    },
  },
  required: ['recommendations'],
};

export async function runLearningRecommendationAgent(params: {
  subjectName: string;
  topicName: string;
  evaluation: EvaluationAgentOutput;
  misconceptions: string[];
  knowledgeGaps: string[];
}): Promise<LearningRecommendationOutput> {
  const prompt = `Subject: ${params.subjectName}
Topic: ${params.topicName}
Scores: Conceptual ${params.evaluation.conceptualScore}/25, Logical ${params.evaluation.logicalScore}/25, Technical ${params.evaluation.technicalScore}/25, Problem-Solving ${params.evaluation.problemSolvingScore}/25 (Total ${params.evaluation.totalScore}/100)
Detected Misconceptions: ${params.misconceptions.join('; ') || 'None'}
Knowledge Gaps: ${params.knowledgeGaps.join('; ') || 'None'}

Generate 2 to 3 targeted, actionable learning recommendations with technical oral practice questions and hints.`;

  return runStructuredAgent<LearningRecommendationOutput>({
    systemInstruction:
      'You are the Learning Recommendation Agent. Create personalized, concrete study recommendations and targeted oral practice questions ' +
      'designed to resolve specific misconceptions and strengthen reasoning transfer.',
    prompt,
    schema: RECOMMENDATION_SCHEMA,
    thinkingLevel: 'low',
  });
}
