import React, { useCallback, useEffect, useRef, useState } from 'react';
import { casinoAudio } from '../../../lib/sound';
import { WheelFace } from '../../../lib/wheelGames';

const CX = 200;
const CY = 200;
const R = 176;
const mod = (n: number, m: number) => ((n % m) + m) % m;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Start/end angle (SVG degrees, 0 = 3 o'clock, clockwise) of every weighted segment. */
export function segmentAngles(weights: number[]) {
  const total = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  return weights.map((w) => {
    const span = (w / total) * 360;
    const start = acc;
    acc += span;
    return { start, span, center: start + span / 2 };
  });
}

/** Rotation hook: spins the wheel so the given segment centre stops under the top pointer. */
export function useWheelRotation(spinMs: number) {
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const timer = useRef<number | null>(null);
  const rotationRef = useRef(0);

  useEffect(() => {
    rotationRef.current = rotation;
  }, [rotation]);

  useEffect(() => {
    if (!spinning) return;
    let handle = 0;
    const started = performance.now();
    const tick = () => {
      const t = (performance.now() - started) / spinMs;
      if (t >= 1) return;
      casinoAudio.spinTick();
      const gap = 70 + 260 * Math.pow(Math.max(0, t - 0.15) / 0.85, 2);
      handle = window.setTimeout(tick, gap);
    };
    handle = window.setTimeout(tick, 60);
    return () => window.clearTimeout(handle);
  }, [spinning, spinMs]);

  const spinTo = useCallback(
    (segmentCenter: number) =>
      new Promise<void>((resolve) => {
        if (timer.current) window.clearTimeout(timer.current);
        const prev = rotationRef.current;
        const desired = mod(-90 - segmentCenter, 360);
        const turns = Math.max(5, Math.ceil((prev + 360 * 5 - desired) / 360));
        const next = turns * 360 + desired;
        rotationRef.current = next;
        setRotation(next);
        setSpinning(true);
        timer.current = window.setTimeout(() => {
          setSpinning(false);
          casinoAudio.reelStop(2);
          resolve();
        }, spinMs + 80);
      }),
    [spinMs]
  );

  const reset = useCallback((deg = 0) => {
    setRotation(deg);
    rotationRef.current = deg;
    setSpinning(false);
  }, []);

  return { rotation, spinning, spinTo, reset };
}

export const SpinWheel: React.FC<{
  faces: WheelFace[];
  weights: number[];
  rotation: number;
  spinMs: number;
  spinning: boolean;
  landed: number | null;
  variant: 'fortune' | 'diamond';
  hubLabel: string;
}> = ({ faces, weights, rotation, spinMs, spinning, landed, variant, hubLabel }) => {
  const angles = segmentAngles(weights);
  const rimA = variant === 'fortune' ? '#5A3B12' : '#0E2A3F';
  const rimB = variant === 'fortune' ? '#E8C877' : '#7DD3FC';
  const hub1 = variant === 'fortune' ? '#F6E2A1' : '#E0F7FF';
  const hub2 = variant === 'fortune' ? '#9A7427' : '#1D4ED8';

  return (
    <div className="relative mx-auto w-full max-w-[420px] select-none" style={{ aspectRatio: '1 / 1' }}>
      {/* Glow */}
      <div
        aria-hidden="true"
        className="absolute inset-0 rounded-full blur-2xl transition-opacity duration-700"
        style={{ background: `radial-gradient(circle, ${rimB}55, transparent 65%)`, opacity: spinning ? 0.9 : 0.5 }}
      />
      <svg viewBox="0 0 400 400" className="relative h-full w-full drop-shadow-[0_18px_30px_rgba(0,0,0,0.55)]" role="img" aria-label="Prize wheel">
        <defs>
          <radialGradient id={`hub-${variant}`} cx="40%" cy="35%" r="70%">
            <stop offset="0%" stopColor={hub1} />
            <stop offset="100%" stopColor={hub2} />
          </radialGradient>
          <linearGradient id={`rim-${variant}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={rimA} />
            <stop offset="45%" stopColor={rimB} />
            <stop offset="100%" stopColor={rimA} />
          </linearGradient>
        </defs>

        {/* Rim */}
        <circle cx={CX} cy={CY} r={R + 14} fill={`url(#rim-${variant})`} />
        <circle cx={CX} cy={CY} r={R + 7} fill="#0B0B0B" />
        {/* Rim lights */}
        {Array.from({ length: 24 }).map((_, i) => {
          const a = rad(i * 15);
          const lit = spinning ? i % 2 === 0 : i % 3 !== 0;
          return (
            <circle
              key={i}
              cx={CX + (R + 10.5) * Math.cos(a)}
              cy={CY + (R + 10.5) * Math.sin(a)}
              r={2.6}
              fill={lit ? '#FFF3C4' : '#8A6A2A'}
              className={spinning && i % 2 === 0 ? 'animate-pulse' : ''}
              style={{ animationDelay: `${(i % 4) * 120}ms` }}
            />
          );
        })}

        {/* Segments */}
        <g style={{ transform: `rotate(${rotation}deg)`, transformOrigin: `${CX}px ${CY}px`, transition: spinning ? `transform ${spinMs}ms cubic-bezier(0.12, 0.72, 0.06, 1)` : 'none' }}>
          {faces.map((f, i) => {
            const { start, span, center } = angles[i];
            const s = start;
            const e = start + span;
            const large = span > 180 ? 1 : 0;
            const x0 = CX + R * Math.cos(rad(s));
            const y0 = CY + R * Math.sin(rad(s));
            const x1 = CX + R * Math.cos(rad(e));
            const y1 = CY + R * Math.sin(rad(e));
            const highlight = landed === i && !spinning;
            return (
              <g key={f.id}>
                <path
                  d={`M ${CX} ${CY} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${R} ${R} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`}
                  fill={f.color}
                  stroke={highlight ? '#FFFFFF' : '#0B0B0B'}
                  strokeWidth={highlight ? 3 : 1}
                  opacity={landed != null && !spinning && !highlight ? 0.82 : 1}
                />
                {highlight && (
                  <path
                    d={`M ${CX} ${CY} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${R} ${R} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`}
                    fill="rgba(255,255,255,0.18)"
                  />
                )}
                {span > 9 && (
                  <g transform={`rotate(${center + 90} ${CX} ${CY})`}>
                    <text
                      x={CX}
                      y={CY - R * 0.78}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize={f.kind === 'blank' ? 10 : span > 22 ? 20 : 15}
                      fontWeight={800}
                      fill={f.ink}
                      style={{ fontFamily: 'IBM Plex Mono, ui-monospace, monospace', letterSpacing: '0.02em' }}
                    >
                      {f.kind === 'blank' ? (variant === 'diamond' ? 'ROCK' : 'TRY AGAIN') : `${f.icon ? f.icon + ' ' : ''}${f.label}`}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
          {/* pegs between segments */}
          {angles.map((a, i) => {
            const x = CX + (R - 5) * Math.cos(rad(a.start));
            const y = CY + (R - 5) * Math.sin(rad(a.start));
            return <circle key={`p${i}`} cx={x} cy={y} r={2.2} fill="#FFF3C4" opacity={0.7} />;
          })}
        </g>

        {/* Hub */}
        <circle cx={CX} cy={CY} r={42} fill="#0B0B0B" />
        <circle cx={CX} cy={CY} r={36} fill={`url(#hub-${variant})`} />
        <text
          x={CX}
          y={CY}
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={hubLabel.length > 8 ? 9 : 11}
          fontWeight={800}
          fill={variant === 'fortune' ? '#2B1B04' : '#0B2540'}
          style={{ fontFamily: 'IBM Plex Mono, ui-monospace, monospace' }}
        >
          {hubLabel}
        </text>

        {/* Pointer */}
        <g transform={`translate(${CX} 6)`} className={spinning ? 'origin-[200px_6px]' : ''}>
          <path d="M -14 0 L 14 0 L 0 30 Z" fill="#F5DC8E" stroke="#2B1B04" strokeWidth={2} />
          <circle cx={0} cy={-4} r={7} fill="#B92B27" stroke="#F5DC8E" strokeWidth={2} />
        </g>
      </svg>
    </div>
  );
};

/** Legend strip: every face with its exact chance (shown outside the wheel too). Blanks are grouped. */
export const WheelLegend: React.FC<{ faces: WheelFace[]; chances: number[]; landed: number | null }> = ({ faces, chances, landed }) => {
  const blankChance = faces.reduce((a, f, i) => a + (f.mult > 0 ? 0 : chances[i]), 0);
  const blankCount = faces.filter((f) => f.mult <= 0).length;
  const blankLabel = faces.find((f) => f.kind === 'blank')?.label ?? 'Blank';
  return (
    <div className="flex flex-wrap justify-center gap-1.5">
      {faces.map((f, i) =>
        f.mult > 0 ? (
          <span
            key={f.id}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] tabular-nums transition-all ${
              landed === i ? 'border-white bg-white/15 text-white' : 'border-white/10 bg-black/30 text-[#E4DFD4]'
            }`}
          >
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: f.color, boxShadow: `0 0 0 1px ${f.ink}` }} />
            {f.label} {(chances[i] * 100).toFixed(1)}%
          </span>
        ) : null
      )}
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] tabular-nums ${
          landed != null && faces[landed].mult <= 0 ? 'border-white bg-white/15 text-white' : 'border-white/10 bg-black/30 text-[#9BA59E]'
        }`}
      >
        {blankLabel} ×{blankCount} · {(blankChance * 100).toFixed(1)}%
      </span>
    </div>
  );
};
