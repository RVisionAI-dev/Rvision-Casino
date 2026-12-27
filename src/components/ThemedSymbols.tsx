import React from 'react';

/**
 * Original illustrated SVG symbols for core games.
 * Each symbol is a small hand-drawn vector (no external art, no copied assets).
 * Used by Boxing King, Golden Empire, Mahjong Ways, Fortune Gems, Super Ace, Mines.
 */

const S = ({ children, viewBox = '0 0 80 80' }: { children: React.ReactNode; viewBox?: string }) => (
  <svg viewBox={viewBox} className="w-full h-full" aria-hidden="true">{children}</svg>
);

export function BoxingGlove() {
  return <S><path d="M22 42 Q14 20 34 12 Q56 4 64 22 Q68 32 60 40 L58 52 Q57 60 48 60 L30 60 Q21 60 21 52 Z" fill="#C1271D" stroke="#FFB3AB" strokeWidth="2.4" strokeLinejoin="round"/><path d="M21 46 Q14 50 16 57 Q18 64 28 63 L58 63 Q66 63 66 55 Q66 48 58 46 Z" fill="#8E1B14" stroke="#FFB3AB" strokeWidth="2"/><rect x="24" y="60" width="34" height="10" rx="3" fill="#F4F1EA" stroke="#8E1B14" strokeWidth="1.6"/><path d="M30 18 Q36 26 34 38 M44 14 Q50 24 48 38" fill="none" stroke="#FFD8D3" strokeWidth="2" strokeLinecap="round"/></S>;
}
export function ChampionshipBelt() {
  return <S><path d="M8 28 Q40 18 72 28 L70 52 Q40 62 10 52 Z" fill="#3B2410" stroke="#E0B14C" strokeWidth="2.2"/><ellipse cx="40" cy="40" rx="16" ry="12" fill="#E0B14C" stroke="#FFF0B8" strokeWidth="2"/><path d="M40 30 L43 37 L50 37 L44.5 41 L46.5 48 L40 44 L33.5 48 L35.5 41 L30 37 L37 37 Z" fill="#8E1B14"/><circle cx="18" cy="40" r="5" fill="#E0B14C"/><circle cx="62" cy="40" r="5" fill="#E0B14C"/></S>;
}
export function BoxingBell() {
  return <S><path d="M24 58 Q22 30 40 22 Q58 30 56 58 Z" fill="#E0B14C" stroke="#FFF0B8" strokeWidth="2.4" strokeLinejoin="round"/><path d="M18 60 L62 60 L58 68 L22 68 Z" fill="#B92B27" stroke="#FFF0B8" strokeWidth="2"/><circle cx="40" cy="20" r="5" fill="#F5DC8E" stroke="#8A6421" strokeWidth="1.6"/><path d="M30 34 Q33 28 38 27" fill="none" stroke="#FFF8E3" strokeWidth="2.4" strokeLinecap="round"/></S>;
}
export function CrownSymbol() {
  return <S><path d="M10 58 L14 24 L28 40 L40 18 L52 40 L66 24 L70 58 Z" fill="#E0B14C" stroke="#FFF0B8" strokeWidth="2.4" strokeLinejoin="round"/><rect x="10" y="56" width="60" height="11" rx="3" fill="#B92B27" stroke="#FFF0B8" strokeWidth="1.8"/><circle cx="40" cy="50" r="4" fill="#1E4B8A"/><circle cx="24" cy="52" r="3" fill="#147A46"/><circle cx="56" cy="52" r="3" fill="#147A46"/></S>;
}
export function ShieldSymbol() {
  return <S><path d="M40 8 L66 18 V38 Q66 60 40 72 Q14 60 14 38 V18 Z" fill="#147A46" stroke="#A7F3D0" strokeWidth="2.4" strokeLinejoin="round"/><path d="M40 18 L58 24 V38 Q58 54 40 63 Q22 54 22 38 V24 Z" fill="#0B4D2E"/><text x="40" y="47" textAnchor="middle" fill="#D1FAE5" fontSize="10" fontWeight="800" fontFamily="Plus Jakarta Sans, sans-serif">WILD</text></S>;
}
export function ScatterStar() {
  return <S><path d="M40 8 L49 30 L72 31 L54 45 L60 68 L40 55 L20 68 L26 45 L8 31 L31 30 Z" fill="#F5C542" stroke="#FFF0B8" strokeWidth="2.4" strokeLinejoin="round"/><text x="40" y="47" textAnchor="middle" fill="#5A3A06" fontSize="8" fontWeight="800" fontFamily="Plus Jakarta Sans, sans-serif">BONUS</text></S>;
}

export function GoldenIdol() {
  return <S><circle cx="40" cy="24" r="12" fill="#E0B14C" stroke="#FFF0B8" strokeWidth="2"/><path d="M28 52 Q40 40 52 52 L56 72 L24 72 Z" fill="#C9922F" stroke="#FFF0B8" strokeWidth="2"/><rect x="30" y="66" width="20" height="8" rx="2" fill="#8E1B14"/><circle cx="35" cy="24" r="2" fill="#2B1B05"/><circle cx="45" cy="24" r="2" fill="#2B1B05"/><path d="M34 32 Q40 35 46 32" fill="none" stroke="#2B1B05" strokeWidth="1.8" strokeLinecap="round"/></S>;
}
export function GoldenMask() {
  return <S><path d="M18 14 Q40 4 62 14 Q66 38 52 56 Q40 68 28 56 Q14 38 18 14 Z" fill="#147A46" stroke="#A7F3D0" strokeWidth="2.4" strokeLinejoin="round"/><ellipse cx="31" cy="34" rx="6" ry="4" fill="#0B1F14"/><ellipse cx="49" cy="34" rx="6" ry="4" fill="#0B1F14"/><path d="M28 50 Q40 58 52 50" fill="none" stroke="#D1FAE5" strokeWidth="2.4" strokeLinecap="round"/><path d="M40 14 L40 26 M24 20 L30 28 M56 20 L50 28" stroke="#E0B14C" strokeWidth="2"/></S>;
}
export function JaguarHead() {
  return <S><path d="M16 26 Q40 8 64 26 Q68 48 52 62 Q40 70 28 62 Q12 48 16 26 Z" fill="#D97706" stroke="#FDE68A" strokeWidth="2.4" strokeLinejoin="round"/><circle cx="31" cy="38" r="4" fill="#1C1002"/><circle cx="49" cy="38" r="4" fill="#1C1002"/><path d="M40 44 L36 52 L44 52 Z" fill="#8E1B14"/><path d="M24 28 Q22 34 26 36 M56 28 Q58 34 54 36 M40 18 L40 26" fill="none" stroke="#7A3B06" strokeWidth="2"/><circle cx="28" cy="30" r="2.4" fill="#7A3B06"/><circle cx="52" cy="30" r="2.4" fill="#7A3B06"/><circle cx="40" cy="28" r="2.4" fill="#7A3B06"/></S>;
}
export function GoldenVase() {
  return <S><path d="M32 12 L48 12 L50 24 Q64 34 60 52 Q56 68 40 68 Q24 68 20 52 Q16 34 30 24 Z" fill="#2563EB" stroke="#BFDBFE" strokeWidth="2.4" strokeLinejoin="round"/><path d="M26 36 Q40 42 54 36" fill="none" stroke="#F5DC8E" strokeWidth="3"/><path d="M28 50 Q40 55 52 50" fill="none" stroke="#F5DC8E" strokeWidth="2"/><rect x="30" y="8" width="20" height="6" rx="2" fill="#E0B14C"/></S>;
}
export function SunWild() {
  return <S><circle cx="40" cy="40" r="16" fill="#E0B14C" stroke="#FFF8E3" strokeWidth="2.4"/><path d="M40 8 L44 22 L36 22 Z M40 72 L44 58 L36 58 Z M8 40 L22 36 L22 44 Z M72 40 L58 36 L58 44 Z M17 17 L29 26 L23 32 Z M63 17 L57 32 L51 26 Z M17 63 L23 48 L29 54 Z M63 63 L51 54 L57 48 Z" fill="#F5C542" stroke="#8A6421" strokeWidth="1.2"/><text x="40" y="44" textAnchor="middle" fill="#3B2404" fontSize="9" fontWeight="800" fontFamily="Plus Jakarta Sans, sans-serif">WILD</text></S>;
}

export function BambooTile() {
  return <S><g stroke="#166534" strokeWidth="5" strokeLinecap="round"><path d="M28 16 L28 64"/><path d="M40 12 L40 68"/><path d="M52 16 L52 64"/></g><g stroke="#86EFAC" strokeWidth="1.8" strokeLinecap="round"><path d="M28 16 L28 64"/><path d="M40 12 L40 68"/><path d="M52 16 L52 64"/></g><path d="M20 34 Q40 28 60 34 M20 52 Q40 46 60 52" fill="none" stroke="#166534" strokeWidth="2"/></S>;
}
export function DotTile() {
  return <S><circle cx="40" cy="40" r="24" fill="#1E3A8A" stroke="#BFDBFE" strokeWidth="2.4"/><circle cx="40" cy="40" r="15" fill="#2563EB"/><circle cx="40" cy="40" r="7" fill="#F4F1EA"/><circle cx="40" cy="40" r="3" fill="#B92B27"/></S>;
}
export function WanTile() {
  return <S><rect x="18" y="12" width="44" height="56" rx="7" fill="#F9F1D6" stroke="#9F1D19" strokeWidth="2.4"/><text x="40" y="52" textAnchor="middle" fill="#9F1D19" fontSize="34" fontWeight="800" fontFamily="serif">萬</text></S>;
}
export function DragonTile() {
  return <S><rect x="18" y="12" width="44" height="56" rx="7" fill="#FFF1F1" stroke="#147A46" strokeWidth="2.4"/><text x="40" y="52" textAnchor="middle" fill="#147A46" fontSize="34" fontWeight="800" fontFamily="serif">發</text></S>;
}
export function ZhongTile() {
  return <S><rect x="18" y="12" width="44" height="56" rx="7" fill="#FFF1F1" stroke="#B92B27" strokeWidth="2.4"/><circle cx="40" cy="40" r="16" fill="none" stroke="#B92B27" strokeWidth="4"/><circle cx="40" cy="40" r="5" fill="#B92B27"/></S>;
}
export function BaiTile() {
  return <S><rect x="18" y="12" width="44" height="56" rx="7" fill="#F8FAFC" stroke="#1E4B8A" strokeWidth="2.4"/><rect x="28" y="22" width="24" height="36" rx="3" fill="none" stroke="#1E4B8A" strokeWidth="3"/></S>;
}
export function EastTile() {
  return <S><rect x="18" y="12" width="44" height="56" rx="7" fill="#FFFBEB" stroke="#141A22" strokeWidth="2.4"/><text x="40" y="52" textAnchor="middle" fill="#141A22" fontSize="32" fontWeight="800" fontFamily="serif">東</text></S>;
}
export function GoldIngot() {
  return <S><path d="M14 52 Q14 30 40 28 Q66 30 66 52 Q66 62 40 62 Q14 62 14 52 Z" fill="#E0B14C" stroke="#FFF0B8" strokeWidth="2.4"/><path d="M26 34 Q40 24 54 34 Q40 40 26 34 Z" fill="#FFF3C8" stroke="#8A6421" strokeWidth="1.6"/><text x="40" y="56" textAnchor="middle" fill="#5A3A06" fontSize="9" fontWeight="800" fontFamily="Plus Jakarta Sans, sans-serif">WILD</text></S>;
}
export function HuTile() {
  return <S><rect x="16" y="10" width="48" height="60" rx="8" fill="#B92B27" stroke="#F5DC8E" strokeWidth="2.6"/><text x="40" y="50" textAnchor="middle" fill="#FFF4D6" fontSize="32" fontWeight="800" fontFamily="serif">胡</text><text x="40" y="64" textAnchor="middle" fill="#F5DC8E" fontSize="8" fontWeight="800" fontFamily="Plus Jakarta Sans, sans-serif">SCATTER</text></S>;
}

export function GemSymbolArt({ sym }: { sym: string }) {
  if (sym === 'A') return <span className="font-display text-4xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-b from-[#FFF3C8] via-[#E4B853] to-[#9B6B16] leading-none">A</span>;
  if (sym === 'K') return <span className="font-display text-4xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-b from-[#FFF3C8] via-[#E4B853] to-[#9B6B16] leading-none">K</span>;
  if (sym === 'Q') return <span className="font-display text-4xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-b from-[#FFF3C8] via-[#E4B853] to-[#9B6B16] leading-none">Q</span>;
  return null;
}

export function SpadePip() {
  return <S><path d="M40 8 C31 21, 12 33, 12 49 C12 60, 21 66, 30 62 C34 60, 36 58, 37 56 C36 64, 33 71, 26 76 L54 76 C47 71, 44 64, 43 56 C44 58, 46 60, 50 62 C59 66, 68 60, 68 49 C68 33, 49 21, 40 8 Z" fill="#141A22" stroke="#C9A25B" strokeWidth="2.6" strokeLinejoin="round"/></S>;
}
export function ClubPip() {
  return <S><circle cx="40" cy="26" r="14" fill="#141A22" stroke="#C9A25B" strokeWidth="2.2"/><circle cx="26" cy="46" r="14" fill="#141A22" stroke="#C9A25B" strokeWidth="2.2"/><circle cx="54" cy="46" r="14" fill="#141A22" stroke="#C9A25B" strokeWidth="2.2"/><path d="M40 52 L36 76 L48 76 L44 52 Z" fill="#141A22" stroke="#C9A25B" strokeWidth="2"/></S>;
}
export function HeartPip() {
  return <S><path d="M40 68 C14 48, 10 30, 20 18 C27 10, 38 13, 40 22 C42 13, 53 10, 60 18 C70 30, 66 48, 40 68 Z" fill="#B92B27" stroke="#F5C542" strokeWidth="2.4" strokeLinejoin="round"/></S>;
}
export function DiamondPip() {
  return <S><path d="M40 8 L64 40 L40 72 L16 40 Z" fill="#C1271D" stroke="#F5C542" strokeWidth="2.4" strokeLinejoin="round"/><path d="M40 20 L54 40 L40 60 L26 40 Z" fill="#E03131"/></S>;
}

export function GoldStar() {
  return <S><path d="M40 6 L50 29 L74 30 L55 45 L61 69 L40 56 L19 69 L25 45 L6 30 L30 29 Z" fill="#F5C542" stroke="#FFF0B8" strokeWidth="2.6" strokeLinejoin="round"/><path d="M40 18 L45 31 L40 42 L35 31 Z" fill="#FFF3C8" opacity="0.8"/></S>;
}
export function NavalMine() {
  return <S><circle cx="40" cy="40" r="20" fill="#2A2F36" stroke="#9BA59E" strokeWidth="2.4"/><g stroke="#9BA59E" strokeWidth="5" strokeLinecap="round"><path d="M40 12 L40 22 M40 58 L40 68 M12 40 L22 40 M58 40 L68 40 M20 20 L27 27 M53 53 L60 60 M60 20 L53 27 M27 53 L20 60"/></g><circle cx="40" cy="40" r="7" fill="#B92B27"/><circle cx="34" cy="33" r="3" fill="#E5E7EB" opacity="0.8"/></S>;
}
export function GemChip() {
  return <S><path d="M40 8 L66 32 L56 68 L24 68 L14 32 Z" fill="#2563EB" stroke="#BFDBFE" strokeWidth="2.4" strokeLinejoin="round"/><path d="M40 20 L54 36 L46 58 L34 58 L26 36 Z" fill="#60A5FA"/></S>;
}
