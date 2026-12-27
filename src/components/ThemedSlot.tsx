import React from 'react';
import { ThemedSymbol } from '../lib/gameThemes';

/** One rich themed reel tile: gradient face, big glyph, and symbol label. */
export const ThemedTile: React.FC<{
  symbol: ThemedSymbol;
  winning?: boolean;
  dimmed?: boolean;
}> = ({ symbol, winning, dimmed }) => (
  <div
    className={`relative aspect-square overflow-hidden rounded-xl border shadow-[inset_0_2px_6px_rgba(255,255,255,0.25),inset_0_-6px_10px_rgba(0,0,0,0.45),0_4px_10px_rgba(0,0,0,0.45)] bg-gradient-to-b ${symbol.face} ${
      winning ? 'animate-win-glow border-[#F5DC8E]' : 'border-white/25'
    } ${dimmed ? 'opacity-60 saturate-50' : ''}`}
  >
    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_18%,rgba(255,255,255,0.35),transparent_60%)]" />
    <div className="relative flex h-full flex-col items-center justify-center gap-0.5 px-1">
      <span
        className={`leading-none ${symbol.text} ${
          symbol.glyph.length <= 1 ? 'text-3xl sm:text-4xl font-display font-bold' : 'text-[26px] sm:text-4xl'
        }`}
        aria-hidden="true"
      >
        {symbol.glyph}
      </span>
      <span className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider ${symbol.text} opacity-85`}>
        {symbol.label}
      </span>
    </div>
  </div>
);

/** Full-arena effect overlay fired on wins, matched to the game theme. */
export const ArenaEffect: React.FC<{ effect: string; burstKey: number }> = ({ effect, burstKey }) => {
  if (burstKey === 0 || effect === 'none') return null;

  if (effect === 'lightning') {
    return (
      <div key={burstKey} aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
        <div className="animate-lightning absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(191,219,254,0.75),rgba(147,197,253,0.25)_45%,transparent_75%)]" />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="animate-lightning absolute inset-0 h-full w-full opacity-90">
          <path d="M62 0 L48 34 L58 36 L40 78 L52 42 L42 40 L58 0 Z" fill="#DBEAFE" stroke="#93C5FD" strokeWidth="0.7" />
        </svg>
      </div>
    );
  }

  if (effect === 'lantern') {
    return (
      <div key={burstKey} aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
        <div className="animate-lantern absolute inset-0 bg-[radial-gradient(ellipse_at_50%_10%,rgba(248,113,113,0.5),transparent_65%)]" />
        {['12%', '30%', '50%', '70%', '88%'].map((left, i) => (
          <span
            key={i}
            className="animate-lantern absolute top-2 text-xl sm:text-2xl"
            style={{ left, animationDelay: `${i * 0.18}s` }}
          >
            🏮
          </span>
        ))}
      </div>
    );
  }

  const pieces =
    effect === 'coins'
      ? ['🪙', '💰', '✨', '🪙', '⭐', '🪙', '✨', '💰']
      : effect === 'splash'
      ? ['💧', '🫧', '🐠', '✨', '💧', '🫧', '⭐', '🐚']
      : effect === 'fireworks'
      ? ['🎆', '✨', '🎇', '⭐', '🎆', '✨', '🎇', '⭐']
      : ['🍬', '✨', '🍭', '⭐', '🧁', '✨', '🍩', '⭐'];

  return (
    <div key={burstKey} aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="animate-burst absolute top-0 text-lg sm:text-xl"
          style={
            {
              left: `${8 + i * 11}%`,
              animationDelay: `${i * 0.07}s`,
              '--burst-x': `${(i % 2 === 0 ? 1 : -1) * (14 + i * 4)}px`,
            } as React.CSSProperties
          }
        >
          {p}
        </span>
      ))}
    </div>
  );
};
