import { ArrowRight, CheckCircle2, Circle, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BootstrapPayload } from '../types/app';

interface StudentDashboardProps {
  data: BootstrapPayload;
  onStartViva: (topicId?: number) => void;
  onOpenReport: (sessionId: number) => void;
  onToggleRecommendation: (id: number, completed: boolean) => Promise<void>;
}

export function StudentDashboard({
  data,
  onStartViva,
  onOpenReport,
  onToggleRecommendation,
}: StudentDashboardProps) {
  const [expandedRec, setExpandedRec] = useState<number | null>(
    data.recommendations[0]?.id ?? null,
  );

  const completedSessions = data.sessions.filter((s) => s.status === 'completed');
  const scoredSessions = completedSessions.filter((s) => s.evaluation !== null);
  const avgScore = scoredSessions.length
    ? Math.round(
        scoredSessions.reduce(
          (sum, s) => sum + (s.evaluation!.facultyOverrideScore ?? s.evaluation!.totalScore),
          0,
        ) / scoredSessions.length,
      )
    : 0;

  const activeMisconceptions = data.misconceptions.filter((m) => !m.resolved).length;
  const conceptNodes = data.knowledgeGraph.nodes.filter((n) => n.nodeType === 'concept');
  const avgMastery = conceptNodes.length
    ? Math.round(
        (conceptNodes.reduce((sum, n) => sum + n.masteryScore, 0) / conceptNodes.length) * 100,
      )
    : 0;

  const topicChartData = data.topics.map((topic) => {
    const topicNodes = conceptNodes.filter((n) => n.topicId === topic.id);
    const masteryPct = topicNodes.length
      ? Math.round(
          (topicNodes.reduce((sum, n) => sum + n.masteryScore, 0) / topicNodes.length) * 100,
        )
      : 0;
    const stabilityPct = topicNodes.length
      ? Math.round(
          (topicNodes.reduce((sum, n) => sum + n.stabilityScore, 0) / topicNodes.length) * 100,
        )
      : 0;
    return {
      name: topic.name.replace('Object-Oriented Programming', 'OOP').replace('Python ', ''),
      fullName: topic.name,
      mastery: masteryPct,
      stability: stabilityPct,
    };
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-slate-800/80 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-cyan-400">
            Python Programming · Reasoning &amp; Mastery Overview
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50">
            Student Assessment Workspace
          </h1>
          <p className="text-sm text-slate-400 max-w-2xl">
            Track conceptual mastery across Python programming topics, inspect recent oral
            examinations, and resolve detected reasoning gaps.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onStartViva()}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-violet-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Launch AI Viva Room</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0E1526] p-5">
          <p className="text-xs font-medium text-slate-400">Completed Viva Sessions</p>
          <p className="mt-2 text-3xl font-semibold text-slate-50 tabular-nums font-mono">
            {completedSessions.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {completedSessions.length === 0 ? 'No completed assessments yet' : 'Live examinations'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0E1526] p-5">
          <p className="text-xs font-medium text-slate-400">Mean Rubric Score</p>
          <p className="mt-2 text-3xl font-semibold text-slate-50 tabular-nums font-mono">
            {avgScore}
            <span className="text-base font-normal text-slate-400">/100</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Across 4 reasoning criteria</p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0E1526] p-5">
          <p className="text-xs font-medium text-slate-400">Concept Mastery Index</p>
          <p className="mt-2 text-3xl font-semibold text-cyan-400 tabular-nums font-mono">
            {avgMastery}%
          </p>
          <p className="mt-1 text-xs text-slate-500">{conceptNodes.length} tracked concepts</p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0E1526] p-5">
          <p className="text-xs font-medium text-slate-400">Unresolved Misconceptions</p>
          <p className="mt-2 text-3xl font-semibold text-amber-400 tabular-nums font-mono">
            {activeMisconceptions}
          </p>
          <p className="mt-1 text-xs text-slate-500">Flagged by Misconception Agent</p>
        </div>
      </div>

      {/* Main Analytics + Topic Mastery */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0E1526] p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Topic Mastery &amp; Knowledge Stability
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Comparing conceptual mastery vs transfer stability across Python programming modules
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-400 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-violet-500" aria-hidden="true" />
                Mastery
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-cyan-400" aria-hidden="true" />
                Stability
              </span>
            </div>
          </div>
          <div className="h-64 w-full">
            {conceptNodes.length === 0 ? (
              <div className="h-full rounded-lg border border-dashed border-slate-800 bg-[#070B16]/70 flex flex-col items-center justify-center text-center px-6 space-y-2.5">
                <p className="text-sm font-medium text-slate-200">
                  No concept mastery metrics recorded yet
                </p>
                <p className="text-xs text-slate-400 max-w-md">
                  Topic mastery and transfer stability percentages update automatically once you
                  complete an examination in the AI Viva Room.
                </p>
                <button
                  type="button"
                  onClick={() => onStartViva()}
                  className="rounded-lg border border-slate-700 bg-[#0E1526] px-3.5 py-1.5 text-xs font-medium text-cyan-300 hover:border-cyan-500 transition-colors cursor-pointer"
                >
                  Start First Assessment
                </button>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topicChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#94A3B8', fontSize: 12 }}
                    axisLine={{ stroke: '#1E293B' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: '#94A3B8', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1120',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                  />
                  <Bar dataKey="mastery" name="Mastery (%)" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="stability" name="Stability (%)" fill="#22D3EE" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0E1526] p-6">
          <h2 className="text-base font-semibold text-slate-100">Python Programming Topics</h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">
            Select a module to start an adaptive oral viva
          </p>
          <div className="divide-y divide-slate-800/80">
            {data.topics.map((topic) => {
              const stat = topicChartData.find((c) => c.fullName === topic.name);
              return (
                <div
                  key={topic.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100 truncate">{topic.name}</p>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {topic.difficultyBaseline} baseline · {stat?.mastery ?? 0}% mastery
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartViva(topic.id)}
                    className="rounded-md border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-violet-500 hover:text-violet-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Examine
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Bottom 2-column: Recent History + Learning Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0E1526] p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Recent Examination History</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Inspect rubric evidence, agent reasoning traces, and transcripts
              </p>
            </div>
          </div>
          {data.sessions.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-slate-400">No examinations recorded yet.</p>
              <button
                type="button"
                onClick={() => onStartViva()}
                className="mt-3 rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-500 cursor-pointer"
              >
                Begin First Viva
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-xs font-medium text-slate-400">
                    <th className="pb-2.5 pr-4">Topic &amp; Origin</th>
                    <th className="pb-2.5 pr-4">Method</th>
                    <th className="pb-2.5 pr-4 text-right">Turns</th>
                    <th className="pb-2.5 pr-4 text-right">Score</th>
                    <th className="pb-2.5 text-right">Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-sm">
                  {data.sessions.slice(0, 6).map((session) => {
                    const effectiveScore =
                      session.evaluation?.facultyOverrideScore ?? session.evaluation?.totalScore;
                    return (
                      <tr key={session.id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 pr-4">
                          <p className="font-medium text-slate-100">{session.topicName}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Live Session ·{' '}
                            {new Date(session.startedAt).toLocaleDateString()}
                          </p>
                        </td>
                        <td className="py-3 pr-4 text-xs text-slate-300 capitalize">
                          {session.mode}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-300">
                          {session.questionCount}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-100">
                          {typeof effectiveScore === 'number' ? `${effectiveScore}/100` : 'Active'}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onOpenReport(session.id)}
                            className="text-xs font-medium text-cyan-400 hover:text-cyan-300 whitespace-nowrap cursor-pointer"
                          >
                            View Report
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0E1526] p-6">
          <h2 className="text-base font-semibold text-slate-100">
            Recommended Learning Activities
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">
            Targeted revision plans generated by the Learning Recommendation Agent
          </p>
          {data.recommendations.length === 0 ? (
            <p className="text-sm text-slate-400 py-6">
              Complete an AI Viva session to receive targeted practice questions and revision steps.
            </p>
          ) : (
            <div className="space-y-3">
              {data.recommendations.slice(0, 4).map((rec) => {
                const isOpen = expandedRec === rec.id;
                return (
                  <div
                    key={rec.id}
                    className="rounded-lg border border-slate-800 bg-[#0B1120] p-4"
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        aria-label={`Mark "${rec.title}" as ${rec.completed ? 'incomplete' : 'complete'}`}
                        onClick={() => onToggleRecommendation(rec.id, !rec.completed)}
                        className="mt-0.5 text-slate-400 hover:text-cyan-400 transition-colors shrink-0 cursor-pointer"
                      >
                        {rec.completed ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <Circle className="h-4 w-4" />
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={`text-sm font-medium ${
                              rec.completed ? 'line-through text-slate-500' : 'text-slate-100'
                            }`}
                          >
                            {rec.title}
                          </p>
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            aria-label={`Toggle practice questions for ${rec.title}`}
                            onClick={() => setExpandedRec(isOpen ? null : rec.id)}
                            className="text-slate-400 hover:text-slate-200 shrink-0 cursor-pointer"
                          >
                            {isOpen ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">
                          {rec.topicName} · {rec.priority} priority
                        </p>
                        {isOpen && (
                          <div className="mt-3 pt-3 border-t border-slate-800/80 space-y-2.5">
                            <p className="text-xs text-slate-300 leading-relaxed">{rec.rationale}</p>
                            {rec.practiceQuestions?.map((pq, idx) => (
                              <div key={idx} className="text-xs text-slate-300 bg-[#070B16] p-2.5 rounded-md border border-slate-800/70">
                                <p className="font-medium text-cyan-300">
                                  Practice ({pq.targetConcept}): {pq.question}
                                </p>
                                <p className="text-slate-400 mt-1">Hint: {pq.hint}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
