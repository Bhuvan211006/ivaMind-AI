import { runStructuredAgent } from '../lib/gemini.ts';
import type { ReasoningAnalysisOutput } from './types.ts';

const REASONING_SCHEMA = {
  type: 'object',
  properties: {
    identifiedConcepts: {
      type: 'array',
      items: { type: 'string' },
    },
    logicalRelationships: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          from: { type: 'string' },
          relation: { type: 'string' },
          to: { type: 'string' },
        },
        required: ['from', 'relation', 'to'],
      },
    },
    reasoningDepth: {
      type: 'string',
      enum: ['surface', 'procedural', 'mechanistic', 'transfer'],
    },
    coherenceScore: { type: 'integer' },
    strengths: {
      type: 'array',
      items: { type: 'string' },
    },
    missingLinks: {
      type: 'array',
      items: { type: 'string' },
    },
    summary: { type: 'string' },
  },
  required: [
    'identifiedConcepts',
    'logicalRelationships',
    'reasoningDepth',
    'coherenceScore',
    'strengths',
    'missingLinks',
    'summary',
  ],
};

export async function runReasoningAnalysisAgent(params: {
  subjectName: string;
  topicName: string;
  questionText: string;
  studentResponse: string;
}): Promise<ReasoningAnalysisOutput> {
  const prompt = `Subject: ${params.subjectName}
Topic: ${params.topicName}
Examiner Question: ${params.questionText}
Student Explanation: ${params.studentResponse}

Analyze the student's conceptual reasoning structure.`;

  return runStructuredAgent<ReasoningAnalysisOutput>({
    systemInstruction:
      'You are the Reasoning Analysis Agent in an academic oral examination system. ' +
      'Extract exact computer science concepts, cause-and-effect logical relationships, reasoning depth ' +
      '(surface = keyword recall only, procedural = describes steps, mechanistic = explains runtime/memory mechanics, transfer = applies invariants across contexts), ' +
      'and a coherenceScore from 0 to 100 based strictly on conceptual substance. ' +
      'ETHICS RULE: Never infer intelligence from writing polish, grammar, or confidence; evaluate only technical reasoning.',
    prompt,
    schema: REASONING_SCHEMA,
    thinkingLevel: 'low',
  });
}
