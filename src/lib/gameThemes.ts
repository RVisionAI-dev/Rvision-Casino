/**
 * Themed symbol sets + arena effects for the extended catalog.
 *
 * Every extended slot game gets symbols that match its title (Zeus gets
 * thunderbolts and gems, Chinese New Year gets lanterns/dragons/coins,
 * DJ Boom Boom gets headphones and records, ...) instead of one shared
 * plain A/K/Q set. Each theme also names an arena effect that fires on
 * wins (lightning flash for Olympus/Zeus, lantern glow for CNY, confetti
 * for party/candy, splash for fishing, ...).
 *
 * Symbols are drawn as rich gradient tiles with a glyph + label, so the
 * reels never look like plain text cards. RTP/win logic is unchanged —
 * only presentation is themed.
 */

export type ThemeEffect =
  | 'lightning'
  | 'lantern'
  | 'confetti'
  | 'splash'
  | 'coins'
  | 'sparkle'
  | 'fireworks'
  | 'none';

export interface ThemedSymbol {
  glyph: string;
  label: string;
  /** Tailwind gradient classes for the tile face. */
  face: string;
  /** Text color class for the glyph. */
  text: string;
}

export interface GameTheme {
  /** Stable theme key, e.g. 'zeus', 'cny', 'candy'. */
  key: string;
  symbols: ThemedSymbol[];
  effect: ThemeEffect;
  /** Short flavor line shown in the arena while spinning. */
  tagline: string;
}

const S = (glyph: string, label: string, face: string, text: string): ThemedSymbol => ({
  glyph,
  label,
  face,
  text,
});

const CARD_FACE = 'from-[#F8F4EA] via-[#EFE6D2] to-[#D9C9A3]';
const CARD_TEXT = 'text-[#5B2C14]';

export const CARD_SYMBOLS: ThemedSymbol[] = [
  S('A', 'Ace', CARD_FACE, CARD_TEXT),
  S('K', 'King', CARD_FACE, 'text-[#8C1D18]'),
  S('Q', 'Queen', CARD_FACE, CARD_TEXT),
  S('J', 'Jack', CARD_FACE, 'text-[#1E3A5F]'),
  S('♠', 'Spade', CARD_FACE, 'text-[#141A20]'),
];

const THEMES: Record<string, GameTheme> = {
  zeus: {
    key: 'zeus',
    effect: 'lightning',
    tagline: 'Zeus hurls thunderbolts — bigger hits strike harder!',
    symbols: [
      S('⚡', 'Bolt', 'from-[#F5DC8E] via-[#D9A73E] to-[#8E6A26]', 'text-[#3B2404]'),
      S('👑', 'Crown', 'from-[#2A1E5E] via-[#1B1240] to-[#0E0826]', 'text-[#E9D5FF]'),
      S('🔱', 'Trident', 'from-[#1E3A5F] via-[#12263F] to-[#0A1626]', 'text-[#BFDBFE]'),
      S('💎', 'Gem', 'from-[#7DD3FC] via-[#2563EB] to-[#1E3A8A]', 'text-white'),
      S('🏛️', 'Temple', 'from-[#F8F4EA] via-[#EFE6D2] to-[#CBB98F]', 'text-[#5B2C14]'),
      S('A', 'Ace', CARD_FACE, CARD_TEXT),
      S('K', 'King', CARD_FACE, 'text-[#8C1D18]'),
      S('Q', 'Queen', CARD_FACE, CARD_TEXT),
    ],
  },
  cny: {
    key: 'cny',
    effect: 'lantern',
    tagline: 'Lanterns glow, dragons dance — fortune favours the brave!',
    symbols: [
      S('🐲', 'Dragon', 'from-[#B91C1C] via-[#8C1D18] to-[#450A0A]', 'text-[#FDE68A]'),
      S('🏮', 'Lantern', 'from-[#DC2626] via-[#B91C1C] to-[#7F1D1D]', 'text-[#FDE68A]'),
      S('🧧', 'Red Packet', 'from-[#F59E0B] via-[#D97706] to-[#92400E]', 'text-[#450A0A]'),
      S('🪙', 'Gold Coin', 'from-[#F5DC8E] via-[#D9A73E] to-[#8E6A26]', 'text-[#3B2404]'),
      S('🦁', 'Lion Dance', 'from-[#F97316] via-[#C2410C] to-[#7C2D12]', 'text-[#FFF7ED]'),
      S('發', 'Fortune', 'from-[#F8F4EA] via-[#F5DC8E] to-[#D9A73E]', 'text-[#8C1D18]'),
      S('中', 'Luck', 'from-[#F8F4EA] via-[#FEE2E2] to-[#FECACA]', 'text-[#B91C1C]'),
      S('福', 'Prosperity', 'from-[#FFF7ED] via-[#FDE68A] to-[#F59E0B]', 'text-[#92400E]'),
    ],
  },
  candy: {
    key: 'candy',
    effect: 'confetti',
    tagline: 'Sugar rush! Sweet wins rain from the candy sky!',
    symbols: [
      S('🍬', 'Candy', 'from-[#FBCFE8] via-[#F472B6] to-[#DB2777]', 'text-white'),
      S('🍭', 'Lollipop', 'from-[#A5F3FC] via-[#38BDF8] to-[#0369A1]', 'text-white'),
      S('🧁', 'Cupcake', 'from-[#FDE68A] via-[#F59E0B] to-[#D97706]', 'text-[#451A03]'),
      S('🍩', 'Donut', 'from-[#DDD6FE] via-[#A78BFA] to-[#7C3AED]', 'text-white'),
      S('🍓', 'Berry', 'from-[#FECACA] via-[#F87171] to-[#DC2626]', 'text-white'),
      S('A', 'Ace', CARD_FACE, CARD_TEXT),
      S('K', 'King', CARD_FACE, 'text-[#8C1D18]'),
      S('Q', 'Queen', CARD_FACE, CARD_TEXT),
    ],
  },
  party: {
    key: 'party',
    effect: 'fireworks',
    tagline: 'The DJ drops the beat — dance your way to a jackpot!',
    symbols: [
      S('🎧', 'DJ', 'from-[#C084FC] via-[#9333EA] to-[#581C87]', 'text-white'),
      S('🎵', 'Beat', 'from-[#F472B6] via-[#DB2777] to-[#9D174D]', 'text-white'),
      S('🎤', 'Mic', 'from-[#67E8F9] via-[#0891B2] to-[#164E63]', 'text-white'),
      S('💿', 'Vinyl', 'from-[#FDE68A] via-[#F59E0B] to-[#92400E]', 'text-[#451A03]'),
      S('🪩', 'Disco', 'from-[#A5B4FC] via-[#6366F1] to-[#312E81]', 'text-white'),
      S('A', 'Ace', CARD_FACE, CARD_TEXT),
      S('K', 'King', CARD_FACE, 'text-[#8C1D18]'),
      S('Q', 'Queen', CARD_FACE, CARD_TEXT),
    ],
  },
  egypt: {
    key: 'egypt',
    effect: 'sparkle',
    tagline: 'Open the pharaoh’s tomb — gold beyond measure!',
    symbols: [
      S('🔺', 'Pyramid', 'from-[#F5DC8E] via-[#D9A73E] to-[#8E6A26]', 'text-[#3B2404]'),
      S('👁️', 'Eye of Ra', 'from-[#FEF3C7] via-[#F59E0B] to-[#B45309]', 'text-[#451A03]'),
      S('🏺', 'Treasure', 'from-[#FDE68A] via-[#D97706] to-[#92400E]', 'text-[#451A03]'),
      S('🐪', 'Camel', 'from-[#FED7AA] via-[#EA580C] to-[#9A3412]', 'text-[#431407]'),
      S('👑', 'Pharaoh', 'from-[#F8F4EA] via-[#F5DC8E] to-[#D9A73E]', 'text-[#8C1D18]'),
      S('A', 'Ace', CARD_FACE, CARD_TEXT),
      S('K', 'King', CARD_FACE, 'text-[#8C1D18]'),
      S('Q', 'Queen', CARD_FACE, CARD_TEXT),
    ],
  },
  aztec: {
    key: 'aztec',
    effect: 'sparkle',
    tagline: 'Deep in the jungle temple, the golden idol awaits!',
    symbols: [
      S('🗿', 'Idol', 'from-[#86EFAC] via-[#16A34A] to-[#14532D]', 'text-white'),
      S('🌿', 'Jungle', 'from-[#BBF7D0] via-[#22C55E] to-[#166534]', 'text-[#052E16]'),
      S('☀️', 'Sun Stone', 'from-[#FDE68A] via-[#F59E0B] to-[#B45309]', 'text-[#451A03]'),
      S('🐆', 'Jaguar', 'from-[#FED7AA] via-[#F97316] to-[#C2410C]', 'text-[#431407]'),
      S('🪙', 'Gold', 'from-[#F5DC8E] via-[#D9A73E] to-[#8E6A26]', 'text-[#3B2404]'),
      S('A', 'Ace', CARD_FACE, CARD_TEXT),
      S('K', 'King', CARD_FACE, 'text-[#8C1D18]'),
      S('Q', 'Queen', CARD_FACE, CARD_TEXT),
    ],
  },
  dragon: {
    key: 'dragon',
    effect: 'fireworks',
    tagline: 'The dragon hoards gems — pry them loose!',
    symbols: [
      S('🐉', 'Dragon', 'from-[#B91C1C] via-[#7F1D1D] to-[#450A0A]', 'text-[#FDE68A]'),
      S('💎', 'Gem', 'from-[#7DD3FC] via-[#2563EB] to-[#1E3A8A]', 'text-white'),
      S('🔥', 'Flame', 'from-[#FDBA74] via-[#EA580C] to-[#9A3412]', 'text-[#431407]'),
      S('🐲', 'Whelp', 'from-[#86EFAC] via-[#16A34A] to-[#14532D]', 'text-white'),
      S('🏮', 'Lantern', 'from-[#DC2626] via-[#B91C1C] to-[#7F1D1D]', 'text-[#FDE68A]'),
      S('A', 'Ace', CARD_FACE, CARD_TEXT),
      S('K', 'King', CARD_FACE, 'text-[#8C1D18]'),
      S('Q', 'Queen', CARD_FACE, CARD_TEXT),
    ],
  },
  fortune: {
    key: 'fortune',
    effect: 'coins',
    tagline: 'Coins cascade from the vault — catch them all!',
    symbols: [
      S('🪙', 'Coin', 'from-[#F5DC8E] via-[#D9A73E] to-[#8E6A26]', 'text-[#3B2404]'),
      S('💰', 'Vault', 'from-[#FDE68A] via-[#F59E0B] to-[#B45309]', 'text-[#451A03]'),
      S('🧲', 'Magnet', 'from-[#FCA5A5] via-[#DC2626] to-[#7F1D1D]', 'text-white'),
      S('7', 'Seven', 'from-[#F8F4EA] via-[#EFE6D2] to-[#D9C9A3]', 'text-[#B91C1C]'),
      S('★', 'Star', 'from-[#FEF3C7] via-[#F59E0B] to-[#92400E]', 'text-[#451A03]'),
      S('A', 'Ace', CARD_FACE, CARD_TEXT),
      S('K', 'King', CARD_FACE, 'text-[#8C1D18]'),
      S('Q', 'Queen', CARD_FACE, CARD_TEXT),
    ],
  },
  fruit: {
    key: 'fruit',
    effect: 'confetti',
    tagline: 'Classic sevens and bells — old-school jackpot vibes!',
    symbols: [
      S('7', 'Seven', 'from-[#F8F4EA] via-[#FEE2E2] to-[#FECACA]', 'text-[#B91C1C]'),
      S('🔔', 'Bell', 'from-[#F5DC8E] via-[#D9A73E] to-[#8E6A26]', 'text-[#3B2404]'),
      S('🍒', 'Cherry', 'from-[#FCA5A5] via-[#EF4444] to-[#991B1B]', 'text-white'),
      S('💎', 'Diamond', 'from-[#A5F3FC] via-[#0891B2] to-[#164E63]', 'text-white'),
      S('★', 'Star', 'from-[#FEF3C7] via-[#F59E0B] to-[#92400E]', 'text-[#451A03]'),
      S('BAR', 'Bar', 'from-[#1F2937] via-[#111827] to-[#030712]', 'text-[#F5DC8E]'),
      S('A', 'Ace', CARD_FACE, CARD_TEXT),
      S('K', 'King', CARD_FACE, 'text-[#8C1D18]'),
    ],
  },
  jungle: {
    key: 'jungle',
    effect: 'sparkle',
    tagline: 'Swing through the jungle — wild wins hide in the vines!',
    symbols: [
      S('🦁', 'Lion', 'from-[#FDE68A] via-[#F59E0B] to-[#92400E]', 'text-[#451A03]'),
      S('🐯', 'Tiger', 'from-[#FED7AA] via-[#EA580C] to-[#9A3412]', 'text-[#431407]'),
      S('🦍', 'Gorilla', 'from-[#BBF7D0] via-[#16A34A] to-[#14532D]', 'text-white'),
      S('🌴', 'Palm', 'from-[#86EFAC] via-[#22C55E] to-[#166534]', 'text-[#052E16]'),
      S('👑', 'Crown', 'from-[#F5DC8E] via-[#D9A73E] to-[#8E6A26]', 'text-[#3B2404]'),
      S('A', 'Ace', CARD_FACE, CARD_TEXT),
      S('K', 'King', CARD_FACE, 'text-[#8C1D18]'),
      S('Q', 'Queen', CARD_FACE, CARD_TEXT),
    ],
  },
  ocean: {
    key: 'ocean',
    effect: 'splash',
    tagline: 'Dive deep — the ocean king’s treasure glitters below!',
    symbols: [
      S('🦈', 'Shark', 'from-[#7DD3FC] via-[#0369A1] to-[#082F49]', 'text-white'),
      S('🐙', 'Octopus', 'from-[#C4B5FD] via-[#7C3AED] to-[#4C1D95]', 'text-white'),
      S('🦀', 'Crab', 'from-[#FCA5A5] via-[#DC2626] to-[#7F1D1D]', 'text-white'),
      S('🐠', 'Fish', 'from-[#FDE68A] via-[#F97316] to-[#C2410C]', 'text-[#431407]'),
      S('⚓', 'Anchor', 'from-[#A5F3FC] via-[#0891B2] to-[#164E63]', 'text-white'),
      S('A', 'Ace', CARD_FACE, CARD_TEXT),
      S('K', 'King', CARD_FACE, 'text-[#8C1D18]'),
      S('Q', 'Queen', CARD_FACE, CARD_TEXT),
    ],
  },
  neko: {
    key: 'neko',
    effect: 'coins',
    tagline: 'The lucky cat waves in coins — follow its paw!',
    symbols: [
      S('🐱', 'Lucky Cat', 'from-[#F8F4EA] via-[#FDE68A] to-[#F59E0B]', 'text-[#92400E]'),
      S('🪙', 'Coin', 'from-[#F5DC8E] via-[#D9A73E] to-[#8E6A26]', 'text-[#3B2404]'),
      S('🎋', 'Bamboo', 'from-[#BBF7D0] via-[#22C55E] to-[#166534]', 'text-[#052E16]'),
      S('🏮', 'Lantern', 'from-[#DC2626] via-[#B91C1C] to-[#7F1D1D]', 'text-[#FDE68A]'),
      S('💎', 'Gem', 'from-[#7DD3FC] via-[#2563EB] to-[#1E3A8A]', 'text-white'),
      S('A', 'Ace', CARD_FACE, CARD_TEXT),
      S('K', 'King', CARD_FACE, 'text-[#8C1D18]'),
      S('Q', 'Queen', CARD_FACE, CARD_TEXT),
    ],
  },
  boxing: {
    key: 'boxing',
    effect: 'sparkle',
    tagline: 'Float like a butterfly — knock out a jackpot!',
    symbols: [
      S('🥊', 'Glove', 'from-[#FCA5A5] via-[#DC2626] to-[#7F1D1D]', 'text-white'),
      S('🏆', 'Trophy', 'from-[#F5DC8E] via-[#D9A73E] to-[#8E6A26]', 'text-[#3B2404]'),
      S('👑', 'Champion', 'from-[#FEF3C7] via-[#F59E0B] to-[#92400E]', 'text-[#451A03]'),
      S('🔔', 'Bell', 'from-[#FDE68A] via-[#D97706] to-[#92400E]', 'text-[#451A03]'),
      S('★', 'Star', 'from-[#F8F4EA] via-[#EFE6D2] to-[#D9C9A3]', 'text-[#B91C1C]'),
      S('A', 'Ace', CARD_FACE, CARD_TEXT),
      S('K', 'King', CARD_FACE, 'text-[#8C1D18]'),
      S('Q', 'Queen', CARD_FACE, CARD_TEXT),
    ],
  },
};

/** Pick the theme that matches a game title, in priority order. */
export function themeForTitle(title: string): GameTheme {
  const t = title.toLowerCase();
  if (/buffalo|tiger|lion|wolf|jungle|kong|island|hare|jaguar|bandito|leprechaun/.test(t)) return THEMES.jungle;
  if (/medusa|roma|hyper|charge|agent|wild ace|ace/.test(t)) return THEMES.zeus;
  if (/burst|candy|sugar|sweet|fiesta|pinata|bonanza/.test(t)) return THEMES.candy;
  if (/zeus|olympus|thunder|lightning|gate|starlight|princess|crown/.test(t)) return THEMES.zeus;
  if (/chinese|new year|cny|caishen|qilin|emperor|mahjong|bao boon|fa fa|chin shi|golden idol|garuda/.test(t)) return THEMES.cny;
  if (/dj|party|boom|music|samba/.test(t)) return THEMES.party;
  if (/pharaoh|egypt|pyramid|book of|tomb/.test(t)) return THEMES.egypt;
  if (/aztec|mayan|treasure of|empire/.test(t)) return THEMES.aztec;
  if (/dragon|hatch|phoenix/.test(t)) return THEMES.dragon;
  if (/neko|cat|maneki/.test(t)) return THEMES.neko;
  if (/fish|ocean|sea|shark|kraken|dinosaur|tycoon/.test(t)) return THEMES.ocean;
  if (/boxing|ring champion|muscle/.test(t)) return THEMES.boxing;
  if (/seven|classic|bar|coins|vault|bank|mint|rich|bounty|genie|ali baba|poker|gems|gem|diamond|fortune|gold|lucky|royal|mystic/.test(t)) return THEMES.fortune;
  return THEMES.fortune;
}

/**
 * Reel timing shared by every slot-style game, mirroring real casino
 * pacing: reels blur-spin together, then stop left-to-right with a thunk.
 * Turbo keeps roughly a third of the duration.
 */
export const SPIN_TIMING = {
  /** Total spin window (ms) before the first reel stops. */
  blurMs: 900,
  /** Gap between successive reel stops (ms). */
  reelGapMs: 320,
  /** Settle pause after the last reel lands (ms). */
  settleMs: 450,
} as const;

export function spinDurationMs(reelCount: number, turbo: boolean): number {
  const total = SPIN_TIMING.blurMs + SPIN_TIMING.reelGapMs * Math.max(0, reelCount - 1) + SPIN_TIMING.settleMs;
  return turbo ? Math.round(total / 3) : total;
}
