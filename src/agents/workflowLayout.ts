import type { SessionDetailPayload } from '../types/app';

export type AgentTraceRecord = SessionDetailPayload['agentTraces'][number];

export type HandleSide = 'top' | 'right' | 'bottom' | 'left';

export interface WorkflowAgentDescriptor {
  id: string;
  nodeKey: string;
  agentName: string;
  stepOrder: number;
  role: string;
  position: { x: number; y: number };
  sourcePosition: HandleSide;
  targetPosition: HandleSide;
}

export const LANGGRAPH_AGENTS: WorkflowAgentDescriptor[] = [
  {
    id: 'reasoning',
    nodeKey: 'reasoning_analysis',
    agentName: 'Reasoning Analysis Agent',
    stepOrder: 1,
    role: 'Extracts concepts, logical links & reasoning depth',
    position: { x: 20, y: 25 },
    sourcePosition: 'right',
    targetPosition: 'left',
  },
  {
    id: 'misconception',
    nodeKey: 'misconception_detection',
    agentName: 'Misconception Detection Agent',
    stepOrder: 2,
    role: 'Flags false assumptions with verbatim quotes',
    position: { x: 470, y: 25 },
    sourcePosition: 'right',
    targetPosition: 'left',
  },
  {
    id: 'adaptive',
    nodeKey: 'adaptive_difficulty',
    agentName: 'Adaptive Difficulty Agent',
    stepOrder: 3,
    role: 'Adjusts difficulty & schedules stability probes',
    position: { x: 920, y: 25 },
    sourcePosition: 'bottom',
    targetPosition: 'left',
  },
  {
    id: 'examiner',
    nodeKey: 'examiner',
    agentName: 'Examiner Agent',
    stepOrder: 4,
    role: 'Generates contextual follow-up viva prompts',
    position: { x: 920, y: 270 },
    sourcePosition: 'left',
    targetPosition: 'top',
  },
  {
    id: 'evaluation',
    nodeKey: 'evaluation_agent',
    agentName: 'Evaluation Agent',
    stepOrder: 5,
    role: 'Rubric scoring backed by transcript evidence',
    position: { x: 470, y: 270 },
    sourcePosition: 'left',
    targetPosition: 'right',
  },
  {
    id: 'recommendation',
    nodeKey: 'learning_recommendation_agent',
    agentName: 'Learning Recommendation Agent',
    stepOrder: 6,
    role: 'Produces targeted practice & revision plan',
    position: { x: 20, y: 270 },
    sourcePosition: 'left',
    targetPosition: 'right',
  },
];

export interface WorkflowEdgeMessage {
  id: string;
  sourceId: string;
  targetId: string;
  sourceAgent: string;
  targetAgent: string;
  channelLabel: string;
  payloadPreview: Record<string, unknown>;
}

export interface AgentNodeExecutionState {
  descriptor: WorkflowAgentDescriptor;
  status: 'queued' | 'running' | 'completed';
  latestTrace: AgentTraceRecord | null;
  executionCount: number;
  summaryText: string;
}

export interface MessagePacket {
  id: string;
  traceId: number;
  stepOrder: number;
  sourceId: string;
  targetId: string;
  sourceAgent: string;
  targetAgent: string;
  edgeId: string | null;
  channelLabel: string;
  latencyMs: number;
  summary: string;
  payload: Record<string, unknown>;
}

export interface LangGraphSharedStateSnapshot {
  subjectName: string;
  topicName: string;
  mode: string;
  currentDifficulty: string;
  reasoningAnalysis: Record<string, unknown> | null;
  misconceptionDetection: Record<string, unknown> | null;
  adaptivePlan: Record<string, unknown> | null;
  nextExaminerPrompt: Record<string, unknown> | null;
  evaluation: Record<string, unknown> | null;
  recommendations: Record<string, unknown> | null;
  traceCount: number;
}

export function formatAgentTraceSummary(
  agentName: string,
  outputData: Record<string, unknown> | null | undefined,
): string {
  if (!outputData) return 'Awaiting execution';

  if (agentName === 'Reasoning Analysis Agent') {
    const depth = String(outputData['reasoningDepth'] ?? 'analyzed');
    const score = outputData['coherenceScore'];
    const concepts = Array.isArray(outputData['identifiedConcepts'])
      ? outputData['identifiedConcepts'].length
      : 0;
    return typeof score === 'number'
      ? `Depth: ${depth} · Coherence ${score}/100`
      : `Depth: ${depth} · ${concepts} concept(s)`;
  }

  if (agentName === 'Misconception Detection Agent') {
    const items = Array.isArray(outputData['misconceptions'])
      ? outputData['misconceptions']
      : [];
    const flagged = outputData['hasMisconception'] === true || items.length > 0;
    return flagged
      ? `${items.length || 1} misconception(s) flagged`
      : 'No conceptual flaws detected';
  }

  if (agentName === 'Adaptive Difficulty Agent') {
    const tier = String(outputData['nextDifficulty'] ?? 'pending');
    const probe =
      outputData['shouldTriggerStabilityProbe'] || outputData['triggerStabilityProbe'];
    return `Tier: ${tier}${probe ? ' · Stability Probe' : ''}`;
  }

  if (agentName === 'Examiner Agent') {
    const qType = String(outputData['questionType'] ?? 'prompt').replace('_', ' ');
    const text = String(outputData['questionText'] ?? outputData['nextQuestion'] ?? '');
    if (text) {
      return `${qType}: ${text.slice(0, 48)}${text.length > 48 ? '…' : ''}`;
    }
    return `Generated ${qType}`;
  }

  if (agentName === 'Evaluation Agent') {
    const score = outputData['totalScore'];
    const flagged = Boolean(outputData['flaggedForFacultyReview']);
    return typeof score === 'number'
      ? `Score: ${score}/100${flagged ? ' · Flagged' : ' · Verified'}`
      : 'Rubric evaluation complete';
  }

  if (agentName === 'Learning Recommendation Agent') {
    const recs = Array.isArray(outputData['recommendations'])
      ? outputData['recommendations'].length
      : 0;
    return recs > 0 ? `${recs} targeted study plan(s)` : 'Study recommendations ready';
  }

  return 'Completed';
}

export function buildAgentExecutionStates(params: {
  traces: AgentTraceRecord[];
  sessionStatus: string;
  replayStepLimit?: number | null;
  activeNodeKey?: string | null;
}): AgentNodeExecutionState[] {
  const orderedTraces = [...params.traces].sort((a, b) => a.id - b.id);
  const visibleTraces =
    typeof params.replayStepLimit === 'number'
      ? orderedTraces.slice(0, Math.max(0, params.replayStepLimit))
      : orderedTraces;

  const latestByAgent = new Map<string, AgentTraceRecord>();
  const countByAgent = new Map<string, number>();

  for (const t of visibleTraces) {
    latestByAgent.set(t.agentName, t);
    countByAgent.set(t.agentName, (countByAgent.get(t.agentName) ?? 0) + 1);
  }

  const lastCompletedStep = visibleTraces.length
    ? visibleTraces[visibleTraces.length - 1].stepOrder
    : 0;

  return LANGGRAPH_AGENTS.map((descriptor) => {
    const latestTrace = latestByAgent.get(descriptor.agentName) ?? null;
    const executionCount = countByAgent.get(descriptor.agentName) ?? 0;

    let status: 'queued' | 'running' | 'completed' = 'queued';
    if (params.activeNodeKey && descriptor.nodeKey === params.activeNodeKey) {
      status = 'running';
    } else if (latestTrace) {
      status = 'completed';
    } else if (
      params.sessionStatus === 'active' &&
      lastCompletedStep >= 1 &&
      lastCompletedStep <= 3 &&
      descriptor.stepOrder === lastCompletedStep + 1
    ) {
      status = 'running';
    }

    const summaryText =
      status === 'running'
        ? 'Executing in LangGraph...'
        : latestTrace
          ? formatAgentTraceSummary(descriptor.agentName, latestTrace.outputData)
          : 'Awaiting upstream state';

    return {
      descriptor,
      status,
      latestTrace,
      executionCount,
      summaryText,
    };
  });
}

export function buildAgentMessageExchanges(
  states: AgentNodeExecutionState[],
): WorkflowEdgeMessage[] {
  const byId = new Map(states.map((s) => [s.descriptor.id, s]));

  const edges: Array<{
    id: string;
    sourceId: string;
    targetId: string;
    channelLabel: string;
    extractPayload: (src: AgentNodeExecutionState | undefined) => Record<string, unknown>;
  }> = [
    {
      id: 'e-reasoning-misconception',
      sourceId: 'reasoning',
      targetId: 'misconception',
      channelLabel: 'concepts + missingLinks',
      extractPayload: (src) => {
        const out = src?.latestTrace?.outputData ?? {};
        return {
          identifiedConcepts: out['identifiedConcepts'] ?? [],
          reasoningDepth: out['reasoningDepth'] ?? 'pending',
          missingLinks: out['missingLinks'] ?? [],
        };
      },
    },
    {
      id: 'e-misconception-adaptive',
      sourceId: 'misconception',
      targetId: 'adaptive',
      channelLabel: 'misconceptions + gaps',
      extractPayload: (src) => {
        const out = src?.latestTrace?.outputData ?? {};
        return {
          hasMisconception: out['hasMisconception'] ?? false,
          misconceptions: out['misconceptions'] ?? [],
          knowledgeGaps: out['knowledgeGaps'] ?? [],
        };
      },
    },
    {
      id: 'e-adaptive-examiner',
      sourceId: 'adaptive',
      targetId: 'examiner',
      channelLabel: 'difficulty + probeDirective',
      extractPayload: (src) => {
        const out = src?.latestTrace?.outputData ?? {};
        return {
          nextDifficulty: out['nextDifficulty'] ?? 'pending',
          shouldTriggerStabilityProbe:
            out['shouldTriggerStabilityProbe'] ?? out['triggerStabilityProbe'] ?? false,
          pedagogicalDirective:
            out['pedagogicalDirective'] ?? out['pedagogicalTarget'] ?? 'Awaiting analysis',
        };
      },
    },
    {
      id: 'e-examiner-evaluation',
      sourceId: 'examiner',
      targetId: 'evaluation',
      channelLabel: 'sessionTranscript + probes',
      extractPayload: (src) => {
        const out = src?.latestTrace?.outputData ?? {};
        return {
          questionType: out['questionType'] ?? 'pending',
          targetConcepts: out['targetConcepts'] ?? [],
          questionText: out['questionText'] ?? out['nextQuestion'] ?? 'Awaiting examiner output',
        };
      },
    },
    {
      id: 'e-evaluation-recommendation',
      sourceId: 'evaluation',
      targetId: 'recommendation',
      channelLabel: 'rubricScores + evidence',
      extractPayload: (src) => {
        const out = src?.latestTrace?.outputData ?? {};
        return {
          totalScore: out['totalScore'] ?? null,
          flaggedForFacultyReview: out['flaggedForFacultyReview'] ?? false,
          evidenceCount: Array.isArray(out['evidenceList']) ? out['evidenceList'].length : 0,
        };
      },
    },
  ];

  return edges.map((edge) => {
    const src = byId.get(edge.sourceId);
    const tgt = byId.get(edge.targetId);
    return {
      id: edge.id,
      sourceId: edge.sourceId,
      targetId: edge.targetId,
      sourceAgent: src?.descriptor.agentName ?? edge.sourceId,
      targetAgent: tgt?.descriptor.agentName ?? edge.targetId,
      channelLabel: edge.channelLabel,
      payloadPreview: edge.extractPayload(src),
    };
  });
}

const TRANSITION_BY_SOURCE_AGENT: Record<
  string,
  {
    sourceId: string;
    targetId: string;
    targetAgent: string;
    edgeId: string | null;
    channelLabel: string;
  }
> = {
  'Reasoning Analysis Agent': {
    sourceId: 'reasoning',
    targetId: 'misconception',
    targetAgent: 'Misconception Detection Agent',
    edgeId: 'e-reasoning-misconception',
    channelLabel: 'concepts + missingLinks',
  },
  'Misconception Detection Agent': {
    sourceId: 'misconception',
    targetId: 'adaptive',
    targetAgent: 'Adaptive Difficulty Agent',
    edgeId: 'e-misconception-adaptive',
    channelLabel: 'misconceptions + gaps',
  },
  'Adaptive Difficulty Agent': {
    sourceId: 'adaptive',
    targetId: 'examiner',
    targetAgent: 'Examiner Agent',
    edgeId: 'e-adaptive-examiner',
    channelLabel: 'difficulty + probeDirective',
  },
  'Examiner Agent': {
    sourceId: 'examiner',
    targetId: 'evaluation',
    targetAgent: 'Evaluation Agent',
    edgeId: 'e-examiner-evaluation',
    channelLabel: 'sessionTranscript + probes',
  },
  'Evaluation Agent': {
    sourceId: 'evaluation',
    targetId: 'recommendation',
    targetAgent: 'Learning Recommendation Agent',
    edgeId: 'e-evaluation-recommendation',
    channelLabel: 'rubricScores + evidence',
  },
  'Learning Recommendation Agent': {
    sourceId: 'recommendation',
    targetId: 'END',
    targetAgent: 'LangGraph END',
    edgeId: null,
    channelLabel: 'studyPlan + report',
  },
};

export function buildMessagePassingFeed(
  traces: AgentTraceRecord[],
  replayStepLimit?: number | null,
): MessagePacket[] {
  const orderedTraces = [...traces].sort((a, b) => a.id - b.id);
  const visibleTraces = paramsSlice(orderedTraces, replayStepLimit);

  return visibleTraces.map((trace, idx) => {
    const route = TRANSITION_BY_SOURCE_AGENT[trace.agentName] ?? {
      sourceId: trace.agentName.toLowerCase(),
      targetId: 'END',
      targetAgent: 'LangGraph State',
      edgeId: null,
      channelLabel: 'state_update',
    };

    return {
      id: `pkt-${trace.id}-${idx}`,
      traceId: trace.id,
      stepOrder: trace.stepOrder,
      sourceId: route.sourceId,
      targetId: route.targetId,
      sourceAgent: trace.agentName,
      targetAgent: route.targetAgent,
      edgeId: route.edgeId,
      channelLabel: route.channelLabel,
      latencyMs: trace.latencyMs,
      summary: formatAgentTraceSummary(trace.agentName, trace.outputData),
      payload: trace.outputData ?? {},
    };
  });
}

function paramsSlice(traces: AgentTraceRecord[], replayStepLimit?: number | null): AgentTraceRecord[] {
  if (typeof replayStepLimit === 'number') {
    return traces.slice(0, Math.max(0, replayStepLimit));
  }
  return traces;
}

export function buildLangGraphSharedState(params: {
  traces: AgentTraceRecord[];
  subjectName?: string;
  topicName?: string;
  mode?: string;
  currentDifficulty?: string;
  replayStepLimit?: number | null;
}): LangGraphSharedStateSnapshot {
  const ordered = [...params.traces].sort((a, b) => a.id - b.id);
  const visible = paramsSlice(ordered, params.replayStepLimit);

  const snapshot: LangGraphSharedStateSnapshot = {
    subjectName: params.subjectName ?? 'Python Programming',
    topicName: params.topicName ?? 'Session Topic',
    mode: params.mode ?? 'adaptive',
    currentDifficulty: params.currentDifficulty ?? 'foundational',
    reasoningAnalysis: null,
    misconceptionDetection: null,
    adaptivePlan: null,
    nextExaminerPrompt: null,
    evaluation: null,
    recommendations: null,
    traceCount: visible.length,
  };

  for (const trace of visible) {
    switch (trace.agentName) {
      case 'Reasoning Analysis Agent':
        snapshot.reasoningAnalysis = trace.outputData;
        break;
      case 'Misconception Detection Agent':
        snapshot.misconceptionDetection = trace.outputData;
        break;
      case 'Adaptive Difficulty Agent':
        snapshot.adaptivePlan = trace.outputData;
        if (typeof trace.outputData?.['nextDifficulty'] === 'string') {
          snapshot.currentDifficulty = trace.outputData['nextDifficulty'];
        }
        break;
      case 'Examiner Agent':
        snapshot.nextExaminerPrompt = trace.outputData;
        break;
      case 'Evaluation Agent':
        snapshot.evaluation = trace.outputData;
        break;
      case 'Learning Recommendation Agent':
        snapshot.recommendations = trace.outputData;
        break;
      default:
        break;
    }
  }

  return snapshot;
}
