import React from 'react';
import { SuperAceSymbol } from '../lib/superAceEngine';
import { ClubPip, DiamondPip, HeartPip, SpadePip } from './ThemedSymbols';

interface Props {
  symbol: SuperAceSymbol;
  isGolden: boolean;
  isWinning?: boolean;
  isTransforming?: boolean;
  isClonedWild?: boolean;
}

function CourtKing() {
  return (
    <svg viewBox="0 0 80 96" className="w-full h-full" aria-hidden="true">
      <rect x="0" y="0" width="80" height="96" fill="transparent" />
      {/* Royal shoulders */}
      <path d="M10 96 L18 64 Q40 56 62 64 L70 96 Z" fill="#1E4B8A" stroke="#0E2038" strokeWidth="1.8" />
      <path d="M24 96 L32 62 L40 72 L48 62 L56 96 Z" fill="#B92B27" stroke="#0E2038" strokeWidth="1.4" />
      {/* Diamond tunic pattern */}
      <path d="M20 74 L24 80 L20 86 L16 80 Z" fill="#F4F1EA" opacity="0.9" />
      <path d="M60 74 L64 80 L60 86 L56 80 Z" fill="#F4F1EA" opacity="0.9" />
      {/* Face */}
      <ellipse cx="40" cy="46" rx="17" ry="20" fill="#F5E1C8" stroke="#1E1B18" strokeWidth="1.6" />
      {/* Hair curls */}
      <path d="M23 36 Q18 48 22 60 Q26 56 26 48" fill="#C9A25B" stroke="#1E1B18" strokeWidth="1.4" />
      <path d="M57 36 Q62 48 58 60 Q54 56 54 48" fill="#C9A25B" stroke="#1E1B18" strokeWidth="1.4" />
      {/* Beard */}
      <path d="M25 50 Q28 70 40 71 Q52 70 55 50 Q48 56 40 56 Q32 56 25 50 Z" fill="#E8E4DC" stroke="#1E1B18" strokeWidth="1.5" />
      <path d="M32 58 L33 65 M40 59 L40 67 M48 58 L47 65" stroke="#8C877E" strokeWidth="1.2" strokeLinecap="round" />
      {/* Mustache */}
      <path d="M31 52 Q36 49 40 52 Q44 49 49 52" fill="none" stroke="#1E1B18" strokeWidth="1.6" strokeLinecap="round" />
      {/* Eyes & brows */}
      <path d="M30 40 L37 40 M43 40 L50 40" stroke="#1E1B18" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="34" cy="43.5" r="1.7" fill="#1E1B18" />
      <circle cx="46" cy="43.5" r="1.7" fill="#1E1B18" />
      <path d="M40 42 L38.5 48.5 L41.5 48.5" fill="none" stroke="#6E5844" strokeWidth="1.3" strokeLinejoin="round" />
      {/* Crown */}
      <path d="M21 32 L21 15 L31 24 L40 12 L49 24 L59 15 L59 32 Z" fill="#E0B14C" stroke="#5A3F10" strokeWidth="1.6" strokeLinejoin="round" />
      <rect x="21" y="29" width="38" height="6" fill="#C9922F" stroke="#5A3F10" strokeWidth="1.4" />
      <circle cx="40" cy="32" r="2" fill="#B92B27" />
      <circle cx="29" cy="32" r="1.6" fill="#1E4B8A" />
      <circle cx="51" cy="32" r="1.6" fill="#1E4B8A" />
    </svg>
  );
}

function CourtQueen() {
  return (
    <svg viewBox="0 0 80 96" className="w-full h-full" aria-hidden="true">
      {/* Crimson veil & gown */}
      <path d="M12 96 L20 56 Q40 48 60 56 L68 96 Z" fill="#B92B27" stroke="#2D0B0A" strokeWidth="1.8" />
      <path d="M22 30 Q18 52 24 72 L56 72 Q62 52 58 30 Z" fill="#8E1F1C" stroke="#2D0B0A" strokeWidth="1.5" />
      {/* Collar */}
      <path d="M26 66 Q40 78 54 66 L58 84 Q40 94 22 84 Z" fill="#F4F1EA" stroke="#2D0B0A" strokeWidth="1.4" />
      <path d="M36 74 L40 82 L44 74" fill="#E0B14C" stroke="#5A3F10" strokeWidth="1" />
      {/* Face */}
      <ellipse cx="40" cy="46" rx="14" ry="18" fill="#F6E5CE" stroke="#1E1B18" strokeWidth="1.6" />
      {/* Eyes & lips */}
      <circle cx="34.5" cy="43" r="1.6" fill="#1E1B18" />
      <circle cx="45.5" cy="43" r="1.6" fill="#1E1B18" />
      <path d="M31 39 Q34.5 37 38 39 M42 39 Q45.5 37 49 39" fill="none" stroke="#1E1B18" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M40 42 L38.5 49 L41.2 49" fill="none" stroke="#806853" strokeWidth="1.2" />
      <path d="M36 55 Q40 58 44 55" fill="none" stroke="#B92B27" strokeWidth="1.8" strokeLinecap="round" />
      {/* Headdress & Crown */}
      <path d="M22 32 Q40 26 58 32 L56 20 Q40 14 24 20 Z" fill="#B92B27" stroke="#2D0B0A" strokeWidth="1.5" />
      <path d="M24 20 L24 12 L32 17 L40 9 L48 17 L56 12 L56 20 Z" fill="#E0B14C" stroke="#5A3F10" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="40" cy="24" r="2.2" fill="#F4F1EA" />
    </svg>
  );
}

function CourtJack() {
  return (
    <svg viewBox="0 0 80 96" className="w-full h-full" aria-hidden="true">
      {/* Tunic */}
      <path d="M12 96 L20 62 Q40 56 60 62 L68 96 Z" fill="#1E3A6E" stroke="#111C33" strokeWidth="1.8" />
      <path d="M30 62 L40 76 L50 62 L52 96 L28 96 Z" fill="#B92B27" stroke="#111C33" strokeWidth="1.3" />
      <path d="M28 62 Q40 69 52 62 L50 70 Q40 76 30 70 Z" fill="#F4F1EA" stroke="#111C33" strokeWidth="1.3" />
      {/* Hair curls right */}
      <path d="M47 32 Q60 40 58 58 Q51 58 48 48 Z" fill="#E6C56E" stroke="#4D3D17" strokeWidth="1.4" />
      {/* Profile face */}
      <path d="M28 32 L49 32 Q53 45 48 59 Q38 64 29 58 L24 49 L27 45 L25 40 Z" fill="#F5E1C8" stroke="#1E1B18" strokeWidth="1.6" strokeLinejoin="round" />
      {/* Eye & mouth */}
      <circle cx="33" cy="42" r="1.7" fill="#1E1B18" />
      <path d="M29 38.5 Q33 37 37 38.5" fill="none" stroke="#1E1B18" strokeWidth="1.4" />
      <path d="M27 52 L32 52" stroke="#1E1B18" strokeWidth="1.4" strokeLinecap="round" />
      {/* Cap */}
      <path d="M22 33 L56 33 L58 21 L24 19 Z" fill="#1E3A6E" stroke="#111C33" strokeWidth="1.6" strokeLinejoin="round" />
      <rect x="22" y="29" width="35" height="5" fill="#F4F1EA" stroke="#111C33" strokeWidth="1.3" />
      <circle cx="48" cy="24" r="3" fill="#E0B14C" stroke="#5A3F10" strokeWidth="1" />
    </svg>
  );
}

function AceSpadeEmblem() {
  return (
    <svg viewBox="0 0 80 86" className="w-full h-full" aria-hidden="true">
      <defs>
        <linearGradient id="aceGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F5DC8E" />
          <stop offset="50%" stopColor="#C9A25B" />
          <stop offset="100%" stopColor="#8A6421" />
        </linearGradient>
      </defs>
      <path
        d="M40 6 C30 20, 8 34, 8 51 C8 63, 18 70, 29 66 C33 64, 36 61, 37 59 C36 67, 32 75, 24 80 L56 80 C48 75, 44 67, 43 59 C44 61, 47 64, 51 66 C62 70, 72 63, 72 51 C72 34, 50 20, 40 6 Z"
        fill="#131618"
        stroke="url(#aceGold)"
        strokeWidth="3.8"
        strokeLinejoin="round"
      />
      <text
        x="40"
        y="50"
        textAnchor="middle"
        fill="url(#aceGold)"
        fontFamily="Cormorant Garamond, Georgia, serif"
        fontWeight="700"
        fontSize="16"
        letterSpacing="1.5"
      >
        ACE
      </text>
    </svg>
  );
}

function JokerEmblem({ isBig }: { isBig: boolean }) {
  const accent = isBig ? '#C92A2A' : '#1B7A50';
  return (
    <svg viewBox="0 0 80 84" className="w-full h-full" aria-hidden="true">
      {/* Jester hat */}
      <path
        d="M16 42 Q12 18 4 22 Q16 32 22 40 L40 10 L58 40 Q64 32 76 22 Q68 18 64 42 Z"
        fill={accent}
        stroke="#E6C36B"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <circle cx="5" cy="21" r="4.5" fill="#F0CF78" />
      <circle cx="40" cy="9" r="5" fill="#F0CF78" />
      <circle cx="75" cy="21" r="4.5" fill="#F0CF78" />
      {/* Crown band */}
      <path d="M16 40 Q40 34 64 40 L60 50 Q40 44 20 50 Z" fill="#E6C36B" stroke="#5A3F10" strokeWidth="1.6" />
      {/* Banner */}
      <rect x="10" y="54" width="60" height="20" rx="5" fill={accent} stroke="#F0CF78" strokeWidth="2" />
      <text
        x="40"
        y="68"
        textAnchor="middle"
        fill="#FFF8E3"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontWeight="800"
        fontSize="12.5"
        letterSpacing="1"
      >
        {isBig ? 'BIG WILD' : 'WILD'}
      </text>
    </svg>
  );
}

function ScatterCoin() {
  return (
    <svg viewBox="0 0 80 80" className="w-full h-full" aria-hidden="true">
      <defs>
        <radialGradient id="scatterGlow" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFF0B8" />
          <stop offset="55%" stopColor="#D4A23E" />
          <stop offset="100%" stopColor="#7A5212" />
        </radialGradient>
      </defs>
      <circle cx="40" cy="40" r="34" fill="url(#scatterGlow)" stroke="#5C3B0B" strokeWidth="3" />
      <circle cx="40" cy="40" r="27" fill="none" stroke="#FFF0B8" strokeWidth="1.5" opacity="0.8" />
      <path
        d="M40 18 L45.5 32.5 L61 33.5 L49 43.2 L53 58 L40 49.5 L27 58 L31 43.2 L19 33.5 L34.5 32.5 Z"
        fill="#7A1D19"
        stroke="#FFF0B8"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <text
        x="40"
        y="71"
        textAnchor="middle"
        fill="#3A2204"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontWeight="800"
        fontSize="8.5"
        letterSpacing="0.8"
      >
        SCATTER
      </text>
    </svg>
  );
}

export const SuperAceCard: React.FC<Props> = ({
  symbol,
  isGolden,
  isWinning = false,
  isTransforming = false,
  isClonedWild = false,
}) => {
  const isJoker = symbol === 'joker_little' || symbol === 'joker_big';
  const isScatter = symbol === 'scatter';

  const frameClass = isJoker
    ? symbol === 'joker_big'
      ? 'bg-gradient-to-b from-[#3A1412] via-[#5B1D19] to-[#2B0C0B] border-[#E8C56C]'
      : 'bg-gradient-to-b from-[#113527] via-[#19513B] to-[#0B2319] border-[#E8C56C]'
    : isScatter
    ? 'bg-gradient-to-b from-[#2E210C] via-[#4A3410] to-[#221706] border-[#F0CA6E]'
    : isGolden
    ? 'bg-gradient-to-b from-[#FFF3C8] via-[#E8C46A] to-[#C89631] border-[#FFF5D1]'
    : 'bg-gradient-to-b from-[#F9F7F2] via-[#F2EFE8] to-[#E2DDD2] border-[#C9C2B3]';

  const highlightClass = isWinning
    ? 'ring-2 ring-[#F5C542] shadow-[0_0_18px_rgba(245,197,66,0.65)] scale-[1.03] z-10'
    : isTransforming || isClonedWild
    ? 'ring-2 ring-[#F59E0B] scale-[1.05] z-10'
    : 'shadow-md';

  const cornerTextColor =
    symbol === 'heart' || symbol === 'diamond' || symbol === 'Q'
      ? 'text-[#B92B27]'
      : isGolden
      ? 'text-[#4D3208]'
      : 'text-[#18202C]';

  return (
    <div
      className={`relative w-full h-full rounded-[6px] border-2 overflow-hidden transition-transform duration-200 select-none ${frameClass} ${highlightClass}`}
    >
      {/* Subtle golden shimmer corner marker for Golden Cards */}
      {isGolden && !isJoker && !isScatter && (
        <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(135deg,rgba(255,255,255,0.48)_0%,rgba(255,255,255,0)_45%,rgba(120,76,10,0.18)_100%)]" />
      )}

      {/* Corner rank index */}
      {!isJoker && !isScatter && (
        <span
          className={`absolute top-0.5 left-1.5 font-display font-bold leading-none text-sm sm:text-base md:text-lg ${cornerTextColor}`}
        >
          {symbol === 'spade'
            ? '♠'
            : symbol === 'heart'
            ? '♥'
            : symbol === 'diamond'
            ? '♦'
            : symbol === 'club'
            ? '♣'
            : symbol}
        </span>
      )}

      {/* Golden card indicator */}
      {isGolden && !isJoker && !isScatter && (
        <span className="absolute top-1 right-1 text-[9px] font-bold uppercase tracking-wider text-[#5A3A06] bg-[#FFF2C6]/80 px-1 rounded-[3px]">
          G
        </span>
      )}

      {/* Center artwork */}
      <div className="w-full h-full flex items-center justify-center p-1.5 sm:p-2">
        {symbol === 'A' && (
          <div className="w-[74%] h-[78%]">
            <AceSpadeEmblem />
          </div>
        )}
        {symbol === 'K' && (
          <div className="w-[82%] h-[88%] translate-y-1">
            <CourtKing />
          </div>
        )}
        {symbol === 'Q' && (
          <div className="w-[82%] h-[88%] translate-y-1">
            <CourtQueen />
          </div>
        )}
        {symbol === 'J' && (
          <div className="w-[82%] h-[88%] translate-y-1">
            <CourtJack />
          </div>
        )}
        {symbol === 'spade' && (
          <div className="w-[72%] h-[72%]"><SpadePip /></div>
        )}
        {symbol === 'club' && (
          <div className="w-[72%] h-[72%]"><ClubPip /></div>
        )}
        {symbol === 'heart' && (
          <div className="w-[72%] h-[72%]"><HeartPip /></div>
        )}
        {symbol === 'diamond' && (
          <div className="w-[72%] h-[72%]"><DiamondPip /></div>
        )}
        {symbol === 'joker_little' && (
          <div className="w-[88%] h-[88%]">
            <JokerEmblem isBig={false} />
          </div>
        )}
        {symbol === 'joker_big' && (
          <div className="w-[88%] h-[88%]">
            <JokerEmblem isBig={true} />
          </div>
        )}
        {symbol === 'scatter' && (
          <div className="w-[84%] h-[84%]">
            <ScatterCoin />
          </div>
        )}
      </div>
    </div>
  );
};
