import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react';
import { AlertCircle, GitFork, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BootstrapPayload, KnowledgeNode } from '../types/app';

interface KnowledgeIntelligenceProps {
  data: BootstrapPayload;
}

export function KnowledgeIntelligence({ data }: KnowledgeIntelligenceProps) {
  const [selectedTopicFilter, setSelectedTopicFilter] = useState<string>('all');
  const [selectedNode, setSelectedNode] = useState<KnowledgeNode | null>(
    data.knowledgeGraph.nodes[0] ?? null,
  );

  const filteredNodes = useMemo(() => {
    if (selectedTopicFilter === 'all') return data.knowledgeGraph.nodes;
    const topicIdNum = Number(selectedTopicFilter);
    return data.knowledgeGraph.nodes.filter((n) => n.topicId === topicIdNum);
  }, [data.knowledgeGraph.nodes, selectedTopicFilter]);

  const { flowNodes, flowEdges } = useMemo(() => {
    const visibleKeys = new Set(filteredNodes.map((n) => n.nodeKey));

    const conceptList = filteredNodes.filter((n) => n.nodeType !== 'misconception');
    const misconceptionList = filteredNodes.filter((n) => n.nodeType === 'misconception');

    const conceptRows = Math.max(1, Math.ceil(conceptList.length / 3));
    const misconceptionBaseY = 40 + conceptRows * 135;

    const nodes: Node[] = [
      ...conceptList.map((n, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const pct = Math.round(n.masteryScore * 100);
        const displayLabel = n.label.replace(/^[a-z]/, (c) => c.toUpperCase());
        return {
          id: n.nodeKey,
          position: { x: 40 + col * 270, y: 30 + row * 135 },
          data: {
            label: `${displayLabel} (${pct}%)`,
          },
          style: {
            background: '#0F172A',
            color: '#F1F5F9',
            border: selectedNode?.nodeKey === n.nodeKey ? '2px solid #22D3EE' : '1px solid #4C1D95',
            borderRadius: '10px',
            padding: '10px 14px',
            fontSize: '12px',
            fontWeight: 500,
            width: 225,
          },
        };
      }),
      ...misconceptionList.map((n, idx) => {
        const col = idx % 3;
        return {
          id: n.nodeKey,
          position: { x: 55 + col * 270, y: misconceptionBaseY + Math.floor(idx / 3) * 115 },
          data: {
            label: `Misconception: ${n.label}`,
          },
          style: {
            background: '#271419',
            color: '#FDE68A',
            border: selectedNode?.nodeKey === n.nodeKey ? '2px solid #F59E0B' : '1px solid #92400E',
            borderRadius: '10px',
            padding: '10px 14px',
            fontSize: '12px',
            fontWeight: 500,
            width: 235,
          },
        };
      }),
    ];

    const edges: Edge[] = data.knowledgeGraph.edges
      .filter((e) => visibleKeys.has(e.sourceKey) && visibleKeys.has(e.targetKey))
      .map((e) => {
        const isMisc = e.relationshipType === 'causes_misconception';
        const isTransfer = e.relationshipType === 'transfers_to';
        return {
          id: `edge-${e.id}`,
          source: e.sourceKey,
          target: e.targetKey,
          label: e.relationshipType.replace(/_/g, ' '),
          animated: isTransfer,
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: isMisc ? '#F59E0B' : isTransfer ? '#22D3EE' : '#8B5CF6',
          },
          style: {
            stroke: isMisc ? '#F59E0B' : isTransfer ? '#22D3EE' : '#8B5CF6',
            strokeWidth: 1.75,
          },
          labelStyle: { fill: '#94A3B8', fontSize: 10 },
          labelBgStyle: { fill: '#070B16', fillOpacity: 0.85 },
        };
      });

    return { flowNodes: nodes, flowEdges: edges };
  }, [filteredNodes, data.knowledgeGraph.edges, selectedNode]);

  const gapChartData = useMemo(
    () =>
      data.knowledgeGraph.nodes
        .filter((n) => n.nodeType === 'concept')
        .map((n) => {
          const clean = n.label.replace(/^[a-z]/, (c) => c.toUpperCase());
          return {
            concept: clean.length > 15 ? `${clean.slice(0, 15)}…` : clean,
            mastery: Math.round(n.masteryScore * 100),
            stability: Math.round(n.stabilityScore * 100),
          };
        }),
    [data.knowledgeGraph.nodes],
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <p className="text-xs font-medium text-cyan-400">
            Concept Relationship Mapping · Knowledge Stability Testing
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50 mt-1">
            Knowledge Intelligence Graph
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Explore causal relationships between Python concepts, recurring misconceptions, and
            transfer stability scores.
          </p>
        </div>

        <div className="shrink-0">
          <label htmlFor="kg-topic-filter" className="sr-only">
            Filter knowledge graph by topic
          </label>
          <select
            id="kg-topic-filter"
            value={selectedTopicFilter}
            onChange={(e) => setSelectedTopicFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#0E1526] px-3.5 py-2 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
          >
            <option value="all">All Python Programming Topics</option>
            {data.topics.map((t) => (
              <option key={t.id} value={String(t.id)}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {data.knowledgeGraph.nodes.length === 0 ? (
        <div
          data-testid="knowledge-graph-empty"
          className="rounded-xl border border-slate-800/80 bg-[#0E1526] p-10 text-center space-y-2.5"
        >
          <GitFork className="h-6 w-6 text-cyan-400 mx-auto" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-slate-100">No Knowledge Nodes Mapped Yet</h2>
          <p className="text-sm text-slate-400 max-w-xl mx-auto">
            Your interactive concept graph, prerequisite pathways, and misconception stability
            scores will be generated automatically from your completed AI Viva examinations.
          </p>
        </div>
      ) : (
        <>
          {/* Interactive React Flow Graph + Node Inspector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div
              data-testid="knowledge-graph-canvas"
              className="lg:col-span-8 h-[460px] rounded-xl border border-slate-800/80 bg-[#090E1C] overflow-hidden"
            >
              <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                fitView
                onNodeClick={(_evt, node) => {
                  const found = data.knowledgeGraph.nodes.find((n) => n.nodeKey === node.id);
                  if (found) setSelectedNode(found);
                }}
              >
                <Background color="#1E293B" gap={20} />
                <Controls />
              </ReactFlow>
            </div>

            <aside className="lg:col-span-4 rounded-xl border border-slate-800/80 bg-[#0E1526] p-6 flex flex-col justify-between space-y-5">
              {selectedNode ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-xs text-cyan-400">
                    <GitFork className="h-4 w-4" aria-hidden="true" />
                    <span className="capitalize">{selectedNode.nodeType} Node Inspector</span>
                  </div>
                  <h2 className="text-lg font-semibold text-slate-50">{selectedNode.label}</h2>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {String(
                      selectedNode.metadata?.summary ??
                        'Click any concept or misconception node in the graph to inspect mastery and stability telemetry.',
                    )}
                  </p>

                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <div className="rounded-lg bg-[#070B16] border border-slate-800 p-3">
                      <p className="text-xs text-slate-400">Mastery</p>
                      <p className="text-xl font-semibold text-violet-300 font-mono tabular-nums mt-1">
                        {Math.round(selectedNode.masteryScore * 100)}%
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#070B16] border border-slate-800 p-3">
                      <p className="text-xs text-slate-400">Stability</p>
                      <p className="text-xl font-semibold text-cyan-300 font-mono tabular-nums mt-1">
                        {Math.round(selectedNode.stabilityScore * 100)}%
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-800/80">
                    <p className="text-xs font-medium text-slate-300 mb-2">Connected Graph Links</p>
                    <ul className="space-y-1.5 text-xs text-slate-400">
                      {data.knowledgeGraph.edges
                        .filter(
                          (e) =>
                            e.sourceKey === selectedNode.nodeKey ||
                            e.targetKey === selectedNode.nodeKey,
                        )
                        .map((e) => (
                          <li key={e.id}>
                            {e.sourceKey === selectedNode.nodeKey ? 'Outgoing' : 'Incoming'} ·{' '}
                            <span className="text-slate-200">{e.relationshipType.replace(/_/g, ' ')}</span>
                          </li>
                        ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-400">Select a node in the graph to inspect details.</p>
              )}

              <div className="rounded-lg bg-[#070B16] border border-slate-800/80 p-3.5 text-xs text-slate-400">
                <span className="font-medium text-slate-200">Legend: </span>
                Violet edges denote prerequisites; cyan animated edges denote knowledge transfer
                probes; amber edges indicate recurring misconception pathways.
              </div>
            </aside>
          </div>

          {/* Knowledge Gap Bar Chart + Misconception History */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-6 rounded-xl border border-slate-800/80 bg-[#0E1526] p-6">
              <h2 className="text-base font-semibold text-slate-100">
                Concept Mastery vs Stability Gap
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 mb-4">
                Highlights concepts where initial recall exceeds transfer stability under novel probing
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={gapChartData} margin={{ top: 8, right: 8, left: -20, bottom: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis
                      dataKey="concept"
                      interval={0}
                      angle={-18}
                      textAnchor="end"
                      height={52}
                      tick={{ fill: '#94A3B8', fontSize: 10 }}
                      axisLine={{ stroke: '#1E293B' }}
                      tickLine={false}
                    />
                    <YAxis domain={[0, 100]} tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B1120',
                        border: '1px solid #334155',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="mastery" name="Mastery (%)" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="stability" name="Stability (%)" fill="#22D3EE" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

        <section className="lg:col-span-6 rounded-xl border border-slate-800/80 bg-[#0E1526] p-6">
          <div className="flex items-center gap-2 mb-1">
            <ShieldAlert className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-100">Detected Misconception History</h2>
          </div>
          <p className="text-xs text-slate-400 mb-4">
            Conceptual assumptions flagged with verbatim response evidence
          </p>

          {data.misconceptions.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400 flex flex-col items-center gap-2">
              <AlertCircle className="h-5 w-5 text-slate-500" aria-hidden="true" />
              <span>No misconceptions detected yet.</span>
            </div>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {data.misconceptions.map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg border border-slate-800 bg-[#070B16] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-amber-300">{m.misconceptionTitle}</span>
                    <span className="text-slate-400 capitalize">
                      {m.severity} · {m.resolved ? 'Resolved' : 'Needs Review'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{m.description}</p>
                  <p className="text-xs text-slate-400 italic">
                    Evidence: &ldquo;{m.evidenceQuote}&rdquo;
                  </p>
                </div>
              ))}
            </div>
          )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
