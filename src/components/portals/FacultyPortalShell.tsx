import {
  AlertTriangle,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Download,
  FileText,
  Home,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Plus,
  Sliders,
  Trash2,
  User as UserIcon,
  Workflow,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiFetch } from '../../lib/firebase';
import type {
  AppUser,
  BankQuestion,
  EvaluationRubric,
  FacultySessionRow,
  RubricCriterion,
  SessionDetailPayload,
  Subject,
  Topic,
} from '../../types/app';
import { LangGraphWorkflowPanel } from '../LangGraphWorkflowPanel';
import { RubricScorecard } from '../RubricScorecard';
import { ProfileSettingsPanel } from './ProfileSettingsPanel';

export type FacultyTabId =
  | 'overview'
  | 'subjects'
  | 'questions'
  | 'assessments'
  | 'review'
  | 'rubrics'
  | 'workflow'
  | 'profile';

interface FacultyOverviewData {
  user: AppUser;
  subjects: Subject[];
  topics: Topic[];
  rubrics: EvaluationRubric[];
  questions: BankQuestion[];
  facultySessions: FacultySessionRow[];
}

interface FacultyPortalShellProps {
  onNavigateHome: () => void;
  onSignOut: () => Promise<void>;
}

export function FacultyPortalShell({ onNavigateHome, onSignOut }: FacultyPortalShellProps) {
  const [activeTab, setActiveTab] = useState<FacultyTabId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [overview, setOverview] = useState<FacultyOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Subject & Topic creation
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subLevel, setSubLevel] = useState('Core Track');
  const [subDesc, setSubDesc] = useState('');
  const [subFirstTopic, setSubFirstTopic] = useState('');
  const [savingSubject, setSavingSubject] = useState(false);

  const [topicSubjectId, setTopicSubjectId] = useState<number>(1);
  const [topicName, setTopicName] = useState('');
  const [topicDesc, setTopicDesc] = useState('');
  const [savingTopic, setSavingTopic] = useState(false);

  // Question Bank state
  const [topicFilter, setTopicFilter] = useState('all');
  const [qTopicId, setQTopicId] = useState<number>(1);
  const [qPrompt, setQPrompt] = useState('');
  const [qConcepts, setQConcepts] = useState('');
  const [qDifficulty, setQDifficulty] = useState('intermediate');
  const [qProbe, setQProbe] = useState(false);
  const [savingQuestion, setSavingQuestion] = useState(false);

  // Rubric state
  const [rubricCriteria, setRubricCriteria] = useState<RubricCriterion[]>([]);
  const [savingRubric, setSavingRubric] = useState(false);

  // Question edit state
  const [editingQuestionId, setEditingQuestionId] = useState<number | null>(null);

  // Review & Override state
  const [selectedSessionRow, setSelectedSessionRow] = useState<FacultySessionRow | null>(null);
  const [sessionDetail, setSessionDetail] = useState<SessionDetailPayload | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [overrideScore, setOverrideScore] = useState('');
  const [overrideNotes, setOverrideNotes] = useState('');
  const [savingOverride, setSavingOverride] = useState(false);

  const loadFacultyOverview = useCallback(async () => {
    setError(null);
    try {
      const resp = await apiFetch('/api/faculty/overview');
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed to load faculty portal.');
      setOverview(json);
      if (json.subjects?.[0]?.id) setTopicSubjectId(json.subjects[0].id);
      if (json.topics?.[0]?.id) setQTopicId(json.topics[0].id);
      if (json.rubrics?.[0]?.criteria) setRubricCriteria(json.rubrics[0].criteria);
      if (json.facultySessions?.[0]) {
        setSelectedSessionRow((prev) => prev ?? json.facultySessions[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load faculty workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFacultyOverview();
  }, [loadFacultyOverview]);

  const inspectSession = async (row: FacultySessionRow) => {
    setSelectedSessionRow(row);
    const initialScore = row.evaluation?.facultyOverrideScore ?? row.evaluation?.totalScore;
    setOverrideScore(typeof initialScore === 'number' ? String(initialScore) : '');
    setOverrideNotes(row.evaluation?.facultyNotes ?? '');
    setLoadingDetail(true);
    try {
      const resp = await apiFetch(`/api/sessions/${row.id}?faculty=1`);
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed loading transcript.');
      setSessionDetail(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed loading transcript.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleCreateSubject = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSubject(true);
    setStatusMsg(null);
    setError(null);
    try {
      const resp = await apiFetch('/api/faculty/subjects', {
        method: 'POST',
        body: JSON.stringify({
          code: subCode,
          name: subName,
          level: subLevel,
          description: subDesc,
          initialTopicName: subFirstTopic,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed to create subject.');
      setSubCode('');
      setSubName('');
      setSubDesc('');
      setSubFirstTopic('');
      setStatusMsg(`Subject ${json.code} created with default rubric.`);
      await loadFacultyOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Subject creation failed.');
    } finally {
      setSavingSubject(false);
    }
  };

  const handleCreateTopic = async (e: FormEvent) => {
    e.preventDefault();
    setSavingTopic(true);
    setStatusMsg(null);
    setError(null);
    try {
      const resp = await apiFetch('/api/faculty/topics', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: topicSubjectId,
          name: topicName,
          description: topicDesc,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed to add topic.');
      setTopicName('');
      setTopicDesc('');
      setStatusMsg(`Topic "${json.name}" added.`);
      await loadFacultyOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Topic creation failed.');
    } finally {
      setSavingTopic(false);
    }
  };

  const handleAddQuestion = async (e: FormEvent) => {
    e.preventDefault();
    if (!overview) return;
    setSavingQuestion(true);
    setStatusMsg(null);
    setError(null);
    try {
      const targetTopic = overview.topics.find((t) => t.id === qTopicId);
      const isEditing = editingQuestionId !== null;
      const resp = await apiFetch(
        isEditing ? `/api/faculty/questions/${editingQuestionId}` : '/api/faculty/questions',
        {
          method: isEditing ? 'PUT' : 'POST',
          body: JSON.stringify({
            subjectId: targetTopic?.subjectId ?? overview.subjects[0]?.id ?? 1,
            topicId: qTopicId,
            prompt: qPrompt.trim(),
            expectedConcepts: qConcepts,
            difficultyLevel: qDifficulty,
            isStabilityProbe: qProbe,
          }),
        },
      );
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed saving question.');
      setQPrompt('');
      setQConcepts('');
      setQProbe(false);
      setEditingQuestionId(null);
      setStatusMsg(
        isEditing
          ? 'Question updated with refreshed semantic embedding.'
          : 'Question saved with semantic pgvector embedding.',
      );
      await loadFacultyOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save question.');
    } finally {
      setSavingQuestion(false);
    }
  };

  const handleDeleteQuestion = async (id: number) => {
    try {
      const resp = await apiFetch(`/api/faculty/questions/${id}`, { method: 'DELETE' });
      if (!resp.ok) throw new Error('Delete failed.');
      setStatusMsg('Question deleted from bank.');
      await loadFacultyOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleSaveRubric = async () => {
    const rubric = overview?.rubrics[0];
    if (!rubric) return;
    setSavingRubric(true);
    setStatusMsg(null);
    try {
      const resp = await apiFetch(`/api/faculty/rubrics/${rubric.id}`, {
        method: 'PUT',
        body: JSON.stringify({ criteria: rubricCriteria }),
      });
      if (!resp.ok) throw new Error('Failed to save rubric.');
      setStatusMsg('Evaluation rubric updated.');
      await loadFacultyOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rubric save failed.');
    } finally {
      setSavingRubric(false);
    }
  };

  const submitOverrideScore = async (scoreVal: number, notesVal: string) => {
    if (!selectedSessionRow) return;
    setSavingOverride(true);
    setStatusMsg(null);
    try {
      const resp = await apiFetch('/api/faculty/override', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: selectedSessionRow.id,
          overrideScore: scoreVal,
          facultyNotes: notesVal,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Override failed.');
      setStatusMsg(`Evaluation moderated & saved for Session #${selectedSessionRow.id}.`);
      await loadFacultyOverview();
      await inspectSession(selectedSessionRow);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Override failed.');
    } finally {
      setSavingOverride(false);
    }
  };

  const handleSaveOverride = async (e: FormEvent) => {
    e.preventDefault();
    await submitOverrideScore(Number(overrideScore), overrideNotes);
  };

  const handleExportFacultyJson = async () => {
    try {
      const resp = await apiFetch('/api/faculty/export');
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Export failed.');
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'vivamind-faculty-assessments.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const navItems: Array<{ id: FacultyTabId; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'subjects', label: 'Subjects', icon: BookOpen },
    { id: 'questions', label: 'Question Bank', icon: Database },
    { id: 'assessments', label: 'Student Assessments', icon: FileText },
    { id: 'review', label: 'Evaluation Review', icon: ClipboardCheck },
    { id: 'rubrics', label: 'Rubrics', icon: Sliders },
    { id: 'workflow', label: 'LangGraph Workflow', icon: Workflow },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  const selectTab = (tab: FacultyTabId) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const flaggedSessions =
    overview?.facultySessions.filter((s) => s.evaluation?.flaggedForFacultyReview) ?? [];

  const filteredQuestions =
    !overview
      ? []
      : topicFilter === 'all'
        ? overview.questions
        : overview.questions.filter((q) => q.topicId === Number(topicFilter));

  return (
    <div className="min-h-screen bg-[#070B16] text-slate-100 flex flex-col lg:flex-row">
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between border-b border-slate-800/80 bg-[#070B16]/95 backdrop-blur-md px-4 h-14">
        <button
          type="button"
          onClick={onNavigateHome}
          className="font-display text-base font-semibold tracking-tight text-slate-50 whitespace-nowrap cursor-pointer"
        >
          VivaMind AI · Faculty
        </button>
        <button
          type="button"
          aria-label="Toggle navigation"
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
              <BrainCircuit className="h-5 w-5 text-blue-400 shrink-0" aria-hidden="true" />
              <span className="font-display text-lg font-semibold tracking-tight text-slate-50 whitespace-nowrap">
                VivaMind AI
              </span>
            </button>
            <p className="text-[11px] font-mono text-blue-300/90">Faculty Assessment Portal</p>
          </div>

          <nav aria-label="Faculty sidebar navigation" className="space-y-1">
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
                      ? 'bg-blue-500/15 text-blue-200 border border-blue-500/40'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40 border border-transparent'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-300' : 'text-slate-500'}`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-5 border-t border-slate-800/80 space-y-3">
          {overview?.user && (
            <div className="text-xs space-y-0.5">
              <p className="font-medium text-slate-200 truncate">{overview.user.displayName}</p>
              <p className="text-blue-300 font-mono">
                {overview.user.loginId || overview.user.anonymizedId}
              </p>
              <p className="text-slate-500 capitalize">{overview.user.role}</p>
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
            <Loader2 className="h-7 w-7 animate-spin text-blue-400" aria-hidden="true" />
            <p className="text-sm">Loading Faculty Assessment Console...</p>
          </div>
        ) : error && !overview ? (
          <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-6 space-y-3">
            <p className="text-sm text-rose-200">{error}</p>
            <button
              type="button"
              onClick={loadFacultyOverview}
              className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : overview ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-slate-800/80 pb-5">
              <div>
                <p className="text-xs font-mono text-blue-400">
                  AUTHORIZED ACADEMIC GOVERNANCE · CURRICULUM & EVALUATION
                </p>
                <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50">
                  Faculty Assessment Console
                </h1>
              </div>
              <button
                type="button"
                onClick={handleExportFacultyJson}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0E1526] hover:border-blue-400 px-4 py-2 text-xs font-medium text-slate-100 whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-blue-400" />
                <span>Export Assessment Summary</span>
              </button>
            </div>

            {overview.user.isDemoAccount && (
              <div
                role="status"
                className="rounded-xl border border-[#E8B4B8]/35 bg-[#881337]/15 px-4 py-2.5 text-xs text-[#F6D7D9]"
              >
                Demo Faculty Mode (<span className="font-mono font-semibold">{overview.user.loginId}</span>) — institutional curriculum, rubrics, and real student records are write-protected.
              </div>
            )}

            {statusMsg && (
              <div role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span>{statusMsg}</span>
              </div>
            )}
            {error && (
              <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-4 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            {/* OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-4">
                    <p className="text-xs text-slate-400">Active Subjects</p>
                    <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums">
                      {overview.subjects.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-4">
                    <p className="text-xs text-slate-400">Curriculum Topics</p>
                    <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums">
                      {overview.topics.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-4">
                    <p className="text-xs text-slate-400">Question Bank</p>
                    <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-blue-300">
                      {overview.questions.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-4">
                    <p className="text-xs text-slate-400">Student Vivas</p>
                    <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums">
                      {overview.facultySessions.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-4">
                    <p className="text-xs text-slate-400">Flagged Reviews</p>
                    <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-amber-300">
                      {flaggedSessions.length}
                    </p>
                  </div>
                </div>

                {flaggedSessions.length > 0 && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-950/15 p-5 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-amber-200">
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                      <span>Assessments Flagged for Faculty Moderation</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {flaggedSessions.map((row) => (
                        <div
                          key={row.id}
                          className="rounded-lg border border-slate-800 bg-[#0B1121] p-4 flex items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-xs font-mono text-amber-300">
                              Session #{row.id} · {row.studentLoginId || row.studentAnonymizedId}
                            </p>
                            <p className="text-sm font-medium text-slate-100">{row.topicName}</p>
                            <p className="text-xs text-slate-400">
                              AI Score: {row.evaluation?.totalScore ?? '-'} / 100
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              inspectSession(row);
                              selectTab('review');
                            }}
                            className="rounded-lg bg-blue-600 hover:bg-blue-500 px-3 py-1.5 text-xs font-medium text-white shrink-0 cursor-pointer"
                          >
                            Review & Override
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-100">
                    Student Performance Summaries
                  </h2>
                  {overview.facultySessions.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4">
                      No student examination sessions recorded yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-800 text-slate-400">
                          <tr>
                            <th className="py-2 pr-4">Student</th>
                            <th className="py-2 pr-4">Login / Code</th>
                            <th className="py-2 pr-4">Sessions</th>
                            <th className="py-2 pr-4">Mean Score</th>
                            <th className="py-2 pr-4">Misconceptions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {Array.from(
                            overview.facultySessions.reduce((map, s) => {
                              const key = s.studentLoginId || s.studentAnonymizedId;
                              const entry = map.get(key) ?? {
                                name: s.studentDisplayName || s.studentAnonymizedId,
                                code: key,
                                sessions: 0,
                                scoreSum: 0,
                                scoredCount: 0,
                                misconceptions: 0,
                              };
                              entry.sessions += 1;
                              entry.misconceptions += s.misconceptionCount;
                              const sc = s.evaluation?.facultyOverrideScore ?? s.evaluation?.totalScore;
                              if (typeof sc === 'number') {
                                entry.scoreSum += sc;
                                entry.scoredCount += 1;
                              }
                              map.set(key, entry);
                              return map;
                            }, new Map<string, { name: string; code: string; sessions: number; scoreSum: number; scoredCount: number; misconceptions: number }>()),
                          ).map(([key, st]) => (
                            <tr key={key}>
                              <td className="py-2.5 pr-4 font-medium text-slate-100">{st.name}</td>
                              <td className="py-2.5 pr-4 font-mono text-blue-300">{st.code}</td>
                              <td className="py-2.5 pr-4 tabular-nums">{st.sessions}</td>
                              <td className="py-2.5 pr-4 font-mono tabular-nums text-emerald-300">
                                {st.scoredCount ? `${Math.round(st.scoreSum / st.scoredCount)}/100` : '-'}
                              </td>
                              <td className="py-2.5 pr-4 tabular-nums text-amber-300">{st.misconceptions}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SUBJECTS & TOPICS */}
            {activeTab === 'subjects' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 space-y-6">
                  <form
                    onSubmit={handleCreateSubject}
                    className="rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-3.5"
                  >
                    <h2 className="text-sm font-semibold text-slate-100">Create Subject</h2>
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        value={subCode}
                        onChange={(e) => setSubCode(e.target.value)}
                        placeholder="CS-DS-201"
                        className="rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs font-mono text-slate-100"
                      />
                      <input
                        type="text"
                        required
                        value={subLevel}
                        onChange={(e) => setSubLevel(e.target.value)}
                        placeholder="Core Track"
                        className="rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                      />
                    </div>
                    <input
                      type="text"
                      required
                      value={subName}
                      onChange={(e) => setSubName(e.target.value)}
                      placeholder="Data Structures & Algorithms"
                      className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                    />
                    <input
                      type="text"
                      value={subFirstTopic}
                      onChange={(e) => setSubFirstTopic(e.target.value)}
                      placeholder="Initial Topic (optional, e.g. Graph Traversal)"
                      className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                    />
                    <textarea
                      required
                      rows={2}
                      value={subDesc}
                      onChange={(e) => setSubDesc(e.target.value)}
                      placeholder="Subject learning outcomes..."
                      className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                    />
                    <button
                      type="submit"
                      disabled={savingSubject}
                      className="w-full rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      {savingSubject ? 'Creating...' : 'Create Subject'}
                    </button>
                  </form>

                  <form
                    onSubmit={handleCreateTopic}
                    className="rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-3.5"
                  >
                    <h2 className="text-sm font-semibold text-slate-100">Add Topic to Subject</h2>
                    <select
                      value={topicSubjectId}
                      onChange={(e) => setTopicSubjectId(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                    >
                      {overview.subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} — {s.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      value={topicName}
                      onChange={(e) => setTopicName(e.target.value)}
                      placeholder="Topic Name (e.g. Asyncio & Concurrency)"
                      className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                    />
                    <textarea
                      rows={2}
                      value={topicDesc}
                      onChange={(e) => setTopicDesc(e.target.value)}
                      placeholder="Conceptual syllabus focus..."
                      className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                    />
                    <button
                      type="submit"
                      disabled={savingTopic}
                      className="w-full rounded-lg border border-blue-500/40 bg-blue-500/15 hover:bg-blue-500/25 px-4 py-2 text-xs font-semibold text-blue-200 cursor-pointer"
                    >
                      {savingTopic ? 'Adding...' : 'Add Topic'}
                    </button>
                  </form>
                </div>

                <div className="lg:col-span-7 space-y-4">
                  {overview.subjects.map((subj) => {
                    const subjTopics = overview.topics.filter((t) => t.subjectId === subj.id);
                    return (
                      <div
                        key={subj.id}
                        className="rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-mono text-blue-300">{subj.code}</span>
                          <span className="text-xs text-slate-400">{subj.level}</span>
                        </div>
                        <h3 className="text-base font-semibold text-slate-100">{subj.name}</h3>
                        <p className="text-xs text-slate-400">{subj.description}</p>
                        <div className="pt-2 border-t border-slate-800 flex flex-wrap gap-2">
                          {subjTopics.map((t) => (
                            <span
                              key={t.id}
                              className="rounded-md border border-slate-700 bg-[#070B16] px-2.5 py-1 text-xs text-slate-200"
                            >
                              {t.name}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* QUESTION BANK */}
            {activeTab === 'questions' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <form
                  onSubmit={handleAddQuestion}
                  className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-100">
                      {editingQuestionId !== null ? `Edit Question #${editingQuestionId}` : 'Add Curriculum Question'}
                    </h2>
                    {editingQuestionId !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingQuestionId(null);
                          setQPrompt('');
                          setQConcepts('');
                          setQProbe(false);
                        }}
                        className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>
                  <select
                    value={qTopicId}
                    onChange={(e) => setQTopicId(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                  >
                    {overview.topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <textarea
                    required
                    rows={3}
                    value={qPrompt}
                    onChange={(e) => setQPrompt(e.target.value)}
                    placeholder="Enter oral examination question prompt..."
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] p-3 text-xs text-slate-100"
                  />
                  <input
                    type="text"
                    value={qConcepts}
                    onChange={(e) => setQConcepts(e.target.value)}
                    placeholder="Expected concepts (comma-separated)"
                    className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={qDifficulty}
                      onChange={(e) => setQDifficulty(e.target.value)}
                      className="rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                    >
                      <option value="foundational">Foundational</option>
                      <option value="intermediate">Intermediate</option>
                      <option value="advanced">Advanced</option>
                      <option value="transfer">Transfer</option>
                    </select>
                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={qProbe}
                        onChange={(e) => setQProbe(e.target.checked)}
                        className="rounded border-slate-600 bg-slate-900"
                      />
                      <span>Stability Probe</span>
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={savingQuestion}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>
                      {savingQuestion
                        ? 'Saving...'
                        : editingQuestionId !== null
                          ? 'Save Question Update'
                          : 'Add Question to Bank'}
                    </span>
                  </button>
                </form>

                <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="text-sm font-semibold text-slate-100">
                      Curated Questions ({filteredQuestions.length})
                    </h2>
                    <select
                      value={topicFilter}
                      onChange={(e) => setTopicFilter(e.target.value)}
                      className="rounded-lg border border-slate-700 bg-[#070B16] px-3 py-1.5 text-xs text-slate-200"
                    >
                      <option value="all">All Topics</option>
                      {overview.topics.map((t) => (
                        <option key={t.id} value={String(t.id)}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="divide-y divide-slate-800">
                    {filteredQuestions.map((q) => {
                      const tName = overview.topics.find((t) => t.id === q.topicId)?.name ?? 'Topic';
                      return (
                        <div key={q.id} className="py-3 flex items-start justify-between gap-4">
                          <div className="space-y-1">
                            <p className="text-xs sm:text-sm text-slate-100">{q.prompt}</p>
                            <p className="text-[11px] text-slate-400">
                              {tName} · {q.difficultyLevel}
                              {q.isStabilityProbe ? ' · Stability Probe' : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingQuestionId(q.id);
                                setQTopicId(q.topicId);
                                setQPrompt(q.prompt);
                                setQConcepts((q.expectedConcepts ?? []).join(', '));
                                setQDifficulty(q.difficultyLevel);
                                setQProbe(q.isStabilityProbe);
                              }}
                              className="rounded border border-slate-700 bg-[#070B16] px-2 py-1 text-[11px] text-slate-300 hover:border-blue-400 cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              aria-label="Delete question"
                              onClick={() => handleDeleteQuestion(q.id)}
                              className="text-slate-500 hover:text-rose-400 p-1.5 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* STUDENT ASSESSMENTS */}
            {activeTab === 'assessments' && (
              overview.facultySessions.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-8 text-center text-sm text-slate-400">
                  No student examination sessions recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0E1526]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 bg-[#0A1020] text-slate-400">
                      <tr>
                        <th className="px-4 py-3">Session</th>
                        <th className="px-4 py-3">Student</th>
                        <th className="px-4 py-3">Topic</th>
                        <th className="px-4 py-3">Mode</th>
                        <th className="px-4 py-3">Score</th>
                        <th className="px-4 py-3">Flagged</th>
                        <th className="px-4 py-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {overview.facultySessions.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-800/20">
                          <td className="px-4 py-3 font-mono text-slate-300">#{row.id}</td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-100">
                              {row.studentDisplayName || row.studentAnonymizedId}
                            </p>
                            <p className="text-[11px] font-mono text-blue-300">
                              {row.studentLoginId || row.studentAnonymizedId}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-slate-200">{row.topicName}</td>
                          <td className="px-4 py-3 font-mono text-slate-300">{row.mode}</td>
                          <td className="px-4 py-3 font-mono tabular-nums">
                            {row.evaluation?.facultyOverrideScore ?? row.evaluation?.totalScore ?? '-'}
                          </td>
                          <td className="px-4 py-3">
                            {row.evaluation?.flaggedForFacultyReview ? (
                              <span className="text-amber-300 font-medium">Review Needed</span>
                            ) : (
                              <span className="text-emerald-300">Verified</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => {
                                inspectSession(row);
                                selectTab('review');
                              }}
                              className="rounded border border-blue-500/40 bg-blue-500/15 px-2.5 py-1 text-[11px] font-medium text-blue-200 hover:bg-blue-500/25 cursor-pointer"
                            >
                              Inspect & Moderate
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}

            {/* EVALUATION REVIEW */}
            {activeTab === 'review' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-4">
                  <h2 className="text-sm font-semibold text-slate-100">Select Assessment Session</h2>
                  {overview.facultySessions.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No assessment sessions available for review yet.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {overview.facultySessions.map((row) => (
                        <button
                          key={row.id}
                          type="button"
                          onClick={() => inspectSession(row)}
                          className={`w-full text-left rounded-lg border p-3 transition-colors cursor-pointer ${
                            selectedSessionRow?.id === row.id
                              ? 'border-blue-500/60 bg-blue-500/10'
                              : 'border-slate-800 bg-[#070B16] hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono text-blue-300">
                              #{row.id} · {row.studentLoginId || row.studentAnonymizedId}
                            </span>
                            <span className="font-mono text-slate-200">
                              {row.evaluation?.facultyOverrideScore ?? row.evaluation?.totalScore ?? '-'}
                              /100
                            </span>
                          </div>
                          <p className="text-xs text-slate-300 mt-1">{row.topicName}</p>
                        </button>
                      ))}
                    </div>
                  )}

                  {selectedSessionRow && (
                    <form onSubmit={handleSaveOverride} className="space-y-3 pt-4 border-t border-slate-800">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Faculty Moderation Override
                      </h3>
                      <div className="space-y-1">
                        <label className="block text-xs text-slate-400">Override Score (0-100)</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={overrideScore}
                          onChange={(e) => setOverrideScore(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs text-slate-400">Assessor Notes</label>
                        <textarea
                          rows={2}
                          value={overrideNotes}
                          onChange={(e) => setOverrideNotes(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3 py-2 text-xs text-slate-100"
                        />
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        {selectedSessionRow.evaluation && (
                          <button
                            type="button"
                            disabled={savingOverride}
                            onClick={() =>
                              submitOverrideScore(
                                selectedSessionRow.evaluation!.totalScore,
                                overrideNotes || 'Approved AI evidence-backed rubric evaluation.',
                              )
                            }
                            className="flex-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3 py-2 text-xs font-semibold text-emerald-200 cursor-pointer"
                          >
                            Approve AI Score ({selectedSessionRow.evaluation.totalScore})
                          </button>
                        )}
                        <button
                          type="submit"
                          disabled={savingOverride}
                          className="flex-1 rounded-lg bg-blue-600 hover:bg-blue-500 px-3 py-2 text-xs font-semibold text-white cursor-pointer"
                        >
                          {savingOverride ? 'Saving...' : 'Override Score'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-4">
                  <h2 className="text-sm font-semibold text-slate-100">
                    Oral Transcript, AI Reasoning Analysis & Rubric Evidence
                  </h2>
                  {loadingDetail ? (
                    <div className="py-12 flex items-center justify-center text-slate-400 gap-2">
                      <Loader2 className="h-5 w-5 animate-spin text-blue-400" />
                      <span className="text-xs">Loading session transcript...</span>
                    </div>
                  ) : sessionDetail ? (
                    <div className="space-y-4">
                      {sessionDetail.responses.map((r) => (
                        <div
                          key={r.id}
                          className="rounded-lg border border-slate-800 bg-[#070B16] p-3.5 space-y-1.5"
                        >
                          <p className="text-[11px] font-mono text-blue-300">
                            Turn {r.turnIndex} · {r.difficultyLevel}
                          </p>
                          <p className="text-xs font-medium text-slate-100">{r.questionText}</p>
                          <p className="text-xs text-slate-300 italic">"{r.responseText}"</p>
                        </div>
                      ))}

                      {sessionDetail.agentTraces.length > 0 && (
                        <div className="rounded-lg border border-slate-800 bg-[#070B16] p-4 space-y-2.5">
                          <p className="text-xs font-semibold text-violet-300">
                            AI Reasoning &amp; Misconception Agent Traces ({sessionDetail.agentTraces.length} steps)
                          </p>
                          {sessionDetail.agentTraces
                            .filter((rec) =>
                              ['Reasoning Analysis Agent', 'Misconception Detection Agent', 'Adaptive Difficulty Agent'].includes(
                                rec.agentName,
                              ),
                            )
                            .slice(0, 6)
                            .map((rec) => (
                              <div key={rec.id} className="text-xs border-t border-slate-800/70 pt-2 space-y-1">
                                <div className="flex items-center justify-between font-mono text-[11px]">
                                  <span className="text-cyan-300">{rec.agentName}</span>
                                  <span className="text-slate-500">{rec.latencyMs}ms</span>
                                </div>
                                <pre className="text-[11px] text-slate-300 whitespace-pre-wrap break-words font-mono bg-[#0B1121] p-2 rounded">
                                  {JSON.stringify(rec.outputData, null, 2)}
                                </pre>
                              </div>
                            ))}
                        </div>
                      )}

                      {sessionDetail.evaluation && (
                        <div className="space-y-3">
                          <RubricScorecard
                            evaluation={sessionDetail.evaluation}
                            isSampleData={sessionDetail.session.isSampleData}
                            mode={sessionDetail.session.mode}
                            variant="compact"
                          />
                          <div className="rounded-lg border border-slate-800 bg-[#070B16] p-4 space-y-2">
                            <p className="text-xs font-semibold text-slate-200">
                              Criterion Evidence Breakdown (AI Total: {sessionDetail.evaluation.totalScore}/100)
                            </p>
                            {sessionDetail.evaluation.evidenceList.map((ev, i) => (
                              <div key={i} className="text-xs border-t border-slate-800/70 pt-2">
                                <span className="font-medium text-cyan-300">
                                  {ev.criterion} ({ev.score}/{ev.maxScore}):
                                </span>{' '}
                                <span className="text-slate-300">{ev.justification}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">
                      Select an assessment session on the left to inspect its full transcript, AI reasoning analysis, and evidence trace.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* RUBRICS */}
            {activeTab === 'rubrics' && (
              <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-6 space-y-5 max-w-4xl">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-100">
                      {overview.rubrics[0]?.name ?? 'Assessment Rubric'}
                    </h2>
                    <p className="text-xs text-slate-400">
                      Adjust criterion labels, weights, and descriptions used by the Evaluation Agent.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveRubric}
                    disabled={savingRubric}
                    className="rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    {savingRubric ? 'Saving...' : 'Save Rubric Changes'}
                  </button>
                </div>
                <div className="space-y-3">
                  {rubricCriteria.map((crit, idx) => (
                    <div
                      key={crit.key}
                      className="rounded-lg border border-slate-800 bg-[#070B16] p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
                    >
                      <div className="md:col-span-4">
                        <label className="block text-[11px] text-slate-400 mb-1">Criterion</label>
                        <input
                          type="text"
                          value={crit.label}
                          onChange={(e) => {
                            const next = [...rubricCriteria];
                            next[idx] = { ...crit, label: e.target.value };
                            setRubricCriteria(next);
                          }}
                          className="w-full rounded border border-slate-700 bg-[#0E1526] px-2.5 py-1.5 text-xs text-slate-100"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[11px] text-slate-400 mb-1">Weight</label>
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
                          className="w-full rounded border border-slate-700 bg-[#0E1526] px-2.5 py-1.5 text-xs text-slate-100"
                        />
                      </div>
                      <div className="md:col-span-6">
                        <label className="block text-[11px] text-slate-400 mb-1">Description</label>
                        <input
                          type="text"
                          value={crit.description}
                          onChange={(e) => {
                            const next = [...rubricCriteria];
                            next[idx] = { ...crit, description: e.target.value };
                            setRubricCriteria(next);
                          }}
                          className="w-full rounded border border-slate-700 bg-[#0E1526] px-2.5 py-1.5 text-xs text-slate-100"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* LANGGRAPH WORKFLOW */}
            {activeTab === 'workflow' && (
              <LangGraphWorkflowPanel sessions={overview.facultySessions} />
            )}

            {/* PROFILE */}
            {activeTab === 'profile' && (
              <ProfileSettingsPanel user={overview.user} onUpdated={loadFacultyOverview} />
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}
