import { FairRng } from './provablyFair';
import { roundChips } from '../types/casino';

export type SuperAceSymbol =
  | 'A'
  | 'K'
  | 'Q'
  | 'J'
  | 'spade'
  | 'heart'
  | 'diamond'
  | 'club'
  | 'scatter'
  | 'joker_little'
  | 'joker_big';

export interface SuperAceCell {
  id: string;
  symbol: SuperAceSymbol;
  isGolden: boolean;
}

export type SuperAceGrid = SuperAceCell[][]; // [col 0..4][row 0..3]

export interface SuperAceWinLine {
  symbol: SuperAceSymbol;
  count: number; // 3, 4, or 5 reels
  ways: number;
  basePayout: number;
  positions: Array<[number, number]>; // [col, row]
}

export interface SuperAceCascadeStep {
  gridBefore: SuperAceGrid;
  wins: SuperAceWinLine[];
  multiplier: number;
  stepWin: number;
  eliminatedKeys: string[]; // "col-row"
  goldenToJokerKeys: Array<{ col: number; row: number; joker: 'joker_little' | 'joker_big' }>;
  bigJokerClones: Array<{ col: number; row: number }>;
  gridAfter: SuperAceGrid;
}

export type JackpotTier = 'MINI' | 'MINOR' | 'MAJOR' | 'GRAND';

export interface JackpotWin {
  tier: JackpotTier;
  amount: number;
}

export interface SuperAceSpinResult {
  steps: SuperAceCascadeStep[];
  finalGrid: SuperAceGrid;
  totalWin: number;
  scatterCount: number;
  triggeredFreeSpins: number;
  jackpotWin: JackpotWin | null;
  maxMultiplierReached: number;
  resultDetail: string;
}

export const SUPER_ACE_COLS = 5;
export const SUPER_ACE_ROWS = 4;
export const BASE_MULTIPLIERS = [1, 2, 3, 5] as const;
export const FREE_MULTIPLIERS = [2, 4, 6, 10] as const;

export const SUPER_ACE_PAYTABLE: Record<
  Exclude<SuperAceSymbol, 'scatter' | 'joker_little' | 'joker_big'>,
  [number, number, number] // [3-of-a-kind, 4-of-a-kind, 5-of-a-kind] as multiple of bet
> = {
  A: [0.5, 1.5, 2.5],
  K: [0.4, 1.2, 2.0],
  Q: [0.3, 0.9, 1.5],
  J: [0.2, 0.6, 1.0],
  spade: [0.15, 0.3, 0.5],
  heart: [0.15, 0.3, 0.5],
  diamond: [0.1, 0.2, 0.4],
  club: [0.1, 0.2, 0.4],
};

export const REGULAR_SYMBOLS: Array<
  Exclude<SuperAceSymbol, 'scatter' | 'joker_little' | 'joker_big'>
> = ['A', 'K', 'Q', 'J', 'spade', 'heart', 'diamond', 'club'];

// Weighted symbol reel strips for balanced RTP & frequent thrilling cascades
const REEL_WEIGHTS: Array<{ symbol: SuperAceSymbol; weight: number }> = [
  { symbol: 'A', weight: 10 },
  { symbol: 'K', weight: 12 },
  { symbol: 'Q', weight: 14 },
  { symbol: 'J', weight: 16 },
  { symbol: 'spade', weight: 18 },
  { symbol: 'heart', weight: 18 },
  { symbol: 'diamond', weight: 20 },
  { symbol: 'club', weight: 20 },
  { symbol: 'scatter', weight: 3.5 },
];

const TOTAL_WEIGHT = REEL_WEIGHTS.reduce((sum, r) => sum + r.weight, 0);

export interface JackpotConfig {
  tier: JackpotTier;
  minBet: number;
  baseMultiplier: number;
  seedFloor: number;
}

export const JACKPOT_CONFIGS: JackpotConfig[] = [
  { tier: 'GRAND', minBet: 40, baseMultiplier: 1250, seedFloor: 50000 },
  { tier: 'MAJOR', minBet: 20, baseMultiplier: 375, seedFloor: 15000 },
  { tier: 'MINOR', minBet: 5, baseMultiplier: 125, seedFloor: 3125 },
  { tier: 'MINI', minBet: 1, baseMultiplier: 25, seedFloor: 312.5 },
];

export function getJackpotValue(tier: JackpotTier, bet: number, poolBoost = 0): number {
  const cfg = JACKPOT_CONFIGS.find((c) => c.tier === tier)!;
  const scaled = Math.max(cfg.seedFloor, cfg.baseMultiplier * Math.max(bet, cfg.minBet));
  return roundChips(scaled + poolBoost * (cfg.baseMultiplier / 250));
}

export function isJackpotUnlocked(tier: JackpotTier, bet: number): boolean {
  const cfg = JACKPOT_CONFIGS.find((c) => c.tier === tier)!;
  return bet >= cfg.minBet;
}

let cellSeq = 0;
function makeCell(symbol: SuperAceSymbol, isGolden: boolean): SuperAceCell {
  cellSeq += 1;
  return { id: `c_${cellSeq}`, symbol, isGolden };
}

function cloneGrid(grid: SuperAceGrid): SuperAceGrid {
  return grid.map((col) => col.map((cell) => ({ ...cell })));
}

async function pickSymbol(rng: FairRng, allowScatter: boolean): Promise<SuperAceSymbol> {
  const f = await rng.nextFloat();
  let target = f * TOTAL_WEIGHT;
  for (const item of REEL_WEIGHTS) {
    if (!allowScatter && item.symbol === 'scatter') continue;
    target -= item.weight;
    if (target <= 0) return item.symbol;
  }
  return 'club';
}

export async function generateInitialGrid(
  rng: FairRng,
  forceThreeScatters = false
): Promise<SuperAceGrid> {
  const grid: SuperAceGrid = [];
  for (let col = 0; col < SUPER_ACE_COLS; col++) {
    const column: SuperAceCell[] = [];
    let colHasScatter = false;
    for (let row = 0; row < SUPER_ACE_ROWS; row++) {
      let sym = await pickSymbol(rng, !colHasScatter && !forceThreeScatters);
      if (sym === 'scatter') colHasScatter = true;
      // Golden cards appear exclusively on middle reels (cols 1, 2, 3)
      const canBeGold = col >= 1 && col <= 3 && sym !== 'scatter';
      const goldRoll = canBeGold ? await rng.nextFloat() : 1;
      const isGolden = canBeGold && goldRoll < 0.19;
      column.push(makeCell(sym, isGolden));
    }
    grid.push(column);
  }

  if (forceThreeScatters) {
    const chosenCols = (await rng.shuffle([0, 1, 2, 3, 4])).slice(0, 3);
    for (const c of chosenCols) {
      const r = await rng.nextInt(SUPER_ACE_ROWS);
      grid[c][r] = makeCell('scatter', false);
    }
  }

  return grid;
}

export function createPreviewGrid(): SuperAceGrid {
  const layout: Array<Array<[SuperAceSymbol, boolean]>> = [
    [['A', false], ['A', false], ['K', false], ['Q', false]],
    [['K', true], ['K', false], ['A', true], ['J', false]],
    [['Q', false], ['joker_big', false], ['Q', true], ['spade', false]],
    [['J', false], ['Q', true], ['J', false], ['heart', false]],
    [['spade', false], ['spade', false], ['A', false], ['scatter', false]],
  ];
  return layout.map((col) => col.map(([sym, gold]) => makeCell(sym, gold)));
}

function isWild(symbol: SuperAceSymbol): boolean {
  return symbol === 'joker_little' || symbol === 'joker_big';
}

function evaluateWays(grid: SuperAceGrid, bet: number): SuperAceWinLine[] {
  const wins: SuperAceWinLine[] = [];

  for (const target of REGULAR_SYMBOLS) {
    const colMatches: number[][] = [];
    for (let c = 0; c < SUPER_ACE_COLS; c++) {
      const rows: number[] = [];
      for (let r = 0; r < SUPER_ACE_ROWS; r++) {
        const s = grid[c][r].symbol;
        if (s === target || isWild(s)) {
          rows.push(r);
        }
      }
      if (rows.length === 0) break;
      colMatches.push(rows);
    }

    if (colMatches.length >= 3) {
      const count = colMatches.length;
      const ways = colMatches.reduce((acc, rList) => acc * rList.length, 1);
      const mult = SUPER_ACE_PAYTABLE[target][count - 3];
      const basePayout = roundChips(bet * mult * ways);
      const positions: Array<[number, number]> = [];
      colMatches.forEach((rList, c) => {
        rList.forEach((r) => positions.push([c, r]));
      });
      wins.push({ symbol: target, count, ways, basePayout, positions });
    }
  }

  return wins;
}

export async function runSuperAceSpin(
  rng: FairRng,
  bet: number,
  isFreeGame: boolean,
  forceBuyBonus = false,
  poolBoost = 0
): Promise<SuperAceSpinResult> {
  const multipliers = isFreeGame ? FREE_MULTIPLIERS : BASE_MULTIPLIERS;
  let currentGrid = await generateInitialGrid(rng, forceBuyBonus);
  const steps: SuperAceCascadeStep[] = [];
  let totalWin = 0;
  let comboIdx = 0;
  let maxMultiplierReached: number = multipliers[0];

  const MAX_CASCADES = 10;
  for (let loop = 0; loop < MAX_CASCADES; loop++) {
    const wins = evaluateWays(currentGrid, bet);
    if (wins.length === 0) break;

    const multiplier = multipliers[Math.min(comboIdx, multipliers.length - 1)];
    if (multiplier > maxMultiplierReached) maxMultiplierReached = multiplier;

    const rawWin = wins.reduce((sum, w) => sum + w.basePayout, 0);
    const stepWin = roundChips(rawWin * multiplier);
    totalWin = roundChips(totalWin + stepWin);

    const gridBefore = cloneGrid(currentGrid);
    const winningKeys = new Set<string>();
    wins.forEach((w) => w.positions.forEach(([c, r]) => winningKeys.add(`${c}-${r}`)));

    const eliminatedKeys: string[] = [];
    const goldenToJokerKeys: Array<{
      col: number;
      row: number;
      joker: 'joker_little' | 'joker_big';
    }> = [];
    const bigJokerClones: Array<{ col: number; row: number }> = [];

    const nextGrid = cloneGrid(currentGrid);

    for (const key of winningKeys) {
      const [c, r] = key.split('-').map(Number);
      const cell = nextGrid[c][r];
      if (cell.isGolden) {
        const bigRoll = await rng.nextFloat();
        const joker: 'joker_little' | 'joker_big' =
          bigRoll < 0.34 ? 'joker_big' : 'joker_little';
        nextGrid[c][r] = makeCell(joker, false);
        goldenToJokerKeys.push({ col: c, row: r, joker });
      } else {
        eliminatedKeys.push(key);
        (nextGrid[c][r] as SuperAceCell | null) = null;
      }
    }

    // Apply Big Joker wild cloning onto random non-scatter positions on reels 1..4
    for (const transformed of goldenToJokerKeys) {
      if (transformed.joker === 'joker_big') {
        const cloneCount = 1 + (await rng.nextInt(3));
        const candidates: Array<[number, number]> = [];
        for (let cc = 1; cc < SUPER_ACE_COLS; cc++) {
          for (let rr = 0; rr < SUPER_ACE_ROWS; rr++) {
            const target = nextGrid[cc][rr] as SuperAceCell | null;
            if (target && target.symbol !== 'scatter' && !isWild(target.symbol)) {
              candidates.push([cc, rr]);
            }
          }
        }
        const picked = (await rng.shuffle(candidates)).slice(0, cloneCount);
        for (const [cc, rr] of picked) {
          nextGrid[cc][rr] = makeCell('joker_little', false);
          bigJokerClones.push({ col: cc, row: rr });
        }
      }
    }

    // Collapse reels downward and drop fresh cards from top
    for (let c = 0; c < SUPER_ACE_COLS; c++) {
      const surviving: SuperAceCell[] = [];
      for (let r = SUPER_ACE_ROWS - 1; r >= 0; r--) {
        const cell = nextGrid[c][r] as SuperAceCell | null;
        if (cell !== null) surviving.unshift(cell);
      }
      const missing = SUPER_ACE_ROWS - surviving.length;
      const newTop: SuperAceCell[] = [];
      for (let i = 0; i < missing; i++) {
        const sym = await pickSymbol(rng, false);
        const canBeGold = c >= 1 && c <= 3;
        const isGolden = canBeGold && (await rng.nextFloat()) < 0.16;
        newTop.push(makeCell(sym, isGolden));
      }
      nextGrid[c] = [...newTop, ...surviving];
    }

    steps.push({
      gridBefore,
      wins,
      multiplier,
      stepWin,
      eliminatedKeys,
      goldenToJokerKeys,
      bigJokerClones,
      gridAfter: cloneGrid(nextGrid),
    });

    currentGrid = nextGrid;
    comboIdx += 1;
  }

  // Count Scatters on final grid
  let scatterCount = 0;
  for (let c = 0; c < SUPER_ACE_COLS; c++) {
    for (let r = 0; r < SUPER_ACE_ROWS; r++) {
      if (currentGrid[c][r].symbol === 'scatter') scatterCount += 1;
    }
  }
  const triggeredFreeSpins =
    scatterCount >= 3 ? (isFreeGame ? 5 : 10) : 0;

  // Jackpot Legend check (provably fair roll against unlocked tiers)
  let jackpotWin: JackpotWin | null = null;
  if (!isFreeGame && !forceBuyBonus) {
    const jpRoll = await rng.nextFloat();
    if (jpRoll < 0.0002 && isJackpotUnlocked('GRAND', bet)) {
      jackpotWin = { tier: 'GRAND', amount: getJackpotValue('GRAND', bet, poolBoost) };
    } else if (jpRoll < 0.001 && isJackpotUnlocked('MAJOR', bet)) {
      jackpotWin = { tier: 'MAJOR', amount: getJackpotValue('MAJOR', bet, poolBoost) };
    } else if (jpRoll < 0.0038 && isJackpotUnlocked('MINOR', bet)) {
      jackpotWin = { tier: 'MINOR', amount: getJackpotValue('MINOR', bet, poolBoost) };
    } else if (jpRoll < 0.011 && isJackpotUnlocked('MINI', bet)) {
      jackpotWin = { tier: 'MINI', amount: getJackpotValue('MINI', bet, poolBoost) };
    }
    if (jackpotWin) {
      totalWin = roundChips(totalWin + jackpotWin.amount);
    }
  }

  const detailParts: string[] = [];
  if (steps.length > 0) detailParts.push(`${steps.length} cascade${steps.length > 1 ? 's' : ''}`);
  if (maxMultiplierReached > multipliers[0]) detailParts.push(`max x${maxMultiplierReached}`);
  if (triggeredFreeSpins > 0) detailParts.push(`+${triggeredFreeSpins} Free Games`);
  if (jackpotWin) detailParts.push(`${jackpotWin.tier} Jackpot`);
  if (detailParts.length === 0) detailParts.push('No winning ways');

  return {
    steps,
    finalGrid: currentGrid,
    totalWin: roundChips(totalWin),
    scatterCount,
    triggeredFreeSpins,
    jackpotWin,
    maxMultiplierReached,
    resultDetail: detailParts.join(' · ').slice(0, 120),
  };
}
