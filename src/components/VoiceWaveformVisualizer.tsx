import { AudioLines, Mic } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { buildWaveformMetricsFromSignal, type WaveformMetrics } from './audioWaveformMath';

interface VoiceWaveformVisualizerProps {
  isActive: boolean;
  interimText?: string;
}

const BAR_COUNT = 36;

export function VoiceWaveformVisualizer({
  isActive,
  interimText = '',
}: VoiceWaveformVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previousBarsRef = useRef<number[]>(new Array<number>(BAR_COUNT).fill(0));
  const interimTextRef = useRef<string>(interimText);
  const [micMode, setMicMode] = useState<'analyzing' | 'speech_fallback'>('analyzing');
  const [signalState, setSignalState] = useState<WaveformMetrics['signalState']>('Quiet');
  const [levelPercent, setLevelPercent] = useState<number>(0);

  useEffect(() => {
    interimTextRef.current = interimText;
  }, [interimText]);

  useEffect(() => {
    if (!isActive) {
      previousBarsRef.current.fill(0);
      setSignalState('Quiet');
      setLevelPercent(0);
      return;
    }

    let cancelled = false;
    let rafId: number | null = null;
    let audioCtx: AudioContext | null = null;
    let mediaStream: MediaStream | null = null;
    let analyser: AnalyserNode | null = null;
    let freqBuf: Uint8Array<ArrayBuffer> | null = null;
    let timeBuf: Uint8Array<ArrayBuffer> | null = null;

    const startTime = performance.now();
    let lastHudUpdate = 0;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const drawBars = (metrics: WaveformMetrics) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, rect.width, rect.height);

      // Subtle center guide line
      const midY = rect.height / 2;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(rect.width, midY);
      ctx.stroke();

      const gap = 3;
      const usableW = Math.max(BAR_COUNT * 3, rect.width);
      const barWidth = Math.max(2, (usableW - gap * (BAR_COUNT - 1)) / BAR_COUNT);
      const maxHalfHeight = Math.max(4, rect.height * 0.44);

      const gradient = ctx.createLinearGradient(0, 0, rect.width, 0);
      gradient.addColorStop(0, '#22D3EE');
      gradient.addColorStop(0.55, '#60A5FA');
      gradient.addColorStop(1, '#8B5CF6');

      for (let i = 0; i < metrics.bars.length; i++) {
        const level = metrics.bars[i] ?? 0;
        const barHalf = Math.max(2.5, level * maxHalfHeight);
        const x = i * (barWidth + gap);
        const y = midY - barHalf;
        const h = barHalf * 2;
        const radius = Math.min(barWidth / 2, 3);

        ctx.fillStyle = gradient;
        ctx.globalAlpha = 0.35 + level * 0.65;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, h, radius);
        ctx.fill();
      }

      ctx.restore();
    };

    const renderFrame = (now: number) => {
      if (cancelled) return;

      let freqData: Uint8Array<ArrayBuffer> | null = null;
      let timeData: Uint8Array<ArrayBuffer> | null = null;

      if (analyser && freqBuf && timeBuf) {
        analyser.getByteFrequencyData(freqBuf);
        analyser.getByteTimeDomainData(timeBuf);
        freqData = freqBuf;
        timeData = timeBuf;
      }

      const trimmedInterim = interimTextRef.current.trim();
      const metrics = buildWaveformMetricsFromSignal({
        frequencyData: freqData,
        timeDomainData: timeData,
        barCount: BAR_COUNT,
        previousBars: previousBarsRef.current,
        elapsedMs: prefersReducedMotion ? 250 : now - startTime,
        speechCharCount: trimmedInterim.length,
        hasInterimActivity: trimmedInterim.length > 0,
      });

      previousBarsRef.current = metrics.bars;
      drawBars(metrics);

      // Update text telemetry smoothly at ~6Hz to avoid excessive React re-renders
      if (now - lastHudUpdate >= 160) {
        lastHudUpdate = now;
        setSignalState(metrics.signalState);
        setLevelPercent(Math.round(Math.max(metrics.rms, metrics.peak * 0.65) * 100));
      }

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const initMicAnalyser = async () => {
      const hasMediaDevices =
        typeof navigator !== 'undefined' &&
        Boolean(navigator.mediaDevices?.getUserMedia) &&
        typeof window !== 'undefined' &&
        Boolean(window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);

      if (!hasMediaDevices) {
        if (!cancelled) setMicMode('speech_fallback');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStream = stream;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        if (cancelled) {
          await ctx.close().catch(() => {});
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        audioCtx = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const node = ctx.createAnalyser();
        node.fftSize = 128;
        node.smoothingTimeConstant = 0.72;
        source.connect(node);

        analyser = node;
        freqBuf = new Uint8Array(new ArrayBuffer(node.frequencyBinCount));
        timeBuf = new Uint8Array(new ArrayBuffer(node.fftSize));
        setMicMode('analyzing');
      } catch {
        if (!cancelled) {
          setMicMode('speech_fallback');
        }
      }
    };

    initMicAnalyser();
    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      cancelled = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (mediaStream) {
        mediaStream.getTracks().forEach((t) => t.stop());
      }
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
    };
  }, [isActive]);

  if (!isActive) return null;

  return (
    <div
      data-testid="voice-waveform-visualizer"
      role="status"
      aria-label={`Voice input waveform active, signal status ${signalState}`}
      className="rounded-lg border border-cyan-500/35 bg-[#070B16] px-3.5 py-3 space-y-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="inline-flex items-center gap-1.5 font-medium text-cyan-300">
          <AudioLines className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {micMode === 'analyzing' ? 'Live Microphone Waveform' : 'Voice Activity Waveform'}
          </span>
        </div>

        <div className="inline-flex items-center gap-2 font-mono tabular-nums">
          <span
            className={
              signalState === 'Strong Input'
                ? 'text-emerald-300'
                : signalState === 'Voice Active'
                  ? 'text-cyan-300'
                  : 'text-slate-400'
            }
          >
            <Mic className="inline h-3 w-3 mr-1 -mt-0.5" aria-hidden="true" />
            {signalState}
          </span>
          <span className="text-slate-500">·</span>
          <span className="text-slate-300">{levelPercent}%</span>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        data-testid="voice-waveform-canvas"
        className="block w-full h-11 rounded bg-[#0A1020]/70"
      />
    </div>
  );
}
