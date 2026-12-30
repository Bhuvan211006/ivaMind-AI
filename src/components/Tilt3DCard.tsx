import { useRef, useState, type ReactNode } from 'react';

interface Tilt3DCardProps {
  id?: string;
  className?: string;
  children: ReactNode;
  maxTiltDeg?: number;
}

export function Tilt3DCard({
  id,
  className = '',
  children,
  maxTiltDeg = 4.5,
}: Tilt3DCardProps) {
  const cardRef = useRef<HTMLElement | null>(null);
  const [transformStyle, setTransformStyle] = useState<string>(
    'perspective(950px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)',
  );
  const [glowPos, setGlowPos] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 50,
    active: false,
  });

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (
      typeof window !== 'undefined' &&
      (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        e.pointerType === 'touch')
    ) {
      return;
    }
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rotateY = (px - 0.5) * (maxTiltDeg * 2);
    const rotateX = (0.5 - py) * (maxTiltDeg * 2);

    setTransformStyle(
      `perspective(950px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translate3d(0, -3px, 6px)`,
    );
    setGlowPos({
      x: Math.round(px * 100),
      y: Math.round(py * 100),
      active: true,
    });
  };

  const handlePointerLeave = () => {
    setTransformStyle(
      'perspective(950px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)',
    );
    setGlowPos((prev) => ({ ...prev, active: false }));
  };

  return (
    <article
      ref={cardRef}
      id={id}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{ transform: transformStyle }}
      className={`relative overflow-hidden transition-[transform,border-color,box-shadow] duration-200 ease-out will-change-transform shadow-[0_10px_28px_rgba(2,6,23,0.45)] hover:border-cyan-500/45 hover:shadow-[0_18px_40px_rgba(8,145,178,0.14)] ${className}`}
    >
      {/* Subtle interactive specular highlight layer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
        style={{
          opacity: glowPos.active ? 1 : 0,
          background: `radial-gradient(280px circle at ${glowPos.x}% ${glowPos.y}%, rgba(34, 211, 238, 0.09), rgba(139, 92, 246, 0.05) 45%, transparent 75%)`,
        }}
      />
      {children}
    </article>
  );
}
