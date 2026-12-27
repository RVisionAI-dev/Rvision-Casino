import React from 'react';
import { isRedSuit, PlayingCard } from '../lib/cards';

interface Props {
  card: PlayingCard;
  size?: 'sm' | 'md' | 'lg';
}

/** Small court face artwork per rank, drawn as inline SVG (original art). */
function CourtFace({ rank }: { rank: string }) {
  if (rank === 'K') {
    return (
      <svg viewBox="0 0 80 96" className="h-full w-full" aria-hidden="true">
        <path d="M10 96 L18 64 Q40 56 62 64 L70 96 Z" fill="#1E4B8A" stroke="#0E2038" strokeWidth="2" />
        <path d="M24 96 L32 62 L40 72 L48 62 L56 96 Z" fill="#B92B27" stroke="#0E2038" strokeWidth="1.6" />
        <ellipse cx="40" cy="46" rx="17" ry="20" fill="#F5E1C8" stroke="#1E1B18" strokeWidth="1.8" />
        <path d="M25 50 Q28 70 40 71 Q52 70 55 50 Q48 56 40 56 Q32 56 25 50 Z" fill="#E8E4DC" stroke="#1E1B18" strokeWidth="1.6" />
        <path d="M30 40 L37 40 M43 40 L50 40" stroke="#1E1B18" strokeWidth="2" strokeLinecap="round" />
        <circle cx="34" cy="43.5" r="1.8" fill="#1E1B18" />
        <circle cx="46" cy="43.5" r="1.8" fill="#1E1B18" />
        <path d="M21 32 L21 15 L31 24 L40 12 L49 24 L59 15 L59 32 Z" fill="#E0B14C" stroke="#5A3F10" strokeWidth="1.8" strokeLinejoin="round" />
        <rect x="21" y="29" width="38" height="6" fill="#C9922F" stroke="#5A3F10" strokeWidth="1.4" />
        <circle cx="40" cy="32" r="2.2" fill="#B92B27" />
      </svg>
    );
  }
  if (rank === 'Q') {
    return (
      <svg viewBox="0 0 80 96" className="h-full w-full" aria-hidden="true">
        <path d="M12 96 L20 56 Q40 48 60 56 L68 96 Z" fill="#B92B27" stroke="#2D0B0A" strokeWidth="2" />
        <path d="M22 30 Q18 52 24 72 L56 72 Q62 52 58 30 Z" fill="#8E1F1C" stroke="#2D0B0A" strokeWidth="1.6" />
        <path d="M26 66 Q40 78 54 66 L58 84 Q40 94 22 84 Z" fill="#F4F1EA" stroke="#2D0B0A" strokeWidth="1.6" />
        <ellipse cx="40" cy="46" rx="14" ry="18" fill="#F6E5CE" stroke="#1E1B18" strokeWidth="1.8" />
        <circle cx="34.5" cy="43" r="1.7" fill="#1E1B18" />
        <circle cx="45.5" cy="43" r="1.7" fill="#1E1B18" />
        <path d="M36 55 Q40 58 44 55" fill="none" stroke="#B92B27" strokeWidth="2" strokeLinecap="round" />
        <path d="M24 20 L24 12 L32 17 L40 9 L48 17 L56 12 L56 20 Z" fill="#E0B14C" stroke="#5A3F10" strokeWidth="1.6" strokeLinejoin="round" />
        <circle cx="40" cy="24" r="2.4" fill="#F4F1EA" />
      </svg>
    );
  }
  if (rank === 'J') {
    return (
      <svg viewBox="0 0 80 96" className="h-full w-full" aria-hidden="true">
        <path d="M12 96 L20 62 Q40 56 60 62 L68 96 Z" fill="#1E3A6E" stroke="#111C33" strokeWidth="2" />
        <path d="M30 62 L40 76 L50 62 L52 96 L28 96 Z" fill="#B92B27" stroke="#111C33" strokeWidth="1.6" />
        <path d="M47 32 Q60 40 58 58 Q51 58 48 48 Z" fill="#E6C56E" stroke="#4D3D17" strokeWidth="1.6" />
        <path d="M28 32 L49 32 Q53 45 48 59 Q38 64 29 58 L24 49 L27 45 L25 40 Z" fill="#F5E1C8" stroke="#1E1B18" strokeWidth="1.8" strokeLinejoin="round" />
        <circle cx="33" cy="42" r="1.8" fill="#1E1B18" />
        <path d="M22 33 L56 33 L58 21 L24 19 Z" fill="#1E3A6E" stroke="#111C33" strokeWidth="1.8" strokeLinejoin="round" />
        <circle cx="48" cy="24" r="3" fill="#E0B14C" stroke="#5A3F10" strokeWidth="1.2" />
      </svg>
    );
  }
  return null;
}

const SUIT_GLYPH: Record<string, string> = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' };

export const PlayingCardView: React.FC<Props> = ({ card, size = 'md' }) => {
  const dims =
    size === 'sm'
      ? 'w-12 h-17 text-xs'
      : size === 'lg'
      ? 'w-20 h-29 sm:w-24 sm:h-34 text-base'
      : 'w-16 h-23 sm:w-19 sm:h-27 text-sm';

  if (card.faceDown) {
    return (
      <div
        className={`${dims} animate-card-deal overflow-hidden rounded-lg border-2 border-[#C9A25B]/70 bg-gradient-to-b from-[#24322C] via-[#1B2420] to-[#101613] shadow-lg flex items-center justify-center shrink-0`}
      >
        <div className="w-[82%] h-[86%] rounded-md border border-[#C9A25B]/50 bg-[repeating-linear-gradient(45deg,#2A3B33,#2A3B33_4px,#17211C_4px,#17211C_8px)] flex flex-col items-center justify-center gap-0.5 shadow-[inset_0_0_14px_rgba(0,0,0,0.6)]">
          <span className="flex h-7 w-7 rotate-45 items-center justify-center rounded-[6px] border border-[#F5DC8E]/70 bg-gradient-to-br from-[#8E6A26] via-[#D8B254] to-[#8E6A26]">
            <span className="-rotate-45 font-display text-sm font-bold text-[#241A05]">R</span>
          </span>
          <span className="text-[7px] font-bold uppercase tracking-[0.2em] text-[#C9A25B]/80">Rvision</span>
        </div>
      </div>
    );
  }

  const red = isRedSuit(card.suit);
  const ink = red ? 'text-[#B92B27]' : 'text-[#141A20]';
  const glyph = SUIT_GLYPH[card.suit] ?? card.suit;
  const isCourt = card.rank === 'K' || card.rank === 'Q' || card.rank === 'J';
  const isAce = card.rank === 'A';

  return (
    <div
      className={`${dims} animate-card-deal relative overflow-hidden rounded-lg border shadow-[0_6px_16px_rgba(0,0,0,0.45)] flex flex-col justify-between p-1.5 sm:p-2 shrink-0 select-none bg-gradient-to-b from-[#FBF8F1] via-[#F7F4EE] to-[#E9E2D2] ${
        red ? 'border-[#D8A7A3]/70' : 'border-[#C9CFD4]/80'
      }`}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(255,255,255,0.7),transparent_55%)]" />
      <div className={`relative flex flex-col leading-none font-bold ${ink}`}>
        <span className="font-display">{card.rank}</span>
        <span className="text-[0.95em]">{glyph}</span>
      </div>
      <div className="relative flex flex-1 items-center justify-center px-1 py-0.5">
        {isCourt ? (
          <div className="h-full max-h-20 w-[78%]">
            <CourtFace rank={card.rank} />
          </div>
        ) : isAce ? (
          <svg viewBox="0 0 80 86" className="h-full max-h-20 w-[80%]" aria-hidden="true">
            <defs>
              <linearGradient id={`aceGold-${card.suit}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#F5DC8E" />
                <stop offset="50%" stopColor="#C9A25B" />
                <stop offset="100%" stopColor="#8A6421" />
              </linearGradient>
            </defs>
            <path
              d="M40 6 C30 20, 8 34, 8 51 C8 63, 18 70, 29 66 C33 64, 36 61, 37 59 C36 67, 32 75, 24 80 L56 80 C48 75, 44 67, 43 59 C44 61, 47 64, 51 66 C62 70, 72 63, 72 51 C72 34, 50 20, 40 6 Z"
              fill={red ? '#8C1D18' : '#131618'}
              stroke={`url(#aceGold-${card.suit})`}
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <text x="40" y="52" textAnchor="middle" fill="#F5DC8E" fontFamily="Cormorant Garamond, Georgia, serif" fontWeight="700" fontSize="15" letterSpacing="1.5">
              ACE
            </text>
          </svg>
        ) : (
          <span className={`leading-none drop-shadow-sm ${size === 'lg' ? 'text-5xl' : size === 'sm' ? 'text-2xl' : 'text-4xl'} ${ink}`}>
            {glyph}
          </span>
        )}
      </div>
      <div className={`relative flex flex-col leading-none font-bold self-end rotate-180 ${ink}`}>
        <span className="font-display">{card.rank}</span>
        <span className="text-[0.95em]">{glyph}</span>
      </div>
    </div>
  );
};
