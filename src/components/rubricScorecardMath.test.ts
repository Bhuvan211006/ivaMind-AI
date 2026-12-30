import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRubricDimensions,
  computeRadialRingMetrics,
  easeOutCubic,
  getScoreTierDescriptor,
  interpolateNumber,
} from './rubricScorecardMath.ts';

test('easeOutCubic clamps boundaries and decelerates smoothly', () => {
  assert.equal(easeOutCubic(-0.5), 0);
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.equal(easeOutCubic(1.5), 1);
  assert.ok(easeOutCubic(0.5) > 0.5);
});

test('interpolateNumber transitions both upward and downward', () => {
  assert.equal(interpolateNumber(0, 84, 0), 0);
  assert.equal(interpolateNumber(0, 84, 1), 84);
  const downwardMid = interpolateNumber(84, 58, 0.5);
  assert.ok(downwardMid < 84 && downwardMid > 58);
});

test('computeRadialRingMetrics calculates circumference, dashOffset, and clamping', () => {
  const half = computeRadialRingMetrics({ value: 50, max: 100, radius: 50, strokeWidth: 10 });
  assert.equal(half.percent, 50);
  assert.equal(half.viewBoxSize, 120);
  assert.equal(half.center, 60);
  assert.ok(Math.abs(half.dashOffset - half.circumference / 2) < 1e-6);

  const over = computeRadialRingMetrics({ value: 140, max: 100, radius: 50, strokeWidth: 10 });
  assert.equal(over.normalizedRatio, 1);
  assert.equal(over.percent, 100);
  assert.equal(over.dashOffset, 0);

  const under = computeRadialRingMetrics({ value: -10, max: 25, radius: 20, strokeWidth: 5 });
  assert.equal(under.normalizedRatio, 0);
  assert.equal(under.percent, 0);
  assert.equal(under.dashOffset, under.circumference);
});

test('getScoreTierDescriptor assigns non-color-only semantic labels across bands', () => {
  assert.equal(getScoreTierDescriptor(88).label, 'Distinction Mastery');
  assert.equal(getScoreTierDescriptor(74).label, 'Proficient Reasoning');
  assert.equal(getScoreTierDescriptor(58).label, 'Developing Foundations');
  assert.equal(getScoreTierDescriptor(32).label, 'Needs Concept Review');
});

test('buildRubricDimensions maps and bounds the four 25-point rubric criteria', () => {
  const dims = buildRubricDimensions({
    conceptualScore: 22,
    logicalScore: 20,
    technicalScore: 21,
    problemSolvingScore: 21,
  });

  assert.equal(dims.length, 4);
  assert.equal(dims[0].label, 'Conceptual');
  assert.equal(dims[0].score, 22);
  assert.equal(dims[0].max, 25);
});
