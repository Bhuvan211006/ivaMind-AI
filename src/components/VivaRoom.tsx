import {
  AlertTriangle,
  ArrowRight,
  Brain,
  CheckCircle2,
  Clock,
  Loader2,
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { appendFinalTranscript } from '../hooks/speechUtils';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import { apiFetch } from '../lib/firebase';
import type {
  BootstrapPayload,
} from '../types/app';
import { VoiceWaveformVisualizer } from './VoiceWaveformVisualizer';

interface VivaRoomProps {
  data: BootstrapPayload;
  preselectedTopicId?: number | null;
  onSessionCompleted: (sessionId: number) => Promise<void>;
  onRefreshBootstrap: () => Promise<void>;
}

interface ActiveQuestionState {
  turnIndex: number;
  questionText: string;
  questionType: 'initial' | 'followup' | 'stability_probe';
  difficultyLevel: string;
  targetConcepts: string[];
  interviewerNote: string;
}

interface TranscriptTurn {
  turnIndex: number;
  questionText: string;
  questionType: string;
  difficultyLevel: string;
  answerText: string;
  reasoningDepth?: string;
  coherenceScore?: number;
  identifiedConcepts?: string[];
  misconceptions?: Array<{
    misconceptionTitle: string;
    severity: string;
    evidenceQuote: string;
  }>;
  adaptiveRationale?: string;
}

interface LiveAgentStep {
  agentName: string;
  stepOrder: number;
  status: 'pending' | 'running' | 'completed';
  latencyMs?: number;
  summary?: string;
}

const DEFAULT_PIPELINE: LiveAgentStep[] = [
  { agentName: 'Reasoning Analysis Agent', stepOrder: 1, status: 'pending' },
  { agentName: 'Misconception Detection Agent', stepOrder: 2, status: 'pending' },
  { agentName: 'Adaptive Difficulty Agent', stepOrder: 3, status: 'pending' },
  { agentName: 'Examiner Agent', stepOrder: 4, status: 'pending' },
];

export function VivaRoom({
  data,
  preselectedTopicId,
  onSessionCompleted,
  onRefreshBootstrap,
}: VivaRoomProps) {
  const defaultSubjectId = data.subjects[0]?.id ?? 1;
  const defaultTopicId = preselectedTopicId || data.topics[1]?.id || data.topics[0]?.id || 1;

  const [subjectId, setSubjectId] = useState<number>(defaultSubjectId);
  const [topicId, setTopicId] = useState<number>(defaultTopicId);
  const [difficultySetting, setDifficultySetting] = useState<string>('adaptive');
  const [mode, setMode] = useState<'adaptive' | 'fixed'>('adaptive');
  const [durationMinutes, setDurationMinutes] = useState<number>(15);
  const [researchConsent, setResearchConsent] = useState<boolean>(true);

  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<ActiveQuestionState | null>(null);
  const [transcript, setTranscript] = useState<TranscriptTurn[]>([]);
  const [answerDraft, setAnswerDraft] = useState<string>('');
  const [pipelineSteps, setPipelineSteps] = useState<LiveAgentStep[]>(DEFAULT_PIPELINE);

  const [starting, setStarting] = useState<boolean>(false);
  const [submittingTurn, setSubmittingTurn] = useState<boolean>(false);
  const [finalizing, setFinalizing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [secondsRemaining, setSecondsRemaining] = useState<number>(15 * 60);
  const questionStartRef = useRef<number>(Date.now());

  const handleFinalSpeechChunk = useCallback((chunk: string) => {
    setAnswerDraft((prev) => appendFinalTranscript(prev, chunk));
  }, []);

  const {
    isSupported: isVoiceSupported,
    isListening,
    interimText,
    voiceError,
    stopListening,
    toggleListening,
  } = useSpeechRecognition({
    onFinalTranscript: handleFinalSpeechChunk,
  });

  const {
    isSupported: isTtsSupported,
    isSpeaking,
    voices,
    selectedVoiceURI,
    rate: ttsRate,
    autoSpeak,
    ttsError,
    setSelectedVoiceURI,
    setRate: setTtsRate,
    setAutoSpeak,
    speak: speakQuestion,
    stop: stopSpeaking,
    clearTtsError,
  } = useSpeechSynthesis();

  const isListeningRef = useRef(isListening);
  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  const handleToggleMic = useCallback(() => {
    if (!isListening) {
      stopSpeaking();
    }
    toggleListening();
  }, [isListening, stopSpeaking, toggleListening]);

  useEffect(() => {
    if (preselectedTopicId) {
      setTopicId(preselectedTopicId);
    }
  }, [preselectedTopicId]);

  useEffect(() => {
    if (!activeSessionId) return;
    const timer = window.setInterval(() => {
      setSecondsRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeSessionId]);

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const handleStartViva = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStarting(true);
    try {
      const resp = await apiFetch('/api/viva/start', {
        method: 'POST',
        body: JSON.stringify({
          subjectId,
          topicId,
          difficultySetting,
          mode,
          durationMinutes,
          researchConsent,
        }),
      });
      const payload = await resp.json();
      if (!resp.ok) {
        throw new Error(payload.error || 'Failed to launch AI Viva Room.');
      }
      setActiveSessionId(payload.session.id);
      setCurrentQuestion(payload.currentQuestion);
      setTranscript([]);
      setAnswerDraft('');
      setSecondsRemaining(durationMinutes * 60);
      setPipelineSteps(
        DEFAULT_PIPELINE.map((s) =>
          s.agentName === 'Examiner Agent'
            ? { ...s, status: 'completed', summary: 'Opening viva inquiry ready.' }
            : { ...s, status: 'pending', summary: undefined },
        ),
      );
      questionStartRef.current = Date.now();
      clearTtsError();
      if (autoSpeak && payload.currentQuestion?.questionText) {
        speakQuestion(payload.currentQuestion.questionText);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to start examination.');
    } finally {
      setStarting(false);
    }
  };

  const handleSubmitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSessionId || !currentQuestion) return;
    stopListening();
    stopSpeaking();
    const trimmed = answerDraft.trim();
    if (trimmed.length < 2) {
      setErrorMessage('Please write or speak your reasoning explanation before submitting.');
      return;
    }

    setErrorMessage(null);
    setSubmittingTurn(true);
    setPipelineSteps(
      DEFAULT_PIPELINE.map((s, idx) => ({
        ...s,
        status: idx === 0 ? 'running' : 'pending',
        latencyMs: undefined,
        summary: undefined,
      })),
    );

    const durationSec = Math.max(1, Math.round((Date.now() - questionStartRef.current) / 1000));

    try {
      const resp = await apiFetch('/api/viva/turn', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: activeSessionId,
          questionText: currentQuestion.questionText,
          questionType: currentQuestion.questionType,
          answerText: trimmed,
          responseDurationSec: durationSec,
        }),
      });

      if (!resp.ok) {
        const errPayload = await resp.json().catch(() => ({}));
        throw new Error(errPayload.error || 'Failed to analyze response.');
      }

      if (!resp.body) {
        throw new Error('Streaming response body was unavailable.');
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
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
          const parsed = JSON.parse(dataLine);

          if (eventName === 'error') {
            throw new Error(parsed.error || 'Agent execution error.');
          }

          if (eventName === 'agent_step' && parsed.trace) {
            const trace = parsed.trace as {
              agentName: string;
              stepOrder: number;
              latencyMs: number;
              outputData: Record<string, unknown>;
            };
            setPipelineSteps((prev) =>
              prev.map((step) => {
                if (step.agentName === trace.agentName) {
                  let summary = 'Completed';
                  if (trace.agentName === 'Reasoning Analysis Agent') {
                    summary = `Depth: ${String(trace.outputData.reasoningDepth ?? 'analyzed')} · Coherence ${String(trace.outputData.coherenceScore ?? 0)}/100`;
                  } else if (trace.agentName === 'Misconception Detection Agent') {
                    const count = Array.isArray(trace.outputData.misconceptions)
                      ? trace.outputData.misconceptions.length
                      : 0;
                    summary = count > 0 ? `${count} misconception(s) flagged` : 'No conceptual flaws detected';
                  } else if (trace.agentName === 'Adaptive Difficulty Agent') {
                    summary = `Next tier: ${String(trace.outputData.nextDifficulty ?? '')}${trace.outputData.shouldTriggerStabilityProbe ? ' · Stability probe' : ''}`;
                  } else if (trace.agentName === 'Examiner Agent') {
                    summary = 'Contextual follow-up formulated';
                  }
                  return {
                    ...step,
                    status: 'completed',
                    latencyMs: trace.latencyMs,
                    summary,
                  };
                }
                if (step.stepOrder === trace.stepOrder + 1 && step.status === 'pending') {
                  return { ...step, status: 'running' };
                }
                return step;
              }),
            );
          }

          if (eventName === 'turn_complete') {
            const newTurn: TranscriptTurn = {
              turnIndex: currentQuestion.turnIndex,
              questionText: currentQuestion.questionText,
              questionType: currentQuestion.questionType,
              difficultyLevel: currentQuestion.difficultyLevel,
              answerText: trimmed,
              reasoningDepth: parsed.reasoningAnalysis?.reasoningDepth,
              coherenceScore: parsed.reasoningAnalysis?.coherenceScore,
              identifiedConcepts: parsed.reasoningAnalysis?.identifiedConcepts ?? [],
              misconceptions: parsed.misconceptionDetection?.misconceptions ?? [],
              adaptiveRationale: parsed.adaptivePlan?.rationale,
            };
            setTranscript((prev) => [...prev, newTurn]);
            setCurrentQuestion(parsed.nextQuestion);
            setAnswerDraft('');
            questionStartRef.current = Date.now();
            clearTtsError();
            if (autoSpeak && !isListeningRef.current && parsed.nextQuestion?.questionText) {
              speakQuestion(parsed.nextQuestion.questionText);
            }
          }
        }
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Error executing LangGraph agents.');
    } finally {
      setSubmittingTurn(false);
    }
  };

  const handleEndExamination = async () => {
    if (!activeSessionId) return;
    stopListening();
    stopSpeaking();
    if (transcript.length === 0) {
      setErrorMessage('Please answer at least one question before ending the examination.');
      return;
    }
    setErrorMessage(null);
    setFinalizing(true);
    try {
      const resp = await apiFetch('/api/viva/end', {
        method: 'POST',
        body: JSON.stringify({ sessionId: activeSessionId }),
      });
      const payload = await resp.json();
      if (!resp.ok) {
        throw new Error(payload.error || 'Failed to generate evaluation report.');
      }
      const completedId = activeSessionId;
      setActiveSessionId(null);
      setCurrentQuestion(null);
      await onRefreshBootstrap();
      await onSessionCompleted(completedId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to finalize viva.');
    } finally {
      setFinalizing(false);
    }
  };

  const filteredTopics = data.topics.filter((t) => t.subjectId === subjectId);
  const selectedTopic = data.topics.find((t) => t.id === topicId);

  if (!activeSessionId || !currentQuestion) {
    return (
      <div className="max-w-4xl space-y-6">
        <div className="border-b border-slate-800/80 pb-5">
          <p className="text-xs font-medium text-cyan-400">
            LangGraph Multi-Agent Orchestrator · Live Oral Examination
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50 mt-1">
            AI Viva Examination Room
          </h1>
          <p className="text-sm text-slate-400 mt-1.5">
            Configure your oral assessment session. Six specialized Gemini agents will analyze your
            explanations, detect misconceptions, adapt question difficulty, and produce an
            evidence-backed rubric report.
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-sm text-rose-200 flex items-center gap-2.5"
          >
            <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form
          onSubmit={handleStartViva}
          className="rounded-xl border border-slate-800/80 bg-[#0E1526] p-6 space-y-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label htmlFor="viva-subject" className="block text-xs font-medium text-slate-300 mb-2">
                Academic Subject
              </label>
              <select
                id="viva-subject"
                value={subjectId}
                onChange={(e) => setSubjectId(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3.5 py-2.5 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
              >
                {data.subjects.map((subj) => (
                  <option key={subj.id} value={subj.id}>
                    {subj.code} · {subj.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="viva-topic" className="block text-xs font-medium text-slate-300 mb-2">
                Examination Topic
              </label>
              <select
                id="viva-topic"
                value={topicId}
                onChange={(e) => setTopicId(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3.5 py-2.5 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
              >
                {filteredTopics.map((topic) => (
                  <option key={topic.id} value={topic.id}>
                    {topic.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="viva-difficulty" className="block text-xs font-medium text-slate-300 mb-2">
                Initial Difficulty Level
              </label>
              <select
                id="viva-difficulty"
                value={difficultySetting}
                onChange={(e) => setDifficultySetting(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3.5 py-2.5 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
              >
                <option value="adaptive">Adaptive (Starts Foundational, Scales Dynamically)</option>
                <option value="foundational">Foundational</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>

            <div>
              <label htmlFor="viva-duration" className="block text-xs font-medium text-slate-300 mb-2">
                Examination Duration
              </label>
              <select
                id="viva-duration"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-[#070B16] px-3.5 py-2.5 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
              >
                <option value={10}>10 Minutes (Focused Concept Check)</option>
                <option value={15}>15 Minutes (Standard Oral Viva)</option>
                <option value={25}>25 Minutes (Deep Reasoning &amp; Stability)</option>
              </select>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-300 mb-2">
              Research Protocol Arm
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMode('adaptive')}
                className={`text-left rounded-lg border p-3.5 transition-colors cursor-pointer ${
                  mode === 'adaptive'
                    ? 'border-violet-500 bg-violet-950/30 text-slate-50'
                    : 'border-slate-800 bg-[#070B16] text-slate-300 hover:border-slate-700'
                }`}
              >
                <p className="text-sm font-medium">Adaptive Reasoning Pathway</p>
                <p className="text-xs text-slate-400 mt-1">
                  Follow-ups adapt to detected reasoning depth, misconceptions, and knowledge
                  stability probes.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setMode('fixed')}
                className={`text-left rounded-lg border p-3.5 transition-colors cursor-pointer ${
                  mode === 'fixed'
                    ? 'border-cyan-500 bg-cyan-950/25 text-slate-50'
                    : 'border-slate-800 bg-[#070B16] text-slate-300 hover:border-slate-700'
                }`}
              >
                <p className="text-sm font-medium">Fixed-Question Baseline</p>
                <p className="text-xs text-slate-400 mt-1">
                  Control protocol advancing sequentially through standardized faculty bank
                  questions.
                </p>
              </button>
            </div>
          </div>

          {selectedTopic && (
            <div className="rounded-lg bg-[#070B16] border border-slate-800/80 p-4 text-xs text-slate-300">
              <span className="font-medium text-cyan-400">Scope ({selectedTopic.name}): </span>
              {selectedTopic.description}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-2 border-t border-slate-800/80">
            <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer max-w-xl">
              <input
                type="checkbox"
                checked={researchConsent}
                onChange={(e) => setResearchConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 text-violet-600 focus:ring-violet-500"
              />
              <span>
                Include anonymized transcript ({data.user.anonymizedId}) in educational reasoning
                research. Scores are formative and subject to human faculty review.
              </span>
            </label>

            <button
              type="submit"
              disabled={starting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {starting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Initializing Examiner...</span>
                </>
              ) : (
                <>
                  <span>Start Examination</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Examination Header Bar */}
      <div className="rounded-xl border border-slate-800/80 bg-[#0E1526] p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="text-cyan-400 font-medium">
              {data.topics.find((t) => t.id === topicId)?.name}
            </span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{mode} protocol</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize font-mono">
              Tier: {currentQuestion.difficultyLevel}
            </span>
          </div>
          <h1 className="text-lg font-semibold text-slate-50 mt-1">
            Live Oral Examination · Question {currentQuestion.turnIndex}
          </h1>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="flex items-center gap-2 text-sm font-mono tabular-nums text-slate-200 bg-[#070B16] border border-slate-800 rounded-lg px-3 py-1.5">
            <Clock className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <span>{formatTimer(secondsRemaining)}</span>
          </div>

          <button
            type="button"
            onClick={handleEndExamination}
            disabled={finalizing || submittingTurn}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/30 px-4 py-2 text-xs font-medium text-rose-200 hover:bg-rose-900/40 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            {finalizing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Generating Report...</span>
              </>
            ) : (
              <>
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                <span>End Examination</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Examination Progress</span>
          <span className="font-mono tabular-nums">
            {transcript.length} answered · Turn {currentQuestion.turnIndex} active
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-violet-500 transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(15, (transcript.length + 1) * 20))}%` }}
          />
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-sm text-rose-200 flex items-center gap-2.5"
        >
          <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive Q&A Panel */}
        <div className="lg:col-span-8 space-y-5">
          {transcript.map((turn) => (
            <article
              key={turn.turnIndex}
              className="rounded-xl border border-slate-800/80 bg-[#0E1526] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span>
                  Turn {turn.turnIndex} · {turn.questionType.replace('_', ' ')} ·{' '}
                  {turn.difficultyLevel}
                </span>
                {turn.reasoningDepth && (
                  <span className="font-mono text-cyan-400">
                    Depth: {turn.reasoningDepth} · Coherence {turn.coherenceScore}/100
                  </span>
                )}
              </div>
              <p className="text-sm font-medium text-slate-100">{turn.questionText}</p>
              <div className="rounded-lg bg-[#070B16] border border-slate-800/70 p-3.5 text-sm text-slate-300">
                {turn.answerText}
              </div>
              {turn.misconceptions && turn.misconceptions.length > 0 && (
                <div className="text-xs text-amber-300 bg-amber-950/20 border border-amber-500/30 rounded-lg px-3.5 py-2.5">
                  <span className="font-medium">Misconception Detected: </span>
                  {turn.misconceptions.map((m) => m.misconceptionTitle).join(' · ')}
                </div>
              )}
            </article>
          ))}

          {/* Current Active Prompt */}
          <div className="rounded-xl border border-violet-500/40 bg-[#0E1526] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-violet-300">
                Examiner Agent ·{' '}
                {currentQuestion.questionType === 'stability_probe'
                  ? 'Knowledge Stability Probe'
                  : currentQuestion.questionType === 'followup'
                    ? 'Adaptive Follow-up'
                    : 'Initial Question'}
              </span>
              <span className="font-mono text-slate-400 capitalize">
                Difficulty: {currentQuestion.difficultyLevel}
              </span>
            </div>

            <h2 className="text-lg font-medium text-slate-50 leading-relaxed">
              {currentQuestion.questionText}
            </h2>

            {currentQuestion.interviewerNote && (
              <p className="text-xs text-slate-400">
                Focus: {currentQuestion.interviewerNote}
              </p>
            )}

            {/* Examiner Agent Voice Playback Controls (Web Speech Synthesis) */}
            <div className="rounded-lg border border-slate-800/90 bg-[#070B16]/85 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="tts-toggle-btn"
                  disabled={!isTtsSupported}
                  onClick={() => {
                    if (isSpeaking) {
                      stopSpeaking();
                    } else {
                      speakQuestion(currentQuestion.questionText);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                    isSpeaking
                      ? 'border-violet-400 bg-violet-950/60 text-violet-100'
                      : 'border-slate-700 bg-[#0E1526] text-slate-200 hover:border-violet-500'
                  }`}
                >
                  {isSpeaking ? (
                    <>
                      <VolumeX className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
                      <span>Stop Audio</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5 text-violet-400" aria-hidden="true" />
                      <span>Read Question Aloud</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  data-testid="tts-autoread-btn"
                  disabled={!isTtsSupported}
                  aria-pressed={autoSpeak}
                  onClick={() => {
                    const next = !autoSpeak;
                    setAutoSpeak(next);
                    if (!next) {
                      stopSpeaking();
                      clearTtsError();
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                    autoSpeak
                      ? 'border-cyan-500/50 bg-cyan-950/40 text-cyan-200'
                      : 'border-slate-800 bg-[#0B1120] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>Auto-Read: {autoSpeak ? 'On' : 'Off'}</span>
                </button>

                {isSpeaking && (
                  <span className="text-[11px] font-mono text-violet-300">
                    Examiner speaking…
                  </span>
                )}
              </div>

              {isTtsSupported ? (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Examiner speech rate"
                    value={String(ttsRate)}
                    onChange={(e) => setTtsRate(Number(e.target.value))}
                    className="rounded-md border border-slate-700 bg-[#0E1526] px-2 py-1 text-[11px] font-mono text-slate-200 focus:border-violet-500 focus:outline-none"
                  >
                    <option value="0.9">0.9x Speed</option>
                    <option value="1">1.0x Speed</option>
                    <option value="1.15">1.15x Speed</option>
                    <option value="1.25">1.25x Speed</option>
                  </select>

                  {voices.length > 0 && (
                    <select
                      aria-label="Examiner voice"
                      value={selectedVoiceURI}
                      onChange={(e) => setSelectedVoiceURI(e.target.value)}
                      className="rounded-md border border-slate-700 bg-[#0E1526] px-2 py-1 text-[11px] text-slate-200 max-w-[170px] focus:border-violet-500 focus:outline-none"
                    >
                      {voices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ) : (
                <span className="text-[11px] text-slate-400">
                  Browser text-to-speech unavailable; question text is displayed above.
                </span>
              )}
            </div>

            {ttsError && (
              <p
                role="status"
                className={`text-xs ${
                  ttsError.startsWith('No system speech voice') ? 'text-slate-400' : 'text-amber-300'
                }`}
              >
                {ttsError}
              </p>
            )}

            <form onSubmit={handleSubmitAnswer} className="space-y-3 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="viva-answer-input" className="block text-xs font-medium text-slate-300">
                  Your Oral Explanation (speak via microphone or type mechanisms &amp; edge cases)
                </label>

                <button
                  type="button"
                  onClick={handleToggleMic}
                  disabled={!isVoiceSupported || submittingTurn || finalizing}
                  aria-pressed={isListening}
                  aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                    isListening
                      ? 'border-cyan-400 bg-cyan-950/50 text-cyan-200'
                      : 'border-slate-700 bg-[#070B16] text-slate-200 hover:border-cyan-500'
                  }`}
                >
                  {isListening ? (
                    <>
                      <MicOff className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                      <span>Stop Voice Input</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                      <span>Start Voice Input</span>
                    </>
                  )}
                </button>
              </div>

              <textarea
                id="viva-answer-input"
                rows={4}
                value={answerDraft}
                onChange={(e) => setAnswerDraft(e.target.value)}
                disabled={submittingTurn || finalizing}
                placeholder={
                  isListening
                    ? 'Listening to your explanation... speak clearly into your microphone.'
                    : 'Type or dictate your explanation here...'
                }
                className="w-full rounded-lg border border-slate-700 bg-[#070B16] p-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none disabled:opacity-60"
              />

              {isListening && (
                <div className="space-y-2.5">
                  <VoiceWaveformVisualizer isActive={isListening} interimText={interimText} />
                  <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-3.5 py-2 text-xs text-cyan-200">
                    <span className="font-medium">Live Transcription: </span>
                    <span>{interimText || 'Listening for speech...'}</span>
                  </div>
                </div>
              )}

              {voiceError && (
                <p role="status" className="text-xs text-amber-300">
                  {voiceError}
                </p>
              )}

              {!isVoiceSupported && (
                <p className="text-xs text-slate-400">
                  Browser Web Speech API is unavailable in this browser; please type your explanation.
                </p>
              )}

              <div className="flex items-center justify-between gap-4">
                <p className="text-xs text-slate-500">
                  Evaluated strictly on conceptual reasoning, not accent, confidence, or phrasing style.
                </p>
                <button
                  type="submit"
                  disabled={submittingTurn || finalizing || !answerDraft.trim()}
                  className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {submittingTurn ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Agents Analyzing...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" aria-hidden="true" />
                      <span>Submit Explanation</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Right: Live LangGraph 6-Agent Orchestrator Trace */}
        <aside className="lg:col-span-4 rounded-xl border border-slate-800/80 bg-[#0E1526] p-5 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-800/80 pb-3">
            <Brain className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                LangGraph Agent Pipeline
              </h2>
              <p className="text-xs text-slate-400">Real-time multi-agent state transitions</p>
            </div>
          </div>

          <div className="space-y-3">
            {pipelineSteps.map((step) => (
              <div
                key={step.agentName}
                className="rounded-lg border border-slate-800/80 bg-[#070B16] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-200">{step.agentName}</span>
                  <span className="text-xs font-mono tabular-nums">
                    {step.status === 'running' && (
                      <span className="text-cyan-400 inline-flex items-center gap-1">
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                        Running
                      </span>
                    )}
                    {step.status === 'completed' && (
                      <span className="text-emerald-400 inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        {step.latencyMs ? `${step.latencyMs}ms` : 'Ready'}
                      </span>
                    )}
                    {step.status === 'pending' && (
                      <span className="text-slate-500">Queued</span>
                    )}
                  </span>
                </div>
                {step.summary && (
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{step.summary}</p>
                )}
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-slate-800/70 bg-[#0B1120] p-3 text-xs text-slate-400 space-y-1">
            <div className="flex items-center gap-1.5 text-slate-300 font-medium">
              <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              <span>End-of-Session Agents</span>
            </div>
            <p>
              Ending the examination invokes the Evaluation Agent (rubric scoring + verbatim
              evidence) and Learning Recommendation Agent.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
