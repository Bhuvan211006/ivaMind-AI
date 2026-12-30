export type SpatialTone = 'cyan' | 'violet' | 'rose-gold';

export interface SpatialParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  tone: SpatialTone;
  phase: number;
  baseAlpha: number;
}

export interface RadialGlowMetrics {
  outerRadius: number;
  innerRadius: number;
  coreAlpha: number;
  midAlpha: number;
  roseRimAlpha: number;
  offsetX: number;
  offsetY: number;
}

const HALF_SPAN_X = 1.65;
const HALF_SPAN_Y = 1.25;
const HALF_SPAN_Z = 1.35;

export function wrapSpatialCoord(value: number, halfSpan: number): number {
  const span = halfSpan * 2;
  const shifted = (value + halfSpan) % span;
  return (shifted < 0 ? shifted + span : shifted) - halfSpan;
}

export function createSpatialParticles(count = 44): SpatialParticle[] {
  const tones: SpatialTone[] = ['cyan', 'violet', 'rose-gold', 'cyan'];
  return Array.from({ length: count }, (_, i) => {
    const s1 = ((i * 9301 + 49297) % 233280) / 233280;
    const s2 = ((i * 15485 + 19381) % 233280) / 233280;
    const s3 = ((i * 22307 + 7187) % 233280) / 233280;
    const s4 = ((i * 31991 + 11213) % 233280) / 233280;

    return {
      x: (s1 - 0.5) * 2 * HALF_SPAN_X,
      y: (s2 - 0.5) * 2 * HALF_SPAN_Y,
      z: (s3 - 0.5) * 2 * HALF_SPAN_Z,
      vx: (s4 - 0.5) * 0.24,
      vy: -(0.11 + s2 * 0.16),
      vz: 0.18 + s3 * 0.26,
      radius: 1.15 + s4 * 1.65,
      tone: tones[i % tones.length],
      phase: i * 0.72,
      baseAlpha: 0.32 + s1 * 0.44,
    };
  });
}

export function sampleSpatialParticle(
  particle: SpatialParticle,
  elapsed: number,
): { x: number; y: number; z: number; alpha: number } {
  const x = wrapSpatialCoord(
    particle.x + elapsed * particle.vx + Math.sin(elapsed * 0.7 + particle.phase) * 0.08,
    HALF_SPAN_X,
  );
  const y = wrapSpatialCoord(particle.y + elapsed * particle.vy, HALF_SPAN_Y);
  const z = wrapSpatialCoord(particle.z + elapsed * particle.vz, HALF_SPAN_Z);

  // Smooth fade near front/back depth boundaries so wrapped particles never pop visibly
  const depthEdgeFade = Math.max(0.1, 1 - Math.pow(Math.abs(z) / HALF_SPAN_Z, 2.2));
  const twinkle = 0.72 + 0.28 * Math.sin(elapsed * 2.1 + particle.phase);
  const alpha = Math.min(0.95, particle.baseAlpha * depthEdgeFade * twinkle);

  return { x, y, z, alpha };
}

export function computeRadialGlowMetrics(
  elapsed: number,
  scale: number,
): RadialGlowMetrics {
  const breath = Math.sin(elapsed * 1.15);
  const secondaryBreath = Math.cos(elapsed * 0.85);

  return {
    outerRadius: scale * (1.52 + breath * 0.14),
    innerRadius: scale * (0.12 + Math.max(0, breath) * 0.06),
    coreAlpha: 0.21 + breath * 0.055,
    midAlpha: 0.17 + secondaryBreath * 0.045,
    roseRimAlpha: 0.11 + Math.sin(elapsed * 0.95 + 1.1) * 0.035,
    offsetX: Math.sin(elapsed * 0.65) * scale * 0.075,
    offsetY: Math.cos(elapsed * 0.52) * scale * 0.055,
  };
}
