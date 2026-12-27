import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, RotateCw, Sparkles, Zap } from 'lucide-react';
import { BaiTile, BambooTile, DotTile, DragonTile, EastTile, GoldIngot, HuTile, WanTile, ZhongTile } from '../ThemedSymbols';
import { createFairRoundSeed, FairRng } from '../../lib/provablyFair';
import { casinoAudio } from '../../lib/sound';
import { formatChips, RoundSettlementInput, roundChips } from '../../types/casino';

interface Props {
  balance: number;
  clientSeed: string;
  consumeNonce: () => number;
  onSettleRound: (input: RoundSettlementInput) => Promise<void>;
  onNeedChips: () => void;
}

type MJSym = 'wan' | 'tiao' | 'tong' | 'zhong' | 'fa' | 'bai' | 'east' | 'wild' | 'scatter';
interface MJCell {
  id: string;
  sym: MJSym;
  gold: boolean;
}

const REG_SYMS: Array<Exclude<MJSym, 'wild' | 'scatter'>> = [
  'fa', 'zhong', 'bai', 'east', 'wan', 'tiao', 'tong',
];

const MJ_PAY: Record<Exclude<MJSym, 'wild' | 'scatter'>, [number, number, number]> = {
  fa: [0.6, 1.8, 3.0],
  zhong: [0.5, 1.4, 2.4],
  bai: [0.4, 1.0, 1.8],
  east: [0.3, 0.8, 1.4],
  wan: [0.2, 0.5, 1.0],
  tiao: [0.15, 0.4, 0.8],
  tong: [0.15, 0.4, 0.8],
};

const MJ_META: Record<MJSym, { glyph: string; sub: string; color: string }> = {
  fa: { glyph: '發', sub: 'Fa', color: 'text-[#147A46]' },
  zhong: { glyph: '中', sub: 'Red', color: 'text-[#B92B27]' },
  bai: { glyph: '白', sub: 'White', color: 'text-[#1E4B8A]' },
  east: { glyph: '東', sub: 'East', color: 'text-[#141A22]' },
  wan: { glyph: '萬', sub: 'Wan', color: 'text-[#9F1D19]' },
  tiao: { glyph: '條', sub: 'Bamboo', color: 'text-[#166534]' },
  tong: { glyph: '筒', sub: 'Dot', color: 'text-[#1E3A8A]' },
  wild: { glyph: '金', sub: 'WILD', color: 'text-[#5A3A06]' },
  scatter: { glyph: '胡', sub: 'SCAT', color: 'text-[#FFF4D6]' },
};

function renderMJ(sym: MJSym) {
  const art = (node: React.ReactNode) => <div className="w-11 h-11 sm:w-16 sm:h-16">{node}</div>;
  switch (sym) {
    case 'fa': return art(<DragonTile />);
    case 'zhong': return art(<ZhongTile />);
    case 'bai': return art(<BaiTile />);
    case 'east': return art(<EastTile />);
    case 'wan': return art(<WanTile />);
    case 'tiao': return art(<BambooTile />);
    case 'tong': return art(<DotTile />);
    case 'wild': return art(<GoldIngot />);
    case 'scatter': return art(<HuTile />);
    default: return null;
  }
}

const WEIGHTS: Array<{ sym: MJSym; w: number }> = [
  { sym: 'fa', w: 10 },
  { sym: 'zhong', w: 12 },
  { sym: 'bai', w: 14 },
  { sym: 'east', w: 16 },
  { sym: 'wan', w: 18 },
  { sym: 'tiao', w: 20 },
  { sym: 'tong', w: 20 },
  { sym: 'scatter', w: 3.5 },
];
const TOTAL_W = WEIGHTS.reduce((s, x) => s + x.w, 0);

const BASE_MULTS = [1, 2, 3, 5];
const FREE_MULTS = [2, 4, 6, 10];
const BET_STEPS = [5, 10, 20, 40, 100, 250];

let seq = 0;
function mkCell(sym: MJSym, gold: boolean): MJCell {
  seq += 1;
  return { id: `mj_${seq}`, sym, gold };
}

function previewGrid(): MJCell[][] {
  const layout: Array<Array<[MJSym, boolean]>> = [
    [['fa', false], ['wan', false], ['zhong', false], ['tiao', false]],
    [['fa', true], ['zhong', false], ['bai', true], ['tong', false]],
    [['wan', false], ['wild', false], ['fa', true], ['east', false]],
    [['tiao', false], ['bai', true], ['tong', false], ['zhong', false]],
    [['scatter', false], ['fa', false], ['east', false], ['wan', false]],
  ];
  return layout.map((col) => col.map(([s, g]) => mkCell(s, g)));
}

export const MahjongWaysGame: React.FC<Props> = ({
  balance,
  clientSeed,
  consumeNonce,
  onSettleRound,
  onNeedChips,
}) => {
  const [grid, setGrid] = useState<MJCell[][]>(() => previewGrid());
  const [bet, setBet] = useState(20);
  const [spinning, setSpinning] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [autoLeft, setAutoLeft] = useState(0);
  const [freeLeft, setFreeLeft] = useState(0);
  const [activeMult, setActiveMult] = useState(1);
  const [winKeys, setWinKeys] = useState<Set<string>>(new Set());
  const [lastWin, setLastWin] = useState(0);
  const [banner, setBanner] = useState('');
  const busyRef = useRef(false);

  const isFree = freeLeft > 0;
  const mults = isFree ? FREE_MULTS : BASE_MULTS;
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const pickSym = async (rng: FairRng, allowScat: boolean): Promise<MJSym> => {
    let t = (await rng.nextFloat()) * TOTAL_W;
    for (const item of WEIGHTS) {
      if (!allowScat && item.sym === 'scatter') continue;
      t -= item.w;
      if (t <= 0) return item.sym;
    }
    return 'tong';
  };

  const evalWays = (g: MJCell[][], wager: number) => {
    const wins: Array<{ sym: MJSym; pay: number; pos: Array<[number, number]> }> = [];
    for (const target of REG_SYMS) {
      const cols: number[][] = [];
      for (let c = 0; c < 5; c++) {
        const rows: number[] = [];
        for (let r = 0; r < 4; r++) {
          if (g[c][r].sym === target || g[c][r].sym === 'wild') rows.push(r);
        }
        if (rows.length === 0) break;
        cols.push(rows);
      }
      if (cols.length >= 3) {
        const ways = cols.reduce((a, b) => a * b.length, 1);
        const pay = roundChips(wager * MJ_PAY[target][cols.length - 3] * ways);
        const pos: Array<[number, number]> = [];
        cols.forEach((rl, c) => rl.forEach((r) => pos.push([c, r])));
        wins.push({ sym: target, pay, pos });
      }
    }
    return wins;
  };

  const spin = async (opts?: { usingFree?: boolean; buyBonus?: boolean }) => {
    if (busyRef.current) return;
    const usingFree = Boolean(opts?.usingFree);
    const buyBonus = Boolean(opts?.buyBonus);
    const cost = usingFree ? 0 : buyBonus ? roundChips(bet * 45) : bet;

    if (!usingFree && balance < cost) {
      setAutoLeft(0);
      setBanner('Insufficient virtual chips.');
      onNeedChips();
      return;
    }

    busyRef.current = true;
    setSpinning(true);
    setWinKeys(new Set());
    setActiveMult(usingFree ? FREE_MULTS[0] : BASE_MULTS[0]);
    if (!usingFree) setLastWin(0);
    setBanner('');
    if (!usingFree) casinoAudio.chip();
    casinoAudio.spinTick();

    const roundNonce = consumeNonce();
    const fair = await createFairRoundSeed(clientSeed, roundNonce);
    const rng = new FairRng(fair.serverSeed, fair.clientSeed, fair.nonce);

    let g: MJCell[][] = [];
    for (let c = 0; c < 5; c++) {
      const col: MJCell[] = [];
      let hasScat = false;
      for (let r = 0; r < 4; r++) {
        const s = await pickSym(rng, !hasScat && !buyBonus);
        if (s === 'scatter') hasScat = true;
        const gold = c >= 1 && c <= 3 && s !== 'scatter' && (await rng.nextFloat()) < 0.19;
        col.push(mkCell(s, gold));
      }
      g.push(col);
    }

    if (buyBonus) {
      const chosen = (await rng.shuffle([0, 1, 2, 3, 4])).slice(0, 3);
      for (const c of chosen) {
        const r = await rng.nextInt(4);
        g[c][r] = mkCell('scatter', false);
      }
    }

    await sleep(turbo ? 450 : 1400);
    casinoAudio.reelStop(2);

    let totalWin = 0;
    let cascades = 0;
    const ms = usingFree ? FREE_MULTS : BASE_MULTS;

    for (let step = 0; step < 8; step++) {
      const wins = evalWays(g, bet);
      if (wins.length === 0) break;
      cascades += 1;
      const mult = ms[Math.min(step, ms.length - 1)];
      setActiveMult(mult);
      setGrid(g.map((col) => col.map((x) => ({ ...x }))));

      const keys = new Set<string>();
      let raw = 0;
      wins.forEach((w) => {
        raw += w.pay;
        w.pos.forEach(([c, r]) => keys.add(`${c}-${r}`));
      });
      const stepWin = roundChips(raw * mult);
      totalWin = roundChips(totalWin + stepWin);
      setWinKeys(keys);
      setLastWin(totalWin);
      casinoAudio.cascade(step);
      if (cascades >= 3) casinoAudio.combo(cascades);
      setBanner(`Cascade ${cascades} · ×${mult} · +${formatChips(stepWin)}`);

      await sleep(turbo ? 300 : 700);

      // Remove or convert gold -> wild
      const next: Array<Array<MJCell | null>> = g.map((col) => col.map((x) => ({ ...x })));
      for (const k of keys) {
        const [c, r] = k.split('-').map(Number);
        if (next[c][r]?.gold) {
          next[c][r] = mkCell('wild', false);
        } else {
          next[c][r] = null;
        }
      }
      for (let c = 0; c < 5; c++) {
        const keep = next[c].filter((x): x is MJCell => x !== null);
        const need = 4 - keep.length;
        const fresh: MJCell[] = [];
        for (let i = 0; i < need; i++) {
          const s = await pickSym(rng, false);
          const gold = c >= 1 && c <= 3 && (await rng.nextFloat()) < 0.16;
          fresh.push(mkCell(s, gold));
        }
        g[c] = [...fresh, ...keep];
      }
      setWinKeys(new Set());
      setGrid(g.map((col) => col.map((x) => ({ ...x }))));
      await sleep(turbo ? 180 : 400);
    }

    setGrid(g);
    let scatters = 0;
    g.forEach((col) => col.forEach((c) => c.sym === 'scatter' && (scatters += 1)));
    const addedFree = scatters >= 3 ? (usingFree ? 5 : 10) : 0;
    if (usingFree) setFreeLeft((p) => Math.max(0, p - 1 + addedFree));
    else if (addedFree > 0) setFreeLeft((p) => p + addedFree);

    if (addedFree > 0) {
      casinoAudio.scatter(Math.min(scatters, 5));
      window.setTimeout(() => casinoAudio.freeSpins(), 450);
      setBanner(`3+ 胡 Scatters! +${addedFree} Free Spins`);
    } else if (totalWin >= bet * 25 && bet > 0) {
      casinoAudio.megaWin();
      setBanner(`MEGA WIN ${formatChips(totalWin)} · ${cascades} cascade(s)`);
    } else if (totalWin >= bet * 10 && bet > 0) {
      casinoAudio.bigWin();
      setBanner(`BIG WIN ${formatChips(totalWin)} · ${cascades} cascade(s)`);
    } else if (totalWin > 0) {
      casinoAudio.win();
      setBanner(`Won ${formatChips(totalWin)} · ${cascades} cascade(s)`);
    } else {
      casinoAudio.loss();
    }

    if (!usingFree || totalWin > 0) {
      await onSettleRound({
        game: 'mahjong_ways',
        betAmount: usingFree ? bet : cost,
        payout: usingFree ? roundChips(totalWin + bet) : totalWin,
        outcome: usingFree ? 'win' : totalWin > cost ? 'win' : totalWin === cost ? 'push' : 'loss',
        summary: `Tile Fortune: ${cascades} cascade(s)${addedFree ? ` · +${addedFree} FS` : ''}`,
        serverSeedHash: fair.serverSeedHash,
        serverSeed: fair.serverSeed,
        clientSeed: fair.clientSeed,
        nonce: fair.nonce,
        resultDetail: `${cascades} cascades · ${scatters} scatters`,
      });
    }

    busyRef.current = false;
    setSpinning(false);
  };

  useEffect(() => {
    if (freeLeft > 0 && !spinning) {
      const t = window.setTimeout(() => spin({ usingFree: true }), turbo ? 260 : 560);
      return () => window.clearTimeout(t);
    }
  }, [freeLeft, spinning, turbo]);

  useEffect(() => {
    if (autoLeft > 0 && freeLeft === 0 && !spinning) {
      const t = window.setTimeout(() => {
        setAutoLeft((p) => Math.max(0, p - 1));
        spin();
      }, turbo ? 220 : 520);
      return () => window.clearTimeout(t);
    }
  }, [autoLeft, freeLeft, spinning, turbo]);

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col gap-5">
      <div className="rounded-2xl border-2 border-[#7C2D12] bg-gradient-to-b from-[#3A1612] via-[#1C1210] to-[#110C0B] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#C9A25B]/25 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F5DC8E]">
              Tile Fortune
            </h2>
            <p className="text-xs text-[#E4DFD4]/65">
              5×4 Cascading Tiles · Gold Tiles → Wild Ingots {isFree && `· ${freeLeft} Free Spins`}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => spin({ buyBonus: true })}
              disabled={spinning || isFree}
              className="px-3.5 py-1.5 rounded-lg bg-[#9F1D19] border border-[#F5DC8E]/70 text-[#FFF4D6] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-110 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Buy Bonus ({formatChips(bet * 45)})
            </button>
            <div className="text-right font-mono tabular-nums">
              <div className="text-[11px] uppercase text-[#C9A25B]">Balance</div>
              <div className="text-lg font-semibold text-[#F4F1EA]">{formatChips(balance)}</div>
            </div>
          </div>
        </div>

        {/* Multiplier Ribbon */}
        <div className="px-5 pt-4 flex justify-center">
          <div className="w-full max-w-sm rounded-full border border-[#F0CA6E]/60 bg-gradient-to-r from-[#5E1A16] via-[#8F2821] to-[#5E1A16] py-1.5 px-5 flex items-center justify-around">
            {mults.map((m) => (
              <span
                key={m}
                className={`font-mono font-bold transition-transform ${
                  activeMult === m ? 'text-2xl text-[#FFF0B8] scale-110' : 'text-base text-[#F4F1EA]/50'
                }`}
              >
                ×{m}
              </span>
            ))}
          </div>
        </div>

        {/* 5x4 Jade Felt Tile Grid */}
        <div className="p-4 sm:p-6">
          <div className="felt-surface rounded-xl border border-[#C9A25B]/25 p-3 sm:p-5">
            <div className={`max-w-[620px] mx-auto grid grid-cols-5 gap-1.5 sm:gap-2.5 ${spinning ? 'animate-reel-blur' : ''}`}>
              {[0, 1, 2, 3].map((r) =>
                [0, 1, 2, 3, 4].map((c) => {
                  const cell = grid[c][r];
                  const meta = MJ_META[cell.sym];
                  const hit = winKeys.has(`${c}-${r}`);
                  const face =
                    cell.sym === 'scatter'
                      ? 'bg-gradient-to-b from-[#B92B27] to-[#721614] border-[#F5DC8E]'
                      : cell.sym === 'wild' || cell.gold
                      ? 'bg-gradient-to-b from-[#FFF3C8] via-[#E8C46A] to-[#C28D28] border-[#FFF5D1]'
                      : 'bg-gradient-to-b from-[#FAF8F2] via-[#EFECE2] to-[#DDD7C8] border-[#BDB4A1]';
                  return (
                    <div
                      key={`${cell.id}-${c}-${r}`}
                      className={`aspect-[5/6] rounded-lg border-2 shadow-md flex flex-col items-center justify-center animate-card-deal transition-transform ${face} ${
                        hit ? 'ring-2 ring-[#F5C542] scale-[1.04]' : ''
                      }`}
                    >
                      {renderMJ(cell.sym)}
                      <span className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider mt-0.5 ${cell.sym === 'scatter' ? 'text-[#F5DC8E]' : 'text-[#5A5246]'}`}>
                        {meta.sub}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
            <div className="h-6 mt-3 text-center text-xs sm:text-sm font-medium text-[#FFF0B8]">
              {banner || 'Gold-backed tiles turn into Wilds after winning'}
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="px-5 py-4 border-t border-[#C9A25B]/25 bg-[#120C0B] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 flex-wrap">
            {BET_STEPS.map((b) => (
              <button
                key={b}
                disabled={spinning || isFree}
                onClick={() => {
                  setBet(b);
                  casinoAudio.chip();
                }}
                className={`px-2.5 py-1.5 rounded-full text-xs font-mono tabular-nums font-semibold border ${
                  bet === b
                    ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                    : 'bg-[#1F1714] border-[#F4F1EA]/15 text-[#F4F1EA]'
                }`}
              >
                {b}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <div className="font-mono tabular-nums text-xs text-[#9BA59E]">
              Win <span className="text-base font-semibold text-[#F4F1EA] ml-1">{formatChips(lastWin)}</span>
            </div>
            <button
              onClick={() => setAutoLeft((p) => (p > 0 ? 0 : 25))}
              disabled={isFree}
              className={`p-2.5 rounded-full border ${
                autoLeft > 0 ? 'bg-[#C9A25B] text-[#0C100F] border-[#FFF0B8]' : 'bg-[#1F1714] text-[#F4F1EA] border-[#C9A25B]/45'
              }`}
              title="Autoplay"
            >
              {autoLeft > 0 ? <span className="text-xs font-mono font-bold px-1">{autoLeft}</span> : <RefreshCw className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setTurbo((v) => !v)}
              className={`p-2.5 rounded-full border ${
                turbo ? 'bg-[#D97706] text-[#0C100F] border-[#FDE68A]' : 'bg-[#1F1714] text-[#F4F1EA] border-[#C9A25B]/45'
              }`}
              title="Turbo"
            >
              <Zap className="w-4 h-4" />
            </button>
            <button
              onClick={() => spin()}
              disabled={spinning || isFree}
              className="px-6 py-2.5 rounded-full bg-gradient-to-b from-[#FFF0B8] via-[#D9A73E] to-[#9B6B16] text-[#3B2404] text-sm font-bold inline-flex items-center gap-2 hover:brightness-105 disabled:opacity-65 font-mono tabular-nums"
            >
              <RotateCw className={`w-4 h-4 ${spinning ? 'animate-spin' : ''}`} />
              Spin · {bet}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
