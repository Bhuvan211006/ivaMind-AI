import {
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  Circle,
  FileBarChart2,
  Home,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  MessageSquareCode,
  Network,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { BootstrapPayload } from '../../types/app';
import { EvaluationReports } from '../EvaluationReports';
import { KnowledgeIntelligence } from '../KnowledgeIntelligence';
import { StudentDashboard } from '../StudentDashboard';
import { VivaRoom } from '../VivaRoom';
import { ProfileSettingsPanel } from './ProfileSettingsPanel';

export type StudentTabId =
  | 'overview'
  | 'viva'
  | 'knowledge'
  | 'reports'
  | 'recommendations'
  | 'profile';

interface StudentPortalShellProps {
  data: BootstrapPayload | null;
  loading: boolean;
  error: string | null;
  initialTab?: StudentTabId;
  onRefresh: () => Promise<void>;
  onNavigateHome: () => void;
  onNavigateLogin: () => void;
  onSignOut: () => Promise<void>;
  onToggleRecommendation: (id: number, completed: boolean) => Promise<void>;
}

export function StudentPortalShell({
  data,
  loading,
  error,
  initialTab = 'overview',
  onRefresh,
  onNavigateHome,
  onNavigateLogin,
  onSignOut,
  onToggleRecommendation,
}: StudentPortalShellProps) {
  const [activeTab, setActiveTab] = useState<StudentTabId>(initialTab);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [preselectedTopicId, setPreselectedTopicId] = useState<number | null>(null);
  const [selectedReportSessionId, setSelectedReportSessionId] = useState<number | null>(null);

  const navItems: Array<{ id: StudentTabId; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'viva', label: 'AI Viva', icon: MessageSquareCode },
    { id: 'knowledge', label: 'Knowledge Intelligence', icon: Network },
    { id: 'reports', label: 'My Reports', icon: FileBarChart2 },
    { id: 'recommendations', label: 'Learning Recommendations', icon: BookOpen },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  const selectTab = (tab: StudentTabId) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <div className="min-h-screen bg-[#070B16] text-slate-100 flex flex-col lg:flex-row">
      {/* Compact Mobile Header */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between border-b border-slate-800/80 bg-[#070B16]/95 backdrop-blur-md px-4 h-14">
        <button
          type="button"
          onClick={onNavigateHome}
          className="font-display text-base font-semibold tracking-tight text-slate-50 whitespace-nowrap cursor-pointer"
        >
          VivaMind AI · Student
        </button>
        <button
          type="button"
          aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
          onClick={() => setMobileNavOpen((v) => !v)}
          className="rounded-lg border border-slate-800 p-2 text-slate-200 hover:bg-slate-800/60"
        >
          {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      {/* Dedicated Student Sidebar */}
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
              <BrainCircuit className="h-5 w-5 text-cyan-400 shrink-0" aria-hidden="true" />
              <span className="font-display text-lg font-semibold tracking-tight text-slate-50 whitespace-nowrap">
                VivaMind AI
              </span>
            </button>
            <p className="text-[11px] font-mono text-cyan-300/90">Student Assessment Portal</p>
          </div>

          <nav aria-label="Student sidebar navigation" className="space-y-1">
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
                      ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-500/40'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40 border border-transparent'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? 'text-cyan-300' : 'text-slate-500'}`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-5 border-t border-slate-800/80 space-y-3">
          {data?.user && (
            <div className="text-xs space-y-0.5">
              <p className="font-medium text-slate-200 truncate">{data.user.displayName}</p>
              <p className="text-cyan-300 font-mono">{data.user.loginId || data.user.anonymizedId}</p>
              <p className="text-slate-500">
                {data.isSandbox ? 'Research Sandbox Mode' : 'Authenticated Student'}
              </p>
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
            {data?.isSandbox ? (
              <button
                type="button"
                onClick={onNavigateLogin}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-3 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign In to Student Account</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignOut}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#0E1526] px-3 py-2 text-xs font-medium text-slate-200 hover:border-rose-500/50 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-4 py-6 sm:px-8 sm:py-8 max-w-[1280px] mx-auto w-full">
        {loading ? (
          <div className="h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 className="h-7 w-7 animate-spin text-cyan-400" aria-hidden="true" />
            <p className="text-sm">Loading Student Assessment Workspace...</p>
          </div>
        ) : error ? (
          <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-6 max-w-2xl mx-auto space-y-3">
            <p className="text-sm text-rose-200">{error}</p>
            <button
              type="button"
              onClick={onRefresh}
              className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : data ? (
          <>
            {data.user.isDemoAccount && (
              <div
                role="status"
                className="mb-5 rounded-xl border border-[#E8B4B8]/35 bg-[#881337]/15 px-4 py-2.5 text-xs text-[#F6D7D9] flex flex-wrap items-center justify-between gap-2"
              >
                <span>
                  Isolated Student Demo Session (<span className="font-mono font-semibold">{data.user.loginId}</span>) — workspace data is separated from real institutional records.
                </span>
              </div>
            )}
            {activeTab === 'overview' && (
              <StudentDashboard
                data={data}
                onStartViva={(topicId) => {
                  if (topicId) setPreselectedTopicId(topicId);
                  selectTab('viva');
                }}
                onOpenReport={(sessionId) => {
                  setSelectedReportSessionId(sessionId);
                  selectTab('reports');
                }}
                onToggleRecommendation={onToggleRecommendation}
              />
            )}

            {activeTab === 'viva' && (
              <VivaRoom
                data={data}
                preselectedTopicId={preselectedTopicId}
                onRefreshBootstrap={onRefresh}
                onSessionCompleted={async (sessionId) => {
                  setSelectedReportSessionId(sessionId);
                  selectTab('reports');
                }}
              />
            )}

            {activeTab === 'knowledge' && <KnowledgeIntelligence data={data} />}

            {activeTab === 'reports' && (
              <EvaluationReports
                data={data}
                selectedSessionId={selectedReportSessionId}
                onSelectSession={(id) => setSelectedReportSessionId(id)}
              />
            )}

            {activeTab === 'recommendations' && (
              <div className="space-y-6">
                <div className="border-b border-slate-800/80 pb-5">
                  <p className="text-xs font-medium text-cyan-400">Learning Recommendation Agent</p>
                  <h1 className="mt-1 text-2xl font-semibold text-slate-50">
                    Personalized Revision & Practice Plan
                  </h1>
                </div>
                {data.recommendations.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-8 text-center space-y-3">
                    <p className="text-sm text-slate-300">
                      Complete an AI Viva examination to receive tailored conceptual practice prompts.
                    </p>
                    <button
                      type="button"
                      onClick={() => selectTab('viva')}
                      className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
                    >
                      Start AI Viva
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {data.recommendations.map((rec) => (
                      <div
                        key={rec.id}
                        className="rounded-xl border border-slate-800 bg-[#0E1526] p-5 space-y-4"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                          <div className="space-y-1">
                            <p className="text-xs font-mono text-cyan-300 uppercase">
                              {rec.topicName || 'Topic'} · {rec.priority} Priority
                            </p>
                            <h2 className="text-base font-semibold text-slate-100">{rec.title}</h2>
                            <p className="text-xs text-slate-400 leading-relaxed">{rec.rationale}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onToggleRecommendation(rec.id, !rec.completed)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium shrink-0 cursor-pointer ${
                              rec.completed
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                : 'border-slate-700 bg-[#070B16] text-slate-300 hover:border-cyan-400'
                            }`}
                          >
                            {rec.completed ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : (
                              <Circle className="h-3.5 w-3.5" />
                            )}
                            <span>{rec.completed ? 'Completed' : 'Mark Complete'}</span>
                          </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
                          {rec.practiceQuestions.map((pq, idx) => (
                            <div
                              key={idx}
                              className="rounded-lg border border-slate-800/80 bg-[#070B16] p-3.5 space-y-1.5"
                            >
                              <p className="text-[11px] font-mono text-violet-300">
                                {pq.targetConcept} · {pq.difficulty}
                              </p>
                              <p className="text-xs text-slate-200">{pq.question}</p>
                              <p className="text-[11px] text-slate-400">Hint: {pq.hint}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'profile' && (
              data.isSandbox ? (
                <div className="rounded-xl border border-slate-800 bg-[#0E1526] p-8 max-w-xl space-y-4">
                  <h2 className="text-lg font-semibold text-slate-100">Sandbox Profile</h2>
                  <p className="text-sm text-slate-300">
                    You are currently exploring VivaMind AI in Research Sandbox Mode. Sign in or register a student account to save personal profile settings and credentials.
                  </p>
                  <button
                    type="button"
                    onClick={onNavigateLogin}
                    className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
                  >
                    Go to Student Login
                  </button>
                </div>
              ) : (
                <ProfileSettingsPanel user={data.user} onUpdated={onRefresh} />
              )
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}
