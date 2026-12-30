import { AlertTriangle, Download, FileCheck2, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../lib/firebase';
import type { BootstrapPayload, SessionDetailPayload } from '../types/app';
import { exportEvaluationPdf } from '../utils/pdfReport';
import { RubricScorecard } from './RubricScorecard';

interface EvaluationReportsProps {
  data: BootstrapPayload;
  selectedSessionId: number | null;
  onSelectSession: (id: number) => void;
}

export function EvaluationReports({
  data,
  selectedSessionId,
  onSelectSession,
}: EvaluationReportsProps) {
  const completedSessions = data.sessions.filter((s) => s.status === 'completed');
  const activeId = selectedSessionId ?? completedSessions[0]?.id ?? data.sessions[0]?.id ?? null;

  const [detail, setDetail] = useState<SessionDetailPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiFetch(`/api/sessions/${activeId}`)
      .then(async (resp) => {
        const json = await resp.json();
        if (!resp.ok) throw new Error(json.error || 'Failed to load evaluation report.');
        if (!cancelled) setDetail(json);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load report.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeId]);

  if (!activeId) {
    return (
      <div className="rounded-xl border border-slate-800/80 bg-[#0E1526] p-10 text-center space-y-2">
        <h1 className="text-xl font-semibold text-slate-100">No Examination Reports Available</h1>
        <p className="text-sm text-slate-400">
          Complete an examination in the AI Viva Room to view evidence-backed scores and download
          PDF reports.
        </p>
      </div>
    );
  }

  const ev = detail?.evaluation;
  const dimensionData = ev
    ? [
        { name: 'Conceptual', score: ev.conceptualScore, max: 25 },
        { name: 'Logical', score: ev.logicalScore, max: 25 },
        { name: 'Technical', score: ev.technicalScore, max: 25 },
        { name: 'Problem-Solving', score: ev.problemSolvingScore, max: 25 },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <p className="text-xs font-medium text-cyan-400">
            Explainable Evaluation Engine · Evidence-Backed Rubric
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50 mt-1">
            Evaluation &amp; Assessment Reports
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Every criterion score is linked to verbatim student quotes and flagged for faculty
            review when uncertain.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto shrink-0">
          <label htmlFor="report-session-select" className="sr-only">
            Select examination session
          </label>
          <select
            id="report-session-select"
            value={activeId}
            onChange={(e) => onSelectSession(Number(e.target.value))}
            className="w-full sm:w-auto max-w-full rounded-lg border border-slate-700 bg-[#0E1526] px-3 py-2 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
          >
            {data.sessions.map((s) => (
              <option key={s.id} value={s.id}>
                Session #{s.id} · {s.topicName} ({s.status})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={!detail}
            onClick={() => detail && exportEvaluationPdf(detail)}
            className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download PDF Report</span>
          </button>
        </div>
      </div>

      {loading && (
        <div className="rounded-xl border border-slate-800/80 bg-[#0E1526] p-12 flex items-center justify-center gap-3 text-sm text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-violet-400" aria-hidden="true" />
          <span>Loading evidence-backed report...</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {!loading && detail && (
        <>
          {ev?.flaggedForFacultyReview && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-950/20 px-4 py-3 text-sm text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-medium">Flagged for Human Faculty Review</p>
                <p className="text-xs text-amber-300/90 mt-0.5">
                  {ev.facultyNotes ||
                    'Ambiguous or brief response patterns detected. AI evaluations support formative feedback and require faculty validation for academic decisions.'}
                </p>
              </div>
            </div>
          )}

          {/* Top Score Summary + Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-5">
              <RubricScorecard
                evaluation={ev}
                isSampleData={detail.session.isSampleData}
                mode={detail.session.mode}
              />
            </div>

            <div className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0E1526] p-6 flex flex-col justify-between">
              <h2 className="text-base font-semibold text-slate-100 mb-4">
                Rubric Dimension Profile
              </h2>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dimensionData} layout="vertical" margin={{ left: 20, right: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" horizontal={false} />
                    <XAxis type="number" domain={[0, 25]} tick={{ fill: '#94A3B8', fontSize: 12 }} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={110}
                      tick={{ fill: '#E2E8F0', fontSize: 12 }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B1120',
                        border: '1px solid #334155',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="score"
                      name="Score (out of 25)"
                      fill="#8B5CF6"
                      radius={[0, 4, 4, 0]}
                      animationDuration={750}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Evidence-Backed Evaluation Table */}
          {ev && (
            <section className="rounded-xl border border-slate-800/80 bg-[#0E1526] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <FileCheck2 className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                <h2 className="text-base font-semibold text-slate-100">
                  Evidence-Backed Criterion Breakdown
                </h2>
              </div>
              <div className="divide-y divide-slate-800/80">
                {ev.evidenceList.map((item, idx) => (
                  <div key={idx} className="py-4 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-center justify-between gap-4">
                      <h3 className="text-sm font-medium text-slate-100">{item.criterion}</h3>
                      <span className="text-sm font-mono tabular-nums text-cyan-300">
                        {item.score}/{item.maxScore}
                      </span>
                    </div>
                    <p className="text-xs text-violet-300 bg-[#070B16] border border-slate-800/80 rounded-md px-3 py-2 italic">
                      Verbatim Evidence: &ldquo;{item.quote}&rdquo;
                    </p>
                    <p className="text-xs text-slate-300 leading-relaxed">{item.justification}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Transcript + Recommendations */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0E1526] p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-100">Examination Transcript</h2>
              <div className="space-y-4">
                {detail.responses.map((r) => (
                  <div key={r.id} className="rounded-lg border border-slate-800 bg-[#070B16] p-4 space-y-2">
                    <p className="text-xs text-slate-400">
                      Turn {r.turnIndex} · {r.questionType.replace('_', ' ')} · {r.difficultyLevel}
                    </p>
                    <p className="text-sm font-medium text-slate-100">{r.questionText}</p>
                    <p className="text-sm text-slate-300">{r.responseText}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0E1526] p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-100">
                Personalized Improvement Plan
              </h2>
              {detail.recommendations.length === 0 ? (
                <p className="text-sm text-slate-400">No recommendations recorded for this session.</p>
              ) : (
                <div className="space-y-3">
                  {detail.recommendations.map((rec) => (
                    <div
                      key={rec.id}
                      className="rounded-lg border border-slate-800 bg-[#070B16] p-4 space-y-2"
                    >
                      <p className="text-sm font-medium text-slate-100">{rec.title}</p>
                      <p className="text-xs text-slate-400">{rec.rationale}</p>
                      {rec.practiceQuestions?.map((pq, idx) => (
                        <div key={idx} className="text-xs text-cyan-300 pt-1">
                          Practice: {pq.question}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              <p className="text-xs text-slate-500 pt-2 border-t border-slate-800/80">
                Research &amp; Assessment Ethics: AI scoring assists formative understanding and
                faculty review; final academic evaluations remain under human instructor oversight.
              </p>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
