export type ScoreTone = 'emerald' | 'cyan' | 'amber' | 'rose';

export interface RadialRingMetrics {
  normalizedRatio: number;
  percent: number;
  circumference: number;
  dashOffset: number;
  viewBoxSize: number;
  center: number;
}

export interface RubricDimensionItem {
  key: 'conceptual' | 'logical' | 'technical' | 'problemSolving';
  label: string;
  shortLabel: string;
  score: number;
  max: number;
  accentColor: string;
}

export interface ScoreTierDescriptor {
  label: string;
  tone: ScoreTone;
  accentColor: string;
}

export function easeOutCubic(t: number): number {
  if (!Number.isFinite(t)) return 1;
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - clamped, 3);
}

export function interpolateNumber(from: number, to: number, rawProgress: number): number {
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  const eased = easeOutCubic(rawProgress);
  return from + (to - from) * eased;
}

export function computeRadialRingMetrics(params: {
  value: number;
  max: number;
  radius: number;
  strokeWidth?: number;
}): RadialRingMetrics {
  const safeMax = Number.isFinite(params.max) && params.max > 0 ? params.max : 100;
  const safeValue = Number.isFinite(params.value) ? params.value : 0;
  const normalizedRatio = Math.min(1, Math.max(0, safeValue / safeMax));
  const percent = Math.round(normalizedRatio * 100);
  const safeRadius = Number.isFinite(params.radius) && params.radius > 0 ? params.radius : 40;
  const strokeWidth =
    Number.isFinite(params.strokeWidth) && (params.strokeWidth ?? 0) > 0
      ? (params.strokeWidth as number)
      : 8;
  const circumference = 2 * Math.PI * safeRadius;
  const dashOffset = circumference * (1 - normalizedRatio);
  const viewBoxSize = safeRadius * 2 + strokeWidth * 2;
  const center = viewBoxSize / 2;

  return {
    normalizedRatio,
    percent,
    circumference,
    dashOffset,
    viewBoxSize,
    center,
  };
}

export function getScoreTierDescriptor(score: number, max = 100): ScoreTierDescriptor {
  const safeMax = max > 0 ? max : 100;
  const pct = (Math.max(0, score) / safeMax) * 100;

  if (pct >= 85) {
    return {
      label: 'Distinction Mastery',
      tone: 'emerald',
      accentColor: '#10B981',
    };
  }
  if (pct >= 70) {
    return {
      label: 'Proficient Reasoning',
      tone: 'cyan',
      accentColor: '#22D3EE',
    };
  }
  if (pct >= 50) {
    return {
      label: 'Developing Foundations',
      tone: 'amber',
      accentColor: '#F59E0B',
    };
  }
  return {
    label: 'Needs Concept Review',
    tone: 'rose',
    accentColor: '#FB7185',
  };
}

export function buildRubricDimensions(evaluation: {
  conceptualScore: number;
  logicalScore: number;
  technicalScore: number;
  problemSolvingScore: number;
}): RubricDimensionItem[] {
  return [
    {
      key: 'conceptual',
      label: 'Conceptual',
      shortLabel: 'Concept',
      score: Math.max(0, Math.min(25, evaluation.conceptualScore)),
      max: 25,
      accentColor: '#8B5CF6',
    },
    {
      key: 'logical',
      label: 'Logical Reasoning',
      shortLabel: 'Logic',
      score: Math.max(0, Math.min(25, evaluation.logicalScore)),
      max: 25,
      accentColor: '#22D3EE',
    },
    {
      key: 'technical',
      label: 'Technical Accuracy',
      shortLabel: 'Technical',
      score: Math.max(0, Math.min(25, evaluation.technicalScore)),
      max: 25,
      accentColor: '#10B981',
    },
    {
      key: 'problemSolving',
      label: 'Problem-Solving',
      shortLabel: 'Solving',
      score: Math.max(0, Math.min(25, evaluation.problemSolvingScore)),
      max: 25,
      accentColor: '#38BDF8',
    },
  ];
}
