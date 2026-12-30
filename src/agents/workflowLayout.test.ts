import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAgentExecutionStates,
  buildAgentMessageExchanges,
  buildLangGraphSharedState,
  buildMessagePassingFeed,
  formatAgentTraceSummary,
  LANGGRAPH_AGENTS,
} from './workflowLayout.ts';

test('buildAgentExecutionStates marks completed traces and highlights activeNodeKey or next running agent', () => {
  const traces = [
    {
      id: 1,
      agentName: 'Reasoning Analysis Agent',
      stepOrder: 1,
      status: 'completed',
      latencyMs: 820,
      inputSummary: { question: 'What is recursion?' },
      outputData: {
        identifiedConcepts: ['self-invocation'],
        reasoningDepth: 'procedural',
        coherenceScore: 76,
        missingLinks: ['base condition'],
      },
    },
  ];

  const states = buildAgentExecutionStates({
    traces,
    sessionStatus: 'active',
  });

  assert.equal(states.length, LANGGRAPH_AGENTS.length);
  assert.equal(states[0].status, 'completed');
  assert.match(states[0].summaryText, /procedural/i);
  assert.equal(states[1].status, 'running');
  assert.equal(states[2].status, 'queued');

  const explicitLive = buildAgentExecutionStates({
    traces,
    sessionStatus: 'active',
    activeNodeKey: 'adaptive_difficulty',
  });
  assert.equal(explicitLive[2].status, 'running');
  assert.match(explicitLive[2].summaryText, /Executing in LangGraph/i);

  const idleBetweenTurns = buildAgentExecutionStates({
    traces: [
      ...traces,
      {
        id: 2,
        agentName: 'Examiner Agent',
        stepOrder: 4,
        status: 'completed',
        latencyMs: 500,
        inputSummary: {},
        outputData: { questionType: 'followup', questionText: 'Why?' },
      },
    ],
    sessionStatus: 'active',
    activeNodeKey: null,
  });
  assert.equal(idleBetweenTurns[4].status, 'queued');
});

test('buildAgentExecutionStates respects replayStepLimit slicing', () => {
  const traces = [
    {
      id: 1,
      agentName: 'Reasoning Analysis Agent',
      stepOrder: 1,
      status: 'completed',
      latencyMs: 500,
      inputSummary: {},
      outputData: { identifiedConcepts: ['stack'] },
    },
    {
      id: 2,
      agentName: 'Misconception Detection Agent',
      stepOrder: 2,
      status: 'completed',
      latencyMs: 450,
      inputSummary: {},
      outputData: { hasMisconception: false, misconceptions: [] },
    },
  ];

  const replay1 = buildAgentExecutionStates({
    traces,
    sessionStatus: 'completed',
    replayStepLimit: 1,
  });

  assert.equal(replay1[0].status, 'completed');
  assert.equal(replay1[1].status, 'queued');
});

test('buildAgentMessageExchanges derives structured payloads between upstream and downstream agents', () => {
  const states = buildAgentExecutionStates({
    traces: [
      {
        id: 10,
        agentName: 'Adaptive Difficulty Agent',
        stepOrder: 3,
        status: 'completed',
        latencyMs: 410,
        inputSummary: {},
        outputData: {
          nextDifficulty: 'advanced',
          shouldTriggerStabilityProbe: true,
          pedagogicalDirective: 'Probe tail recursion trade-offs.',
        },
      },
    ],
    sessionStatus: 'completed',
  });

  const exchanges = buildAgentMessageExchanges(states);
  const adaptiveToExaminer = exchanges.find((e) => e.id === 'e-adaptive-examiner');
  assert.ok(adaptiveToExaminer);
  assert.equal(adaptiveToExaminer.payloadPreview['nextDifficulty'], 'advanced');
  assert.equal(adaptiveToExaminer.payloadPreview['shouldTriggerStabilityProbe'], true);
});

test('buildMessagePassingFeed produces ordered channel packets with replayStepLimit support', () => {
  const traces = [
    {
      id: 11,
      agentName: 'Reasoning Analysis Agent',
      stepOrder: 1,
      status: 'completed',
      latencyMs: 620,
      inputSummary: {},
      outputData: { reasoningDepth: 'mechanistic', coherenceScore: 88, identifiedConcepts: ['frame'] },
    },
    {
      id: 12,
      agentName: 'Misconception Detection Agent',
      stepOrder: 2,
      status: 'completed',
      latencyMs: 480,
      inputSummary: {},
      outputData: {
        hasMisconception: true,
        misconceptions: [{ misconceptionTitle: 'Loop conflation' }],
      },
    },
  ];

  const packets = buildMessagePassingFeed(traces);
  assert.equal(packets.length, 2);
  assert.equal(packets[0].edgeId, 'e-reasoning-misconception');
  assert.equal(packets[0].channelLabel, 'concepts + missingLinks');
  assert.equal(packets[1].edgeId, 'e-misconception-adaptive');
  assert.match(packets[1].summary, /1 misconception\(s\) flagged/i);

  const sliced = buildMessagePassingFeed(traces, 1);
  assert.equal(sliced.length, 1);
});

test('buildLangGraphSharedState accumulates LangGraph annotation fields deterministically', () => {
  const traces = [
    {
      id: 1,
      agentName: 'Reasoning Analysis Agent',
      stepOrder: 1,
      status: 'completed',
      latencyMs: 400,
      inputSummary: {},
      outputData: { reasoningDepth: 'procedural', coherenceScore: 74 },
    },
    {
      id: 2,
      agentName: 'Adaptive Difficulty Agent',
      stepOrder: 3,
      status: 'completed',
      latencyMs: 320,
      inputSummary: {},
      outputData: { nextDifficulty: 'intermediate', shouldTriggerStabilityProbe: false },
    },
    {
      id: 3,
      agentName: 'Evaluation Agent',
      stepOrder: 5,
      status: 'completed',
      latencyMs: 510,
      inputSummary: {},
      outputData: { totalScore: 82, flaggedForFacultyReview: false },
    },
  ];

  const partial = buildLangGraphSharedState({
    traces,
    subjectName: 'Python Programming',
    topicName: 'Recursion',
    mode: 'adaptive',
    replayStepLimit: 2,
  });

  assert.equal(partial.traceCount, 2);
  assert.equal(partial.currentDifficulty, 'intermediate');
  assert.ok(partial.reasoningAnalysis);
  assert.ok(partial.adaptivePlan);
  assert.equal(partial.evaluation, null);

  const full = buildLangGraphSharedState({ traces, replayStepLimit: null });
  assert.equal(full.traceCount, 3);
  assert.equal(full.evaluation?.['totalScore'], 82);
  assert.match(formatAgentTraceSummary('Evaluation Agent', full.evaluation), /82\/100/);
});
