import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import type { RubricCriterion } from '../db/schema.ts';
import { runAdaptiveDifficultyAgent } from './adaptiveDifficultyAgent.ts';
import { runEvaluationAgent } from './evaluationAgent.ts';
import { runExaminerAgent } from './examinerAgent.ts';
import { runMisconceptionDetectionAgent } from './misconceptionAgent.ts';
import { runReasoningAnalysisAgent } from './reasoningAgent.ts';
import { runLearningRecommendationAgent } from './recommendationAgent.ts';
import type {
  AdaptiveDifficultyOutput,
  AgentTraceEntry,
  DifficultyLevel,
  EvaluationAgentOutput,
  ExaminerOutput,
  LearningRecommendationOutput,
  MisconceptionDetectionOutput,
  ReasoningAnalysisOutput,
  VivaMode,
  VivaTurnRecord,
} from './types.ts';

const TurnGraphAnnotation = Annotation.Root({
  subjectName: Annotation<string>(),
  topicName: Annotation<string>(),
  topicDescription: Annotation<string>(),
  mode: Annotation<VivaMode>(),
  currentDifficulty: Annotation<DifficultyLevel>(),
  history: Annotation<VivaTurnRecord[]>(),
  latestQuestion: Annotation<string>(),
  latestAnswer: Annotation<string>(),
  previouslyTestedConcepts: Annotation<string[]>(),
  askedQuestions: Annotation<string[]>(),
  candidateBankQuestion: Annotation<string | null>(),
  reasoningAnalysis: Annotation<ReasoningAnalysisOutput | null>(),
  misconceptionDetection: Annotation<MisconceptionDetectionOutput | null>(),
  adaptivePlan: Annotation<AdaptiveDifficultyOutput | null>(),
  nextExaminerPrompt: Annotation<ExaminerOutput | null>(),
  traces: Annotation<AgentTraceEntry[]>({
    reducer: (prev, next) => [...prev, ...next],
    default: () => [],
  }),
});

const turnGraphBuilder = new StateGraph(TurnGraphAnnotation)
  .addNode('reasoning_analysis', async (state) => {
    const start = Date.now();
    const result = await runReasoningAnalysisAgent({
      subjectName: state.subjectName,
      topicName: state.topicName,
      questionText: state.latestQuestion,
      studentResponse: state.latestAnswer,
    });
    return {
      reasoningAnalysis: result,
      traces: [
        {
          agentName: 'Reasoning Analysis Agent',
          stepOrder: 1,
          status: 'completed',
          latencyMs: Date.now() - start,
          inputSummary: { question: state.latestQuestion, answerLength: state.latestAnswer.length },
          outputData: result as unknown as Record<string, unknown>,
        },
      ],
    };
  })
  .addNode('misconception_detection', async (state) => {
    const start = Date.now();
    const result = await runMisconceptionDetectionAgent({
      subjectName: state.subjectName,
      topicName: state.topicName,
      questionText: state.latestQuestion,
      studentResponse: state.latestAnswer,
      reasoningAnalysis: state.reasoningAnalysis!,
    });
    return {
      misconceptionDetection: result,
      traces: [
        {
          agentName: 'Misconception Detection Agent',
          stepOrder: 2,
          status: 'completed',
          latencyMs: Date.now() - start,
          inputSummary: {
            concepts: state.reasoningAnalysis?.identifiedConcepts ?? [],
            missingLinks: state.reasoningAnalysis?.missingLinks ?? [],
          },
          outputData: result as unknown as Record<string, unknown>,
        },
      ],
    };
  })
  .addNode('adaptive_difficulty', async (state) => {
    const start = Date.now();
    const result = await runAdaptiveDifficultyAgent({
      topicName: state.topicName,
      mode: state.mode,
      currentDifficulty: state.currentDifficulty,
      turnCount: state.history.length,
      previouslyTestedConcepts: state.previouslyTestedConcepts,
      askedQuestions: state.askedQuestions,
      reasoningAnalysis: state.reasoningAnalysis!,
      misconceptions: state.misconceptionDetection!,
    });
    return {
      adaptivePlan: result,
      traces: [
        {
          agentName: 'Adaptive Difficulty Agent',
          stepOrder: 3,
          status: 'completed',
          latencyMs: Date.now() - start,
          inputSummary: {
            mode: state.mode,
            currentDifficulty: state.currentDifficulty,
            coherenceScore: state.reasoningAnalysis?.coherenceScore ?? 0,
          },
          outputData: result as unknown as Record<string, unknown>,
        },
      ],
    };
  })
  .addNode('examiner', async (state) => {
    const start = Date.now();
    const result = await runExaminerAgent({
      subjectName: state.subjectName,
      topicName: state.topicName,
      topicDescription: state.topicDescription,
      difficulty: state.adaptivePlan?.nextDifficulty ?? state.currentDifficulty,
      history: state.history,
      adaptivePlan: state.adaptivePlan ?? undefined,
      candidateBankQuestion: state.candidateBankQuestion,
    });
    return {
      nextExaminerPrompt: result,
      traces: [
        {
          agentName: 'Examiner Agent',
          stepOrder: 4,
          status: 'completed',
          latencyMs: Date.now() - start,
          inputSummary: {
            nextDifficulty: state.adaptivePlan?.nextDifficulty ?? state.currentDifficulty,
            stabilityProbe: state.adaptivePlan?.shouldTriggerStabilityProbe ?? false,
          },
          outputData: result as unknown as Record<string, unknown>,
        },
      ],
    };
  })
  .addEdge(START, 'reasoning_analysis')
  .addEdge('reasoning_analysis', 'misconception_detection')
  .addEdge('misconception_detection', 'adaptive_difficulty')
  .addEdge('adaptive_difficulty', 'examiner')
  .addEdge('examiner', END);

export const vivaTurnGraph = turnGraphBuilder.compile();

const FinalizeGraphAnnotation = Annotation.Root({
  subjectName: Annotation<string>(),
  topicName: Annotation<string>(),
  rubricCriteria: Annotation<RubricCriterion[]>(),
  turns: Annotation<VivaTurnRecord[]>(),
  misconceptionsDetected: Annotation<string[]>(),
  knowledgeGaps: Annotation<string[]>(),
  evaluation: Annotation<EvaluationAgentOutput | null>(),
  recommendations: Annotation<LearningRecommendationOutput | null>(),
  traces: Annotation<AgentTraceEntry[]>({
    reducer: (prev, next) => [...prev, ...next],
    default: () => [],
  }),
});

const finalizeGraphBuilder = new StateGraph(FinalizeGraphAnnotation)
  .addNode('evaluation_agent', async (state) => {
    const start = Date.now();
    const evaluation = await runEvaluationAgent({
      subjectName: state.subjectName,
      topicName: state.topicName,
      rubricCriteria: state.rubricCriteria,
      turns: state.turns,
      misconceptionsDetected: state.misconceptionsDetected,
    });
    return {
      evaluation,
      traces: [
        {
          agentName: 'Evaluation Agent',
          stepOrder: 5,
          status: 'completed',
          latencyMs: Date.now() - start,
          inputSummary: { turnCount: state.turns.length },
          outputData: evaluation as unknown as Record<string, unknown>,
        },
      ],
    };
  })
  .addNode('learning_recommendation_agent', async (state) => {
    const start = Date.now();
    const recommendations = await runLearningRecommendationAgent({
      subjectName: state.subjectName,
      topicName: state.topicName,
      evaluation: state.evaluation!,
      misconceptions: state.misconceptionsDetected,
      knowledgeGaps: state.knowledgeGaps,
    });
    return {
      recommendations,
      traces: [
        {
          agentName: 'Learning Recommendation Agent',
          stepOrder: 6,
          status: 'completed',
          latencyMs: Date.now() - start,
          inputSummary: { totalScore: state.evaluation?.totalScore ?? 0 },
          outputData: recommendations as unknown as Record<string, unknown>,
        },
      ],
    };
  })
  .addEdge(START, 'evaluation_agent')
  .addEdge('evaluation_agent', 'learning_recommendation_agent')
  .addEdge('learning_recommendation_agent', END);

export const vivaFinalizeGraph = finalizeGraphBuilder.compile();
