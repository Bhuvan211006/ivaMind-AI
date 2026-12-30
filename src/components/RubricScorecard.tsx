import { useId } from 'react';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import type { EvaluationRecord } from '../types/app';
import {
  buildRubricDimensions,
  computeRadialRingMetrics,
  getScoreTierDescriptor,
  type RubricDimensionItem,
} from './rubricScorecardMath';

interface RubricScorecardProps {
  evaluation: EvaluationRecord | null | undefined;
  isSampleData?: boolean;
  mode?: string;
  variant?: 'full' | 'compact';
}

function DimensionRadialCard({
  dimension,
  delayMs,
  compact,
}: {
  dimension: RubricDimensionItem;
  delayMs: number;
  compact: boolean;
}) {
  const animatedScore = useAnimatedNumber(dimension.score, 680 + delayMs);
  const roundedScore = Math.round(animatedScore);
  const ring = computeRadialRingMetrics({
    value: animatedScore,
    max: dimension.max,
    radius: compact ? 16 : 19,
    strokeWidth: 4.5,
  });

  return (
    <div
      data-testid={`rubric-dimension-${dimension.key}`}
      className="rounded-lg border border-slate-800/80 bg-[#070B16]/80 px-2.5 py-2.5 flex items-center gap-2.5"
    >
      <div className="relative shrink-0" style={{ width: ring.viewBoxSize, height: ring.viewBoxSize }}>
        <svg
          width={ring.viewBoxSize}
          height={ring.viewBoxSize}
          viewBox={`0 0 ${ring.viewBoxSize} ${ring.viewBoxSize}`}
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={ring.center}
            cy={ring.center}
            r={compact ? 16 : 19}
            fill="none"
            stroke="#1E293B"
            strokeWidth={4.5}
          />
          <circle
            cx={ring.center}
            cy={ring.center}
            r={compact ? 16 : 19}
            fill="none"
            stroke={dimension.accentColor}
            strokeWidth={4.5}
            strokeLinecap="round"
            strokeDasharray={ring.circumference}
            strokeDashoffset={ring.dashOffset}
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[10px] font-mono tabular-nums font-semibold text-slate-200">
          {ring.percent}%
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-slate-400 leading-tight">{dimension.label}</p>
        <p className="text-sm font-semibold text-slate-100 font-mono tabular-nums mt-0.5">
          {roundedScore}
          <span className="text-xs font-normal text-slate-500">/{dimension.max}</span>
        </p>
      </div>
    </div>
  );
}

export function RubricScorecard({
  evaluation,
  isSampleData,
  mode,
  variant = 'full',
}: RubricScorecardProps) {
  const gradientId = useId();
  const compact = variant === 'compact';

  const targetTotal = evaluation
    ? (evaluation.facultyOverrideScore ?? evaluation.totalScore)
    : 0;
  const animatedTotal = useAnimatedNumber(targetTotal, 880);
  const displayedTotal = Math.round(animatedTotal);

  const mainRadius = compact ? 42 : 54;
  const mainStroke = compact ? 8 : 10;
  const mainRing = computeRadialRingMetrics({
    value: evaluation ? animatedTotal : 0,
    max: 100,
    radius: mainRadius,
    strokeWidth: mainStroke,
  });

  const tier = getScoreTierDescriptor(targetTotal, 100);
  const dimensions = buildRubricDimensions({
    conceptualScore: evaluation?.conceptualScore ?? 0,
    logicalScore: evaluation?.logicalScore ?? 0,
    technicalScore: evaluation?.technicalScore ?? 0,
    problemSolvingScore: evaluation?.problemSolvingScore ?? 0,
  });

  const tierTextClass =
    tier.tone === 'emerald'
      ? 'text-emerald-300'
      : tier.tone === 'cyan'
        ? 'text-cyan-300'
        : tier.tone === 'amber'
          ? 'text-amber-300'
          : 'text-rose-300';

  return (
    <div
      data-testid="rubric-scorecard"
      className={`rounded-xl border border-slate-800/80 bg-[#0E1526] ${
        compact ? 'p-4 space-y-4' : 'p-6 flex flex-col justify-between space-y-5 h-full'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-5">
        {/* Radial Progress Gauge + Smooth Score Counter */}
        <div
          role="progressbar"
          aria-label="Overall rubric score"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={evaluation ? targetTotal : 0}
          className="relative shrink-0 self-start sm:self-center"
          style={{ width: mainRing.viewBoxSize, height: mainRing.viewBoxSize }}
        >
          <svg
            width={mainRing.viewBoxSize}
            height={mainRing.viewBoxSize}
            viewBox={`0 0 ${mainRing.viewBoxSize} ${mainRing.viewBoxSize}`}
            className="-rotate-90"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#8B5CF6" />
                <stop offset="100%" stopColor={tier.accentColor} />
              </linearGradient>
            </defs>
            <circle
              cx={mainRing.center}
              cy={mainRing.center}
              r={mainRadius}
              fill="none"
              stroke="#1E293B"
              strokeWidth={mainStroke}
            />
            <circle
              cx={mainRing.center}
              cy={mainRing.center}
              r={mainRadius}
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth={mainStroke}
              strokeLinecap="round"
              strokeDasharray={mainRing.circumference}
              strokeDashoffset={mainRing.dashOffset}
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span
              data-testid="rubric-total-counter"
              className={`${
                compact ? 'text-2xl' : 'text-3xl'
              } font-semibold text-slate-50 font-mono tabular-nums leading-none`}
            >
              {evaluation ? displayedTotal : '--'}
            </span>
            <span className="text-[11px] font-mono text-slate-400 mt-1">/100</span>
          </div>
        </div>

        {/* Summary Typography (unboxed, clean hierarchy) */}
        <div className="min-w-0 flex-1 space-y-1.5">
          {(isSampleData !== undefined || mode) && (
            <p className="text-xs text-slate-400">
              {isSampleData ? 'Recorded Assessment' : 'Live Assessment Record'}
              {mode ? (
                <>
                  {' '}
                  <span aria-hidden="true">·</span>{' '}
                  <span className="capitalize">{mode} mode</span>
                </>
              ) : null}
            </p>
          )}

          <p className={`text-sm font-semibold ${evaluation ? tierTextClass : 'text-slate-400'}`}>
            {evaluation ? tier.label : 'Evaluation Pending'}
          </p>

          <p className="text-xs text-slate-400 font-mono tabular-nums">
            {evaluation
              ? `${mainRing.percent}% aggregate rubric mastery across 4 criteria`
              : 'Complete the active examination to generate evidence-backed rubric scores.'}
          </p>

          {evaluation?.facultyOverrideScore !== null &&
            evaluation?.facultyOverrideScore !== undefined && (
              <p className="text-xs text-cyan-400 pt-0.5">
                Faculty Override Applied (AI: {evaluation.totalScore}/100 · Reviewed by{' '}
                {evaluation.reviewedBy})
              </p>
            )}
        </div>
      </div>

      {/* 4 Criterion Radial Breakdown Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-800/80 pt-4">
        {dimensions.map((dim, idx) => (
          <DimensionRadialCard
            key={dim.key}
            dimension={dim}
            delayMs={idx * 65}
            compact={compact}
          />
        ))}
      </div>
    </div>
  );
}
