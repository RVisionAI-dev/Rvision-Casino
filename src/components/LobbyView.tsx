import React, { useMemo, useState } from 'react';
import { ArrowRight, Award, Heart, HelpCircle, Rocket, Scale, Search, ShieldCheck } from 'lucide-react';
import {
  formatChips,
  GameCategory,
  GameEngineConfig,
  GameId,
  GAME_CATEGORIES,
  JILI_STYLE_GAMES,
  UserProfile,
} from '../types/casino';
import { EXTENDED_GAMES, ExtendedGameDef, TOTAL_CATALOG_COUNT } from '../lib/extendedCatalog';
import { loadFavorites, toggleFavorite } from '../lib/community';
import { Lang, TRANSLATIONS } from '../lib/i18n';
import { themeForTitle } from '../lib/gameThemes';
import { PWAInstallButton } from './PWAInstallBanner';
import hallBackdrop from '../assets/images/hall_lobby_backdrop_1798311928608.webp';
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

/** Big emblem glyph matched to a title — Zeus thunder, CNY dragon, candy, etc. */
function titleEmblem(title: string): string {
  const t = title.toLowerCase();
  if (/zeus|olympus|thunder|lightning|gate|starlight|princess/.test(t)) return '⚡';
  if (/chinese|new year|cny|caishen|qilin|emperor|mahjong|fa fa|chin shi|bao boon/.test(t)) return '🐲';
  if (/candy|sugar|sweet|fiesta|pinata|bonanza|burst/.test(t)) return '🍬';
  if (/dj|party|boom|music|samba|jackpot fishing|boom legend/.test(t)) return '🎧';
  if (/pharaoh|egypt|pyramid|book of|tomb|ali baba|genie/.test(t)) return '🔺';
  if (/aztec|mayan|treasure of|empire|golden idol|garuda/.test(t)) return '🗿';
  if (/dragon|hatch|phoenix/.test(t)) return '🐉';
  if (/neko|cat|maneki/.test(t)) return '🐱';
  if (/fish|ocean|sea|shark|kraken|dinosaur|tycoon|deep sea/.test(t)) return '🦈';
  if (/jungle|kong|island|hare|wolf|jaguar|bandito|leprechaun|tiger|lion|buffalo/.test(t)) return '🦁';
  if (/boxing|ring champion|muscle/.test(t)) return '🥊';
  if (/medusa|roma|hyper|charge|agent/.test(t)) return '👑';
  if (/aviator|spaceman|jet|crash|speed/.test(t)) return '✈️';
  if (/plinko|wheel|roulette|keno|scratch|ladder/.test(t)) return '🎡';
  if (/dice|hi-lo|tower|number|parity|triple/.test(t)) return '🎲';
  if (/penalty|goal|shootout/.test(t)) return '⚽';
  if (/bomb/.test(t)) return '💣';
  if (/baccarat|blackjack|roulette|sic bo|andar|dragon phoenix/.test(t)) return '🃏';
  if (/seven|classic|bar/.test(t)) return '7️⃣';
  return '💎';
}

interface Props {
  profile: UserProfile;
  promoClaimed: boolean;
  targetRtp: number;
  gameConfigs?: Record<GameId, GameEngineConfig>;
  onSelectGame: (game: GameId) => void;
  onSelectExtendedGame: (game: ExtendedGameDef) => void;
  onOpenFairness: () => void;
  onOpenPromo: () => void;
  onOpenLeaderboard: () => void;
  onOpenHistory: () => void;
  onOpenRewards?: () => void;
  onOpenTrust?: (tab?: 'faq' | 'responsible' | 'terms') => void;
  onOpenApp: () => void;
  onClaimChips: () => void;
  canClaimFaucet: boolean;
  selfCreditEnabled?: boolean;
  faucetCooldownMinutes: number;
  lang?: Lang;
  favorites?: string[];
  onToggleFavorite?: (key: string) => void;
  /** Promo / VIP / missions / referrals panel injected above the catalog. */
  extras?: React.ReactNode;
}

type LobbyFilterTab = GameCategory | 'fachai' | 'favorites';

interface CatalogItem {
  id: GameId;
  title: string;
  subtitle: string;
  img?: string;
  imgAlt?: string;
  customVisual?: React.ReactNode;
}

const CATEGORY_TABS: Array<{ id: LobbyFilterTab; label: string }> = [
  { id: 'all', label: 'All Games' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'jili', label: 'Top Hits' },
  { id: 'fachai', label: 'FaChai Style' },
  { id: 'slots', label: 'Slots' },
  { id: 'tables', label: 'Live Tables' },
  { id: 'fishing', label: 'Fishing' },
  { id: 'arcade', label: 'Arcade' },
];

const ART_GROUP_MAP: Record<string, string> = {
  candy: hallCandySugar,
  olympus: hallOlympusLightning,
  vault: hallFortuneVault,
  party: hallDjParty,
  cards: hallSuperAce,
  temple: hallGoldenEmpire,
  fishing: hallFishingOcean,
  mines: hallMinesCrash,
};

const CATEGORY_BACKDROPS: Record<string, string> = {
  slots: hallGoldenEmpire,
  jili: hallSuperAce,
  tables: hallDragonTiger,
  fishing: hallFishingOcean,
  arcade: hallMinesCrash,
};

const CATALOG_ITEMS: CatalogItem[] = [
  {
    id: 'super_ace',
    title: 'Ace Cascade',
    subtitle: '5×4 Cascading · Gold → Wild',
    img: hallSuperAce,
    imgAlt: 'Ornate gold-trimmed royal playing cards over emerald velvet',
  },
  {
    id: 'fortune_gems',
    title: 'Triple Gems',
    subtitle: '3×3 + Multiplier Reel ×15',
    img: cardSlots,
    imgAlt: 'Triple Gems vintage brass slot cabinet',
  },
  {
    id: 'money_coming',
    title: 'Coin Rush',
    subtitle: 'Digit Reels + Lucky Wheel',
    customVisual: (
      <div className="relative w-full h-full flex items-center justify-center gap-1.5 p-3 overflow-hidden">
        <img
          src={cardSlots}
          alt=""
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#0E3625]/85 to-[#081510]/90" />
        <span className="relative z-10 px-2 py-2.5 rounded bg-[#FAF8F2] text-[#153A28] font-display font-bold text-xl shadow-lg">1</span>
        <span className="relative z-10 px-2 py-2.5 rounded bg-[#FAF8F2] text-[#153A28] font-display font-bold text-xl shadow-lg">0</span>
        <span className="relative z-10 px-2 py-2.5 rounded bg-[#FAF8F2] text-[#153A28] font-display font-bold text-xl shadow-lg">0</span>
        <span className="relative z-10 px-2 py-3 rounded bg-[#B92B27] border border-[#FFF0B8] text-[#FFF0B8] font-mono font-bold text-xs shadow-lg">×10</span>
      </div>
    ),
  },
  {
    id: 'boxing_king',
    title: 'Ring Champion',
    subtitle: '5×4 Combo Punch ×8',
    img: hallBoxingRing,
    imgAlt: 'Vintage crimson and gold leather boxing gloves under arena spotlight',
  },
  {
    id: 'golden_empire',
    title: 'Golden Dynasty',
    subtitle: 'Golden Frames → Wilds',
    img: hallGoldenEmpire,
    imgAlt: 'Ancient golden sun medallion framed in dark emerald temple stone',
  },
  {
    id: 'mines',
    title: 'Mines',
    subtitle: '5×5 Grid · Pick Stars',
    img: hallMinesCrash,
    imgAlt: 'Glowing emerald crystals and golden spheres over an obsidian grid',
  },
  {
    id: 'crash',
    title: 'Go Rush Crash',
    subtitle: 'Live Multiplier Curve',
    customVisual: (
      <div className="relative w-full h-full flex flex-col items-center justify-center gap-1 p-3 overflow-hidden">
        <img
          src={hallMinesCrash}
          alt=""
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,#152B3B_0%,rgba(11,16,22,0.88)_75%)]" />
        <Rocket className="relative z-10 w-8 h-8 text-[#F5DC8E] drop-shadow" />
        <span className="relative z-10 font-mono text-lg font-bold text-[#6EE7B7]">×12.40</span>
      </div>
    ),
  },
  {
    id: 'limbo',
    title: 'Limbo',
    subtitle: 'Target Roll up to 100×',
    customVisual: (
      <div className="relative w-full h-full flex flex-col items-center justify-center gap-0.5 p-3 overflow-hidden">
        <img
          src={hallMinesCrash}
          alt=""
          className="absolute inset-0 w-full h-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#161C28]/85 to-[#0D1016]/90" />
        <span className="relative z-10 font-mono text-3xl font-bold text-[#F5DC8E]">50.0×</span>
        <span className="relative z-10 text-[10px] text-[#E4DFD4]/80">Beat target to win</span>
      </div>
    ),
  },
  {
    id: 'mahjong_ways',
    title: 'Tile Fortune',
    subtitle: '5×4 Tiles · Free Spins ×10',
    img: hallMahjongWays,
    imgAlt: 'Carved ivory and emerald jade mahjong tiles on green velvet',
  },
  {
    id: 'fishing',
    title: 'Ocean King',
    subtitle: 'Arcade Cannon · ×60',
    img: hallFishingOcean,
    imgAlt: 'Glowing golden koi gliding through coral reefs and bubbles',
  },
  {
    id: 'color_game',
    title: 'Color Game',
    subtitle: '3-Dice Perya Board',
    img: hallColorGame,
    imgAlt: 'Glossy wooden color cubes on dark walnut and emerald felt',
  },
  {
    id: 'baccarat',
    title: 'Baccarat',
    subtitle: 'Punto Banco · Tie 8:1',
    img: cardBlackjack,
    imgAlt: 'Baccarat table cards and chips',
  },
  {
    id: 'dragon_tiger',
    title: 'Dragon Tiger',
    subtitle: 'Single-Card Duel · 50:1',
    img: hallDragonTiger,
    imgAlt: 'Gilded eastern dragon facing obsidian tiger medallion',
  },
  {
    id: 'roulette',
    title: 'Roulette',
    subtitle: 'Single Zero · 35:1 Straight',
    img: cardRoulette,
    imgAlt: 'European mahogany roulette wheel',
  },
  {
    id: 'blackjack',
    title: 'Blackjack',
    subtitle: 'Classic 21 · Pays 3:2',
    customVisual: (
      <div className="relative w-full h-full flex items-center justify-center gap-2 p-4 overflow-hidden">
        <img
          src={cardBlackjack}
          alt=""
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-[#09271C]/55" />
        <div className="relative z-10 w-11 h-15 rounded-md bg-[#F7F4EE] border border-[#D4CEC2] flex items-center justify-center font-bold text-lg text-[#141A20] -rotate-6 shadow-xl">
          A♠
        </div>
        <div className="relative z-10 w-11 h-15 rounded-md bg-[#F7F4EE] border border-[#D4CEC2] flex items-center justify-center font-bold text-lg text-[#B92B27] rotate-6 shadow-xl">
          J♥
        </div>
      </div>
    ),
  },
  {
    id: 'highlow',
    title: 'High-Low',
    subtitle: 'Streak Multiplier · Cash Out',
    customVisual: (
      <div className="relative w-full h-full flex items-center justify-center gap-2 font-display text-4xl font-bold text-[#F4F1EA] overflow-hidden">
        <img
          src={hallSuperAce}
          alt=""
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-[#09271C]/65" />
        <span className="relative z-10 text-[#C9A25B]">↑</span>
        <span className="relative z-10">A♠</span>
        <span className="relative z-10 text-[#FCA5A5]">↓</span>
      </div>
    ),
  },
];

export const LobbyView: React.FC<Props> = ({
  profile,
  promoClaimed,
  targetRtp,
  gameConfigs,
  extras,
  onSelectGame,
  onSelectExtendedGame,
  onOpenFairness,
  onOpenPromo,
  onOpenLeaderboard,
  onOpenHistory,
  onOpenRewards,
  onOpenTrust,
  onOpenApp,
  onClaimChips,
  canClaimFaucet,
  selfCreditEnabled = false,
  faucetCooldownMinutes,
  lang = 'en',
  favorites: syncedFavorites,
  onToggleFavorite,
}) => {
  const t = TRANSLATIONS[lang];
  const [category, setCategory] = useState<LobbyFilterTab>('all');
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(24);
  const [localFavorites, setLocalFavorites] = useState<string[]>(() => loadFavorites());
  const favorites = syncedFavorites ?? localFavorites;

  const handleToggleFav = (e: React.MouseEvent, key: string) => {
    e.stopPropagation();
    if (onToggleFavorite) {
      onToggleFavorite(key);
    } else {
      setLocalFavorites(toggleFavorite(key));
    }
  };

  const unifiedCatalog = useMemo(() => {
    const core = CATALOG_ITEMS.map((item) => ({
      key: item.id as string,
      title: item.title,
      subtitle: item.subtitle,
      provider: JILI_STYLE_GAMES.has(item.id) ? 'JILI Studio' : 'Live Table',
      category: GAME_CATEGORIES[item.id],
      isJili: JILI_STYLE_GAMES.has(item.id),
      isPaused: gameConfigs?.[item.id]?.enabled === false,
      onClick: () => onSelectGame(item.id),
      visual: item.img ? (
        <img
          src={item.img}
          alt={item.imgAlt || item.title}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
      ) : (
        <div className="w-full h-full group-hover:scale-105 transition-transform duration-300">
          {item.customVisual}
        </div>
      ),
    }));

    const extended = EXTENDED_GAMES.map((g) => {
      const bgImg =
        (g.artGroup && ART_GROUP_MAP[g.artGroup]) ||
        CATEGORY_BACKDROPS[g.isJili ? 'jili' : g.category] ||
        hallGoldenEmpire;
      const theme = themeForTitle(g.title);
      const emblem = titleEmblem(g.title);
      const chips = [theme.symbols[0], theme.symbols[2], theme.symbols[4]].filter(Boolean);
      return {
        key: `ext_${g.slug}`,
        title: g.title,
        subtitle: `${g.provider} · Max ${g.maxMult}`,
        provider: g.provider,
        category: g.category,
        isJili: g.isJili,
        isPaused: false,
        onClick: () => onSelectExtendedGame(g),
        visual: (
          <div className="relative w-full h-full flex flex-col items-center justify-center p-3 gap-1 overflow-hidden group-hover:scale-105 transition-transform duration-300">
            <img
              src={bgImg}
              alt=""
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover opacity-55"
            />
            <div
              className="absolute inset-0 opacity-65"
              style={{
                background: `linear-gradient(155deg, ${g.accentFrom} 0%, ${g.accentTo} 100%)`,
              }}
            />
            <div className="relative z-10 flex flex-col items-center gap-1.5">
              <span className="text-4xl sm:text-5xl leading-none drop-shadow-[0_4px_10px_rgba(0,0,0,0.7)]" aria-hidden="true">
                {emblem}
              </span>
              <div className="flex items-center gap-1.5">
                {chips.map((s, i) => (
                  <span
                    key={i}
                    className={`flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-white/35 bg-gradient-to-b ${s.face} shadow-[0_4px_10px_rgba(0,0,0,0.5)]`}
                    title={s.label}
                  >
                    <span className={`text-lg sm:text-xl leading-none ${s.text}`}>{s.glyph}</span>
                  </span>
                ))}
              </div>
              <div
                className="font-display text-sm sm:text-base font-bold tracking-wide drop-shadow uppercase"
                style={{ color: g.accentText }}
              >
                {g.title}
              </div>
              <div className="text-[11px] font-mono text-[#F4F1EA]/90">
                Max {g.maxMult}
              </div>
            </div>
          </div>
        ),
      };
    });

    return [...core, ...extended];
  }, [gameConfigs, onSelectGame, onSelectExtendedGame]);

  const filteredGames = useMemo(() => {
    const q = search.trim().toLowerCase();
    return unifiedCatalog.filter((g) => {
      const catMatch =
        category === 'all'
          ? true
          : category === 'favorites'
          ? favorites.includes(g.key)
          : category === 'fachai'
          ? g.provider === 'FaChai Style'
          : category === 'jili'
          ? g.isJili
          : g.category === category;
      if (!catMatch) return false;
      if (!q) return true;
      return g.title.toLowerCase().includes(q) || g.subtitle.toLowerCase().includes(q);
    });
  }, [unifiedCatalog, category, search, favorites]);

  const visibleGames = filteredGames.slice(0, visibleCount);

  return (
    <div className="flex flex-col gap-10">
      {/* Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-[#C9A25B]/25 min-h-[340px] flex items-end shadow-2xl">
        <img
          src={hallBackdrop}
          alt="Rvision Casino emerald marble grand lounge with warm brass chandeliers"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0C100F] via-[#0C100F]/62 to-[#0C100F]/18" />
        <div className="relative z-10 w-full p-7 sm:p-11 max-w-2xl">
          <div className="text-xs text-[#C9A25B] mb-2.5 tracking-wide">
            {TOTAL_CATALOG_COUNT} Playable Games · Top Hits · Live Tables · Target RTP {targetRtp.toFixed(1)}%
          </div>
          <h1 className="font-display text-5xl sm:text-6xl font-semibold text-[#F4F1EA] leading-[1.04] headline-balance mb-3.5">
            {t.heroTitle}
          </h1>
          <p className="text-sm sm:text-base text-[#E4DFD4]/85 leading-relaxed mb-6 max-w-xl">
            Featuring <strong className="text-[#F4F1EA]">Ace Cascade Jackpot</strong>, <strong className="text-[#F4F1EA]">Triple Gems</strong>, <strong className="text-[#F4F1EA]">Sugar Bang Bang 2</strong>, <strong className="text-[#F4F1EA]">Olympus Gates</strong>, <strong className="text-[#F4F1EA]">Golden Bank 2</strong>, <strong className="text-[#F4F1EA]">Mines</strong>, and <strong className="text-[#F4F1EA]">DJ Boom Boom</strong>. New players get a registration bonus, and depositors unlock the deposit match.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => onSelectGame('super_ace')}
              className="px-6 py-3 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              {t.heroCta}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={onOpenFairness}
              className="px-5 py-3 rounded-lg bg-[#131917]/80 border border-[#F4F1EA]/20 text-[#F4F1EA] text-sm font-medium hover:bg-[#1A221F] transition-colors whitespace-nowrap"
            >
              {t.heroFairness}
            </button>
            <PWAInstallButton />
          </div>
        </div>
      </section>

      {extras}

      {/* Live Fairness & Transparency Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          onClick={onOpenFairness}
          className="rounded-xl bg-[#131917] border border-[#C9A25B]/25 hover:border-[#C9A25B]/60 p-3.5 text-left flex items-center gap-3 transition-colors"
        >
          <ShieldCheck className="w-5 h-5 text-[#6EE7B7] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#F4F1EA] truncate">SHA-256 Verified</div>
            <div className="text-[11px] text-[#9BA59E] truncate">SHA-256 seeded rounds</div>
          </div>
        </button>

        <button
          onClick={() => onOpenTrust?.('faq')}
          className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 hover:border-[#C9A25B]/50 p-3.5 text-left flex items-center gap-3 transition-colors"
        >
          <Scale className="w-5 h-5 text-[#C9A25B] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#F4F1EA] font-mono tabular-nums truncate">
              Target RTP {targetRtp.toFixed(1)}%
            </div>
            <div className="text-[11px] text-[#9BA59E] truncate">Open & equal odds</div>
          </div>
        </button>

        <button
          onClick={() => onOpenRewards?.()}
          className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 hover:border-[#C9A25B]/50 p-3.5 text-left flex items-center gap-3 transition-colors"
        >
          <Award className="w-5 h-5 text-[#F5DC8E] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#F4F1EA] truncate">Daily Streak & VIP</div>
            <div className="text-[11px] text-[#9BA59E] truncate">Up to +5,000 chips</div>
          </div>
        </button>

        <button
          onClick={() => onOpenTrust?.('responsible')}
          className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 hover:border-[#C9A25B]/50 p-3.5 text-left flex items-center gap-3 transition-colors"
        >
          <HelpCircle className="w-5 h-5 text-[#7DD3FC] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#F4F1EA] truncate">Safety & Support</div>
            <div className="text-[11px] text-[#9BA59E] truncate">Limits, FAQ & terms</div>
          </div>
        </button>
      </section>

      {/* Player Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-6 border-y border-[#F4F1EA]/10 py-6">
        <div>
          <div className="text-xs text-[#9BA59E] mb-1">{t.bankroll}</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#F4F1EA]">
            {formatChips(profile.balance)}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#9BA59E] mb-1">{t.totalWagered}</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#F4F1EA]">
            {formatChips(profile.totalWagered)}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#9BA59E] mb-1">{t.biggestWin}</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#C9A25B]">
            {formatChips(profile.biggestWin)}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs text-[#9BA59E] mb-1">{t.roundsPlayed}</div>
            <div className="font-mono tabular-nums text-2xl font-semibold text-[#F4F1EA]">
              {profile.gamesPlayed}
            </div>
          </div>
          {selfCreditEnabled && <button
            onClick={onClaimChips}
            disabled={!canClaimFaucet}
            className="px-3.5 py-2 rounded-lg bg-[#1A221F] border border-[#C9A25B]/40 text-xs font-semibold text-[#C9A25B] hover:bg-[#C9A25B] hover:text-[#0C100F] disabled:opacity-45 disabled:hover:bg-[#1A221F] disabled:hover:text-[#C9A25B] transition-colors whitespace-nowrap shrink-0"
          >
            {canClaimFaucet ? '+2,500 Chips' : `${faucetCooldownMinutes}m`}
          </button>}
        </div>
      </section>

      {/* Platform Quick Links */}
      <div className="flex flex-wrap items-center gap-6 text-xs text-[#9BA59E] -mt-4">
        <button onClick={onOpenLeaderboard} className="hover:text-[#C9A25B] transition-colors">
          Global Leaderboard →
        </button>
        {onOpenRewards && (
          <button onClick={onOpenRewards} className="hover:text-[#C9A25B] transition-colors">
            Daily Streak & VIP →
          </button>
        )}
        <button onClick={onOpenHistory} className="hover:text-[#C9A25B] transition-colors">
          Bet & Grant History →
        </button>
        <button onClick={onOpenApp} className="hover:text-[#C9A25B] transition-colors">
          Install Android App →
        </button>
        {onOpenTrust && (
          <button onClick={() => onOpenTrust('faq')} className="hover:text-[#C9A25B] transition-colors">
            Support & FAQ →
          </button>
        )}
      </div>

      {/* Cash In 500, Get 500 Promotion Banner */}
      <section className="rounded-xl border border-[#C9A25B]/45 bg-gradient-to-r from-[#341D0E] via-[#1B1813] to-[#0E2B20] px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-[#F5DC8E] mb-1">{t.promoEyebrow}</div>
          <h2 className="font-display text-3xl font-semibold text-[#F4F1EA]">
            {t.promoTitle}
          </h2>
          <p className="text-xs text-[#E4DFD4]/75 mt-1">
            {t.promoSub}
          </p>
        </div>
        <button
          onClick={onOpenPromo}
          className="px-6 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] transition-colors whitespace-nowrap shrink-0"
        >
          {promoClaimed ? t.promoOpen : t.promoClaim}
        </button>
      </section>

      {/* Full Categorized Game Hall */}
      <section className="flex flex-col gap-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#F4F1EA]/10 pb-3.5">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#F4F1EA]">
              {t.gameHall}
            </h2>
            <p className="text-xs text-[#9BA59E] mt-0.5 font-mono tabular-nums">
              Showing {visibleGames.length} of {filteredGames.length} games · Active Target RTP {targetRtp.toFixed(1)}%
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#9BA59E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={`${t.searchPlaceholder} (${TOTAL_CATALOG_COUNT})`}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setVisibleCount(24);
                }}
                className="w-52 rounded-lg bg-[#131917] border border-[#F4F1EA]/12 pl-8 pr-3 py-1.5 text-xs text-[#F4F1EA] placeholder:text-[#9BA59E]/60 focus:outline-none focus:border-[#C9A25B]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#131917] border border-[#F4F1EA]/10 overflow-x-auto">
              {CATEGORY_TABS.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => {
                    setCategory(tab.id);
                    setVisibleCount(24);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    category === tab.id
                      ? 'bg-[#C9A25B] text-[#0C100F]'
                      : 'text-[#9BA59E] hover:text-[#F4F1EA]'
                  }`}
                >
                  {tab.id === 'favorites' ? t.favorites : tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
          {visibleGames.map((item) => (
            <div
              key={item.key}
              className={`group relative text-left rounded-xl bg-[#131917] border border-[#F4F1EA]/10 overflow-hidden hover:border-[#C9A25B]/60 transition-colors flex flex-col ${
                item.isPaused ? 'opacity-65' : ''
              }`}
            >
              <button
                type="button"
                onClick={item.onClick}
                className="text-left flex flex-col w-full h-full"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0E1614]">
                  {item.visual}
                  <span className="absolute bottom-2 left-2 z-20 rounded bg-black/65 backdrop-blur-sm px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#F5DC8E] border border-[#C9A25B]/40">
                    {item.provider}
                  </span>
                  {(item.key === 'super_ace' || item.key === 'money_coming' || item.title.toLowerCase().includes('zeus') || item.title.toLowerCase().includes('olympus')) && (
                    <span className="absolute top-2 left-2 z-20 rounded-full bg-gradient-to-r from-[#B92B27] to-[#D97706] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white shadow">
                      Hot
                    </span>
                  )}
                  {item.isPaused && (
                    <div className="absolute inset-0 bg-black/65 flex items-center justify-center text-xs font-semibold text-[#FCA5A5] px-2 text-center">
                      Temporarily Unavailable
                    </div>
                  )}
                </div>
                <div className="p-3.5 flex flex-col gap-0.5">
                  <div className="text-[11px] text-[#9BA59E] truncate">{item.subtitle}</div>
                  <div className="font-display text-xl font-semibold text-[#F4F1EA] truncate">
                    {item.title}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={(e) => handleToggleFav(e, item.key)}
                aria-label={favorites.includes(item.key) ? 'Remove from favorites' : 'Add to favorites'}
                className="absolute top-2 right-2 z-20 p-1.5 rounded-full bg-black/55 backdrop-blur-sm text-[#F4F1EA] hover:scale-110 transition-transform"
              >
                <Heart
                  className={`w-3.5 h-3.5 ${
                    favorites.includes(item.key) ? 'fill-[#B92B27] text-[#FCA5A5]' : ''
                  }`}
                />
              </button>
            </div>
          ))}
        </div>

        {visibleGames.length < filteredGames.length && (
          <div className="flex justify-center pt-2">
            <button
              onClick={() => setVisibleCount((c) => Math.min(filteredGames.length, c + 36))}
              className="px-6 py-2.5 rounded-lg bg-[#1A221F] border border-[#C9A25B]/45 text-xs font-semibold text-[#F5DC8E] hover:bg-[#C9A25B] hover:text-[#0C100F] transition-colors"
            >
              {t.loadMore} ({filteredGames.length - visibleGames.length} remaining)
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
