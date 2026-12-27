import { GameCategory, GameId } from '../types/casino';

export type WheelEngineMode = 'wheel_fortune' | 'wheel_diamond' | 'plinko' | 'keno' | 'scratch' | 'ladder';
export type ExtendedEngineMode = 'slot5x3' | 'dice' | 'flip' | 'duel' | 'shooter' | WheelEngineMode;

export const WHEEL_ENGINES: WheelEngineMode[] = ['wheel_fortune', 'wheel_diamond', 'plinko', 'keno', 'scratch', 'ladder'];
export const isWheelEngine = (mode: ExtendedEngineMode): mode is WheelEngineMode =>
  (WHEEL_ENGINES as string[]).includes(mode);

export type ExtendedArtGroup =
  | 'cards'
  | 'temple'
  | 'vault'
  | 'candy'
  | 'olympus'
  | 'party'
  | 'fishing'
  | 'mines';

export interface ExtendedGameDef {
  slug: string;
  title: string;
  provider: string;
  category: Exclude<GameCategory, 'all' | 'jili'>;
  isJili: boolean;
  engineMode: ExtendedEngineMode;
  baseGameId: GameId;
  maxMult: string;
  accentFrom: string;
  accentTo: string;
  accentText: string;
  symbols: [string, string, string, string, string];
  artGroup?: ExtendedArtGroup;
}

const PALETTES: Array<[string, string, string]> = [
  ['#3B1A12', '#170D0A', '#F5DC8E'],
  ['#0F3526', '#081812', '#6EE7B7'],
  ['#2A1E3E', '#120E1D', '#E9D5FF'],
  ['#0E384D', '#071B26', '#7DD3FC'],
  ['#3D2B0D', '#1A1308', '#FCD34D'],
  ['#3C1322', '#18090F', '#FBCFE8'],
  ['#1E293B', '#0B111B', '#E2E8F0'],
  ['#352315', '#160E09', '#FDBA74'],
];

const SLOT_SYMS: Array<[string, string, string, string, string]> = [
  ['A', 'K', 'Q', '★', '◆'],
  ['7', 'BAR', 'BELL', 'GEM', '★'],
  ['發', '中', '白', '萬', '金'],
  ['♛', '♠', '♥', '♦', '♣'],
  ['SUN', 'MASK', 'IDOL', 'COIN', 'A'],
  ['TIGER', 'LION', 'CROWN', 'GOLD', 'K'],
];

const JILI_SLOT_TITLES = [
  'Mega Ace', 'Ace Cascade Deluxe', 'Ace Cascade Jackpot', 'Ace Cascade 2 Stack',
  'Triple Gems 2', 'Triple Gems 3', 'Fortune Garuda 500', 'Golden Bank 2',
  'Fortune Coins', 'Ring Champion Deluxe', 'Golden Dynasty 2', 'Ali Baba',
  'Chin Shi Huang', 'Pharaoh Treasure', 'Lucky Goldbricks', 'Crazy Seven',
  'Hyper Burst', 'Charge Buffalo', 'Roma X', 'Medusa',
  'Fa Fa Fa', 'Agent Ace', 'Wild Ace', 'Samba Gold',
  'Jungle King', 'Mayan Empire', 'Book of Gold', 'Party Night', 'Bao Boon Chin',
];

const FACHAI_STYLE_TITLES = [
  'Sugar Bang Bang 2', 'DJ Boom Boom', 'Super Elements 2', 'Muscle Fortune Cat',
  'Kong Island', 'Revolver Hare', 'Open Vault', 'Bad Rich Wolf',
  'Golden Idol', 'Golden Genie', 'Jungle Bang Bang', 'Poker Win Club',
  'Catla Machine', 'Wild Bounty 2',
];

const CLASSIC_SLOT_TITLES = [
  'Olympus Gates', 'Candy Rush 1000', 'Sweet Fiesta 1000', 'Starlight Crown',
  'Lucky Diamond 20k', 'Dragon Gems Wild', 'Super Coins', 'Pinata Jackpot',
  'Mahjong Wins', 'Gates of Gold', 'Sweet Bonanza Club', 'Starlight Princess',
  'Zeus Thunder', 'Jade Dragon', 'Emperor Fortune', 'Tiger Wealth',
  'Phoenix Rising', 'Lucky Neko', 'Caishen Wins', 'Ways of Qilin',
  'Ganesha Gold', 'Wild Bandito', 'Treasure of Aztec', 'Candy Burst',
  'Gem Saviour', 'Leprechaun Riches', 'Dragon Hatch', 'Mystic Fortune', 'Royal Mint',
];

const ARCADE_TITLES: Array<{ title: string; mode: ExtendedEngineMode; jili: boolean; max: string }> = [
  { title: 'Aviator Skies', mode: 'dice', jili: true, max: '50×' },
  { title: 'Spaceman X', mode: 'dice', jili: true, max: '50×' },
  { title: 'JetX Turbo', mode: 'dice', jili: false, max: '50×' },
  { title: 'Plinko Brass', mode: 'plinko', jili: true, max: '25×' },
  { title: 'Dice Classic', mode: 'dice', jili: true, max: '20×' },
  { title: 'Coin Flip Royale', mode: 'flip', jili: true, max: '2×' },
  { title: 'Hi-Lo Tower', mode: 'duel', jili: true, max: '10×' },
  { title: 'Keno Gold', mode: 'keno', jili: false, max: '17,732×' },
  { title: 'Scratch Rvision', mode: 'scratch', jili: false, max: '75×' },
  { title: 'Wheel of Fortune', mode: 'wheel_fortune', jili: true, max: '25×' },
  { title: 'Penalty Shootout', mode: 'flip', jili: false, max: '2×' },
  { title: 'Goal Rush', mode: 'flip', jili: false, max: '2×' },
  { title: 'Triple Dice', mode: 'dice', jili: true, max: '20×' },
  { title: 'Tower Climb', mode: 'dice', jili: true, max: '20×' },
  { title: 'Diamond Rush', mode: 'wheel_diamond', jili: true, max: '25×' },
  { title: 'Bomb Defusal', mode: 'flip', jili: true, max: '2×' },
  { title: 'Speed Crash', mode: 'dice', jili: false, max: '50×' },
  { title: 'Multiplier Ladder', mode: 'ladder', jili: true, max: '25×' },
  { title: 'Parity Roll', mode: 'flip', jili: false, max: '2×' },
  { title: 'Number Guess', mode: 'dice', jili: false, max: '20×' },
];

const FISHING_TITLES = [
  'Bombing Fishing', 'All-Star Fishing', 'Jackpot Fishing', 'Mega Fishing',
  'Royal Fishing', 'Dinosaur Tycoon', 'Happy Fishing', 'Dragon Fortune',
  'Boom Legend', 'Deep Sea Vault', 'Golden Shark', 'Kraken Hunt',
];

const TABLE_TITLES: Array<{ title: string; base: GameId; max: string }> = [
  { title: 'Speed Baccarat', base: 'baccarat', max: '8×' },
  { title: 'No-Comm Baccarat', base: 'baccarat', max: '8×' },
  { title: 'VIP Blackjack', base: 'blackjack', max: '2.5×' },
  { title: 'Spanish 21', base: 'blackjack', max: '2.5×' },
  { title: 'Single-Deck 21', base: 'blackjack', max: '2.5×' },
  { title: 'French Roulette', base: 'roulette', max: '35×' },
  { title: 'Lightning Roulette', base: 'roulette', max: '35×' },
  { title: 'Turbo Roulette', base: 'roulette', max: '35×' },
  { title: 'Mini Roulette', base: 'roulette', max: '12×' },
  { title: 'Dragon Phoenix', base: 'dragon_tiger', max: '10×' },
  { title: 'Sic Bo Classic', base: 'color_game', max: '15×' },
  { title: 'Super Sic Bo', base: 'color_game', max: '20×' },
  { title: 'Andar Bahar', base: 'dragon_tiger', max: '10×' },
  { title: 'Teen Patti', base: 'dragon_tiger', max: '10×' },
  { title: 'Three-Card Poker', base: 'highlow', max: '10×' },
  { title: 'Caribbean Stud', base: 'highlow', max: '10×' },
];

function toSlug(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

const SLOTS_BASES: GameId[] = [
  'super_ace', 'fortune_gems', 'money_coming', 'boxing_king', 'golden_empire', 'mahjong_ways',
];

export const EXTENDED_GAMES: ExtendedGameDef[] = [
  ...JILI_SLOT_TITLES.map((title, idx) => {
    const pal = PALETTES[idx % PALETTES.length];
    const artGroup: ExtendedArtGroup = /bank|vault|coin|goldbrick/i.test(title)
      ? 'vault'
      : /ace|poker|seven/i.test(title)
      ? 'cards'
      : 'temple';
    return {
      slug: toSlug(title),
      title,
      provider: 'JILI Studio',
      category: 'slots' as const,
      isJili: true,
      engineMode: 'slot5x3' as const,
      baseGameId: SLOTS_BASES[idx % SLOTS_BASES.length],
      maxMult: idx % 3 === 0 ? '10,000×' : idx % 3 === 1 ? '2,000×' : '1,500×',
      accentFrom: pal[0],
      accentTo: pal[1],
      accentText: pal[2],
      symbols: SLOT_SYMS[idx % SLOT_SYMS.length],
      artGroup,
    };
  }),
  ...FACHAI_STYLE_TITLES.map((title, idx) => {
    const pal = PALETTES[(idx + 2) % PALETTES.length];
    const artGroup: ExtendedArtGroup = /sugar|bang|candy/i.test(title)
      ? 'candy'
      : /dj|party|boom/i.test(title)
      ? 'party'
      : /vault|catla|coin|bounty/i.test(title)
      ? 'vault'
      : /poker/i.test(title)
      ? 'cards'
      : 'temple';
    return {
      slug: toSlug(title),
      title,
      provider: 'FaChai Style',
      category: 'slots' as const,
      isJili: true,
      engineMode: 'slot5x3' as const,
      baseGameId: SLOTS_BASES[(idx + 1) % SLOTS_BASES.length],
      maxMult: idx % 2 === 0 ? '10,000×' : '5,000×',
      accentFrom: pal[0],
      accentTo: pal[1],
      accentText: pal[2],
      symbols: SLOT_SYMS[(idx + 3) % SLOT_SYMS.length],
      artGroup,
    };
  }),
  ...CLASSIC_SLOT_TITLES.map((title, idx) => {
    const pal = PALETTES[(idx + 3) % PALETTES.length];
    const artGroup: ExtendedArtGroup = /candy|sweet|fiesta|pinata/i.test(title)
      ? 'candy'
      : /olympus|gate|zeus|starlight|princess|crown/i.test(title)
      ? 'olympus'
      : /coin|mint|diamond|gem/i.test(title)
      ? 'vault'
      : 'temple';
    return {
      slug: toSlug(title),
      title,
      provider: 'Rvision Originals',
      category: 'slots' as const,
      isJili: false,
      engineMode: 'slot5x3' as const,
      baseGameId: SLOTS_BASES[(idx + 2) % SLOTS_BASES.length],
      maxMult: idx % 2 === 0 ? '15,000×' : '2,500×',
      accentFrom: pal[0],
      accentTo: pal[1],
      accentText: pal[2],
      symbols: SLOT_SYMS[(idx + 1) % SLOT_SYMS.length],
      artGroup,
    };
  }),
  ...ARCADE_TITLES.map((item, idx) => {
    const pal = PALETTES[(idx + 5) % PALETTES.length];
    return {
      slug: toSlug(item.title),
      title: item.title,
      provider: item.jili ? 'JILI Studio' : 'Rvision Arcade',
      category: 'arcade' as const,
      isJili: item.jili,
      engineMode: item.mode,
      baseGameId: (item.mode === 'dice' ? 'limbo' : isWheelEngine(item.mode) ? 'roulette' : 'highlow') as GameId,
      maxMult: item.max,
      accentFrom: pal[0],
      accentTo: pal[1],
      accentText: pal[2],
      symbols: ['★', '◆', '▲', '●', '✦'] as [string, string, string, string, string],
    };
  }),
  ...FISHING_TITLES.map((title, idx) => {
    return {
      slug: toSlug(title),
      title,
      provider: 'JILI Studio',
      category: 'fishing' as const,
      isJili: true,
      engineMode: 'shooter' as const,
      baseGameId: 'fishing' as GameId,
      maxMult: idx % 2 === 0 ? '60×' : '100×',
      accentFrom: '#0E4B68',
      accentTo: '#04141F',
      accentText: idx % 2 === 0 ? '#7DD3FC' : '#F5DC8E',
      symbols: ['🐟', '🐡', '🦈', '🐙', '👑'] as [string, string, string, string, string],
    };
  }),
  ...TABLE_TITLES.map((item, idx) => {
    const pal = idx % 2 === 0 ? ['#0E3B2B', '#081D15', '#F5DC8E'] : ['#2B1818', '#140B0B', '#FCA5A5'];
    return {
      slug: toSlug(item.title),
      title: item.title,
      provider: 'Live Table',
      category: 'tables' as const,
      isJili: false,
      engineMode: 'duel' as const,
      baseGameId: item.base,
      maxMult: item.max,
      accentFrom: pal[0],
      accentTo: pal[1],
      accentText: pal[2],
      symbols: ['A♠', 'K♥', 'Q♦', 'J♣', '★'] as [string, string, string, string, string],
    };
  }),
];

export const TOTAL_CATALOG_COUNT = 16 + EXTENDED_GAMES.length; // 136 games
