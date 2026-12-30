import { runStructuredAgent } from '../lib/gemini.ts';
import type {
  AdaptiveDifficultyOutput,
  DifficultyLevel,
  ExaminerOutput,
  VivaTurnRecord,
} from './types.ts';

const EXAMINER_SCHEMA = {
  type: 'object',
  properties: {
    questionText: { type: 'string' },
    questionType: {
      type: 'string',
      enum: ['initial', 'followup', 'stability_probe'],
    },
    targetConcepts: {
      type: 'array',
      items: { type: 'string' },
    },
    interviewerNote: { type: 'string' },
  },
  required: ['questionText', 'questionType', 'targetConcepts', 'interviewerNote'],
};

export async function runExaminerAgent(params: {
  subjectName: string;
  topicName: string;
  topicDescription: string;
  difficulty: DifficultyLevel;
  history: VivaTurnRecord[];
  adaptivePlan?: AdaptiveDifficultyOutput;
  candidateBankQuestion?: string | null;
}): Promise<ExaminerOutput> {
  const isFirstTurn = params.history.length === 0;

  if (isFirstTurn) {
    const prompt = `Subject: ${params.subjectName}
Topic: ${params.topicName} (${params.topicDescription})
Target Difficulty: ${params.difficulty}
Reference Curriculum Question (adapt or refine into a crisp oral viva opener): ${params.candidateBankQuestion ?? 'Open with a foundational conceptual question on this topic.'}

Generate the opening oral viva question for the learner. Keep it concise, precise, and thought-provoking (1-2 sentences).`;

    const res = await runStructuredAgent<ExaminerOutput>({
      systemInstruction:
        'You are the Examiner Agent conducting a rigorous yet fair technical oral viva examination. ' +
        'Ask clear, single-focus questions that invite mechanistic explanation rather than yes/no answers.',
      prompt,
      schema: EXAMINER_SCHEMA,
      thinkingLevel: 'low',
    });

    return {
      ...res,
      questionType: 'initial',
    };
  }

  const lastTurn = params.history[params.history.length - 1];
  const historySummary = params.history
    .map(
      (h) =>
        `Turn ${h.turnIndex} [${h.questionType} | ${h.difficultyLevel}]\nQ: ${h.questionText}\nA: ${h.responseText}`,
    )
    .join('\n\n');

  const prompt = `Subject: ${params.subjectName}
Topic: ${params.topicName}
Target Difficulty: ${params.adaptivePlan?.nextDifficulty ?? params.difficulty}
Stability Probe Requested: ${params.adaptivePlan?.shouldTriggerStabilityProbe ? 'YES' : 'NO'}
Pedagogical Directive: ${params.adaptivePlan?.pedagogicalDirective ?? 'Follow up directly on the student response.'}
Target Concept: ${params.adaptivePlan?.targetConceptToProbe ?? params.topicName}
${params.candidateBankQuestion ? `Candidate Semantic Question from Bank: ${params.candidateBankQuestion}` : ''}

Conversation History:
${historySummary}

Generate the next viva question. CRITICAL: The follow-up question MUST explicitly build upon or challenge the student's latest response ("${lastTurn.responseText.slice(0, 220)}") without repeating any earlier question.`;

  const res = await runStructuredAgent<ExaminerOutput>({
    systemInstruction:
      'You are the Examiner Agent in VivaMind AI. Conduct a dynamic oral examination where each follow-up directly depends on the student’s previous reasoning. ' +
      'If Stability Probe Requested is YES, revisit an earlier concept from a fresh counterfactual or debugging angle and set questionType to "stability_probe". ' +
      'Otherwise set questionType to "followup". Keep the question crisp (1-2 sentences) and focused.',
    prompt,
    schema: EXAMINER_SCHEMA,
    thinkingLevel: 'low',
  });

  return {
    ...res,
    questionType: params.adaptivePlan?.shouldTriggerStabilityProbe
      ? 'stability_probe'
      : 'followup',
  };
}
