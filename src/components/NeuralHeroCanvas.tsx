import { Cpu, Database, Network } from 'lucide-react';
import { useEffect, useRef } from 'react';
import {
  computeRadialGlowMetrics,
  createSpatialParticles,
  sampleSpatialParticle,
  type SpatialTone,
} from './neuralHeroMath';

interface BrainVertex {
  x: number;
  y: number;
  z: number;
  hemisphere: 'left' | 'right' | 'core';
  accent: 'cyan' | 'violet';
  size: number;
}

interface BrainEdge {
  a: number;
  b: number;
  crossHemisphere: boolean;
}

interface OrbitalAgent {
  label: string;
  angleOffset: number;
  orbitRadiusFactor: number;
  tiltY: number;
  accent: 'cyan' | 'violet';
}

const ORBITAL_AGENTS: OrbitalAgent[] = [
  { label: 'Examiner', angleOffset: 0, orbitRadiusFactor: 1.0, tiltY: -0.22, accent: 'cyan' },
  { label: 'Reasoning', angleOffset: Math.PI / 3, orbitRadiusFactor: 1.04, tiltY: 0.18, accent: 'violet' },
  { label: 'Misconception', angleOffset: (2 * Math.PI) / 3, orbitRadiusFactor: 1.0, tiltY: -0.15, accent: 'cyan' },
  { label: 'Adaptive', angleOffset: Math.PI, orbitRadiusFactor: 1.04, tiltY: 0.22, accent: 'violet' },
  { label: 'Evaluation', angleOffset: (4 * Math.PI) / 3, orbitRadiusFactor: 1.0, tiltY: -0.18, accent: 'cyan' },
  { label: 'Recommend', angleOffset: (5 * Math.PI) / 3, orbitRadiusFactor: 1.04, tiltY: 0.16, accent: 'violet' },
];

// Deterministic procedural 3D sculpted dual-hemisphere AI brain mesh
function buildBrainTopology(): { vertices: BrainVertex[]; edges: BrainEdge[] } {
  const vertices: BrainVertex[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const pointsPerHemisphere = 52;

  for (let side = 0; side < 2; side++) {
    const hemisphere: 'left' | 'right' = side === 0 ? 'left' : 'right';
    const xSign = side === 0 ? -1 : 1;

    for (let i = 0; i < pointsPerHemisphere; i++) {
      const t = (i + 0.5) / pointsPerHemisphere;
      // Bias slightly upward and elongated front-to-back like human cerebral lobes
      const phi = Math.acos(1 - 2 * t);
      const theta = goldenAngle * i + side * 1.1;

      let sx = Math.abs(Math.sin(phi) * Math.cos(theta));
      let sy = Math.cos(phi);
      let sz = Math.sin(phi) * Math.sin(theta);

      // Sculpted cortical curvature: wider parietal mid-section, tapered frontal lobe (+Z), rounded occipital (-Z)
      const lobeScaleX = 0.44 + 0.08 * Math.sin(phi);
      const lobeScaleY = sy > 0 ? 0.68 : 0.46; // rounder top crown, tucked base
      const lobeScaleZ = sz > 0 ? 0.92 : 0.84;

      // Subtle cortical gyri undulation
      const ridge =
        1 +
        0.055 * Math.sin(theta * 4 + phi * 3) +
        0.035 * Math.cos(phi * 5 - theta * 2);

      // Slight medial fissure gap between hemispheres
      const x = xSign * (0.09 + sx * lobeScaleX * ridge);
      const y = -sy * lobeScaleY * ridge - (sz < -0.2 ? 0.05 : 0);
      const z = sz * lobeScaleZ * ridge;

      vertices.push({
        x,
        y,
        z,
        hemisphere,
        accent: (i + side) % 2 === 0 ? 'cyan' : 'violet',
        size: i % 5 === 0 ? 3.1 : 2.1,
      });
    }
  }

  // Central neural corpus callosum / LangGraph state core nodes
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    vertices.push({
      x: Math.cos(a) * 0.12,
      y: Math.sin(a) * 0.12 - 0.04,
      z: Math.sin(a * 2) * 0.24,
      hemisphere: 'core',
      accent: k % 2 === 0 ? 'cyan' : 'violet',
      size: 2.8,
    });
  }

  // Connect nearest spatial neighbors within lobes and select synaptic bridges across corpus callosum
  const edges: BrainEdge[] = [];
  for (let i = 0; i < vertices.length; i++) {
    const v1 = vertices[i];
    const neighbors: Array<{ idx: number; dist: number; cross: boolean }> = [];
    for (let j = i + 1; j < vertices.length; j++) {
      const v2 = vertices[j];
      const dx = v1.x - v2.x;
      const dy = v1.y - v2.y;
      const dz = v1.z - v2.z;
      const dist = Math.hypot(dx, dy, dz);
      const cross = v1.hemisphere !== v2.hemisphere;
      if ((!cross && dist < 0.42) || (cross && dist < 0.36)) {
        neighbors.push({ idx: j, dist, cross });
      }
    }
    neighbors.sort((a, b) => a.dist - b.dist);
    for (let n = 0; n < Math.min(3, neighbors.length); n++) {
      edges.push({
        a: i,
        b: neighbors[n].idx,
        crossHemisphere: neighbors[n].cross,
      });
    }
  }

  return { vertices, edges };
}

const BRAIN_TOPOLOGY = buildBrainTopology();
const SPATIAL_PARTICLES = createSpatialParticles(44);

export function NeuralHeroCanvas() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerTiltRef = useRef({ targetX: 0, targetY: 0, curX: 0, curY: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    let isVisible = true;
    let lastFrame = 0;
    const startTime = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const cssW = Math.max(280, Math.round(rect.width));
      const cssH = Math.max(280, Math.round(rect.height));
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => resize())
        : null;
    if (ro && canvas.parentElement) {
      ro.observe(canvas.parentElement);
    }

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            ([entry]) => {
              const nextVisible = Boolean(entry?.isIntersecting);
              if (nextVisible && !isVisible && !prefersReducedMotion) {
                isVisible = true;
                lastFrame = 0;
                animId = window.requestAnimationFrame(draw);
              } else {
                isVisible = nextVisible;
              }
            },
            { threshold: 0.05 },
          )
        : null;
    if (io) {
      io.observe(canvas);
    }

    const draw = (now: number) => {
      if (!isVisible && !prefersReducedMotion) return;
      if (!prefersReducedMotion && lastFrame !== 0 && now - lastFrame < 32) {
        animId = window.requestAnimationFrame(draw);
        return;
      }
      lastFrame = now;

      const rect = canvas.getBoundingClientRect();
      const width = Math.max(280, rect.width || 520);
      const height = Math.max(280, rect.height || 360);
      const compact = width < 400;
      const elapsed = prefersReducedMotion ? 0 : (now - startTime) * 0.001;

      // Smoothly damp pointer tilt
      const tilt = pointerTiltRef.current;
      tilt.curX += (tilt.targetX - tilt.curX) * 0.08;
      tilt.curY += (tilt.targetY - tilt.curY) * 0.08;

      ctx.clearRect(0, 0, width, height);

      // Subtle architectural coordinate perspective grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
      ctx.lineWidth = 1;
      const step = 40;
      for (let gx = step; gx < width; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = step; gy < height; gy += step) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }

      const cx = width * 0.5;
      const cy = height * 0.51;
      const scale = Math.min(width, height) * (compact ? 0.295 : 0.355);
      const focal = scale * 3.1;

      // Volumetric breathing 3D radial aura behind the neural brain (shifts with pointer parallax)
      const glowMetrics = computeRadialGlowMetrics(elapsed, scale);
      const glowCx = cx + glowMetrics.offsetX - tilt.curX * 16;
      const glowCy = cy + glowMetrics.offsetY - tilt.curY * 12;

      const glow = ctx.createRadialGradient(
        glowCx,
        glowCy,
        glowMetrics.innerRadius,
        cx,
        cy,
        glowMetrics.outerRadius,
      );
      glow.addColorStop(0, `rgba(34, 211, 238, ${glowMetrics.coreAlpha.toFixed(3)})`);
      glow.addColorStop(0.42, `rgba(139, 92, 246, ${glowMetrics.midAlpha.toFixed(3)})`);
      glow.addColorStop(0.74, `rgba(190, 58, 96, ${glowMetrics.roseRimAlpha.toFixed(3)})`);
      glow.addColorStop(1, 'rgba(7, 11, 22, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, glowMetrics.outerRadius, 0, Math.PI * 2);
      ctx.fill();

      // Slow smooth 3D rotation + interactive pointer parallax
      const yaw = (prefersReducedMotion ? 0.52 : 0.45 + elapsed * 0.24) + tilt.curX * 0.45;
      const pitch = (prefersReducedMotion ? 0.16 : 0.14 + Math.sin(elapsed * 0.45) * 0.08) + tilt.curY * 0.32;

      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosX = Math.cos(pitch);
      const sinX = Math.sin(pitch);

      const project3D = (px: number, py: number, pz: number) => {
        // Rotate around Y then X
        const x1 = px * cosY - pz * sinY;
        const z1 = px * sinY + pz * cosY;
        const y2 = py * cosX - z1 * sinX;
        const z2 = py * sinX + z1 * cosX;

        const worldZ = z2 * scale;
        const persp = focal / (focal + worldZ);
        return {
          sx: cx + x1 * scale * persp,
          sy: cy + y2 * scale * persp,
          z: z2,
          persp,
        };
      };

      const projectedVertices = BRAIN_TOPOLOGY.vertices.map((v, i) => {
        const pulseWave = prefersReducedMotion ? 0 : Math.sin(elapsed * 1.8 + i * 0.3) * 0.014;
        return {
          ...v,
          ...project3D(v.x * (1 + pulseWave), v.y * (1 + pulseWave), v.z * (1 + pulseWave)),
        };
      });

      // Draw cortical synaptic edges sorted from back to front depth
      const sortedEdges = BRAIN_TOPOLOGY.edges
        .map((edge, idx) => {
          const pA = projectedVertices[edge.a];
          const pB = projectedVertices[edge.b];
          return {
            edge,
            idx,
            pA,
            pB,
            avgZ: (pA.z + pB.z) * 0.5,
          };
        })
        .sort((m, n) => n.avgZ - m.avgZ);

      for (const item of sortedEdges) {
        const depthAlpha = Math.max(0.08, Math.min(0.55, 0.32 - item.avgZ * 0.25));
        ctx.strokeStyle = item.edge.crossHemisphere
          ? `rgba(167, 139, 250, ${depthAlpha * 1.15})`
          : item.idx % 2 === 0
            ? `rgba(34, 211, 238, ${depthAlpha})`
            : `rgba(139, 92, 246, ${depthAlpha})`;
        ctx.lineWidth = Math.max(0.75, 1.15 * ((item.pA.persp + item.pB.persp) * 0.5));
        ctx.beginPath();
        ctx.moveTo(item.pA.sx, item.pA.sy);
        ctx.lineTo(item.pB.sx, item.pB.sy);
        ctx.stroke();

        // Travelling signal pulse along select synapses
        if (!prefersReducedMotion && item.idx % 7 === 0) {
          const t = (elapsed * 0.55 + item.idx * 0.13) % 1;
          const px = item.pA.sx + (item.pB.sx - item.pA.sx) * t;
          const py = item.pA.sy + (item.pB.sy - item.pA.sy) * t;
          ctx.fillStyle = item.idx % 2 === 0 ? 'rgba(103, 232, 249, 0.95)' : 'rgba(196, 181, 253, 0.95)';
          ctx.beginPath();
          ctx.arc(px, py, 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw inclined 3D orbital rings around the AI Brain
      const orbitBaseRadius = compact ? 1.13 : 1.22;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.22 + tilt.curX * 0.08);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.ellipse(0, 0, scale * (orbitBaseRadius + 0.02), scale * 0.44, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Depth-sorted rendering combining Brain Nodes, 3D Spatial Drifting Particles, & 6 Orbiting Agent Satellites
      type RenderablePoint =
        | {
            kind: 'vertex';
            sx: number;
            sy: number;
            z: number;
            persp: number;
            accent: 'cyan' | 'violet';
            size: number;
            isCore: boolean;
          }
        | {
            kind: 'particle';
            sx: number;
            sy: number;
            z: number;
            persp: number;
            radius: number;
            tone: SpatialTone;
            alpha: number;
          }
        | {
            kind: 'agent';
            sx: number;
            sy: number;
            z: number;
            persp: number;
            accent: 'cyan' | 'violet';
            label: string;
          };

      const renderList: RenderablePoint[] = projectedVertices.map((v) => ({
        kind: 'vertex',
        sx: v.sx,
        sy: v.sy,
        z: v.z,
        persp: v.persp,
        accent: v.accent,
        size: v.size,
        isCore: v.hemisphere === 'core',
      }));

      for (const sp of SPATIAL_PARTICLES) {
        const sampled = sampleSpatialParticle(sp, elapsed);
        const worldZ = sampled.z * scale;
        const persp = focal / Math.max(focal * 0.42, focal + worldZ);
        const sx = cx + (sampled.x + tilt.curX * 0.16 * (1 - sampled.z * 0.4)) * scale * persp;
        const sy = cy + (sampled.y + tilt.curY * 0.12 * (1 - sampled.z * 0.4)) * scale * persp;
        if (sx < -24 || sx > width + 24 || sy < -24 || sy > height + 24) continue;
        renderList.push({
          kind: 'particle',
          sx,
          sy,
          z: sampled.z,
          persp,
          radius: sp.radius,
          tone: sp.tone,
          alpha: sampled.alpha,
        });
      }

      for (let i = 0; i < ORBITAL_AGENTS.length; i++) {
        const ag = ORBITAL_AGENTS[i];
        const a = ag.angleOffset + (prefersReducedMotion ? 0.35 : elapsed * 0.26);
        const r = orbitBaseRadius * ag.orbitRadiusFactor;
        const ox = Math.cos(a) * r;
        const oz = Math.sin(a) * r;
        const oy = Math.sin(a * 1.5 + i) * ag.tiltY;
        const p = project3D(ox, oy, oz);
        renderList.push({
          kind: 'agent',
          sx: p.sx,
          sy: p.sy,
          z: p.z,
          persp: p.persp,
          accent: ag.accent,
          label: ag.label,
        });
      }

      renderList.sort((a, b) => b.z - a.z);

      const pendingAgentLabels: Array<{
        label: string;
        x: number;
        y: number;
        alpha: number;
      }> = [];

      for (const node of renderList) {
        if (node.kind === 'particle') {
          const r = Math.max(0.7, node.radius * node.persp);
          const haloColor =
            node.tone === 'cyan'
              ? `rgba(34, 211, 238, ${(node.alpha * 0.22).toFixed(3)})`
              : node.tone === 'rose-gold'
                ? `rgba(224, 163, 147, ${(node.alpha * 0.22).toFixed(3)})`
                : `rgba(139, 92, 246, ${(node.alpha * 0.22).toFixed(3)})`;
          const coreColor =
            node.tone === 'cyan'
              ? `rgba(165, 243, 252, ${node.alpha.toFixed(3)})`
              : node.tone === 'rose-gold'
                ? `rgba(248, 214, 204, ${node.alpha.toFixed(3)})`
                : `rgba(216, 180, 254, ${node.alpha.toFixed(3)})`;

          ctx.fillStyle = haloColor;
          ctx.beginPath();
          ctx.arc(node.sx, node.sy, r * 2.8, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = coreColor;
          ctx.beginPath();
          ctx.arc(node.sx, node.sy, r, 0, Math.PI * 2);
          ctx.fill();
        } else if (node.kind === 'vertex') {
          const depthOpacity = Math.max(0.28, Math.min(0.98, 0.72 - node.z * 0.35));
          const r = node.size * node.persp;
          if (node.isCore) {
            ctx.fillStyle = `rgba(34, 211, 238, ${depthOpacity * 0.28})`;
            ctx.beginPath();
            ctx.arc(node.sx, node.sy, r * 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle =
            node.accent === 'cyan'
              ? `rgba(103, 232, 249, ${depthOpacity})`
              : `rgba(196, 181, 253, ${depthOpacity})`;
          ctx.beginPath();
          ctx.arc(node.sx, node.sy, r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Orbiting 3D LangGraph Agent satellite
          const alpha = Math.max(0.45, Math.min(1, 0.85 - node.z * 0.22));
          const rad = (compact ? 6.5 : 8) * node.persp;
          const clampedX = Math.max(rad * 2 + 4, Math.min(width - rad * 2 - 4, node.sx));
          const clampedY = Math.max(rad * 2 + 4, Math.min(height - rad * 2 - 18, node.sy));

          // Subtle filament connecting orbital agent to brain center
          ctx.strokeStyle =
            node.accent === 'cyan'
              ? `rgba(34, 211, 238, ${alpha * 0.24})`
              : `rgba(139, 92, 246, ${alpha * 0.24})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(clampedX, clampedY);
          ctx.stroke();

          ctx.fillStyle =
            node.accent === 'cyan'
              ? `rgba(34, 211, 238, ${alpha * 0.18})`
              : `rgba(139, 92, 246, ${alpha * 0.2})`;
          ctx.beginPath();
          ctx.arc(clampedX, clampedY, rad * 1.9, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#090F1E';
          ctx.strokeStyle =
            node.accent === 'cyan'
              ? `rgba(34, 211, 238, ${alpha})`
              : `rgba(167, 139, 250, ${alpha})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(clampedX, clampedY, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.font = compact
            ? '600 9px "Plus Jakarta Sans", system-ui, sans-serif'
            : '600 10.5px "Plus Jakarta Sans", system-ui, sans-serif';
          const halfLabelW = ctx.measureText(node.label).width * 0.5;
          const labelX = Math.max(halfLabelW + 8, Math.min(width - halfLabelW - 8, clampedX));
          const labelY = Math.min(height - 15, clampedY + rad + 4);
          pendingAgentLabels.push({
            label: node.label,
            x: labelX,
            y: labelY,
            alpha,
          });
        }
      }

      // Draw orbital labels in a clean foreground pass with dark halo stroke for readability
      ctx.font = compact
        ? '600 9px "Plus Jakarta Sans", system-ui, sans-serif'
        : '600 10.5px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3;
      for (const lbl of pendingAgentLabels) {
        ctx.strokeStyle = `rgba(7, 11, 22, ${Math.min(0.92, lbl.alpha * 0.92)})`;
        ctx.strokeText(lbl.label, lbl.x, lbl.y);
        ctx.fillStyle = `rgba(248, 250, 252, ${lbl.alpha})`;
        ctx.fillText(lbl.label, lbl.x, lbl.y);
      }

      if (!prefersReducedMotion && isVisible) {
        animId = window.requestAnimationFrame(draw);
      }
    };

    animId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      ro?.disconnect();
      io?.disconnect();
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    pointerTiltRef.current.targetX = Math.max(-1, Math.min(1, nx));
    pointerTiltRef.current.targetY = Math.max(-1, Math.min(1, ny));
  };

  const handlePointerLeave = () => {
    pointerTiltRef.current.targetX = 0;
    pointerTiltRef.current.targetY = 0;
  };

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative h-full min-h-[390px] sm:min-h-[430px] rounded-2xl border border-[#E0A393]/18 bg-gradient-to-br from-[#120B1B]/94 via-[#090F20]/95 to-[#10132C]/95 overflow-hidden flex flex-col justify-between p-5 shadow-[0_24px_60px_rgba(2,6,23,0.75)] [perspective:1200px]"
    >
      {/* Layered 3D ambient radial rim glows */}
      <div
        aria-hidden="true"
        data-testid="hero-radial-glow-top"
        className="pointer-events-none absolute -top-24 -right-20 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(156,28,72,0.28)_0%,rgba(139,92,246,0.14)_44%,transparent_72%)] animate-hero-glow will-change-transform"
      />
      <div
        aria-hidden="true"
        data-testid="hero-radial-glow-bottom"
        className="pointer-events-none absolute -bottom-24 -left-20 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(224,163,147,0.2)_0%,rgba(34,211,238,0.11)_44%,transparent_72%)] animate-hero-glow-reverse will-change-transform"
      />

      <div className="relative z-10 flex items-center justify-between gap-4 border-b border-slate-800/70 pb-3">
        <span className="text-xs font-medium text-cyan-300">
          3D Multi-Agent Neural Brain
        </span>
        <span className="text-xs font-mono text-slate-400">
          LangGraph State · Interactive 3D
        </span>
      </div>

      {/* Central 3D Canvas Stage with corner-framed floating 3D technology elements */}
      <div className="relative flex-1 min-h-[300px] sm:min-h-[330px] w-full">
        <canvas
          ref={canvasRef}
          aria-label="Interactive 3D neural brain topology illustrating how the six VivaMind AI agents orbit and exchange structured cognitive state through LangGraph."
          className="h-full w-full block cursor-grab active:cursor-grabbing"
        />

        {/* Floating 3D technology depth tiles cleanly framed at upper/lower outer corners (hidden on extra-compact width < 360px) */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden sm:flex items-center gap-2 absolute top-3 left-2 rounded-lg border border-cyan-500/25 bg-[#0C1429]/85 backdrop-blur-md px-3 py-1.5 text-[11px] text-slate-200 shadow-[0_12px_28px_rgba(2,6,23,0.65)] animate-float-gentle"
        >
          <Network className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
          <span className="font-mono">LangGraph 3D Core</span>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none hidden sm:flex items-center gap-2 absolute top-3 right-2 rounded-lg border border-violet-500/25 bg-[#0C1429]/85 backdrop-blur-md px-3 py-1.5 text-[11px] text-slate-200 shadow-[0_12px_28px_rgba(2,6,23,0.65)] animate-float-gentle-reverse"
        >
          <Cpu className="h-3.5 w-3.5 text-violet-400 shrink-0" />
          <span className="font-mono">Gemini Interactions</span>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none hidden sm:flex items-center gap-2 absolute bottom-3 right-2 rounded-lg border border-slate-700/70 bg-[#0C1429]/85 backdrop-blur-md px-3 py-1.5 text-[11px] text-slate-200 shadow-[0_12px_28px_rgba(2,6,23,0.65)] animate-float-gentle"
        >
          <Database className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
          <span className="font-mono">pgvector · Cloud SQL</span>
        </div>
      </div>

      <div className="relative z-10 border-t border-slate-800/70 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>Structured JSON State Transitions</span>
        <span className="font-mono text-slate-300">Gemini Interactions API · pgvector</span>
      </div>
    </div>
  );
}
