import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  type EdgeTypes,
  type NodeTypes,
} from '@xyflow/react';
import {
  Activity,
  ArrowRightLeft,
  Braces,
  ChevronLeft,
  Loader2,
  MessageSquareCode,
  Pause,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  StepForward,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { WorkflowStreamEvent } from '../agents/workflowEventBus';
import {
  buildAgentExecutionStates,
  buildAgentMessageExchanges,
  buildLangGraphSharedState,
  buildMessagePassingFeed,
  type AgentNodeExecutionState,
  type AgentTraceRecord,
  type WorkflowEdgeMessage,
} from '../agents/workflowLayout';
import { apiFetch } from '../lib/firebase';
import type { FacultySessionRow, SessionDetailPayload } from '../types/app';
import {
  AgentFlowNode,
  MessagePassingEdge,
  type AgentFlowNodeType,
  type MessagePassingEdgeType,
} from './LangGraphFlowNodes';

interface LangGraphWorkflowPanelProps {
  sessions: FacultySessionRow[];
}

type InspectorTab = 'inspector' | 'state' | 'messages';
type StreamStatus = 'connecting' | 'connected' | 'paused' | 'offline';

const NODE_TYPES: NodeTypes = {
  langgraphAgent: AgentFlowNode,
};

const EDGE_TYPES: EdgeTypes = {
  messageChannel: MessagePassingEdge,
};

const NEXT_NODE_AFTER: Record<string, string | null> = {
  reasoning_analysis: 'misconception_detection',
  misconception_detection: 'adaptive_difficulty',
  adaptive_difficulty: 'examiner',
  examiner: null,
  evaluation_agent: 'learning_recommendation_agent',
  learning_recommendation_agent: null,
};

export function LangGraphWorkflowPanel({ sessions }: LangGraphWorkflowPanelProps) {
  const defaultSessionId =
    sessions.find((s) => s.status === 'active' && s.questionCount > 1)?.id ??
    sessions.find((s) => s.status === 'active')?.id ??
    sessions.find((s) => s.status === 'completed')?.id ??
    sessions[0]?.id ??
    null;

  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(defaultSessionId);
  const [detail, setDetail] = useState<SessionDetailPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Live SSE streaming state
  const [liveStreamEnabled, setLiveStreamEnabled] = useState<boolean>(true);
  const [autoFollowLive, setAutoFollowLive] = useState<boolean>(true);
  const [streamStatus, setStreamStatus] = useState<StreamStatus>('connecting');
  const [liveTraces, setLiveTraces] = useState<AgentTraceRecord[]>([]);
  const [activeNodeKey, setActiveNodeKey] = useState<string | null>(null);
  const [liveBanner, setLiveBanner] = useState<{
    sessionId: number;
    label: string;
  } | null>(null);

  // Replay & debugger inspection state
  const [replayLimit, setReplayLimit] = useState<number | null>(null);
  const [isReplaying, setIsReplaying] = useState<boolean>(false);
  const [selectedAgentId, setSelectedAgentId] = useState<string>('reasoning');
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('inspector');
  const [traceSearch, setTraceSearch] = useState<string>('');

  const selectedSessionIdRef = useRef<number | null>(selectedSessionId);
  const autoFollowRef = useRef<boolean>(autoFollowLive);
  const liveTempIdRef = useRef<number>(900000);

  useEffect(() => {
    selectedSessionIdRef.current = selectedSessionId;
  }, [selectedSessionId]);

  useEffect(() => {
    autoFollowRef.current = autoFollowLive;
  }, [autoFollowLive]);

  const fetchTrace = useCallback(async (sessionId: number, silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const resp = await apiFetch(`/api/sessions/${sessionId}?faculty=1`);
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed to load LangGraph trace.');
      setDetail(json);
      setLiveTraces([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch workflow trace.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedSessionId) {
      setReplayLimit(null);
      setIsReplaying(false);
      setLiveTraces([]);
      setActiveNodeKey(null);
      fetchTrace(selectedSessionId);
    }
  }, [selectedSessionId, fetchTrace]);

  // Real-time SSE connection to /api/faculty/workflow/stream
  useEffect(() => {
    if (!liveStreamEnabled) {
      setStreamStatus('paused');
      return;
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;
    let controller = new AbortController();

    const handleWorkflowEvent = (ev: WorkflowStreamEvent) => {
      if (cancelled) return;

      const isCurrentlyViewed = selectedSessionIdRef.current === ev.sessionId;
      if (!isCurrentlyViewed) {
        if (autoFollowRef.current) {
          setSelectedSessionId(ev.sessionId);
        } else {
          setLiveBanner({
            sessionId: ev.sessionId,
            label: `Live ${ev.type.replace('_', ' ')} on Session #${ev.sessionId}${ev.topicName ? ` (${ev.topicName})` : ''}`,
          });
        }
        return;
      }

      setLiveBanner(null);

      if (ev.type === 'session_started') {
        fetchTrace(ev.sessionId, true);
        return;
      }

      if (ev.type === 'turn_started') {
        setReplayLimit(null);
        setIsReplaying(false);
        setActiveNodeKey('reasoning_analysis');
        return;
      }

      if (ev.type === 'finalize_started') {
        setReplayLimit(null);
        setIsReplaying(false);
        setActiveNodeKey('evaluation_agent');
        return;
      }

      if (ev.type === 'agent_step' && ev.trace) {
        const nextNode = ev.nodeName ? (NEXT_NODE_AFTER[ev.nodeName] ?? null) : null;
        setActiveNodeKey(nextNode);

        liveTempIdRef.current += 1;
        const syntheticRecord: AgentTraceRecord = {
          id: ev.trace.id ?? liveTempIdRef.current,
          agentName: ev.trace.agentName,
          stepOrder: ev.trace.stepOrder,
          status: ev.trace.status,
          latencyMs: ev.trace.latencyMs,
          inputSummary: ev.trace.inputSummary,
          outputData: ev.trace.outputData,
        };

        setLiveTraces((prev) => [...prev, syntheticRecord]);
        return;
      }

      if (ev.type === 'turn_complete' || ev.type === 'finalize_complete') {
        setActiveNodeKey(null);
        fetchTrace(ev.sessionId, true);
      }
    };

    const connectStream = async () => {
      if (cancelled) return;
      setStreamStatus('connecting');
      controller = new AbortController();

      try {
        const resp = await apiFetch('/api/faculty/workflow/stream?sessionId=all', {
          signal: controller.signal,
          headers: { Accept: 'text/event-stream' },
        });

        if (!resp.ok || !resp.body) {
          throw new Error(`SSE stream returned ${resp.status}`);
        }

        setStreamStatus('connected');
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            const lines = frame.split('\n');
            let eventName = 'message';
            let dataLine = '';
            for (const line of lines) {
              if (line.startsWith('event: ')) eventName = line.slice(7).trim();
              if (line.startsWith('data: ')) dataLine = line.slice(6).trim();
            }
            if (!dataLine) continue;

            try {
              const parsed = JSON.parse(dataLine);
              if (eventName === 'stream_ready' && Array.isArray(parsed.recentEvents)) {
                let computedActive: string | null = null;
                for (const recent of parsed.recentEvents as WorkflowStreamEvent[]) {
                  if (recent.sessionId !== selectedSessionIdRef.current) continue;
                  if (recent.type === 'turn_started') {
                    computedActive = 'reasoning_analysis';
                  } else if (recent.type === 'finalize_started') {
                    computedActive = 'evaluation_agent';
                  } else if (recent.type === 'agent_step' && recent.nodeName) {
                    computedActive = NEXT_NODE_AFTER[recent.nodeName] ?? null;
                  } else if (recent.type === 'turn_complete' || recent.type === 'finalize_complete') {
                    computedActive = null;
                  }
                }
                setActiveNodeKey(computedActive);
              } else if (eventName === 'workflow_event') {
                handleWorkflowEvent(parsed as WorkflowStreamEvent);
              }
            } catch {
              // Ignore malformed SSE frame
            }
          }
        }
      } catch {
        if (!cancelled) {
          setStreamStatus('offline');
        }
      }

      if (!cancelled) {
        reconnectTimer = window.setTimeout(connectStream, 3000);
      }
    };

    connectStream();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      controller.abort();
    };
  }, [liveStreamEnabled, fetchTrace]);

  const combinedTraces = useMemo(() => {
    const base = detail?.agentTraces ?? [];
    if (liveTraces.length === 0) return base;
    return [...base, ...liveTraces];
  }, [detail?.agentTraces, liveTraces]);

  const totalTraces = combinedTraces.length;

  useEffect(() => {
    if (!isReplaying || totalTraces === 0) return;
    const timer = window.setInterval(() => {
      setReplayLimit((prev) => {
        const current = prev ?? 0;
        if (current >= totalTraces) {
          setIsReplaying(false);
          return null;
        }
        return current + 1;
      });
    }, 950);
    return () => window.clearInterval(timer);
  }, [isReplaying, totalTraces]);

  const agentStates = useMemo(
    () =>
      buildAgentExecutionStates({
        traces: combinedTraces,
        sessionStatus: detail?.session.status ?? 'completed',
        replayStepLimit: replayLimit,
        activeNodeKey,
      }),
    [combinedTraces, detail?.session.status, replayLimit, activeNodeKey],
  );

  const edgeMessages = useMemo(
    () => buildAgentMessageExchanges(agentStates),
    [agentStates],
  );

  const messagePackets = useMemo(
    () => buildMessagePassingFeed(combinedTraces, replayLimit),
    [combinedTraces, replayLimit],
  );

  const sharedStateSnapshot = useMemo(
    () =>
      buildLangGraphSharedState({
        traces: combinedTraces,
        subjectName: detail?.subject?.name,
        topicName: detail?.topic?.name,
        mode: detail?.session.mode,
        currentDifficulty: detail?.session.currentDifficulty,
        replayStepLimit: replayLimit,
      }),
    [
      combinedTraces,
      detail?.subject?.name,
      detail?.topic?.name,
      detail?.session.mode,
      detail?.session.currentDifficulty,
      replayLimit,
    ],
  );

  const handleSelectEdgeFromLabel = useCallback((edgeId: string) => {
    setSelectedEdgeId(edgeId);
    setInspectorTab('inspector');
  }, []);

  const { flowNodes, flowEdges } = useMemo(() => {
    const toPosition = (side: 'top' | 'right' | 'bottom' | 'left'): Position => {
      if (side === 'right') return Position.Right;
      if (side === 'left') return Position.Left;
      if (side === 'top') return Position.Top;
      return Position.Bottom;
    };

    const nodes: AgentFlowNodeType[] = agentStates.map((st) => ({
      id: st.descriptor.id,
      type: 'langgraphAgent',
      position: st.descriptor.position,
      data: {
        stepOrder: st.descriptor.stepOrder,
        nodeKey: st.descriptor.nodeKey,
        agentName: st.descriptor.agentName,
        role: st.descriptor.role,
        status: st.status,
        latencyMs: st.latestTrace?.latencyMs ?? null,
        executionCount: st.executionCount,
        summaryText: st.summaryText,
        sourcePosition: toPosition(st.descriptor.sourcePosition),
        targetPosition: toPosition(st.descriptor.targetPosition),
        isSelected: !selectedEdgeId && selectedAgentId === st.descriptor.id,
      },
    }));

    const stateById = new Map(agentStates.map((s) => [s.descriptor.id, s]));

    const edges: MessagePassingEdgeType[] = edgeMessages.map((ex) => {
      const srcStatus = stateById.get(ex.sourceId)?.status;
      const tgtStatus = stateById.get(ex.targetId)?.status;
      const srcCompleted = srcStatus === 'completed';
      const tgtRunning = tgtStatus === 'running';
      const isEdgeSelected = selectedEdgeId === ex.id;
      const stroke = isEdgeSelected
        ? '#22D3EE'
        : tgtRunning
          ? '#A78BFA'
          : srcCompleted
            ? '#8B5CF6'
            : '#334155';

      return {
        id: ex.id,
        source: ex.sourceId,
        target: ex.targetId,
        type: 'messageChannel',
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: stroke,
        },
        style: {
          stroke,
          strokeWidth: isEdgeSelected ? 2.5 : tgtRunning ? 2.25 : 1.75,
        },
        data: {
          channelLabel: ex.channelLabel,
          isLiveFlow: tgtRunning || (srcCompleted && Boolean(activeNodeKey)),
          isCompleted: srcCompleted,
          isEdgeSelected,
          fieldCount: Object.keys(ex.payloadPreview).length,
          onSelectEdge: handleSelectEdgeFromLabel,
        },
      };
    });

    return { flowNodes: nodes, flowEdges: edges };
  }, [agentStates, edgeMessages, selectedAgentId, selectedEdgeId, activeNodeKey, handleSelectEdgeFromLabel]);

  const activeAgentState: AgentNodeExecutionState | undefined = agentStates.find(
    (s) => s.descriptor.id === selectedAgentId,
  );
  const activeEdgeMessage: WorkflowEdgeMessage | undefined = selectedEdgeId
    ? edgeMessages.find((e) => e.id === selectedEdgeId)
    : undefined;

  const filteredTraces = useMemo(() => {
    const visible =
      replayLimit !== null ? combinedTraces.slice(0, replayLimit) : combinedTraces;
    const query = traceSearch.trim().toLowerCase();
    if (!query) return visible;
    return visible.filter(
      (t) =>
        t.agentName.toLowerCase().includes(query) ||
        JSON.stringify(t.outputData).toLowerCase().includes(query),
    );
  }, [combinedTraces, replayLimit, traceSearch]);

  const visibleStepCount = replayLimit !== null ? Math.min(replayLimit, totalTraces) : totalTraces;

  if (!selectedSessionId) {
    return (
      <div className="rounded-xl border border-slate-800/80 bg-[#0E1526] p-8 text-center text-sm text-slate-400">
        No examination sessions recorded yet. Start an examination in the AI Viva Room to inspect
        real-time LangGraph state transitions and inter-agent message passing.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Control Toolbar */}
      <div className="rounded-xl border border-slate-800/80 bg-[#0E1526] p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs text-cyan-400 font-medium whitespace-nowrap">
              <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>LangGraph.js Live Debugger</span>
            </div>

            <label htmlFor="wf-session-select" className="sr-only">
              Select examination session to inspect
            </label>
            <select
              id="wf-session-select"
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-[#070B16] px-3 py-1.5 text-xs text-slate-100 focus:border-violet-500 focus:outline-none max-w-[280px]"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  Session #{s.id} · {s.topicName} ({s.status})
                </option>
              ))}
            </select>

            <span
              data-testid="workflow-sse-status"
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-mono ${
                streamStatus === 'connected'
                  ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                  : streamStatus === 'connecting'
                    ? 'border-cyan-500/40 bg-cyan-950/30 text-cyan-300'
                    : 'border-slate-700 bg-[#070B16] text-slate-400'
              }`}
            >
              <Radio className="h-3 w-3" aria-hidden="true" />
              <span>
                {streamStatus === 'connected'
                  ? 'SSE Live'
                  : streamStatus === 'connecting'
                    ? 'Connecting SSE'
                    : streamStatus === 'paused'
                      ? 'SSE Paused'
                      : 'SSE Offline'}
              </span>
            </span>

            <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={liveStreamEnabled}
                onChange={(e) => setLiveStreamEnabled(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 text-violet-600"
              />
              <span>Live Stream</span>
            </label>

            <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={autoFollowLive}
                onChange={(e) => setAutoFollowLive(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 text-cyan-500"
              />
              <span>Auto-Follow Active Turn</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono tabular-nums text-slate-400 px-2">
              Step {visibleStepCount}/{totalTraces}
            </span>

            <button
              type="button"
              onClick={() => fetchTrace(selectedSessionId)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#070B16] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500 transition-colors cursor-pointer whitespace-nowrap"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Refresh Trace</span>
            </button>

            <button
              type="button"
              disabled={totalTraces === 0}
              onClick={() => {
                if (isReplaying) {
                  setIsReplaying(false);
                } else {
                  if (replayLimit === null || replayLimit >= totalTraces) {
                    setReplayLimit(0);
                  }
                  setIsReplaying(true);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isReplaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pause Replay</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Replay Execution</span>
                </>
              )}
            </button>

            <button
              type="button"
              aria-label="Step back"
              disabled={totalTraces === 0 || visibleStepCount <= 0}
              onClick={() => {
                setIsReplaying(false);
                setReplayLimit((prev) => {
                  const current = prev ?? totalTraces;
                  return Math.max(0, current - 1);
                });
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#070B16] px-2 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back</span>
            </button>

            <button
              type="button"
              disabled={totalTraces === 0}
              onClick={() => {
                setIsReplaying(false);
                setReplayLimit((prev) => {
                  const next = (prev ?? 0) + 1;
                  return next > totalTraces ? totalTraces : next;
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#070B16] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <StepForward className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Step</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsReplaying(false);
                setReplayLimit(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#070B16] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-500 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Show All</span>
            </button>
          </div>
        </div>

        {liveBanner && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-cyan-500/40 bg-cyan-950/25 px-3 py-2 text-xs text-cyan-200">
            <span>{liveBanner.label}</span>
            <button
              type="button"
              onClick={() => {
                setSelectedSessionId(liveBanner.sessionId);
                setLiveBanner(null);
              }}
              className="rounded bg-cyan-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer"
            >
              Inspect Live Session
            </button>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-4 py-2.5 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      {/* Main Split: LangGraph React Flow Canvas + Live State & Message Passing Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div
          data-testid="langgraph-workflow-canvas"
          className="lg:col-span-7 h-[360px] sm:h-[490px] rounded-xl border border-slate-800/80 bg-[#090E1C] overflow-hidden relative"
        >
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            fitView
            fitViewOptions={{ padding: 0.24 }}
            onNodeClick={(_evt, node) => {
              setSelectedEdgeId(null);
              setSelectedAgentId(node.id);
              setInspectorTab('inspector');
            }}
            onEdgeClick={(_evt, edge) => {
              setSelectedEdgeId(edge.id);
              setInspectorTab('inspector');
            }}
          >
            <Background color="#1E293B" gap={20} />
            <Controls />
            <MiniMap
              className="hidden sm:block"
              nodeColor={(n) => {
                const status = (n.data as { status?: string })?.status;
                if (status === 'running') return '#8B5CF6';
                if (status === 'completed') return '#10B981';
                return '#334155';
              }}
              maskColor="rgba(7, 11, 22, 0.78)"
              style={{
                width: 112,
                height: 68,
                backgroundColor: '#0B1121',
                border: '1px solid #1E293B',
              }}
            />
          </ReactFlow>
        </div>

        <aside className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0E1526] p-4 flex flex-col h-[440px] sm:h-[490px] overflow-hidden">
          {/* Inspector Sub-Tabs */}
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#070B16] p-1 mb-3 shrink-0">
            <button
              type="button"
              onClick={() => setInspectorTab('inspector')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                inspectorTab === 'inspector'
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Node / Edge</span>
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('state')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                inspectorTab === 'state'
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Braces className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Graph State</span>
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('messages')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                inspectorTab === 'messages'
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <MessageSquareCode className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Message Bus ({messagePackets.length})</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto pr-1 space-y-3">
            {inspectorTab === 'inspector' && (
              <>
                {activeEdgeMessage ? (
                  <>
                    <div className="flex items-center gap-2 text-xs text-cyan-400">
                      <ArrowRightLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Inter-Agent State Handoff</span>
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-100">
                        {activeEdgeMessage.sourceAgent} → {activeEdgeMessage.targetAgent}
                      </h2>
                      <p className="text-xs font-mono text-slate-400 mt-0.5">
                        Channel: {activeEdgeMessage.channelLabel}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-300 mb-1.5">
                        Transferred State Payload (JSON)
                      </p>
                      <pre className="rounded-lg border border-slate-800 bg-[#070B16] p-3 text-[11px] text-cyan-200 overflow-x-auto font-mono leading-relaxed">
                        {JSON.stringify(activeEdgeMessage.payloadPreview, null, 2)}
                      </pre>
                    </div>
                  </>
                ) : activeAgentState ? (
                  <>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-cyan-400 font-medium font-mono">
                        Node 0{activeAgentState.descriptor.stepOrder} · {activeAgentState.descriptor.nodeKey} ·{' '}
                        {activeAgentState.status}
                      </span>
                      {activeAgentState.latestTrace?.latencyMs ? (
                        <span className="font-mono tabular-nums text-emerald-300">
                          {activeAgentState.latestTrace.latencyMs}ms · {activeAgentState.executionCount}x
                        </span>
                      ) : null}
                    </div>

                    <div>
                      <h2 className="text-sm font-semibold text-slate-100">
                        {activeAgentState.descriptor.agentName}
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {activeAgentState.descriptor.role}
                      </p>
                    </div>

                    {activeAgentState.latestTrace ? (
                      <div className="space-y-3">
                        <div>
                          <p className="text-xs font-medium text-slate-300 mb-1">
                            Inbound Context (inputSummary)
                          </p>
                          <pre className="rounded-lg border border-slate-800 bg-[#070B16] p-3 text-[11px] text-slate-300 overflow-x-auto font-mono leading-relaxed">
                            {JSON.stringify(activeAgentState.latestTrace.inputSummary, null, 2)}
                          </pre>
                        </div>
                        <div>
                          <p className="text-xs font-medium text-slate-300 mb-1">
                            Structured JSON Output (outputData)
                          </p>
                          <pre className="rounded-lg border border-slate-800 bg-[#070B16] p-3 text-[11px] text-violet-200 overflow-x-auto font-mono leading-relaxed">
                            {JSON.stringify(activeAgentState.latestTrace.outputData, null, 2)}
                          </pre>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-slate-800 bg-[#070B16] p-4 text-xs text-slate-400">
                        This agent has not emitted an execution record in the current replay window
                        or session stage yet.
                      </div>
                    )}
                  </>
                ) : null}
              </>
            )}

            {inspectorTab === 'state' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-cyan-300">
                    LangGraph Annotation.Root Snapshot
                  </span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {sharedStateSnapshot.traceCount} updates applied
                  </span>
                </div>
                <pre className="rounded-lg border border-slate-800 bg-[#070B16] p-3 text-[11px] text-slate-200 overflow-x-auto font-mono leading-relaxed">
                  {JSON.stringify(sharedStateSnapshot, null, 2)}
                </pre>
              </div>
            )}

            {inspectorTab === 'messages' && (
              <div className="space-y-2.5">
                {messagePackets.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    No inter-agent state packets recorded in the current step window yet.
                  </p>
                ) : (
                  messagePackets.map((pkt) => (
                    <button
                      key={pkt.id}
                      type="button"
                      onClick={() => {
                        if (pkt.edgeId) {
                          setSelectedEdgeId(pkt.edgeId);
                        } else {
                          setSelectedEdgeId(null);
                          setSelectedAgentId(pkt.sourceId);
                        }
                        setInspectorTab('inspector');
                      }}
                      className="w-full text-left rounded-lg border border-slate-800 bg-[#070B16] p-3 hover:border-cyan-500/60 transition-colors cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-cyan-300 truncate">
                          {pkt.sourceAgent} → {pkt.targetAgent}
                        </span>
                        <span className="text-emerald-400 tabular-nums shrink-0">
                          {pkt.latencyMs}ms
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-violet-300">
                        channel: {pkt.channelLabel}
                      </p>
                      <p className="text-xs text-slate-300 truncate">{pkt.summary}</p>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Chronological Agent Execution & Message Trace */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0E1526] p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Recorded LangGraph Execution Trace ({filteredTraces.length} of {totalTraces} steps)
            </h3>
            <p className="text-xs text-slate-400">
              Click any node, channel label, or trace step to inspect payloads and state updates
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={traceSearch}
              onChange={(e) => setTraceSearch(e.target.value)}
              placeholder="Filter traces or payloads..."
              aria-label="Filter LangGraph traces"
              className="w-full rounded-lg border border-slate-700 bg-[#070B16] pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>
        </div>

        {filteredTraces.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">
            No matching agent execution records in the current filter or replay window.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredTraces.map((trace) => (
              <button
                key={trace.id}
                type="button"
                onClick={() => {
                  const matched = agentStates.find(
                    (s) => s.descriptor.agentName === trace.agentName,
                  );
                  if (matched) {
                    setSelectedEdgeId(null);
                    setSelectedAgentId(matched.descriptor.id);
                    setInspectorTab('inspector');
                  }
                }}
                className="text-left rounded-lg border border-slate-800 bg-[#070B16] p-3 hover:border-violet-500/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-100 truncate">
                    #{trace.stepOrder} {trace.agentName}
                  </span>
                  <span className="font-mono tabular-nums text-emerald-400 shrink-0">
                    {trace.latencyMs}ms
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1 truncate font-mono">
                  {JSON.stringify(trace.outputData).slice(0, 95)}…
                </p>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
