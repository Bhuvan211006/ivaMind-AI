import { Download, FlaskConical, Loader2, Plus, Trash2 } from 'lucide-react';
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
import { apiFetch } from '../lib/firebase';
import type { BootstrapPayload, FacultySessionRow, RubricCriterion } from '../types/app';
import { LangGraphWorkflowPanel } from './LangGraphWorkflowPanel';

interface FacultyPortalProps {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onOpenReport: (sessionId: number) => void;
}

type FacultyTab = 'questions' | 'rubric' | 'reviews' | 'experiments' | 'workflow';

export function FacultyPortal({ data, onRefresh, onOpenReport }: FacultyPortalProps) {
  const [activeTab, setActiveTab] = useState<FacultyTab>('questions');
  const [topicFilter, setTopicFilter] = useState<string>('all');

  // Add question form state
  const [newTopicId, setNewTopicId] = useState<number>(data.topics[0]?.id ?? 1);
  const [newPrompt, setNewPrompt] = useState<string>('');
  const [newConcepts, setNewConcepts] = useState<string>('');
  const [newDifficulty, setNewDifficulty] = useState<string>('intermediate');
  const [newStabilityProbe, setNewStabilityProbe] = useState<boolean>(false);
  const [savingQuestion, setSavingQuestion] = useState<boolean>(false);

  // Rubric editing state
  const activeRubric = data.rubrics[0];
  const [rubricCriteria, setRubricCriteria] = useState<RubricCriterion[]>(
    activeRubric?.criteria ?? [],
  );
  const [savingRubric, setSavingRubric] = useState<boolean>(false);

  // Override modal/drawer state
  const [selectedRow, setSelectedRow] = useState<FacultySessionRow | null>(
    data.facultySessions[0] ?? null,
  );
  const [overrideScore, setOverrideScore] = useState<string>(
    selectedRow?.evaluation ? String(selectedRow.evaluation.totalScore) : '75',
  );
  const [overrideNotes, setOverrideNotes] = useState<string>('');
  const [savingOverride, setSavingOverride] = useState<boolean>(false);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrompt.trim()) {
      setErrorMessage('Question prompt cannot be empty.');
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    setSavingQuestion(true);
    try {
      const resp = await apiFetch('/api/faculty/questions', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: data.subjects[0]?.id ?? 1,
          topicId: newTopicId,
          prompt: newPrompt.trim(),
          expectedConcepts: newConcepts,
          difficultyLevel: newDifficulty,
          isStabilityProbe: newStabilityProbe,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed to add question.');
      setNewPrompt('');
      setNewConcepts('');
      setNewStabilityProbe(false);
      setStatusMessage('Question added to PostgreSQL bank with semantic embedding.');
      await onRefresh();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save question.');
    } finally {
      setSavingQuestion(false);
    }
  };

  const handleDeleteQuestion = async (id: number) => {
    setErrorMessage(null);
    try {
      const resp = await apiFetch(`/api/faculty/questions/${id}`, { method: 'DELETE' });
      if (!resp.ok) throw new Error('Failed to delete question.');
      setStatusMessage('Question removed from bank.');
      await onRefresh();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleSaveRubric = async () => {
    if (!activeRubric) return;
    setSavingRubric(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const resp = await apiFetch(`/api/faculty/rubrics/${activeRubric.id}`, {
        method: 'PUT',
        body: JSON.stringify({ criteria: rubricCriteria }),
      });
      if (!resp.ok) throw new Error('Failed to update rubric.');
      setStatusMessage('Evaluation rubric saved to PostgreSQL.');
      await onRefresh();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save rubric.');
    } finally {
      setSavingRubric(false);
    }
  };

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRow) return;
    setSavingOverride(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const resp = await apiFetch('/api/faculty/override', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: selectedRow.id,
          overrideScore: Number(overrideScore),
          facultyNotes: overrideNotes,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed to save faculty override.');
      setStatusMessage(`Faculty score override saved for Session #${selectedRow.id}.`);
      await onRefresh();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Override failed.');
    } finally {
      setSavingOverride(false);
    }
  };

  const handleExportResearchData = async () => {
    try {
      const resp = await apiFetch('/api/faculty/export');
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Export failed.');
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'vivamind-anonymized-research-data.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const filteredQuestions =
    topicFilter === 'all'
      ? data.questions
      : data.questions.filter((q) => q.topicId === Number(topicFilter));

  const experiment = data.experiments[0];
  const experimentComparisonData = [
    {
      arm: 'Adaptive Pathway',
      sessions: experiment?.adaptiveSessionCount ?? 0,
      avgScore: experiment?.metricsSummary?.adaptiveAvgScore ?? 0,
    },
    {
      arm: 'Fixed Baseline',
      sessions: experiment?.fixedSessionCount ?? 0,
      avgScore: experiment?.metricsSummary?.fixedAvgScore ?? 0,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <p className="text-xs font-medium text-cyan-400">
            Academic Governance · Experimental Protocol Console
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50 mt-1">
            Faculty Research Portal
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage curriculum questions, calibrate rubric criteria, review flagged AI assessments,
            and export anonymized research cohorts.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportResearchData}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0E1526] px-4 py-2 text-sm font-medium text-slate-100 hover:border-cyan-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <span>Export Anonymized Data</span>
        </button>
      </div>

      {/* Segmented Sub-navigation */}
      <div className="grid grid-cols-2 sm:inline-flex items-center gap-1.5 rounded-lg bg-[#0E1526] border border-slate-800/80 p-1 w-full sm:w-fit">
        {(
          [
            { id: 'questions', label: 'Question Bank' },
            { id: 'rubric', label: 'Evaluation Rubric' },
            { id: 'reviews', label: 'Review & Overrides' },
            { id: 'experiments', label: 'Research Experiments' },
            { id: 'workflow', label: 'LangGraph Workflow' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === tab.id
                ? 'bg-violet-600 text-white'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/25 px-4 py-2.5 text-xs text-emerald-200">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-4 py-2.5 text-xs text-rose-200"
        >
          {errorMessage}
        </div>
      )}

      {/* TAB 1: QUESTION BANK */}
      {activeTab === 'questions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddQuestion}
            className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0E1526] p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-100">Add Curriculum Question</h2>
            <div>
              <label htmlFor="qb-topic" className="block text-xs font-medium text-slate-300 mb-1.5">
                Topic
              </label>
              <select
                id="qb-topic"
                value={newTopicId}
                onChange={(e) => setNewTopicId(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-sm text-slate-100"
              >
                {data.topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="qb-prompt" className="block text-xs font-medium text-slate-300 mb-1.5">
                Question Prompt
              </label>
              <textarea
                id="qb-prompt"
                rows={3}
                value={newPrompt}
                onChange={(e) => setNewPrompt(e.target.value)}
                placeholder="Enter a conceptual viva question..."
                className="w-full rounded-lg border border-slate-700 bg-[#070B16] p-3 text-sm text-slate-100 placeholder:text-slate-500"
              />
            </div>

            <div>
              <label
                htmlFor="qb-concepts"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Expected Concepts (comma-separated)
              </label>
              <input
                id="qb-concepts"
                type="text"
                value={newConcepts}
                onChange={(e) => setNewConcepts(e.target.value)}
                placeholder="call stack, base condition, RecursionError"
                className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="qb-difficulty"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Difficulty
                </label>
                <select
                  id="qb-difficulty"
                  value={newDifficulty}
                  onChange={(e) => setNewDifficulty(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-sm text-slate-100"
                >
                  <option value="foundational">Foundational</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                  <option value="transfer">Transfer</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-300 pt-6 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newStabilityProbe}
                  onChange={(e) => setNewStabilityProbe(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-violet-600"
                />
                <span>Stability Probe</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingQuestion}
              className="inline-flex items-center justify-center gap-2 w-full rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50 cursor-pointer"
            >
              {savingQuestion ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Add Question to Bank</span>
            </button>
          </form>

          <section className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0E1526] p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-slate-100">
                Active Question Bank ({filteredQuestions.length})
              </h2>
              <select
                aria-label="Filter questions by topic"
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
                className="rounded-lg border border-slate-700 bg-[#070B16] px-3 py-1.5 text-xs text-slate-200"
              >
                <option value="all">All Topics</option>
                {data.topics.map((t) => (
                  <option key={t.id} value={String(t.id)}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="divide-y divide-slate-800/80">
              {filteredQuestions.map((q) => {
                const topicName = data.topics.find((t) => t.id === q.topicId)?.name ?? 'Topic';
                return (
                  <div key={q.id} className="py-3.5 flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-sm text-slate-100">{q.prompt}</p>
                      <p className="text-xs text-slate-400">
                        {topicName} · {q.difficultyLevel}
                        {q.isStabilityProbe ? ' · Stability Probe' : ''} · Concepts:{' '}
                        {q.expectedConcepts.join(', ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete question "${q.prompt.slice(0, 32)}"`}
                      onClick={() => handleDeleteQuestion(q.id)}
                      className="text-slate-500 hover:text-rose-400 p-1.5 transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: EVALUATION RUBRIC */}
      {activeTab === 'rubric' && (
        <section className="rounded-xl border border-slate-800/80 bg-[#0E1526] p-6 space-y-5 max-w-4xl">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                {activeRubric?.name ?? 'Assessment Rubric'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Configure evaluation criteria used by the Explainable Evaluation Agent
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveRubric}
              disabled={savingRubric}
              className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-50 cursor-pointer"
            >
              {savingRubric ? 'Saving...' : 'Save Rubric Changes'}
            </button>
          </div>

          <div className="space-y-4">
            {rubricCriteria.map((crit, idx) => (
              <div
                key={crit.key}
                className="rounded-lg border border-slate-800 bg-[#070B16] p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center"
              >
                <div className="md:col-span-4">
                  <label className="block text-xs text-slate-400 mb-1">Criterion Label</label>
                  <input
                    type="text"
                    value={crit.label}
                    onChange={(e) => {
                      const next = [...rubricCriteria];
                      next[idx] = { ...crit, label: e.target.value };
                      setRubricCriteria(next);
                    }}
                    className="w-full rounded-md border border-slate-700 bg-[#0E1526] px-3 py-1.5 text-sm text-slate-100"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs text-slate-400 mb-1">Weight</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0.05"
                    max="1"
                    value={crit.weight}
                    onChange={(e) => {
                      const next = [...rubricCriteria];
                      next[idx] = { ...crit, weight: Number(e.target.value) };
                      setRubricCriteria(next);
                    }}
                    className="w-full rounded-md border border-slate-700 bg-[#0E1526] px-3 py-1.5 text-sm text-slate-100 font-mono tabular-nums"
                  />
                </div>
                <div className="md:col-span-6">
                  <label className="block text-xs text-slate-400 mb-1">Descriptor</label>
                  <input
                    type="text"
                    value={crit.description}
                    onChange={(e) => {
                      const next = [...rubricCriteria];
                      next[idx] = { ...crit, description: e.target.value };
                      setRubricCriteria(next);
                    }}
                    className="w-full rounded-md border border-slate-700 bg-[#0E1526] px-3 py-1.5 text-sm text-slate-100"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 3: SESSION REVIEW & OVERRIDES */}
      {activeTab === 'reviews' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0E1526] p-6">
            <h2 className="text-base font-semibold text-slate-100 mb-4">
              Examination History &amp; Faculty Review Queue
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs text-slate-400">
                    <th className="pb-2.5 pr-3">Participant</th>
                    <th className="pb-2.5 pr-3">Topic</th>
                    <th className="pb-2.5 pr-3 text-right">AI Score</th>
                    <th className="pb-2.5 pr-3">Status</th>
                    <th className="pb-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {data.facultySessions.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-800/30">
                      <td className="py-3 pr-3 font-mono text-xs text-slate-300">
                        {row.studentAnonymizedId}
                        <span className="block text-slate-500 font-sans">
                          Live · {row.mode}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-slate-200">{row.topicName}</td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-100">
                        {row.evaluation
                          ? `${row.evaluation.facultyOverrideScore ?? row.evaluation.totalScore}/100`
                          : '--'}
                      </td>
                      <td className="py-3 pr-3 text-xs">
                        {row.evaluation?.flaggedForFacultyReview ? (
                          <span className="text-amber-400">Needs Review</span>
                        ) : (
                          <span className="text-emerald-400">Verified</span>
                        )}
                      </td>
                      <td className="py-3 text-right space-x-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRow(row);
                            const nextScore =
                              row.evaluation?.facultyOverrideScore ?? row.evaluation?.totalScore;
                            setOverrideScore(typeof nextScore === 'number' ? String(nextScore) : '');
                            setOverrideNotes(row.evaluation?.facultyNotes ?? '');
                          }}
                          className="text-xs text-violet-400 hover:text-violet-300 cursor-pointer"
                        >
                          Override
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenReport(row.id)}
                          className="text-xs text-cyan-400 hover:text-cyan-300 cursor-pointer"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <form
            onSubmit={handleSaveOverride}
            className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0E1526] p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-100">
              Faculty Evaluation Override
            </h2>
            {selectedRow ? (
              <>
                <p className="text-xs text-slate-400">
                  Reviewing Session #{selectedRow.id} ({selectedRow.studentAnonymizedId} ·{' '}
                  {selectedRow.topicName})
                </p>
                <div>
                  <label
                    htmlFor="override-score"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Faculty Adjusted Score (0-100)
                  </label>
                  <input
                    id="override-score"
                    type="number"
                    min={0}
                    max={100}
                    value={overrideScore}
                    onChange={(e) => setOverrideScore(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-sm text-slate-100 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="override-notes"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Faculty Assessment Notes
                  </label>
                  <textarea
                    id="override-notes"
                    rows={3}
                    value={overrideNotes}
                    onChange={(e) => setOverrideNotes(e.target.value)}
                    placeholder="Document rationale for score adjustment or confirmation..."
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] p-3 text-sm text-slate-100 placeholder:text-slate-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingOverride || !selectedRow.evaluation}
                  className="w-full rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50 cursor-pointer"
                >
                  {savingOverride ? 'Saving Override...' : 'Confirm Faculty Override'}
                </button>
              </>
            ) : (
              <p className="text-sm text-slate-400">Select a session row to review.</p>
            )}
          </form>
        </div>
      )}

      {/* TAB 4: RESEARCH EXPERIMENTS */}
      {activeTab === 'experiments' && experiment && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-6 rounded-xl border border-slate-800/80 bg-[#0E1526] p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs text-cyan-400">
              <FlaskConical className="h-4 w-4" aria-hidden="true" />
              <span>Active Research Protocol · {experiment.status}</span>
            </div>
            <h2 className="text-lg font-semibold text-slate-50">{experiment.name}</h2>
            <div className="space-y-2 text-xs text-slate-300 leading-relaxed">
              <p>
                <span className="font-medium text-slate-100">Hypothesis: </span>
                {experiment.hypothesis}
              </p>
              <p>
                <span className="font-medium text-slate-100">Methodology: </span>
                {experiment.methodology}
              </p>
            </div>
            <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-3.5 text-xs text-amber-200">
              Scientific Integrity Notice: Experimental hypotheses have NOT been proven. Current
              figures reflect ongoing pilot sessions only.
            </div>
          </section>

          <section className="lg:col-span-6 rounded-xl border border-slate-800/80 bg-[#0E1526] p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-100">
              Adaptive vs Fixed-Question Cohort Telemetry
            </h2>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={experimentComparisonData} margin={{ top: 8, right: 8, left: -16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis dataKey="arm" tick={{ fill: '#CBD5E1', fontSize: 12 }} />
                  <YAxis tick={{ fill: '#94A3B8', fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1120',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="avgScore" name="Mean Score" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="sessions" name="Completed Sessions" fill="#22D3EE" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}
      {/* TAB 5: LANGGRAPH WORKFLOW VISUALIZATION */}
      {activeTab === 'workflow' && (
        <LangGraphWorkflowPanel sessions={data.facultySessions} />
      )}
    </div>
  );
}
