import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRadialGlowMetrics,
  createSpatialParticles,
  sampleSpatialParticle,
  wrapSpatialCoord,
} from './neuralHeroMath';

test('wrapSpatialCoord wraps coordinates seamlessly within symmetric half-span bounds', () => {
  assert.ok(Math.abs(wrapSpatialCoord(1.5, 1.0) - -0.5) < 1e-9);
  assert.ok(Math.abs(wrapSpatialCoord(-1.5, 1.0) - 0.5) < 1e-9);
  assert.equal(wrapSpatialCoord(0.25, 1.0), 0.25);
});

test('createSpatialParticles builds deterministic 3D particles with noticeable drift speeds', () => {
  const particles = createSpatialParticles(44);
  assert.equal(particles.length, 44);

  const avgForwardSpeed =
    particles.reduce((sum, p) => sum + p.vz, 0) / particles.length;
  assert.ok(avgForwardSpeed > 0.2);

  const t0 = sampleSpatialParticle(particles[0], 0);
  const t2 = sampleSpatialParticle(particles[0], 2.0);
  assert.notEqual(t0.z, t2.z);
  assert.ok(t2.alpha > 0 && t2.alpha <= 0.95);
});

test('computeRadialGlowMetrics modulates aura radius, alpha, and spatial offset smoothly over time', () => {
  const g0 = computeRadialGlowMetrics(0, 120);
  const g1 = computeRadialGlowMetrics(1.4, 120);

  assert.ok(g0.outerRadius > 120);
  assert.ok(g1.outerRadius !== g0.outerRadius);
  assert.ok(g0.coreAlpha > 0.1 && g0.coreAlpha < 0.4);
  assert.ok(Math.abs(g1.offsetX) > 0);
});
