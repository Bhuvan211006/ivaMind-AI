import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildWaveformMetricsFromSignal,
  classifyInputSignal,
  computeFrequencyBarLevels,
  computeRmsEnergy,
  computeSyntheticSpeechEnvelope,
} from './audioWaveformMath.ts';

test('computeRmsEnergy returns 0 for silent centered PCM samples and rises with amplitude', () => {
  const silence = new Uint8Array(64).fill(128);
  assert.equal(computeRmsEnergy(silence), 0);

  const loud = new Uint8Array(64).map((_, i) => (i % 2 === 0 ? 220 : 36));
  const energy = computeRmsEnergy(loud);
  assert.ok(energy > 0.7 && energy <= 1);
});

test('computeFrequencyBarLevels maps FFT bins to bounded smoothed bar heights', () => {
  const silentFft = new Uint8Array(32).fill(0);
  assert.deepEqual(computeFrequencyBarLevels(silentFft, 8), [0, 0, 0, 0, 0, 0, 0, 0]);

  const activeFft = new Uint8Array(32).fill(180);
  const bars = computeFrequencyBarLevels(activeFft, 12);
  assert.equal(bars.length, 12);
  for (const val of bars) {
    assert.ok(val > 0.4 && val <= 1);
  }
});

test('computeSyntheticSpeechEnvelope differentiates idle listening from active speech cadence', () => {
  const idle = computeSyntheticSpeechEnvelope(16, 1000, 0, false);
  const active = computeSyntheticSpeechEnvelope(16, 1000, 18, true);

  assert.equal(idle.length, 16);
  assert.equal(active.length, 16);
  const idleAvg = idle.reduce((a, b) => a + b, 0) / idle.length;
  const activeAvg = active.reduce((a, b) => a + b, 0) / active.length;
  assert.ok(activeAvg > idleAvg);
});

test('classifyInputSignal categorizes quiet, active, and strong signals accurately', () => {
  assert.equal(classifyInputSignal(0.01), 'Quiet');
  assert.equal(classifyInputSignal(0.22), 'Voice Active');
  assert.equal(classifyInputSignal(0.75), 'Strong Input');
});

test('buildWaveformMetricsFromSignal supports live Web Audio buffers and fallback speech envelope', () => {
  const liveMetrics = buildWaveformMetricsFromSignal({
    frequencyData: new Uint8Array(32).fill(160),
    timeDomainData: new Uint8Array(32).map((_, idx) => (idx % 2 === 0 ? 185 : 70)),
    barCount: 16,
    elapsedMs: 500,
    speechCharCount: 10,
    hasInterimActivity: true,
  });
  assert.equal(liveMetrics.bars.length, 16);
  assert.notEqual(liveMetrics.signalState, 'Quiet');

  const fallbackMetrics = buildWaveformMetricsFromSignal({
    frequencyData: null,
    timeDomainData: null,
    barCount: 16,
    elapsedMs: 1200,
    speechCharCount: 0,
    hasInterimActivity: false,
  });
  assert.equal(fallbackMetrics.bars.length, 16);
  assert.equal(fallbackMetrics.signalState, 'Quiet');
});
