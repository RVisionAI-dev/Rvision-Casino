/**
 * Wheel-game math: one source of truth for what the player sees, what they are paid
 * and the odds shown in each game.
 *
 * Rules every engine here follows:
 *  - The RNG picks the visible outcome first (segment, bucket, draw, card, rung).
 *  - Payout = bet x the multiplier that is printed on that visible outcome. Nothing else
 *    (no hidden scaling factor) ever changes the payout.
 *  - Probabilities and RTP shown in the Rules panel are computed from the exact same
 *    weights that drive the RNG.
 */

export type EngineKind =
  | 'wheel_fortune'
  | 'wheel_diamond'
  | 'plinko'
  | 'keno'
  | 'scratch'
  | 'ladder';

export const round2 = (v: number) => Math.round(v * 100) / 100;

/** Payout for a visible multiplier, with the per-game max-win cap (0 = no cap). */
export function payoutFor(bet: number, mult: number, maxWin = 0): { payout: number; capped: boolean } {
  const raw = round2(bet * mult);
  if (maxWin > 0 && raw > maxWin) return { payout: round2(maxWin), capped: true };
  return { payout: raw, capped: false };
}

export type ResultTier = 'jackpot' | 'mega' | 'big' | 'win' | 'push' | 'loss';

export function tierFor(payout: number, bet: number): ResultTier {
  if (payout > 0 && payout >= bet * 25) return 'jackpot';
  if (payout >= bet * 10) return 'mega';
  if (payout >= bet * 5) return 'big';
  if (payout > bet) return 'win';
  if (payout === bet && bet > 0) return 'push';
  return 'loss';
}

/** Pick an index from a weighted list using a uniform float in [0, 1). */
export function pickWeighted(roll: number, weights: number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let target = Math.min(Math.max(roll, 0), 0.9999999999) * total;
  for (let i = 0; i < weights.length; i++) {
    target -= weights[i];
    if (target < 0) return i;
  }
  return weights.length - 1;
}

export function expectedValue(mults: number[], weights: number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return 0;
  return mults.reduce((acc, m, i) => acc + m * weights[i], 0) / total;
}

/* ------------------------------------------------------------------ */
/* Weighted wheel (Wheel of Fortune, Diamond Rush)                     */
/* ------------------------------------------------------------------ */

export interface WheelFace {
  id: string;
  label: string;
  mult: number;
  /** Fixed weight for paying faces. Blank faces get a solved weight. */
  weight: number;
  kind: 'blank' | 'low' | 'mid' | 'high' | 'jackpot';
  color: string;
  ink: string;
  icon?: string;
}

export interface SolvedWheel {
  faces: WheelFace[];
  weights: number[];
  totalWeight: number;
  rtp: number;
  blankChance: number;
  maxMult: number;
  /** faces[i].chance */
  chances: number[];
}

/**
 * Gives blank faces weights so that theoretical RTP lands on the target, then reports
 * the exact RTP of the resulting wheel.
 */
export function solveWheel(faces: WheelFace[], targetRtp: number): SolvedWheel {
  const target = Math.max(0.5, Math.min(0.99, targetRtp / 100));
  const paying = faces.filter((f) => f.mult > 0);
  const blanks = faces.filter((f) => f.mult <= 0);
  const payingSum = paying.reduce((a, f) => a + f.weight, 0);
  const payingEV = paying.reduce((a, f) => a + f.weight * f.mult, 0);
  const blankCount = Math.max(1, blanks.length);
  const desiredBlank = payingEV / target - payingSum;
  const totalBlank = Math.max(blankCount, Math.round(desiredBlank));
  const per = Math.floor(totalBlank / blankCount);
  const remainder = totalBlank - per * blankCount;
  let b = 0;
  const weights = faces.map((f) => {
    if (f.mult > 0) return f.weight;
    const extra = b < remainder ? 1 : 0;
    b += 1;
    return per + extra;
  });
  const totalWeight = weights.reduce((a, w) => a + w, 0);
  const rtp = expectedValue(faces.map((f) => f.mult), weights);
  const blankChance = faces.reduce((a, f, i) => a + (f.mult > 0 ? 0 : weights[i]), 0) / totalWeight;
  return {
    faces,
    weights,
    totalWeight,
    rtp,
    blankChance,
    maxMult: Math.max(...faces.map((f) => f.mult)),
    chances: weights.map((w) => w / totalWeight),
  };
}

/* ------------------------- Wheel of Fortune ----------------------- */

const FORTUNE_FACES: WheelFace[] = (
  [
  { id: 'w25', label: '×25', mult: 25, weight: 1, kind: 'jackpot', color: '#7A1414', ink: '#FFE9A8', icon: '♛' },
  { id: 'w0', label: 'Fortune', mult: 0, weight: 1, kind: 'blank', color: '#111111', ink: '#6B6B6B' },
  { id: 'w10', label: '×10', mult: 10, weight: 2, kind: 'high', color: '#2B0A0A', ink: '#FFD37A', icon: '✦' },
  { id: 'w0', label: 'Fortune', mult: 0, weight: 1, kind: 'blank', color: '#0F0F0F', ink: '#6B6B6B' },
  { id: 'w5', label: '×5', mult: 5, weight: 4, kind: 'high', color: '#5E1010', ink: '#FFE9A8', icon: '★' },
  { id: 'w0', label: 'Fortune', mult: 0, weight: 1, kind: 'blank', color: '#111111', ink: '#6B6B6B' },
  { id: 'w3', label: '×3', mult: 3, weight: 6, kind: 'mid', color: '#8A1A1A', ink: '#FFF3C4', icon: '◆' },
  { id: 'w0', label: 'Fortune', mult: 0, weight: 1, kind: 'blank', color: '#0F0F0F', ink: '#6B6B6B' },
  { id: 'w2', label: '×2', mult: 2, weight: 10, kind: 'mid', color: '#A12A1E', ink: '#FFF3C4', icon: '◆' },
  { id: 'w0', label: 'Fortune', mult: 0, weight: 1, kind: 'blank', color: '#111111', ink: '#6B6B6B' },
  { id: 'w15', label: '×1.5', mult: 1.5, weight: 12, kind: 'low', color: '#C9A25B', ink: '#241A05', icon: '●' },
  { id: 'w0', label: 'Fortune', mult: 0, weight: 1, kind: 'blank', color: '#0F0F0F', ink: '#6B6B6B' },
  { id: 'w1', label: '×1', mult: 1, weight: 16, kind: 'low', color: '#E2C072', ink: '#241A05', icon: '●' },
  { id: 'w0', label: 'Fortune', mult: 0, weight: 1, kind: 'blank', color: '#111111', ink: '#6B6B6B' },
  { id: 'w05', label: '×0.5', mult: 0.5, weight: 20, kind: 'low', color: '#F0D68E', ink: '#241A05', icon: '●' },
  { id: 'w0', label: 'Fortune', mult: 0, weight: 1, kind: 'blank', color: '#0F0F0F', ink: '#6B6B6B' },
  ] as Array<Omit<WheelFace, 'icon'> & { icon?: string }>
).map((f, i) => ({ ...f, id: f.id === 'w0' ? `w0_${i}` : f.id }));

export const fortuneWheel = (targetRtp: number) => solveWheel(FORTUNE_FACES, targetRtp);

/* ---------------------------- Diamond Rush ------------------------ */

const DIAMOND_FACES: WheelFace[] = [
  { id: 'giant', label: '×25', mult: 25, weight: 1, kind: 'jackpot', color: '#0B3B5C', ink: '#E0F7FF', icon: '💎' },
  { id: 'rock0', label: 'Rock', mult: 0, weight: 1, kind: 'blank', color: '#2A2724', ink: '#7C746B' },
  { id: 'diamond', label: '×10', mult: 10, weight: 2, kind: 'high', color: '#BFF3FF', ink: '#0B3B5C', icon: '♦' },
  { id: 'rock1', label: 'Rock', mult: 0, weight: 1, kind: 'blank', color: '#24211E', ink: '#7C746B' },
  { id: 'ruby', label: '×5', mult: 5, weight: 4, kind: 'high', color: '#C81E4A', ink: '#FFE1EA', icon: '♥' },
  { id: 'rock2', label: 'Rock', mult: 0, weight: 1, kind: 'blank', color: '#2A2724', ink: '#7C746B' },
  { id: 'emerald', label: '×3', mult: 3, weight: 6, kind: 'mid', color: '#0F8A5F', ink: '#D9FFF0', icon: '◆' },
  { id: 'rock3', label: 'Rock', mult: 0, weight: 1, kind: 'blank', color: '#24211E', ink: '#7C746B' },
  { id: 'amethyst', label: '×2', mult: 2, weight: 10, kind: 'mid', color: '#7C3AED', ink: '#F3E8FF', icon: '◆' },
  { id: 'rock4', label: 'Rock', mult: 0, weight: 1, kind: 'blank', color: '#2A2724', ink: '#7C746B' },
  { id: 'sapphire', label: '×1', mult: 1, weight: 14, kind: 'low', color: '#1D4ED8', ink: '#DBEAFE', icon: '◆' },
  { id: 'rock5', label: 'Rock', mult: 0, weight: 1, kind: 'blank', color: '#24211E', ink: '#7C746B' },
  { id: 'quartz', label: '×0.5', mult: 0.5, weight: 18, kind: 'low', color: '#E5E7EB', ink: '#1F2937', icon: '◆' },
  { id: 'rock6', label: 'Rock', mult: 0, weight: 1, kind: 'blank', color: '#2A2724', ink: '#7C746B' },
];

export const diamondWheel = (targetRtp: number) => solveWheel(DIAMOND_FACES, targetRtp);

/* ------------------------------- Plinko --------------------------- */

export interface PlinkoTable {
  rows: number;
  mults: number[];
  weights: number[];
  totalWeight: number;
  rtp: number;
  maxMult: number;
  chances: number[];
}

function binomial(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

/**
 * Classic plinko buckets. Bucket multipliers are fixed; bucket weights are solved with an
 * edge factor so the ball drifts to the centre buckets at the rate that gives the target RTP.
 */
export function solvePlinko(mults: number[], rows: number, targetRtp: number): PlinkoTable {
  const target = Math.max(0.5, Math.min(0.99, targetRtp / 100));
  const center = (mults.length - 1) / 2;
  const base = mults.map((_, i) => binomial(rows, i));
  const evAt = (edge: number) =>
    expectedValue(mults, base.map((b, i) => b * Math.pow(edge, Math.abs(i - center))));
  let lo = 0.0001;
  let hi = 1;
  // EV grows monotonically with the edge factor; find where EV = target.
  if (evAt(hi) < target) {
    // Extremely low target: edges nearly impossible.
    hi = 1;
  }
  for (let iter = 0; iter < 80; iter++) {
    const mid = (lo + hi) / 2;
    if (evAt(mid) < target) lo = mid;
    else hi = mid;
  }
  const edge = (lo + hi) / 2;
  const SCALE = 1_000_000;
  const weights = base.map((b, i) => Math.max(1, Math.round(b * Math.pow(edge, Math.abs(i - center)) * SCALE)));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  return {
    rows,
    mults,
    weights,
    totalWeight,
    rtp: expectedValue(mults, weights),
    maxMult: Math.max(...mults),
    chances: weights.map((w) => w / totalWeight),
  };
}

export const PLINKO_MULTS = [25, 10, 5, 3, 2, 1.5, 0.5, 1.5, 2, 3, 5, 10, 25];
export const plinkoTable = (targetRtp: number) => solvePlinko(PLINKO_MULTS, 12, targetRtp);

/** Uniform path with exactly `rights` right-turns out of `rows` (Fisher-Yates with rng floats). */
export function plinkoPath(rows: number, rights: number, floats: number[]): boolean[] {
  const arr = Array.from({ length: rows }, (_, i) => i < rights);
  let f = 0;
  for (let i = arr.length - 1; i > 0; i--) {
    const r = floats[f++] ?? 0.5;
    const j = Math.floor(r * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* -------------------------------- Keno ---------------------------- */

export const KENO_PICKS = [1, 2, 3, 4, 5, 6, 8, 10];
export const KENO_MAX = 80;
export const KENO_DRAWS = 20;

const KENO_BASE: Record<number, Record<number, number>> = {
  1: { 1: 3 },
  2: { 2: 10, 1: 0.5 },
  3: { 3: 25, 2: 2 },
  4: { 4: 50, 3: 5, 2: 1 },
  5: { 5: 100, 4: 10, 3: 2 },
  6: { 6: 300, 5: 25, 4: 5, 3: 1 },
  8: { 8: 1000, 7: 100, 6: 20, 5: 5, 4: 1 },
  10: { 10: 2000, 9: 200, 8: 40, 7: 10, 6: 3, 5: 1 },
};

export interface KenoPayEntry {
  hits: number;
  mult: number;
  prob: number;
}
export interface KenoPaytable {
  picks: number;
  entries: KenoPayEntry[];
  rtp: number;
  maxMult: number;
  hitChance: number;
}

/** P(exactly h of k picked numbers are among the 20 drawn from 80). */
export function kenoProbability(picks: number, hits: number): number {
  const n = KENO_MAX;
  const d = KENO_DRAWS;
  if (hits < 0 || hits > picks || picks - hits > n - d) return 0;
  const choose = (a: number, b: number) => {
    if (b < 0 || b > a) return 0;
    let r = 1;
    for (let i = 1; i <= b; i++) r = (r * (a - b + i)) / i;
    return r;
  };
  return (choose(d, hits) * choose(n - d, picks - hits)) / choose(n, picks);
}

/**
 * Scales the base paytable by one factor so that the theoretical RTP hits the target.
 * The scaled table is what is printed in the Rules panel and it is paid exactly.
 */
export function kenoPaytable(picks: number, targetRtp: number): KenoPaytable {
  const target = Math.max(0.5, Math.min(0.99, targetRtp / 100));
  const base = KENO_BASE[picks] ?? KENO_BASE[1];
  const hitsList = Object.keys(base).map(Number).sort((a, b) => b - a);
  const probs = hitsList.map((h) => kenoProbability(picks, h));
  const baseEv = hitsList.reduce((a, h, i) => a + base[h] * probs[i], 0);
  const factor = baseEv > 0 ? target / baseEv : 1;
  const entries = hitsList.map((h, i) => ({ hits: h, mult: Math.max(0.01, round2(base[h] * factor)), prob: probs[i] }));
  const rtp = entries.reduce((a, e) => a + e.mult * e.prob, 0);
  const hitChance = entries.reduce((a, e) => a + e.prob, 0);
  return { picks, entries, rtp, maxMult: Math.max(...entries.map((e) => e.mult)), hitChance };
}

export const kenoTables = (targetRtp: number): Record<number, KenoPaytable> =>
  Object.fromEntries(KENO_PICKS.map((k) => [k, kenoPaytable(k, targetRtp)]));

/** Uniform 20-of-80 draw from rng floats (partial Fisher-Yates). */
export function kenoDraw(floats: number[]): number[] {
  const pool = Array.from({ length: KENO_MAX }, (_, i) => i + 1);
  for (let i = 0; i < KENO_DRAWS; i++) {
    const r = floats[i] ?? 0.5;
    const j = i + Math.floor(r * (KENO_MAX - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, KENO_DRAWS).sort((a, b) => a - b);
}

export function kenoMult(picks: number, hits: number, table: KenoPaytable): number {
  if (table.picks !== picks) return 0;
  return table.entries.find((e) => e.hits === hits)?.mult ?? 0;
}

/* ------------------------------ Scratch --------------------------- */

export interface ScratchSymbol {
  id: string;
  label: string;
  icon: string;
  mult: number;
  weight: number;
  color: string;
  ink: string;
  /** Exact chance that 3 or more of this symbol land anywhere on a 9-cell card. */
  hitChance: number;
}

const SCRATCH_BASE: Array<Omit<ScratchSymbol, 'weight' | 'hitChance'>> = [
  { id: 'star', label: 'Jackpot Star', icon: '★', mult: 25, color: '#B91C1C', ink: '#FFE9A8' },
  { id: 'seven', label: 'Lucky 7', icon: '7', mult: 10, color: '#7C2D12', ink: '#FFD37A' },
  { id: 'clover', label: 'Clover', icon: '☘', mult: 5, color: '#15803D', ink: '#D9FFE6' },
  { id: 'crown', label: 'Crown', icon: '♛', mult: 3, color: '#92400E', ink: '#FFF3C4' },
  { id: 'gem', label: 'Gem', icon: '◆', mult: 2, color: '#1E40AF', ink: '#DBEAFE' },
  { id: 'coin', label: 'Gold Coin', icon: '●', mult: 1, color: '#B7791F', ink: '#FFF8DB' },
  { id: 'blank', label: 'Rvision logo', icon: 'R', mult: 0, color: '#2A2724', ink: '#8C8479' },
];
const SCRATCH_PRIZE_WEIGHTS: Record<string, number> = { star: 10, seven: 20, clover: 30, crown: 60, gem: 100, coin: 150 };

export interface ScratchTable {
  symbols: ScratchSymbol[];
  rtp: number;
  maxMult: number;
  /** Chance the card shows three or more of at least one prize symbol. */
  winChance: number;
  cells: number;
}

const fact = (n: number): number => (n <= 1 ? 1 : n * fact(n - 1));
const comb = (n: number, k: number) => (k < 0 || k > n ? 0 : fact(n) / (fact(k) * fact(n - k)));

/** P(N >= 3) for one symbol in 9 independent cells. */
function atLeastThree(p: number): number {
  let acc = 0;
  for (let i = 3; i <= 9; i++) acc += comb(9, i) * p ** i * (1 - p) ** (9 - i);
  return acc;
}

/** P(every prize symbol appears at most twice) via exact enumeration of count vectors. */
function noWinChance(ps: number[], pBlank: number): number {
  // dp[total] = sum of multinomial terms for counts placed so far
  let dp: number[] = Array(10).fill(0);
  dp[0] = 1;
  for (const p of ps) {
    const next: number[] = Array(10).fill(0);
    for (let t = 0; t <= 9; t++) {
      if (!dp[t]) continue;
      for (let c = 0; c <= Math.min(2, 9 - t); c++) next[t + c] += dp[t] * (p ** c / fact(c));
    }
    dp = next;
  }
  let acc = 0;
  for (let t = 0; t <= 9; t++) acc += dp[t] * fact(9) / fact(9 - t) * pBlank ** (9 - t);
  return acc;
}

function scratchRtp(blank: number): { rtp: number; win: number } {
  const prizes = SCRATCH_BASE.filter((s) => s.mult > 0);
  const prizeSum = prizes.reduce((a, s) => a + SCRATCH_PRIZE_WEIGHTS[s.id], 0);
  const W = prizeSum + blank;
  const ps = prizes.map((s) => SCRATCH_PRIZE_WEIGHTS[s.id] / W);
  const rtp = prizes.reduce((a, s, i) => a + s.mult * atLeastThree(ps[i]), 0);
  const win = 1 - noWinChance(ps, blank / W);
  return { rtp, win };
}

/**
 * 9-cell card. A prize symbol wins when it shows 3 or more times anywhere on the card
 * (two different prizes can both win and are added). The blank weight is solved so the
 * theoretical RTP hits the target; RTP and per-symbol chances are reported exactly.
 */
export function scratchTable(targetRtp: number): ScratchTable {
  const target = Math.max(0.5, Math.min(0.99, targetRtp / 100));
  let lo = 0;
  let hi = 10_000_000;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (scratchRtp(mid).rtp > target) lo = mid;
    else hi = mid;
  }
  const blank = Math.max(1, Math.round((lo + hi) / 2));
  const { rtp, win } = scratchRtp(blank);
  const prizes = SCRATCH_BASE.filter((s) => s.mult > 0);
  const prizeSum = prizes.reduce((a, s) => a + SCRATCH_PRIZE_WEIGHTS[s.id], 0);
  const W = prizeSum + blank;
  const symbols: ScratchSymbol[] = SCRATCH_BASE.map((s) => ({
    ...s,
    weight: s.mult > 0 ? SCRATCH_PRIZE_WEIGHTS[s.id] : blank,
    hitChance: s.mult > 0 ? atLeastThree(SCRATCH_PRIZE_WEIGHTS[s.id] / W) : 0,
  }));
  return { symbols, rtp, maxMult: prizes.reduce((a, s) => a + s.mult, 0), winChance: win, cells: 9 };
}

/** Fills a 9-cell card from the table weights; payout is read off the visible card. */
export function scratchFill(rolls: number[], table: ScratchTable): string[] {
  const weights = table.symbols.map((s) => s.weight);
  return rolls.slice(0, table.cells).map((r) => table.symbols[pickWeighted(r, weights)].id);
}

/** Payout multiplier read directly from the visible 9 cells. */
export function scratchPayout(ids: string[], table: ScratchTable): { mult: number; winners: string[] } {
  const counts: Record<string, number> = {};
  ids.forEach((id) => (counts[id] = (counts[id] ?? 0) + 1));
  let mult = 0;
  const winners: string[] = [];
  for (const s of table.symbols) {
    if (s.mult > 0 && (counts[s.id] ?? 0) >= 3) {
      mult += s.mult;
      winners.push(s.id);
    }
  }
  return { mult: round2(mult), winners };
}

/* ------------------------------ Ladder ---------------------------- */

export interface LadderRung {
  index: number;
  mult: number;
  reachChance: number;
  stopChance: number;
}
export interface LadderTable {
  p: number;
  rungs: LadderRung[];
  rtp: number;
  maxMult: number;
}

export const LADDER_MULTS = [0, 0.5, 1, 1.5, 2, 3, 5, 10, 15, 25];

/**
 * The climber reaches rung r with probability p^r and the payout is the multiplier printed
 * on the rung where they stop. p is solved so the theoretical RTP hits the target.
 */
export function solveLadder(targetRtp: number, mults = LADDER_MULTS): LadderTable {
  const target = Math.max(0.5, Math.min(0.99, targetRtp / 100));
  const top = mults.length - 1;
  // Stop at rung r < top: (1-p) p^r m_r. Reaching the top rung always pays m_top: p^top m_top.
  const evAt = (p: number) =>
    mults.reduce((a, m, r) => a + (r === top ? Math.pow(p, r) * m : (1 - p) * Math.pow(p, r) * m), 0);
  let lo = 0.01;
  let hi = 0.999;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (evAt(mid) < target) lo = mid;
    else hi = mid;
  }
  const p = (lo + hi) / 2;
  const rungs = mults.map((mult, index) => ({
    index,
    mult,
    reachChance: Math.pow(p, index),
    stopChance: index === mults.length - 1 ? Math.pow(p, index) : (1 - p) * Math.pow(p, index),
  }));
  return { p, rungs, rtp: evAt(p), maxMult: Math.max(...mults) };
}

/** Rung the climber stops on, from one uniform float. */
export function ladderStop(roll: number, p: number, rungCount = LADDER_MULTS.length): number {
  const r = Math.min(Math.max(roll, 0), 0.9999999999);
  const rung = Math.floor(Math.log(1 - r) / Math.log(p));
  return Math.max(0, Math.min(rungCount - 1, rung));
}

/* ------------------------------ Formatting ------------------------ */

export function pct(p: number, digits = 2): string {
  const v = p * 100;
  if (v >= 10) return `${v.toFixed(1)}%`;
  if (v >= 1) return `${v.toFixed(2)}%`;
  if (v >= 0.01) return `${v.toFixed(2)}%`;
  return `${v.toFixed(4)}%`;
}

export const fmtMult = (m: number) => `×${Number.isInteger(m) ? m : m.toFixed(2).replace(/0$/, '')}`;
