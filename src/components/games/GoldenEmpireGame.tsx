import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, RotateCw, Zap } from 'lucide-react';
import { GoldenIdol, GoldenMask, GoldenVase, JaguarHead, SunWild } from '../ThemedSymbols';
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

type GESym = 'idol' | 'mask' | 'jaguar' | 'vase' | 'A' | 'K' | 'Q' | 'wild';
interface GECell {
  id: string;
  sym: GESym;
  framed: boolean;
  wildLives: number;
}

const REG: Array<Exclude<GESym, 'wild'>> = ['idol', 'mask', 'jaguar', 'vase', 'A', 'K', 'Q'];
const PAY: Record<Exclude<GESym, 'wild'>, [number, number, number]> = {
  idol: [0.6, 1.8, 3.0],
  mask: [0.45, 1.3, 2.2],
  jaguar: [0.35, 1.0, 1.6],
  vase: [0.25, 0.7, 1.2],
  A: [0.15, 0.4, 0.8],
  K: [0.15, 0.35, 0.7],
  Q: [0.1, 0.25, 0.5],
};
const WEIGHTS: Array<{ sym: GESym; w: number }> = [
  { sym: 'idol', w: 9 },
  { sym: 'mask', w: 12 },
  { sym: 'jaguar', w: 15 },
  { sym: 'vase', w: 17 },
  { sym: 'A', w: 20 },
  { sym: 'K', w: 21 },
  { sym: 'Q', w: 22 },
  { sym: 'wild', w: 3.5 },
];
const TOT = WEIGHTS.reduce((s, r) => s + r.w, 0);
function renderGE(sym: GESym) {
  const wrap = (node: React.ReactNode) => <div className="w-12 h-12 sm:w-16 sm:h-16">{node}</div>;
  switch (sym) {
    case 'idol': return wrap(<GoldenIdol />);
    case 'mask': return wrap(<GoldenMask />);
    case 'jaguar': return wrap(<JaguarHead />);
    case 'vase': return wrap(<GoldenVase />);
    case 'wild': return wrap(<SunWild />);
    default: return <span className="font-display text-4xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-b from-[#FFF3C8] via-[#E4B853] to-[#9B6B16] drop-shadow">{sym}</span>;
  }
}
const BETS = [5, 10, 20, 50, 100, 250];

let gSeq = 0;
function mk(sym: GESym, framed = false, wildLives = 1): GECell {
  gSeq += 1;
  return { id: `ge_${gSeq}`, sym, framed, wildLives };
}

export const GoldenEmpireGame: React.FC<Props> = ({
  balance,
  clientSeed,
  consumeNonce,
  onSettleRound,
  onNeedChips,
}) => {
  const [grid, setGrid] = useState<GECell[][]>(() =>
    Array.from({ length: 5 }, (_, c) =>
      Array.from({ length: 4 }, (_, r) =>
        mk(REG[(c + r) % REG.length], c >= 1 && c <= 3 && r === 1)
      )
    )
  );
  const [bet, setBet] = useState(20);
  const [spinning, setSpinning] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [autoLeft, setAutoLeft] = useState(0);
  const [mult, setMult] = useState(1);
  const [winKeys, setWinKeys] = useState<Set<string>>(new Set());
  const [lastWin, setLastWin] = useState(0);
  const [banner, setBanner] = useState('');
  const busyRef = useRef(false);

  const pickSym = async (rng: FairRng): Promise<GESym> => {
    let t = (await rng.nextFloat()) * TOT;
    for (const item of WEIGHTS) {
      t -= item.w;
      if (t <= 0) return item.sym;
    }
    return 'Q';
  };

  const spin = async () => {
    if (busyRef.current) return;
    if (balance < bet) {
      setAutoLeft(0);
      setBanner('Insufficient virtual chips.');
      onNeedChips();
      return;
    }

    busyRef.current = true;
    setSpinning(true);
    setWinKeys(new Set());
    setMult(1);
    setLastWin(0);
    setBanner('');
    casinoAudio.chip();
    casinoAudio.spinTick();

    const roundNonce = consumeNonce();
    const fair = await createFairRoundSeed(clientSeed, roundNonce);
    const rng = new FairRng(fair.serverSeed, fair.clientSeed, fair.nonce);

    const g: GECell[][] = [];
    for (let c = 0; c < 5; c++) {
      const col: GECell[] = [];
      for (let r = 0; r < 4; r++) {
        const s = await pickSym(rng);
        const framed = c >= 1 && c <= 3 && s !== 'wild' && (await rng.nextFloat()) < 0.22;
        col.push(mk(s, framed, s === 'wild' ? 2 : 1));
      }
      g.push(col);
    }

    await new Promise((r) => setTimeout(r, turbo ? 420 : 1300));
    casinoAudio.reelStop(2);

    let totalWin = 0;
    let cascades = 0;

    for (let step = 0; step < 7; step++) {
      const keys = new Set<string>();
      let raw = 0;
      for (const target of REG) {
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
          raw += roundChips(bet * PAY[target][cols.length - 3] * ways);
          cols.forEach((rl, c) => rl.forEach((r) => keys.add(`${c}-${r}`)));
        }
      }
      if (keys.size === 0) break;

      cascades += 1;
      const stepMult = Math.min(6, cascades);
      setMult(stepMult);
      setGrid(g.map((col) => col.map((x) => ({ ...x }))));
      setWinKeys(keys);
      const stepWin = roundChips(raw * stepMult);
      totalWin = roundChips(totalWin + stepWin);
      setLastWin(totalWin);
      casinoAudio.cascade(step);
      if (cascades >= 3) casinoAudio.combo(cascades);
      setBanner(`Cascade ${cascades} · ×${stepMult} · +${formatChips(stepWin)}`);
      await new Promise((r) => setTimeout(r, turbo ? 280 : 650));

      const next: Array<Array<GECell | null>> = g.map((col) => col.map((x) => ({ ...x })));
      for (const k of keys) {
        const [c, r] = k.split('-').map(Number);
        const cell = next[c][r]!;
        if (cell.framed) {
          next[c][r] = mk('wild', false, 2);
        } else if (cell.sym === 'wild' && cell.wildLives > 1) {
          next[c][r] = mk('wild', false, cell.wildLives - 1);
        } else {
          next[c][r] = null;
        }
      }
      for (let c = 0; c < 5; c++) {
        const keep = next[c].filter((x): x is GECell => x !== null);
        const fresh: GECell[] = [];
        while (fresh.length < 4 - keep.length) {
          const s = await pickSym(rng);
          const framed = c >= 1 && c <= 3 && s !== 'wild' && (await rng.nextFloat()) < 0.18;
          fresh.push(mk(s, framed, s === 'wild' ? 2 : 1));
        }
        g[c] = [...fresh, ...keep];
      }
      setWinKeys(new Set());
      setGrid(g.map((col) => col.map((x) => ({ ...x }))));
      await new Promise((r) => setTimeout(r, turbo ? 180 : 380));
    }

    setGrid(g);
    if (totalWin > 0) {
      if (totalWin >= bet * 25 && bet > 0) casinoAudio.megaWin();
      else if (totalWin >= bet * 10 && bet > 0) casinoAudio.bigWin();
      else if (cascades >= 3) casinoAudio.combo(cascades);
      else casinoAudio.win();
      setBanner(`Won ${formatChips(totalWin)} · ${cascades} cascade(s)`);
    } else {
      casinoAudio.loss();
    }

    await onSettleRound({
      game: 'golden_empire',
      betAmount: bet,
      payout: totalWin,
      outcome: totalWin > bet ? 'win' : totalWin === bet ? 'push' : 'loss',
      summary: `Golden Dynasty: ${cascades} cascade(s)`,
      serverSeedHash: fair.serverSeedHash,
      serverSeed: fair.serverSeed,
      clientSeed: fair.clientSeed,
      nonce: fair.nonce,
      resultDetail: `${cascades} cascades · max ×${Math.min(6, Math.max(1, cascades))}`,
    });

    busyRef.current = false;
    setSpinning(false);
  };

  useEffect(() => {
    if (autoLeft > 0 && !spinning) {
      const t = window.setTimeout(() => {
        setAutoLeft((p) => Math.max(0, p - 1));
        spin();
      }, turbo ? 220 : 500);
      return () => window.clearTimeout(t);
    }
  }, [autoLeft, spinning, turbo]);

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col gap-5">
      <div className="rounded-2xl border-2 border-[#B0832A] bg-gradient-to-b from-[#2B2010] via-[#17140D] to-[#0E0D09] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#C9A25B]/25 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F5DC8E]">
              Golden Dynasty
            </h2>
            <p className="text-xs text-[#E4DFD4]/65">
              5×4 Golden Frame Cascading Slot · Multi-use Wilds (×2 lives)
            </p>
          </div>
          <div className="flex items-center gap-4">
            <span className="font-mono text-sm font-bold text-[#F5C542]">×{mult}</span>
            <div className="text-right font-mono tabular-nums">
              <div className="text-[11px] uppercase text-[#C9A25B]">Balance</div>
              <div className="text-lg font-semibold text-[#F4F1EA]">{formatChips(balance)}</div>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-6">
          <div className={`max-w-[620px] mx-auto grid grid-cols-5 gap-1.5 sm:gap-2.5 p-3 rounded-xl felt-surface border border-[#C9A25B]/35 ${spinning ? 'animate-reel-blur' : ''}`}>
            {[0, 1, 2, 3].map((r) =>
              [0, 1, 2, 3, 4].map((c) => {
                const cell = grid[c][r];
                const hit = winKeys.has(`${c}-${r}`);
                const cardCls =
                  cell.sym === 'wild'
                    ? 'bg-gradient-to-b from-[#FFF3C8] via-[#E4B853] to-[#A67121] border-[#FFF5D1]'
                    : cell.framed
                    ? 'bg-[#1D1B14] border-[#F5C542]'
                    : 'bg-[#151E1B] border-[#F4F1EA]/12';
                return (
                  <div
                    key={`${cell.id}-${c}-${r}`}
                    className={`relative aspect-[5/6] rounded-lg border-2 flex flex-col items-center justify-center animate-card-deal transition-transform ${cardCls} ${
                      hit ? 'ring-2 ring-[#F5C542] scale-[1.04]' : ''
                    }`}
                  >
                    {cell.sym === 'wild' ? (
                      <>
                        {renderGE('wild')}
                        <span className="text-[10px] font-bold text-[#3B2404]">
                          WILD ×{cell.wildLives}
                        </span>
                      </>
                    ) : (
                      renderGE(cell.sym)
                    )}
                    {cell.framed && cell.sym !== 'wild' && (
                      <span className="absolute top-1 right-1 text-[8px] font-bold text-[#F5C542]">G</span>
                    )}
                  </div>
                );
              })
            )}
          </div>
          <div className="h-6 mt-3 text-center text-sm font-medium text-[#FFF0B8]">
            {banner || 'Golden-framed tiles turn into 2-hit Wilds when cleared'}
          </div>
        </div>

        <div className="px-5 py-4 border-t border-[#C9A25B]/25 bg-[#0C0B07] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 flex-wrap">
            {BETS.map((b) => (
              <button
                key={b}
                disabled={spinning}
                onClick={() => {
                  setBet(b);
                  casinoAudio.chip();
                }}
                className={`px-2.5 py-1.5 rounded-full text-xs font-mono tabular-nums font-semibold border ${
                  bet === b
                    ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                    : 'bg-[#1D1910] border-[#F4F1EA]/15 text-[#F4F1EA]'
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
              className={`p-2.5 rounded-full border ${
                autoLeft > 0 ? 'bg-[#C9A25B] text-[#0C100F] border-[#FFF0B8]' : 'bg-[#1D1910] text-[#F4F1EA] border-[#C9A25B]/45'
              }`}
              title="Autoplay"
            >
              {autoLeft > 0 ? <span className="text-xs font-mono font-bold px-1">{autoLeft}</span> : <RefreshCw className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setTurbo((v) => !v)}
              className={`p-2.5 rounded-full border ${
                turbo ? 'bg-[#D97706] text-[#0C100F] border-[#FDE68A]' : 'bg-[#1D1910] text-[#F4F1EA] border-[#C9A25B]/45'
              }`}
              title="Turbo"
            >
              <Zap className="w-4 h-4" />
            </button>
            <button
              onClick={spin}
              disabled={spinning}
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
