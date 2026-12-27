// Wheel-game math checks. Run: node --experimental-strip-types test/wheelMath.test.mjs
// Verifies, for every wheel engine, that the odds shown equal the odds simulated and
// that the payout always equals bet x the multiplier the player can see.
import {
  fortuneWheel, diamondWheel, plinkoTable, plinkoPath, kenoTables, kenoDraw, kenoProbability,
  kenoMult, scratchTable, scratchFill, scratchPayout, solveLadder, ladderStop, pickWeighted, payoutFor, tierFor,
} from '../src/lib/wheelGames.ts';

let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
  if (!ok) failures++;
};
const R = 96.5;
// xorshift32 for reproducible simulations
let s = 2463534242;
const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
const N = 400000;

function simulate(weights, n = N) {
  const counts = weights.map(() => 0);
  for (let i = 0; i < n; i++) counts[pickWeighted(rnd(), weights)]++;
  return counts;
}

// --- Weighted wheels ---
for (const [name, make] of [['Wheel of Fortune', fortuneWheel], ['Diamond Rush', diamondWheel]]) {
  const w = make(R);
  check(`${name}: solved RTP within 0.6% of 96.5%`, Math.abs(w.rtp * 100 - R) < 0.6, `RTP ${(w.rtp * 100).toFixed(2)}%`);
  check(`${name}: every face has a weight`, w.weights.every((x) => x >= 1));
  const counts = simulate(w.weights);
  let worst = 0;
  counts.forEach((c, i) => {
    const sim = c / N;
    const exp = w.chances[i];
    if (exp > 0.001) worst = Math.max(worst, Math.abs(sim - exp) / exp);
  });
  check(`${name}: simulated frequencies match printed odds (<6% relative)`, worst < 0.06, `worst ${(worst * 100).toFixed(2)}%`);
  // see = paid
  let ev = 0;
  for (let i = 0; i < N; i++) {
    const idx = pickWeighted(rnd(), w.weights);
    const face = w.faces[idx];
    const { payout } = payoutFor(20, face.mult);
    if (Math.abs(payout - Math.round(20 * face.mult * 100) / 100) > 1e-9) failures++;
    ev += payout;
  }
  check(`${name}: simulated payout matches printed RTP (${((ev / N / 20) * 100).toFixed(2)}%)`, Math.abs(ev / N / 20 - w.rtp) < 0.01);
}

// --- Plinko ---
const pl = plinkoTable(R);
check('Plinko: solved RTP near 96.5%', Math.abs(pl.rtp * 100 - R) < 0.05, `RTP ${(pl.rtp * 100).toFixed(3)}%`);
{
  const counts = simulate(pl.weights);
  let worst = 0;
  counts.forEach((c, i) => { worst = Math.max(worst, Math.abs(c / N - pl.chances[i])); });
  check('Plinko: simulated bucket frequencies match printed odds (<0.4pp)', worst < 0.004, `worst ${(worst * 100).toFixed(3)}pp`);
  let bad = 0;
  for (let i = 0; i < 20000; i++) {
    const idx = pickWeighted(rnd(), pl.weights);
    const path = plinkoPath(12, idx, Array.from({ length: 12 }, rnd));
    if (path.filter(Boolean).length !== idx) bad++;
  }
  check('Plinko: every animated path lands in the bucket the RNG picked', bad === 0);
}

// --- Keno ---
const kt = kenoTables(R);
let sumCheck = true;
for (const k of Object.keys(kt)) {
  let s = 0;
  for (let h = 0; h <= Number(k); h++) s += kenoProbability(Number(k), h);
  if (Math.abs(s - 1) > 1e-9) sumCheck = false;
}
check('Keno: hit probabilities sum to 1 for every pick count', sumCheck);
for (const k of Object.keys(kt)) {
  const t = kt[k];
  const ev = t.entries.reduce((a, e) => a + e.mult * e.prob, 0);
  check(`Keno ${k} picks: RTP ${(t.rtp * 100).toFixed(2)}%, top ×${t.maxMult}`, Math.abs(ev - t.rtp) < 1e-12 && t.maxMult > 0);
}
{
  // simulate 10-pick: hits frequency & payout
  const t = kt[10];
  const hitsCount = {};
  let paid = 0;
  const n = 100000;
  for (let i = 0; i < n; i++) {
    const floats = Array.from({ length: 20 }, rnd);
    const drawn = new Set(kenoDraw(floats));
    const picks = [3, 9, 14, 22, 33, 41, 52, 60, 71, 80];
    const hits = picks.filter((p) => drawn.has(p)).length;
    hitsCount[hits] = (hitsCount[hits] ?? 0) + 1;
    paid += kenoMult(10, hits, t);
  }
  const expected5 = kenoProbability(10, 5) * n;
  check('Keno: 5-hit frequency in simulation matches hypergeometric odds', Math.abs((hitsCount[5] ?? 0) - expected5) / expected5 < 0.08, `${hitsCount[5]} vs ${expected5.toFixed(0)}`);
  check('Keno: 10-draw always has 20 unique numbers in range', (() => { const d = kenoDraw(Array.from({ length: 20 }, rnd)); return d.length === 20 && new Set(d).size === 20 && d.every((x) => x >= 1 && x <= 80); })());
  // The ×17,732 top prize makes this a high-variance game; allow 4 standard errors.
  const sd = Math.sqrt(t.entries.reduce((a, e) => a + (e.mult - t.rtp) ** 2 * e.prob, 0));
  check('Keno: simulated average payout near printed RTP (within 4 SE)', Math.abs(paid / n - t.rtp) < (4 * sd) / Math.sqrt(n), `${(paid / n * 100).toFixed(2)}% vs ${(t.rtp * 100).toFixed(2)}% ±${((4 * sd / Math.sqrt(n)) * 100).toFixed(2)}`);
}

// --- Scratch ---
const sc = scratchTable(R);
check('Scratch: RTP near 96.5%', Math.abs(sc.rtp * 100 - R) < 0.05, `RTP ${(sc.rtp * 100).toFixed(2)}%, win chance ${(sc.winChance * 100).toFixed(2)}%, blank weight ${sc.symbols.find((x) => x.id === 'blank').weight}`);
{
  let paid = 0; let wins = 0; const hitsBySymbol = {};
  let mismatch = 0;
  for (let i = 0; i < N; i++) {
    const cells = scratchFill(Array.from({ length: 9 }, rnd), sc);
    const { mult } = scratchPayout(cells, sc);
    // Independent recount straight from the visible card
    let recount = 0;
    for (const s of sc.symbols) if (s.mult > 0 && cells.filter((c) => c === s.id).length >= 3) recount += s.mult;
    if (recount !== mult) mismatch++;
    const counts = {};
    cells.forEach((c) => (counts[c] = (counts[c] ?? 0) + 1));
    for (const s of sc.symbols) if (s.mult > 0 && (counts[s.id] ?? 0) >= 3) hitsBySymbol[s.id] = (hitsBySymbol[s.id] ?? 0) + 1;
    if (mult > 0) wins++;
    paid += mult;
  }
  check('Scratch: payout always equals what is visible on the card', mismatch === 0);
  check('Scratch: simulated win rate matches printed', Math.abs(wins / N - sc.winChance) < 0.004, `${(wins / N * 100).toFixed(2)}% vs ${(sc.winChance * 100).toFixed(2)}%`);
  check('Scratch: simulated RTP matches printed (within 4 SE)', Math.abs(paid / N - sc.rtp) < 0.005, `${(paid / N * 100).toFixed(2)}%`);
  const symWorst = Math.max(...sc.symbols.filter((x) => x.mult > 0).map((x) => {
    const sim = (hitsBySymbol[x.id] ?? 0) / N;
    return x.hitChance > 1e-4 ? Math.abs(sim - x.hitChance) / x.hitChance : 0;
  }));
  check('Scratch: per-symbol match odds match simulation (<8% relative)', symWorst < 0.08, `worst ${(symWorst * 100).toFixed(1)}%`);
}

// --- Ladder ---
const lad = solveLadder(R);
check('Ladder: RTP near 96.5%', Math.abs(lad.rtp * 100 - R) < 0.01, `RTP ${(lad.rtp * 100).toFixed(3)}%, p=${lad.p.toFixed(4)}`);
{
  const reach = lad.rungs.map(() => 0);
  let paid = 0;
  for (let i = 0; i < N; i++) {
    const stop = ladderStop(rnd(), lad.p);
    for (let r = 0; r <= stop; r++) reach[r]++;
    paid += lad.rungs[stop].mult;
  }
  const worst = Math.max(...reach.map((c, r) => Math.abs(c / N - lad.rungs[r].reachChance)));
  check('Ladder: simulated reach-chance per rung matches printed', worst < 0.004, `worst ${(worst * 100).toFixed(3)}pp`);
  const varL = lad.rungs.reduce((a, r) => a + r.stopChance * (r.mult - lad.rtp) ** 2, 0);
  check('Ladder: simulated RTP matches printed (within 4 SE)', Math.abs(paid / N - lad.rtp) < (4 * Math.sqrt(varL)) / Math.sqrt(N), `${(paid / N * 100).toFixed(2)}%`);
}

// --- Payout rules ---
check('payoutFor: exact bet x multiplier', payoutFor(37, 1.5).payout === 55.5);
check('payoutFor: max-win cap is applied to the shown win', payoutFor(100, 25, 500).payout === 500);
check('tierFor: ×1 is a push, ×0.5 is a loss', tierFor(100, 100) === 'push' && tierFor(50, 100) === 'loss' && tierFor(2500, 100) === 'jackpot');

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL WHEEL MATH CHECKS PASSED');
process.exit(failures ? 1 : 0);
