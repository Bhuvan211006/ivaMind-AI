import { runStructuredAgent } from '../lib/gemini.ts';
import { clampRubricScores } from './rules.ts';
import type { RubricCriterion } from '../db/schema.ts';
import type { EvaluationAgentOutput, VivaTurnRecord } from './types.ts';

const EVALUATION_SCHEMA = {
  type: 'object',
  properties: {
    conceptualScore: { type: 'integer' },
    logicalScore: { type: 'integer' },
    technicalScore: { type: 'integer' },
    problemSolvingScore: { type: 'integer' },
    flaggedForFacultyReview: { type: 'boolean' },
    reviewReason: { type: 'string' },
    evidenceList: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          criterion: { type: 'string' },
          score: { type: 'integer' },
          maxScore: { type: 'integer' },
          quote: { type: 'string' },
          justification: { type: 'string' },
          flaggedForReview: { type: 'boolean' },
        },
        required: [
          'criterion',
          'score',
          'maxScore',
          'quote',
          'justification',
          'flaggedForReview',
        ],
      },
    },
  },
  required: [
    'conceptualScore',
    'logicalScore',
    'technicalScore',
    'problemSolvingScore',
    'flaggedForFacultyReview',
    'reviewReason',
    'evidenceList',
  ],
};

export async function runEvaluationAgent(params: {
  subjectName: string;
  topicName: string;
  rubricCriteria: RubricCriterion[];
  turns: VivaTurnRecord[];
  misconceptionsDetected: string[];
}): Promise<EvaluationAgentOutput> {
  const transcript = params.turns
    .map(
      (t) =>
        `Turn ${t.turnIndex} (${t.questionType}, ${t.difficultyLevel}):\nExaminer: ${t.questionText}\nStudent: ${t.responseText}`,
    )
    .join('\n\n');

  const rubricText = params.rubricCriteria
    .map((c) => `- ${c.label} (max ${c.maxScore}): ${c.description}`)
    .join('\n');

  const prompt = `Subject: ${params.subjectName}
Topic: ${params.topicName}
Active Faculty Rubric (0-25 per criterion, total 0-100):
${rubricText}

Detected Misconceptions: ${params.misconceptionsDetected.join('; ') || 'None'}

Full Viva Transcript:
${transcript}

Score each rubric criterion out of 25, attach a verbatim quote from the student transcript as supporting evidence for every criterion, and set flaggedForFacultyReview=true if the transcript is too brief (<2 substantive turns), borderline, ambiguous, or contains severe unresolved contradictions requiring human faculty review.`;

  const raw = await runStructuredAgent<Omit<EvaluationAgentOutput, 'totalScore'>>({
    systemInstruction:
      'You are the Explainable Evaluation Agent. Every score MUST be grounded in verbatim evidence quotes from the student’s answers and mapped transparently to the faculty rubric. ' +
      'ETHICS RULES: Do not evaluate tone, confidence, phrasing polish, or writing style. Only assess conceptual correctness, logical coherence, technical precision, and transfer reasoning. ' +
      'Flag uncertain or ambiguous assessments for human faculty review; never treat AI scoring as final high-stakes judgment.',
    prompt,
    schema: EVALUATION_SCHEMA,
    thinkingLevel: 'medium',
  });

  const clamped = clampRubricScores(raw);
  const flaggedByShortSession = params.turns.length < 2;

  return {
    ...raw,
    ...clamped,
    flaggedForFacultyReview: raw.flaggedForFacultyReview || flaggedByShortSession,
    reviewReason: flaggedByShortSession
      ? `${raw.reviewReason} (Short examination transcript: fewer than 2 turns — human faculty review recommended.)`.trim()
      : raw.reviewReason,
    evidenceList: raw.evidenceList.map((item) => ({
      ...item,
      maxScore: 25,
      score: Math.max(0, Math.min(25, Math.round(item.score))),
    })),
  };
}
