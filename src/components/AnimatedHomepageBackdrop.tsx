import { useEffect, useRef } from 'react';

interface AmbientParticle {
  xFrac: number;
  yFrac: number;
  radius: number;
  vx: number;
  vy: number;
  depth: number;
  tone: 'rose-gold' | 'burgundy' | 'champagne';
  phase: number;
  baseAlpha: number;
}

interface FloatingPolyhedron {
  xFrac: number;
  baseYFrac: number;
  scale: number;
  depth: number;
  rotSpeedX: number;
  rotSpeedY: number;
  phase: number;
  shape: 'octahedron' | 'prism' | 'ring';
  tone: 'rose-gold' | 'burgundy';
}

const PARTICLES: AmbientParticle[] = Array.from({ length: 38 }, (_, i) => {
  const seed = (i * 9301 + 49297) % 233280;
  const r1 = seed / 233280;
  const r2 = ((seed * 7 + 13) % 233280) / 233280;
  const r3 = ((seed * 13 + 37) % 233280) / 233280;
  const tones: Array<AmbientParticle['tone']> = ['rose-gold', 'burgundy', 'champagne'];
  return {
    xFrac: r1,
    yFrac: r2,
    radius: 1.2 + r3 * 2.4,
    vx: (r1 - 0.5) * 0.022,
    vy: -(0.016 + r2 * 0.028),
    depth: 0.35 + r3 * 0.85,
    tone: tones[i % tones.length],
    phase: i * 0.65,
    baseAlpha: 0.22 + r3 * 0.38,
  };
});

const POLYHEDRA: FloatingPolyhedron[] = [
  {
    xFrac: 0.09,
    baseYFrac: 0.22,
    scale: 52,
    depth: 0.45,
    rotSpeedX: 0.14,
    rotSpeedY: 0.19,
    phase: 0.2,
    shape: 'octahedron',
    tone: 'rose-gold',
  },
  {
    xFrac: 0.91,
    baseYFrac: 0.32,
    scale: 68,
    depth: 0.6,
    rotSpeedX: -0.11,
    rotSpeedY: 0.16,
    phase: 1.4,
    shape: 'ring',
    tone: 'burgundy',
  },
  {
    xFrac: 0.12,
    baseYFrac: 0.64,
    scale: 58,
    depth: 0.5,
    rotSpeedX: 0.12,
    rotSpeedY: -0.15,
    phase: 2.6,
    shape: 'prism',
    tone: 'burgundy',
  },
  {
    xFrac: 0.88,
    baseYFrac: 0.74,
    scale: 64,
    depth: 0.7,
    rotSpeedX: -0.13,
    rotSpeedY: 0.18,
    phase: 3.8,
    shape: 'octahedron',
    tone: 'rose-gold',
  },
  {
    xFrac: 0.52,
    baseYFrac: 0.48,
    scale: 78,
    depth: 0.28,
    rotSpeedX: 0.08,
    rotSpeedY: 0.12,
    phase: 5.0,
    shape: 'ring',
    tone: 'rose-gold',
  },
];

const OCTAHEDRON_VERTS: Array<[number, number, number]> = [
  [0, -1, 0],
  [1, 0, 0],
  [0, 0, 1],
  [-1, 0, 0],
  [0, 0, -1],
  [0, 1, 0],
];

const OCTAHEDRON_EDGES: Array<[number, number]> = [
  [0, 1], [0, 2], [0, 3], [0, 4],
  [5, 1], [5, 2], [5, 3], [5, 4],
  [1, 2], [2, 3], [3, 4], [4, 1],
];

const PRISM_VERTS: Array<[number, number, number]> = [
  [-0.85, -0.75, -0.55],
  [0.85, -0.75, -0.55],
  [0, -0.75, 0.9],
  [-0.85, 0.75, -0.55],
  [0.85, 0.75, -0.55],
  [0, 0.75, 0.9],
];

const PRISM_EDGES: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 0],
  [3, 4], [4, 5], [5, 3],
  [0, 3], [1, 4], [2, 5],
];

function wrapUnit(value: number): number {
  const m = value % 1;
  return m < 0 ? m + 1 : m;
}

export function AnimatedHomepageBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const orbTopRef = useRef<HTMLDivElement | null>(null);
  const orbMidRef = useRef<HTMLDivElement | null>(null);
  const orbBottomRef = useRef<HTMLDivElement | null>(null);
  const scrollYRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    const startTime = performance.now();
    let lastFrameTime = 0;

    const syncScroll = () => {
      scrollYRef.current = window.scrollY || 0;
      if (prefersReducedMotion) return;
      const offset = scrollYRef.current;
      if (orbTopRef.current) {
        orbTopRef.current.style.transform = `translate3d(0, ${(-offset * 0.08).toFixed(1)}px, 0)`;
      }
      if (orbMidRef.current) {
        orbMidRef.current.style.transform = `translate3d(0, ${(-offset * 0.05).toFixed(1)}px, 0)`;
      }
      if (orbBottomRef.current) {
        orbBottomRef.current.style.transform = `translate3d(0, ${(-offset * 0.04).toFixed(1)}px, 0)`;
      }
    };

    const resize = () => {
      const w = Math.max(320, window.innerWidth);
      const h = Math.max(320, window.innerHeight);
      canvas.width = w;
      canvas.height = h;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };

    resize();
    syncScroll();
    window.addEventListener('resize', resize);
    window.addEventListener('scroll', syncScroll, { passive: true });

    const projectVert = (
      v: [number, number, number],
      cx: number,
      cy: number,
      scale: number,
      rx: number,
      ry: number,
    ) => {
      const cosX = Math.cos(rx);
      const sinX = Math.sin(rx);
      const cosY = Math.cos(ry);
      const sinY = Math.sin(ry);

      const x1 = v[0] * cosY - v[2] * sinY;
      const z1 = v[0] * sinY + v[2] * cosY;
      const y2 = v[1] * cosX - z1 * sinX;
      const z2 = v[1] * sinX + z1 * cosX;
      const persp = 3.2 / (3.2 + z2);

      return {
        x: cx + x1 * scale * persp,
        y: cy + y2 * scale * persp,
        z: z2,
      };
    };

    const draw = (now: number) => {
      if (!prefersReducedMotion && lastFrameTime !== 0 && now - lastFrameTime < 32) {
        animId = window.requestAnimationFrame(draw);
        return;
      }
      lastFrameTime = now;

      const w = window.innerWidth;
      const h = window.innerHeight;
      const elapsed = prefersReducedMotion ? 0 : (now - startTime) * 0.001;
      const scrollY = scrollYRef.current;

      ctx.clearRect(0, 0, w, h);

      // 1. Slow-moving abstract 3D geometric wireframe shapes with subtle scroll parallax
      for (const poly of POLYHEDRA) {
        const cx = poly.xFrac * w + (prefersReducedMotion ? 0 : Math.sin(elapsed * 0.25 + poly.phase) * 14);
        const parallaxShift = prefersReducedMotion ? 0 : (scrollY * poly.depth * 0.12) % (h + 180);
        const cy = wrapUnit(poly.baseYFrac - parallaxShift / (h + 180)) * (h + 120) - 60;
        const rx = poly.phase + elapsed * poly.rotSpeedX;
        const ry = poly.phase * 0.7 + elapsed * poly.rotSpeedY;
        const scale = w < 640 ? poly.scale * 0.72 : poly.scale;

        const baseStroke =
          poly.tone === 'rose-gold'
            ? 'rgba(226, 164, 150, 0.16)'
            : 'rgba(175, 42, 86, 0.22)';
        const highlightStroke =
          poly.tone === 'rose-gold'
            ? 'rgba(244, 200, 188, 0.28)'
            : 'rgba(210, 68, 114, 0.32)';

        if (poly.shape === 'ring') {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(rx * 0.65);
          ctx.strokeStyle = baseStroke;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.ellipse(0, 0, scale, scale * (0.38 + Math.sin(ry) * 0.18), 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.rotate(Math.PI / 3);
          ctx.strokeStyle = highlightStroke;
          ctx.lineWidth = 0.9;
          ctx.setLineDash([4, 7]);
          ctx.beginPath();
          ctx.ellipse(0, 0, scale * 0.78, scale * 0.32, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else {
          const verts = poly.shape === 'octahedron' ? OCTAHEDRON_VERTS : PRISM_VERTS;
          const edges = poly.shape === 'octahedron' ? OCTAHEDRON_EDGES : PRISM_EDGES;
          const pts = verts.map((v) => projectVert(v, cx, cy, scale, rx, ry));

          ctx.strokeStyle = baseStroke;
          ctx.lineWidth = 1;
          for (const [a, b] of edges) {
            ctx.beginPath();
            ctx.moveTo(pts[a].x, pts[a].y);
            ctx.lineTo(pts[b].x, pts[b].y);
            ctx.stroke();
          }

          ctx.fillStyle = highlightStroke;
          for (const pt of pts) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 2. Floating luminous Rose Gold, Burgundy, and Champagne light particles with depth-scaled parallax speed
      for (const p of PARTICLES) {
        const speedMult = 0.75 + p.depth * 0.65;
        const px =
          wrapUnit(p.xFrac + elapsed * p.vx * speedMult + Math.sin(elapsed * 0.7 + p.phase) * 0.012) * w;
        const scrollShiftFrac = prefersReducedMotion ? 0 : (scrollY * p.depth * 0.00024);
        const py = wrapUnit(p.yFrac + elapsed * p.vy * speedMult - scrollShiftFrac) * h;
        const pulse = prefersReducedMotion ? 1 : 0.75 + 0.25 * Math.sin(elapsed * 1.4 + p.phase);
        const alpha = p.baseAlpha * pulse;

        let glowColor = `rgba(226, 164, 150, ${alpha * 0.14})`;
        let midColor = `rgba(226, 164, 150, ${alpha * 0.28})`;
        let coreColor = `rgba(246, 206, 194, ${alpha})`;
        if (p.tone === 'burgundy') {
          glowColor = `rgba(176, 36, 82, ${alpha * 0.16})`;
          midColor = `rgba(190, 48, 96, ${alpha * 0.3})`;
          coreColor = `rgba(226, 98, 138, ${alpha * 0.92})`;
        } else if (p.tone === 'champagne') {
          glowColor = `rgba(244, 214, 198, ${alpha * 0.12})`;
          midColor = `rgba(244, 214, 198, ${alpha * 0.24})`;
          coreColor = `rgba(252, 232, 222, ${alpha * 0.92})`;
        }

        const rGlow = p.radius * 4.2;
        ctx.fillStyle = glowColor;
        ctx.beginPath();
        ctx.arc(px, py, rGlow, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = midColor;
        ctx.beginPath();
        ctx.arc(px, py, p.radius * 2.0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = coreColor;
        ctx.beginPath();
        ctx.arc(px, py, p.radius * 0.78, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReducedMotion) {
        animId = window.requestAnimationFrame(draw);
      }
    };

    animId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', syncScroll);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Slow animated multi-layer Burgundy, Rose Gold & deep dark gradient glows with parallax */}
      <div
        ref={orbTopRef}
        className="absolute -top-40 right-[-14%] h-[760px] w-[760px] transition-transform duration-150 ease-out will-change-transform"
      >
        <div className="h-full w-full rounded-full bg-[radial-gradient(circle,rgba(136,24,64,0.28)_0%,rgba(110,18,54,0.16)_34%,rgba(68,12,38,0.06)_56%,transparent_74%)] animate-ambient-drift" />
      </div>

      <div
        ref={orbMidRef}
        className="absolute top-[24%] left-[-16%] h-[680px] w-[680px] transition-transform duration-150 ease-out will-change-transform"
      >
        <div className="h-full w-full rounded-full bg-[radial-gradient(circle,rgba(224,163,147,0.16)_0%,rgba(182,110,114,0.09)_35%,rgba(96,24,52,0.04)_58%,transparent_74%)] animate-ambient-drift-reverse" />
      </div>

      <div
        ref={orbBottomRef}
        className="absolute bottom-[-18%] right-[8%] h-[660px] w-[660px] transition-transform duration-150 ease-out will-change-transform"
      >
        <div className="h-full w-full rounded-full bg-[radial-gradient(circle,rgba(148,32,74,0.20)_0%,rgba(124,58,237,0.09)_36%,rgba(52,14,42,0.04)_58%,transparent_74%)] animate-ambient-drift" />
      </div>

      {/* Subtle architectural dark vignette mesh */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(224,163,147,0.045),transparent_55%),radial-gradient(ellipse_at_bottom,rgba(136,24,64,0.08),transparent_60%)]" />

      {/* 3D wireframe shapes & luminous particle canvas */}
      <canvas
        ref={canvasRef}
        data-testid="animated-homepage-backdrop-canvas"
        className="absolute inset-0 h-full w-full block"
      />
    </div>
  );
}
