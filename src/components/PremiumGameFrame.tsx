import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { ExtendedGameDef } from '../lib/extendedCatalog';
import { GAME_CATEGORIES, GameId } from '../types/casino';
import hallSuperAce from '../assets/images/hall_super_ace_1798311926600.webp';
import hallColorGame from '../assets/images/hall_color_game_1798311929090.webp';
import hallFishingOcean from '../assets/images/hall_fishing_ocean_1798311930315.webp';
import hallBoxingRing from '../assets/images/hall_boxing_ring_1798311929532.webp';
import hallGoldenEmpire from '../assets/images/hall_golden_empire_1798311929235.webp';
import hallMahjongWays from '../assets/images/hall_mahjong_ways_1798311954986.webp';
import hallDragonTiger from '../assets/images/hall_dragon_tiger_1798311954264.webp';
import hallMinesCrash from '../assets/images/hall_mines_crash_1798311955902.webp';
import hallCandySugar from '../assets/images/hall_candy_sugar_1798314501697.webp';
import hallOlympusLightning from '../assets/images/hall_olympus_lightning_1798314501739.webp';
import hallFortuneVault from '../assets/images/hall_fortune_vault_1798314501489.webp';
import hallDjParty from '../assets/images/hall_dj_party_1798314502925.webp';
import cardSlots from '../assets/images/card_game_slots_1798303543396.webp';
import cardBlackjack from '../assets/images/card_game_blackjack_1798303543351.webp';
import cardRoulette from '../assets/images/card_game_roulette_1798303541321.webp';

/** Themed cabinet artwork per core game, reusing the lobby art set. */
export const GAME_FRAME_ART: Record<GameId, string> = {
  super_ace: hallSuperAce,
  fortune_gems: cardSlots,
  money_coming: hallFortuneVault,
  boxing_king: hallBoxingRing,
  golden_empire: hallGoldenEmpire,
  mahjong_ways: hallMahjongWays,
  mines: hallMinesCrash,
  crash: hallMinesCrash,
  limbo: hallMinesCrash,
  color_game: hallColorGame,
  fishing: hallFishingOcean,
  baccarat: cardBlackjack,
  dragon_tiger: hallDragonTiger,
  blackjack: cardBlackjack,
  roulette: cardRoulette,
  highlow: hallSuperAce,
};

export const GAME_FRAME_SUBTITLES: Record<GameId, string> = {
  super_ace: 'Cascading reels · Gold cards turn Wild · Free spins',
  fortune_gems: 'Classic 3×3 gems · Multiplier reel up to ×15',
  money_coming: 'Lucky digit reels · Coin wheel bonus',
  boxing_king: 'Combo punches · Cascading knockouts up to ×8',
  golden_empire: 'Golden frames expand into Wilds',
  mahjong_ways: '5×4 tiles · Free spins with ×10 multipliers',
  mines: 'Pick stars, dodge mines, cash out anytime',
  crash: 'Ride the rising multiplier · Cash out before it crashes',
  limbo: 'Beat your target roll for up to 100×',
  color_game: 'Classic 3-dice perya board · Match 1, 2 or 3',
  fishing: 'Arcade cannon · Hunt golden fish up to ×60',
  baccarat: 'Punto Banco · Player 1:1 · Banker 0.95:1 · Tie 8:1',
  dragon_tiger: 'Single-card duel · Dragon vs Tiger',
  blackjack: 'Classic 21 · Blackjack pays 3:2',
  roulette: 'Single zero · Straight-up pays 35:1',
  highlow: 'Streak multiplier · Cash out when you choose',
};

const CATEGORY_LABELS: Record<string, string> = {
  slots: 'Slots',
  tables: 'Live Tables',
  fishing: 'Fishing',
  arcade: 'Arcade',
};

const EXTENDED_ART: Record<string, string> = {
  candy: hallCandySugar,
  olympus: hallOlympusLightning,
  vault: hallFortuneVault,
  party: hallDjParty,
  cards: hallSuperAce,
  temple: hallGoldenEmpire,
  fishing: hallFishingOcean,
  mines: hallMinesCrash,
};

export function extendedFrameArt(game: ExtendedGameDef): string {
  if (game.artGroup && EXTENDED_ART[game.artGroup]) return EXTENDED_ART[game.artGroup];
  if (game.category === 'fishing') return hallFishingOcean;
  if (game.category === 'tables') return GAME_FRAME_ART[game.baseGameId] ?? cardBlackjack;
  if (game.category === 'arcade') return hallMinesCrash;
  return GAME_FRAME_ART[game.baseGameId] ?? hallGoldenEmpire;
}

interface PremiumGameFrameProps {
  title: string;
  subtitle: string;
  image: string;
  categoryLabel: string;
  children: React.ReactNode;
}

/**
 * Shared premium casino cabinet used by every game: themed artwork backdrop,
 * marquee light strip, gold logo-style header, trust badges, and a
 * responsible-play strip. Game logic and inner controls are untouched.
 */
export const PremiumGameFrame: React.FC<PremiumGameFrameProps> = ({
  title,
  subtitle,
  image,
  categoryLabel,
  children,
}) => {
  const initial = title.trim().charAt(0).toUpperCase() || 'R';
  return (
    <section
      aria-label={`${title} game`}
      className="relative overflow-hidden rounded-3xl border border-[#C9A25B]/45 bg-[#0C100F] shadow-[0_24px_70px_rgba(0,0,0,0.6)] ring-1 ring-white/5"
    >
      <img
        src={image}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover opacity-40"
        loading="lazy"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#0C100F]/70 via-[#0C100F]/88 to-[#0C100F]/97" />
      <div className="absolute inset-x-0 top-0 h-24 bg-[radial-gradient(ellipse_at_top,rgba(245,220,142,0.16),transparent_70%)]" />

      {/* Marquee light strip */}
      <div aria-hidden="true" className="relative z-10 flex items-center justify-center gap-2 px-4 pt-3">
        {Array.from({ length: 18 }).map((_, i) => (
          <span
            key={i}
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#F5DC8E] shadow-[0_0_8px_rgba(245,220,142,0.9)] opacity-70 odd:opacity-40"
          />
        ))}
      </div>

      <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-4 pt-3 pb-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 rotate-45 items-center justify-center rounded-[10px] border border-[#F5DC8E]/70 bg-gradient-to-br from-[#8E6A26] via-[#D8B254] to-[#8E6A26] shadow-[0_6px_18px_rgba(0,0,0,0.5)]"
          >
            <span className="-rotate-45 font-display text-lg font-bold text-[#241A05]">{initial}</span>
          </span>
          <div className="min-w-0">
            <h2 className="truncate bg-gradient-to-r from-[#F5DC8E] via-[#FFF3C4] to-[#C9A25B] bg-clip-text font-display text-2xl font-bold tracking-wide text-transparent drop-shadow sm:text-3xl">
              {title}
            </h2>
            <p className="truncate text-xs text-[#E4DFD4]/75 sm:text-sm">{subtitle}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="rounded-full border border-[#F4F1EA]/25 bg-black/40 px-2.5 py-1 text-[10px] font-bold tracking-wider text-[#F4F1EA]">
            {categoryLabel}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#C9A25B]/50 bg-black/40 px-2.5 py-1 text-[10px] font-semibold text-[#F5DC8E]">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            Virtual Chips
          </span>
          <span
            aria-label="18 plus, adults only"
            className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#B92B27] bg-[#B92B27]/15 text-[10px] font-bold text-[#FCA5A5]"
          >
            18+
          </span>
        </div>
      </header>

      <div className="relative z-10 px-2 pb-4 sm:px-4 sm:pb-5">{children}</div>

      <footer className="relative z-10 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-[#C9A25B]/20 bg-black/45 px-4 py-2.5 text-center text-[11px] text-[#9BA59E]">
        <span className="font-semibold text-[#F5DC8E]">18+</span>
        <span>Play responsibly.</span>
        <span aria-hidden="true">·</span>
        <span>Virtual chips only — no real-money gambling.</span>
        <span aria-hidden="true">·</span>
        <span>Every round is provably fair and verifiable in History.</span>
      </footer>
    </section>
  );
};

export function categoryLabelForGame(id: GameId): string {
  return CATEGORY_LABELS[GAME_CATEGORIES[id]] ?? 'Casino';
}

export function categoryLabelForExtended(game: ExtendedGameDef): string {
  return CATEGORY_LABELS[game.category] ?? 'Casino';
}
