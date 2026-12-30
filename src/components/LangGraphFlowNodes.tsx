import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  Handle,
  Position,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { CheckCircle2, Clock, Loader2 } from 'lucide-react';

export interface AgentFlowNodeData extends Record<string, unknown> {
  stepOrder: number;
  nodeKey: string;
  agentName: string;
  role: string;
  status: 'queued' | 'running' | 'completed';
  latencyMs?: number | null;
  executionCount: number;
  summaryText: string;
  sourcePosition: Position;
  targetPosition: Position;
  isSelected: boolean;
}

export type AgentFlowNodeType = Node<AgentFlowNodeData, 'langgraphAgent'>;

export function AgentFlowNode({ data }: NodeProps<AgentFlowNodeType>) {
  const isRunning = data.status === 'running';
  const isCompleted = data.status === 'completed';

  const containerTone = data.isSelected
    ? 'border-cyan-400 bg-[#0F1B33] shadow-[0_0_24px_rgba(34,211,238,0.22)]'
    : isRunning
      ? 'border-violet-400 bg-[#171436] shadow-[0_0_24px_rgba(139,92,246,0.28)]'
      : isCompleted
        ? 'border-emerald-500/60 bg-[#0C1527]'
        : 'border-slate-700/80 bg-[#0A101E]';

  return (
    <div
      className={`w-[244px] rounded-xl border p-3 transition-all duration-200 text-left ${containerTone}`}
    >
      <Handle
        type="target"
        position={data.targetPosition}
        className="!h-2.5 !w-2.5 !border-2 !border-[#070B16] !bg-cyan-400"
      />

      <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
        <span className="inline-flex items-center gap-1.5 text-slate-400 truncate">
          <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-slate-800 text-[10px] font-semibold text-cyan-300">
            0{data.stepOrder}
          </span>
          <span className="truncate">{data.nodeKey}</span>
        </span>

        <span className="inline-flex items-center gap-1 shrink-0 tabular-nums">
          {isRunning ? (
            <span className="inline-flex items-center gap-1 text-violet-300 font-semibold">
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              <span>LIVE</span>
            </span>
          ) : isCompleted ? (
            <span className="inline-flex items-center gap-1 text-emerald-400">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              <span>{data.latencyMs ? `${data.latencyMs}ms` : 'Done'}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-slate-500">
              <Clock className="h-3 w-3" aria-hidden="true" />
              <span>Queued</span>
            </span>
          )}
        </span>
      </div>

      <p className="mt-1.5 text-xs font-semibold text-slate-100 leading-snug">
        {data.agentName}
      </p>
      <p className="mt-0.5 text-[11px] text-slate-400 line-clamp-1">{data.role}</p>

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2 text-[10px]">
        <span
          className={`truncate font-mono ${
            isRunning
              ? 'text-violet-200'
              : isCompleted
                ? 'text-cyan-200/90'
                : 'text-slate-500'
          }`}
          title={data.summaryText}
        >
          {data.summaryText}
        </span>
        {data.executionCount > 0 && (
          <span className="shrink-0 rounded bg-slate-800/90 px-1.5 py-0.5 font-mono tabular-nums text-slate-300">
            {data.executionCount}x
          </span>
        )}
      </div>

      <Handle
        type="source"
        position={data.sourcePosition}
        className="!h-2.5 !w-2.5 !border-2 !border-[#070B16] !bg-violet-400"
      />
    </div>
  );
}

export interface MessagePassingEdgeData extends Record<string, unknown> {
  channelLabel: string;
  isLiveFlow: boolean;
  isCompleted: boolean;
  isEdgeSelected: boolean;
  fieldCount: number;
  onSelectEdge?: (edgeId: string) => void;
}

export type MessagePassingEdgeType = Edge<MessagePassingEdgeData, 'messageChannel'>;

export function MessagePassingEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  style,
  data,
}: EdgeProps<MessagePassingEdgeType>) {
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 14,
  });

  const isSelected = Boolean(data?.isEdgeSelected);
  const isLive = Boolean(data?.isLiveFlow);
  const isCompleted = Boolean(data?.isCompleted);

  return (
    <>
      <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} style={style} interactionWidth={28} />

      {(isLive || isCompleted) && (
        <circle r={isLive ? 4 : 3} fill={isSelected || isLive ? '#22D3EE' : '#A78BFA'}>
          <animateMotion dur={isLive ? '1.2s' : '2.4s'} repeatCount="indefinite" path={edgePath} />
        </circle>
      )}

      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            pointerEvents: 'all',
          }}
          className="nodrag nopan"
        >
          <button
            type="button"
            onClick={(evt) => {
              evt.stopPropagation();
              data?.onSelectEdge?.(id);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-mono transition-colors cursor-pointer ${
              isSelected
                ? 'border-cyan-400 bg-cyan-950/90 text-cyan-100 shadow-sm'
                : isLive || isCompleted
                  ? 'border-violet-500/50 bg-[#0A1124]/95 text-slate-200 hover:border-cyan-400'
                  : 'border-slate-800 bg-[#080D1B]/95 text-slate-400 hover:border-slate-600'
            }`}
          >
            <span>{data?.channelLabel ?? id}</span>
            {typeof data?.fieldCount === 'number' && data.fieldCount > 0 && (
              <span className="text-[9px] text-cyan-300/90 tabular-nums">
                ({data.fieldCount})
              </span>
            )}
          </button>
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
