export interface WaveformMetrics {
  bars: number[];
  rms: number;
  peak: number;
  signalState: 'Quiet' | 'Voice Active' | 'Strong Input';
}

export function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function computeRmsEnergy(timeDomainData: ArrayLike<number>): number {
  const len = timeDomainData.length;
  if (len === 0) return 0;

  let sumSq = 0;
  for (let i = 0; i < len; i++) {
    const centered = (timeDomainData[i] - 128) / 128;
    sumSq += centered * centered;
  }
  const rms = Math.sqrt(sumSq / len);
  // Amplify subtle conversational mic RMS into a readable 0..1 UI meter
  return clampUnit(rms * 3.1);
}

export function computeFrequencyBarLevels(
  frequencyData: ArrayLike<number>,
  barCount: number,
  previousBars?: number[],
  smoothing = 0.65,
): number[] {
  const count = Math.max(1, Math.floor(barCount));
  const bins = frequencyData.length;
  const clampedSmooth = Math.max(0, Math.min(0.95, smoothing));
  const result = new Array<number>(count).fill(0);

  if (bins === 0) {
    return result;
  }

  // Focus on lower/mid speech spectrum (first ~72% of FFT bins) where vocal formants live
  const usableBins = Math.max(count, Math.floor(bins * 0.72));
  const span = Math.max(1, usableBins / count);

  for (let i = 0; i < count; i++) {
    const startIdx = Math.min(bins - 1, Math.floor(i * span));
    const endIdx = Math.min(bins, Math.max(startIdx + 1, Math.ceil((i + 1) * span)));
    let maxVal = 0;
    let sumVal = 0;
    for (let b = startIdx; b < endIdx; b++) {
      const normalized = clampUnit(frequencyData[b] / 255);
      if (normalized > maxVal) maxVal = normalized;
      sumVal += normalized;
    }
    const avgVal = sumVal / Math.max(1, endIdx - startIdx);
    const rawLevel = clampUnit(avgVal * 0.55 + maxVal * 0.45);
    const prev = previousBars?.[i] ?? 0;
    // Fast attack, controlled smoothing decay
    const target = rawLevel > prev ? prev * 0.25 + rawLevel * 0.75 : prev * clampedSmooth + rawLevel * (1 - clampedSmooth);
    result[i] = Number(clampUnit(target).toFixed(4));
  }

  return result;
}

export function computeSyntheticSpeechEnvelope(
  barCount: number,
  elapsedMs: number,
  speechCharCount: number,
  hasInterimActivity: boolean,
): number[] {
  const count = Math.max(1, Math.floor(barCount));
  const t = Math.max(0, elapsedMs) / 1000;
  const activityBoost = hasInterimActivity
    ? 0.55 + Math.min(0.35, (speechCharCount % 24) / 60)
    : 0.22;

  const levels = new Array<number>(count);
  const center = (count - 1) / 2;

  for (let i = 0; i < count; i++) {
    const distFromCenter = Math.abs(i - center) / Math.max(1, center);
    const bellShape = 1 - distFromCenter * 0.45;
    const waveA = Math.sin(t * 5.4 + i * 0.58) * 0.5 + 0.5;
    const waveB = Math.cos(t * 3.1 - i * 0.41) * 0.5 + 0.5;
    const combined = (0.12 + activityBoost * (waveA * 0.6 + waveB * 0.4)) * bellShape;
    levels[i] = Number(clampUnit(combined).toFixed(4));
  }

  return levels;
}

export function classifyInputSignal(rmsLevel: number): 'Quiet' | 'Voice Active' | 'Strong Input' {
  const clamped = clampUnit(rmsLevel);
  if (clamped >= 0.42) return 'Strong Input';
  if (clamped >= 0.08) return 'Voice Active';
  return 'Quiet';
}

export function buildWaveformMetricsFromSignal(params: {
  frequencyData?: ArrayLike<number> | null;
  timeDomainData?: ArrayLike<number> | null;
  barCount: number;
  previousBars?: number[];
  elapsedMs: number;
  speechCharCount: number;
  hasInterimActivity: boolean;
}): WaveformMetrics {
  const hasLiveAudio =
    Boolean(params.frequencyData && params.frequencyData.length > 0) &&
    Boolean(params.timeDomainData && params.timeDomainData.length > 0);

  if (hasLiveAudio && params.frequencyData && params.timeDomainData) {
    const bars = computeFrequencyBarLevels(
      params.frequencyData,
      params.barCount,
      params.previousBars,
    );
    const rms = computeRmsEnergy(params.timeDomainData);
    const peak = bars.reduce((acc, v) => (v > acc ? v : acc), 0);
    return {
      bars,
      rms,
      peak,
      signalState: classifyInputSignal(Math.max(rms, peak * 0.55)),
    };
  }

  const bars = computeSyntheticSpeechEnvelope(
    params.barCount,
    params.elapsedMs,
    params.speechCharCount,
    params.hasInterimActivity,
  );
  const peak = bars.reduce((acc, v) => (v > acc ? v : acc), 0);
  const rms = params.hasInterimActivity ? clampUnit(peak * 0.65) : 0.04;
  return {
    bars,
    rms,
    peak,
    signalState: params.hasInterimActivity ? 'Voice Active' : 'Quiet',
  };
}
