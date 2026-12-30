import {
  BarChart3,
  BookOpen,
  BrainCircuit,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Home,
  Layers,
  Loader2,
  LogOut,
  Menu,
  Network,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../../lib/firebase';
import type { ResearcherOverviewPayload } from '../../types/app';

export type ResearcherTabId =
  | 'overview'
  | 'experiments'
  | 'cohorts'
  | 'baseline'
  | 'metrics'
  | 'knowledge'
  | 'exports'
  | 'documentation';

interface ResearcherPortalShellProps {
  onNavigateHome: () => void;
  onSignOut: () => Promise<void>;
}

export function ResearcherPortalShell({
  onNavigateHome,
  onSignOut,
}: ResearcherPortalShellProps) {
  const [activeTab, setActiveTab] = useState<ResearcherTabId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [payload, setPayload] = useState<ResearcherOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // New Experiment form
  const [expName, setExpName] = useState('');
  const [expHypothesis, setExpHypothesis] = useState('');
  const [expMethodology, setExpMethodology] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  // New Cohort form
  const [cohortCode, setCohortCode] = useState('');
  const [cohortName, setCohortName] = useState('');
  const [cohortArm, setCohortArm] = useState('adaptive_pathway');
  const [cohortTarget, setCohortTarget] = useState('30');
  const [cohortNotes, setCohortNotes] = useState('');
  const [savingCohort, setSavingCohort] = useState(false);

  const loadResearcherData = useCallback(async () => {
    setError(null);
    try {
      const resp = await apiFetch('/api/researcher/overview');
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Unable to load researcher workspace.');
      setPayload(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch anonymized research data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadResearcherData();
  }, [loadResearcherData]);

  const handleCreateExperiment = async (e: FormEvent) => {
    e.preventDefault();
    setSavingExp(true);
    setStatusMsg(null);
    try {
      const resp = await apiFetch('/api/researcher/experiments', {
        method: 'POST',
        body: JSON.stringify({
          name: expName,
          hypothesis: expHypothesis,
          methodology: expMethodology,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed to register experiment.');
      setExpName('');
      setExpHypothesis('');
      setExpMethodology('');
      setStatusMsg('Experiment protocol registered.');
      await loadResearcherData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Experiment creation failed.');
    } finally {
      setSavingExp(false);
    }
  };

  const handleCreateCohort = async (e: FormEvent) => {
    e.preventDefault();
    setSavingCohort(true);
    setStatusMsg(null);
    try {
      const resp = await apiFetch('/api/researcher/cohorts', {
        method: 'POST',
        body: JSON.stringify({
          code: cohortCode,
          name: cohortName,
          protocolArm: cohortArm,
          targetSize: Number(cohortTarget) || 30,
          experimentId: payload?.experiments[0]?.id ?? null,
          documentationNotes: cohortNotes,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed to create cohort.');
      setCohortCode('');
      setCohortName('');
      setCohortNotes('');
      setStatusMsg('Anonymized research cohort saved.');
      await loadResearcherData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cohort creation failed.');
    } finally {
      setSavingCohort(false);
    }
  };

  const handleUpdateExperimentStatus = async (experimentId: number, status: string) => {
    setError(null);
    setStatusMsg(null);
    try {
      const resp = await apiFetch(`/api/researcher/experiments/${experimentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Status update failed.');
      setStatusMsg(`Updated pilot experiment #${experimentId} status to "${status}".`);
      await loadResearcherData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleDownloadExport = async (format: 'json' | 'csv' = 'json') => {
    try {
      const resp = await apiFetch(`/api/researcher/export?format=${format}`);
      if (!resp.ok) throw new Error('Dataset export rejected.');
      const blob =
        format === 'csv'
          ? new Blob([await resp.text()], { type: 'text/csv;charset=utf-8' })
          : new Blob([JSON.stringify(await resp.json(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vivamind-anonymized-cohorts-${new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusMsg(`Anonymized ${format.toUpperCase()} dataset exported.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const navItems: Array<{ id: ResearcherTabId; label: string; icon: typeof FlaskConical }> = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'experiments', label: 'Experiments', icon: FlaskConical },
    { id: 'cohorts', label: 'Research Cohorts', icon: Users },
    { id: 'baseline', label: 'Baseline Comparison', icon: Layers },
    { id: 'metrics', label: 'Evaluation Metrics', icon: FileSpreadsheet },
    { id: 'knowledge', label: 'Knowledge Analysis', icon: Network },
    { id: 'exports', label: 'Dataset Exports', icon: Download },
    { id: 'documentation', label: 'Research Documentation', icon: BookOpen },
  ];

  const selectTab = (tab: ResearcherTabId) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const adaptiveRows =
    payload?.records.filter((r) => r.experimentalMethod === 'adaptive' && r.totalScore !== null) ?? [];
  const fixedRows =
    payload?.records.filter((r) => r.experimentalMethod === 'fixed' && r.totalScore !== null) ?? [];
  const avgAdaptive = adaptiveRows.length
    ? Math.round(adaptiveRows.reduce((s, r) => s + (r.totalScore ?? 0), 0) / adaptiveRows.length)
    : 0;
  const avgFixed = fixedRows.length
    ? Math.round(fixedRows.reduce((s, r) => s + (r.totalScore ?? 0), 0) / fixedRows.length)
    : 0;

  return (
    <div className="min-h-screen bg-[#070B16] text-slate-100 flex flex-col lg:flex-row">
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between border-b border-slate-800/80 bg-[#070B16]/95 backdrop-blur-md px-4 h-14">
        <button
          type="button"
          onClick={onNavigateHome}
          className="font-display text-base font-semibold tracking-tight text-slate-50 whitespace-nowrap cursor-pointer"
        >
          VivaMind AI · Researcher
        </button>
        <button
          type="button"
          aria-label="Toggle menu"
          onClick={() => setMobileNavOpen((v) => !v)}
          className="rounded-lg border border-slate-800 p-2 text-slate-200"
        >
          {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      <aside
        className={`${
          mobileNavOpen ? 'fixed inset-0 top-14 z-20 block overflow-y-auto' : 'hidden'
        } lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 shrink-0 border-r border-slate-800/80 bg-[#0A1020] flex-col justify-between p-5`}
      >
        <div className="space-y-6">
          <div className="hidden lg:block space-y-1">
            <button
              type="button"
              onClick={onNavigateHome}
              className="flex items-center gap-2.5 text-left cursor-pointer"
            >
              <BrainCircuit className="h-5 w-5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span className="font-display text-lg font-semibold tracking-tight text-slate-50 whitespace-nowrap">
                VivaMind AI
              </span>
            </button>
            <p className="text-[11px] font-mono text-emerald-300/90">Empirical Research Portal</p>
          </div>

          <nav aria-label="Researcher sidebar navigation" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/40'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40 border border-transparent'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? 'text-emerald-300' : 'text-slate-500'}`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-5 border-t border-slate-800/80 space-y-3">
          {payload?.user && (
            <div className="text-xs space-y-0.5">
              <p className="font-medium text-slate-200 truncate">{payload.user.displayName}</p>
              <p className="text-emerald-300 font-mono">
                {payload.user.loginId || payload.user.anonymizedId}
              </p>
              <p className="text-slate-500">Anonymized Data Only</p>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={onNavigateHome}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-800 bg-[#0E1526] px-3 py-2 text-xs font-medium text-slate-300 hover:border-slate-600 cursor-pointer"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Public Homepage</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#0E1526] px-3 py-2 text-xs font-medium text-slate-200 hover:border-rose-500/50 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 min-w-0 px-4 py-6 sm:px-8 sm:py-8 max-w-[1280px] mx-auto w-full space-y-6">
        {loading ? (
          <div className="h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 className="h-7 w-7 animate-spin text-emerald-400" aria-hidden="true" />
            <p className="text-sm">Loading de-identified empirical cohorts...</p>
          </div>
        ) : error && !payload ? (
          <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-6 space-y-3">
            <p className="text-sm text-rose-200">{error}</p>
            <button
              type="button"
              onClick={loadResearcherData}
              className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : payload ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-slate-800/80 pb-5">
              <div>
                <p className="text-xs font-mono text-emerald-400">
                  ZERO-PII RESEARCH TELEMETRY · ANONYMIZED PARTICIPANT IDS ONLY
                </p>
                <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50">
                  Empirical Oral Assessment Lab
                </h1>
              </div>
              <button
                type="button"
                onClick={() => handleDownloadExport('json')}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-semibold text-slate-950 whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export Anonymized Dataset</span>
              </button>
            </div>

            {payload.user.isDemoAccount && (
              <div
                role="status"
                className="rounded-xl border border-[#E8B4B8]/35 bg-[#881337]/15 px-4 py-2.5 text-xs text-[#F6D7D9]"
              >
                Demo Researcher Mode (<span className="font-mono font-semibold">{payload.user.loginId}</span>) — de-identified analytics & exports are enabled while institutional experiment/cohort writes are protected.
              </div>
            )}

            {statusMsg && (
              <div role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200">
                {statusMsg}
              </div>
            )}
            {error && (
              <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-4 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-5">
                    <p className="text-xs text-slate-400">Consented Sessions</p>
                    <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-50">
                      {payload.records.length}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">De-identified transcripts</p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-5">
                    <p className="text-xs text-slate-400">Adaptive Mean Score</p>
                    <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-emerald-300">
                      {avgAdaptive}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{adaptiveRows.length} adaptive trials</p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-5">
                    <p className="text-xs text-slate-400">Fixed Baseline Mean</p>
                    <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-200">
                      {avgFixed}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{fixedRows.length} control trials</p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-5">
                    <p className="text-xs text-slate-400">Active Research Cohorts</p>
                    <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-cyan-300">
                      {payload.cohorts.length}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">Cross-over protocol arms</p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-6 space-y-4">
                  <h2 className="text-sm font-semibold text-slate-100">
                    Topic Score & Misconception Distribution (Anonymized)
                  </h2>
                  {payload.records.length === 0 ? (
                    <div className="h-56 rounded-lg border border-dashed border-slate-800 bg-[#070B16]/70 flex flex-col items-center justify-center text-center px-6 space-y-1.5">
                      <p className="text-sm font-medium text-slate-200">
                        No consented assessment telemetry yet
                      </p>
                      <p className="text-xs text-slate-400 max-w-md">
                        Topic score averages and misconception distributions populate automatically as
                        genuine consented viva sessions are completed.
                      </p>
                    </div>
                  ) : (
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={payload.topicBreakdown}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                          <XAxis dataKey="topicName" stroke="#94A3B8" fontSize={11} />
                          <YAxis stroke="#94A3B8" fontSize={11} />
                          <Tooltip
                            cursor={{ fill: 'rgba(16, 185, 129, 0.08)' }}
                            contentStyle={{
                              backgroundColor: '#0B1121',
                              borderColor: '#1E293B',
                              fontSize: '12px',
                            }}
                          />
                          <Bar dataKey="avgScore" name="Mean Score" fill="#10B981" radius={[4, 4, 0, 0]} />
                          <Bar
                            dataKey="misconceptionCount"
                            name="Misconceptions"
                            fill="#F59E0B"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'experiments' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={handleCreateExperiment}
                  className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-4 h-fit"
                >
                  <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                    <Plus className="h-4 w-4 text-emerald-400" />
                    <span>Register Experimental Protocol</span>
                  </h2>
                  <div className="space-y-1.5">
                    <label className="block text-xs text-slate-300">Experiment Identifier & Title</label>
                    <input
                      type="text"
                      required
                      value={expName}
                      onChange={(e) => setExpName(e.target.value)}
                      placeholder="EXP-02: Voice vs Text Oral Reasoning Depth"
                      className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs text-slate-300">Research Hypothesis</label>
                    <textarea
                      required
                      rows={3}
                      value={expHypothesis}
                      onChange={(e) => setExpHypothesis(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs text-slate-300">Protocol Methodology</label>
                    <textarea
                      required
                      rows={3}
                      value={expMethodology}
                      onChange={(e) => setExpMethodology(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingExp}
                    className="w-full rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
                  >
                    {savingExp ? 'Saving...' : 'Create Research Experiment'}
                  </button>
                </form>

                <div className="lg:col-span-7 space-y-4">
                  {payload.experiments.map((exp) => (
                    <div
                      key={exp.id}
                      className="rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-emerald-200">{exp.name}</h3>
                        <select
                          aria-label={`Status for ${exp.name}`}
                          value={exp.status}
                          onChange={(e) => handleUpdateExperimentStatus(exp.id, e.target.value)}
                          className="rounded border border-slate-700 bg-[#070B16] px-2.5 py-1 text-[11px] font-mono uppercase text-emerald-300"
                        >
                          <option value="active">active</option>
                          <option value="paused">paused</option>
                          <option value="completed">completed</option>
                        </select>
                      </div>
                      <p className="text-xs text-slate-300">
                        <strong className="text-slate-200">Hypothesis:</strong> {exp.hypothesis}
                      </p>
                      <p className="text-xs text-slate-400">
                        <strong className="text-slate-300">Methodology:</strong> {exp.methodology}
                      </p>
                      <p className="text-[11px] text-amber-300/90 pt-1">
                        {exp.metricsSummary?.note}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'cohorts' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={handleCreateCohort}
                  className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-4 h-fit"
                >
                  <h2 className="text-sm font-semibold text-slate-100">Create Anonymized Cohort</h2>
                  <input
                    type="text"
                    required
                    value={cohortCode}
                    onChange={(e) => setCohortCode(e.target.value)}
                    placeholder="COHORT-VM-2027-C"
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs font-mono text-slate-100"
                  />
                  <input
                    type="text"
                    required
                    value={cohortName}
                    onChange={(e) => setCohortName(e.target.value)}
                    placeholder="Cohort Title"
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={cohortArm}
                      onChange={(e) => setCohortArm(e.target.value)}
                      className="rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                    >
                      <option value="adaptive_pathway">adaptive_pathway</option>
                      <option value="fixed_baseline">fixed_baseline</option>
                      <option value="crossover">crossover</option>
                    </select>
                    <input
                      type="number"
                      min={5}
                      max={500}
                      value={cohortTarget}
                      onChange={(e) => setCohortTarget(e.target.value)}
                      className="rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={cohortNotes}
                    onChange={(e) => setCohortNotes(e.target.value)}
                    placeholder="Protocol notes (no PII)"
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={savingCohort}
                    className="w-full rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
                  >
                    {savingCohort ? 'Saving...' : 'Save Research Cohort'}
                  </button>
                </form>

                <div className="lg:col-span-7 space-y-3">
                  {payload.cohorts.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono text-emerald-300">{c.code}</span>
                        <span className="text-xs text-slate-400">
                          Arm: {c.protocolArm} · Target N={c.targetSize}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-100">{c.name}</h3>
                      <p className="text-xs text-slate-400">{c.documentationNotes}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'baseline' && (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold text-slate-100">
                  Adaptive Pathway vs. Fixed-Question Control Records
                </h2>
                {payload.records.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-8 text-center text-sm text-slate-400">
                    No consented examination records yet. Completed sessions with research consent
                    will appear here using anonymized <code className="text-emerald-300">ANON-VM-*</code> IDs.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0E1526]">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-800 bg-[#0A1020] text-slate-400">
                        <tr>
                          <th className="px-4 py-3">Participant ID</th>
                          <th className="px-4 py-3">Topic</th>
                          <th className="px-4 py-3">Protocol Arm</th>
                          <th className="px-4 py-3">Turns</th>
                          <th className="px-4 py-3">AI Score</th>
                          <th className="px-4 py-3">Misconceptions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {payload.records.map((r) => (
                          <tr key={r.sessionId} className="hover:bg-slate-800/20">
                            <td className="px-4 py-3 font-mono text-emerald-300">
                              {r.anonymizedParticipantId}
                            </td>
                            <td className="px-4 py-3 text-slate-200">{r.topicName}</td>
                            <td className="px-4 py-3 font-mono text-slate-300">
                              {r.experimentalMethod}
                            </td>
                            <td className="px-4 py-3 tabular-nums">{r.questionCount}</td>
                            <td className="px-4 py-3 font-mono tabular-nums text-slate-100">
                              {r.totalScore ?? 'Active'}
                            </td>
                            <td className="px-4 py-3 tabular-nums text-amber-300">
                              {r.misconceptionsDetected}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'metrics' && (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold text-slate-100">
                  Recurring Misconception & Resolution Frequency
                </h2>
                {payload.misconceptionStats.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-8 text-center text-sm text-slate-400">
                    No misconceptions surfaced yet. Recurring conceptual gaps detected across
                    consented sessions will appear here.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {payload.misconceptionStats.map((m) => (
                      <div
                        key={m.misconceptionTitle}
                        className="rounded-xl border border-slate-800 bg-[#0E1526] p-4 space-y-1.5"
                      >
                        <p className="text-xs font-mono text-amber-300 uppercase">
                          {m.conceptName} · Severity: {m.severity}
                        </p>
                        <h3 className="text-sm font-semibold text-slate-100">{m.misconceptionTitle}</h3>
                        <p className="text-xs text-slate-400">
                          Occurrences: {m.occurrences} · Resolved via probing: {m.resolvedCount}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'knowledge' && (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold text-slate-100">
                  Aggregate Concept Stability & Mastery Index
                </h2>
                {payload.knowledgeGraph.nodes.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-8 text-center text-sm text-slate-400">
                    No concept mastery nodes recorded yet. Concept stability indices populate
                    dynamically from genuine oral examinations.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {payload.knowledgeGraph.nodes.map((node) => (
                      <div
                        key={node.id}
                        className="rounded-xl border border-slate-800 bg-[#0E1526] p-4 space-y-2"
                      >
                        <p className="text-[11px] font-mono uppercase text-slate-400">
                          {node.nodeType}
                        </p>
                        <h3 className="text-sm font-semibold text-slate-100">{node.label}</h3>
                        <div className="flex items-center justify-between text-xs font-mono">
                          <span className="text-emerald-300">
                            Mastery: {Math.round(node.masteryScore * 100)}%
                          </span>
                          <span className="text-cyan-300">
                            Stability: {Math.round(node.stabilityScore * 100)}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'exports' && (
              <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-6 max-w-2xl space-y-4">
                <h2 className="text-lg font-semibold text-slate-100">
                  Zero-PII Research Dataset Export
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Exports all research-consented session metrics, topic distributions, and misconception frequencies using strictly pseudonymized <code className="text-emerald-300">ANON-VM-*</code> identifiers. Names, emails, Firebase UIDs, and Login IDs are stripped server-side prior to serialization.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => handleDownloadExport('json')}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-xs font-semibold text-slate-950 cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download Anonymized JSON ({payload.records.length} records)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadExport('csv')}
                    className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-4 py-2.5 text-xs font-semibold text-emerald-200 cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download Anonymized CSV ({payload.records.length} rows)</span>
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'documentation' && (
              <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-6 max-w-3xl space-y-4">
                <h2 className="text-lg font-semibold text-slate-100">
                  Research Ethics & Methodology Documentation
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  VivaMind AI separates empirical assessment research from student-identifiable academic administration. Researchers only inspect consented records (<code className="text-emerald-300">researchConsent = true</code>) projected through server-side PII stripping helpers.
                </p>
                <p className="text-xs text-amber-300/90 leading-relaxed">
                  Scientific Disclaimer: Pilot averages reflect ongoing observational cohorts. Adaptive reasoning efficacy hypotheses remain unverified until controlled cross-over trials reach statistical power.
                </p>
              </div>
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}
