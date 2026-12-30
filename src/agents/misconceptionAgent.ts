import { runStructuredAgent } from '../lib/gemini.ts';
import type { MisconceptionDetectionOutput, ReasoningAnalysisOutput } from './types.ts';

const MISCONCEPTION_SCHEMA = {
  type: 'object',
  properties: {
    hasMisconception: { type: 'boolean' },
    misconceptions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          conceptName: { type: 'string' },
          misconceptionTitle: { type: 'string' },
          description: { type: 'string' },
          evidenceQuote: { type: 'string' },
          severity: { type: 'string', enum: ['low', 'medium', 'high'] },
        },
        required: [
          'conceptName',
          'misconceptionTitle',
          'description',
          'evidenceQuote',
          'severity',
        ],
      },
    },
    knowledgeGaps: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: ['hasMisconception', 'misconceptions', 'knowledgeGaps'],
};

export async function runMisconceptionDetectionAgent(params: {
  subjectName: string;
  topicName: string;
  questionText: string;
  studentResponse: string;
  reasoningAnalysis: ReasoningAnalysisOutput;
}): Promise<MisconceptionDetectionOutput> {
  const prompt = `Subject: ${params.subjectName}
Topic: ${params.topicName}
Question: ${params.questionText}
Student Response: "${params.studentResponse}"
Reasoning Summary: ${params.reasoningAnalysis.summary}
Missing Links Noted: ${params.reasoningAnalysis.missingLinks.join('; ') || 'None'}

Identify any false assumptions, conflated concepts, or recurring knowledge gaps. Only report genuine conceptual misconceptions backed by an exact substring quote from the student response.`;

  return runStructuredAgent<MisconceptionDetectionOutput>({
    systemInstruction:
      'You are the Misconception Detection Agent. Your job is to detect incorrect mental models, ' +
      'conflated runtime mechanisms, or edge-case blind spots in technical computer science explanations. ' +
      'Every reported misconception MUST include a verbatim evidenceQuote from the student response. ' +
      'If the student response is merely brief or incomplete without stating something false, put omissions in knowledgeGaps rather than fabricating misconceptions.',
    prompt,
    schema: MISCONCEPTION_SCHEMA,
    thinkingLevel: 'low',
  });
}
