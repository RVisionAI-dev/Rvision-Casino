import React from 'react';
import { AmbienceMode } from '../lib/sound';

interface Props {
  mode: AmbienceMode;
  enabled: boolean;
}

const PARTICLES = [
  { left: '8%', top: '18%', size: 4, delay: '0s', dur: '11s' },
  { left: '22%', top: '72%', size: 6, delay: '1.8s', dur: '14s' },
  { left: '38%', top: '35%', size: 3, delay: '0.6s', dur: '10s' },
  { left: '54%', top: '80%', size: 5, delay: '2.4s', dur: '13s' },
  { left: '68%', top: '24%', size: 4, delay: '1.1s', dur: '12s' },
  { left: '82%', top: '60%', size: 6, delay: '3.2s', dur: '15s' },
  { left: '91%', top: '32%', size: 3, delay: '0.3s', dur: '9s' },
  { left: '15%', top: '50%', size: 5, delay: '2.9s', dur: '13.5s' },
  { left: '46%', top: '14%', size: 4, delay: '1.5s', dur: '11.5s' },
  { left: '76%', top: '85%', size: 5, delay: '0.9s', dur: '14.5s' },
];

export const GameAmbience: React.FC<Props> = ({ mode, enabled }) => {
  if (!enabled || mode === 'off') return null;

  const washClass =
    mode === 'slots'
      ? 'from-[#3A270E]/35 via-transparent to-[#0E3B2B]/25'
      : mode === 'tables'
      ? 'from-[#0E3B2B]/40 via-transparent to-[#0C100F]/20'
      : mode === 'fishing'
      ? 'from-[#0E4B68]/40 via-transparent to-[#051B29]/30'
      : 'from-[#2A1D3D]/35 via-transparent to-[#0E2433]/25';

  const dotColor =
    mode === 'slots'
      ? 'bg-[#F5C542]/45'
      : mode === 'tables'
      ? 'bg-[#C9A25B]/35'
      : mode === 'fishing'
      ? 'bg-[#7DD3FC]/40'
      : 'bg-[#A78BFA]/40';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden motion-reduce:hidden"
    >
      <div className={`absolute inset-0 bg-gradient-to-b ${washClass} transition-opacity duration-700`} />
      <div
        className="absolute -top-32 left-1/2 -translate-x-1/2 w-[780px] h-[360px] rounded-full opacity-25 blur-3xl animate-ambience-pulse"
        style={{
          background:
            mode === 'fishing'
              ? 'radial-gradient(circle, #38BDF8 0%, transparent 70%)'
              : mode === 'arcade'
              ? 'radial-gradient(circle, #818CF8 0%, transparent 70%)'
              : mode === 'tables'
              ? 'radial-gradient(circle, #10B981 0%, transparent 70%)'
              : 'radial-gradient(circle, #C9A25B 0%, transparent 70%)',
        }}
      />

      {PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className={`absolute rounded-full ${dotColor} ${
            mode === 'fishing' ? 'animate-bubble-rise' : 'animate-mote-drift'
          }`}
          style={{
            left: p.left,
            top: p.top,
            width: `${p.size}px`,
            height: `${p.size}px`,
            animationDelay: p.delay,
            animationDuration: p.dur,
          }}
        />
      ))}
    </div>
  );
};
