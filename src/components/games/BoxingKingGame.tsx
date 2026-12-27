import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, RotateCw, Zap } from 'lucide-react';
import { BoxingBell, BoxingGlove, ChampionshipBelt, CrownSymbol, ScatterStar, ShieldSymbol } from '../ThemedSymbols';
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

type BK = 'champion' | 'belt' | 'glove' | 'bell' | 'A' | 'K' | 'Q' | 'wild' | 'scatter';
interface Cell { id: string; sym: BK; }

const REG: Array<Exclude<BK, 'wild' | 'scatter'>> = ['champion', 'belt', 'glove', 'bell', 'A', 'K', 'Q'];
const PAY: Record<Exclude<BK, 'wild' | 'scatter'>, [number, number, number]> = {
  champion: [0.6, 1.8, 3.2],
  belt: [0.45, 1.3, 2.2],
  glove: [0.35, 1.0, 1.6],
  bell: [0.25, 0.7, 1.2],
  A: [0.15, 0.4, 0.8],
  K: [0.15, 0.35, 0.7],
  Q: [0.1, 0.25, 0.5],
};
const WEIGHTS: Array<{ sym: BK; w: number }> = [
  { sym: 'champion', w: 9 },
  { sym: 'belt', w: 12 },
  { sym: 'glove', w: 15 },
  { sym: 'bell', w: 17 },
  { sym: 'A', w: 20 },
  { sym: 'K', w: 21 },
  { sym: 'Q', w: 22 },
  { sym: 'wild', w: 4.5 },
  { sym: 'scatter', w: 3.5 },
];
const TOT = WEIGHTS.reduce((s, r) => s + r.w, 0);
const MULTS = [1, 2, 3, 5, 8];
const BETS = [5, 10, 20, 50, 100, 250];

let sIdx = 0;
function mk(sym: BK): Cell { sIdx += 1; return { id: `bk_${sIdx}`, sym }; }

function renderBK(sym: BK) {
  switch (sym) {
    case 'champion': return <div className="w-12 h-12 sm:w-16 sm:h-16"><CrownSymbol /></div>;
    case 'belt': return <div className="w-12 h-12 sm:w-16 sm:h-16"><ChampionshipBelt /></div>;
    case 'glove': return <div className="w-12 h-12 sm:w-16 sm:h-16"><BoxingGlove /></div>;
    case 'bell': return <div className="w-12 h-12 sm:w-16 sm:h-16"><BoxingBell /></div>;
    case 'wild': return <div className="w-12 h-12 sm:w-16 sm:h-16"><ShieldSymbol /></div>;
    case 'scatter': return <div className="w-12 h-12 sm:w-16 sm:h-16"><ScatterStar /></div>;
    default: return <span className="font-display text-4xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-b from-[#FFF3C8] via-[#E4B853] to-[#9B6B16] drop-shadow">{sym}</span>;
  }
}

export const BoxingKingGame: React.FC<Props> = ({
  balance,
  clientSeed,
  consumeNonce,
  onSettleRound,
  onNeedChips,
}) => {
  const [grid, setGrid] = useState<Cell[][]>(() =>
    Array.from({ length: 5 }, (_, c) =>
      Array.from({ length: 4 }, (_, r) => mk(REG[(c + r) % REG.length]))
    )
  );
  const [bet, setBet] = useState(20);
  const [spinning, setSpinning] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [autoLeft, setAutoLeft] = useState(0);
  const [activeMult, setActiveMult] = useState(1);
  const [winKeys, setWinKeys] = useState<Set<string>>(new Set());
  const [lastWin, setLastWin] = useState(0);
  const [banner, setBanner] = useState('');
  const busyRef = useRef(false);

  const pickSym = async (rng: FairRng, allowScat: boolean): Promise<BK> => {
    let t = (await rng.nextFloat()) * TOT;
    for (const item of WEIGHTS) {
      if (!allowScat && item.sym === 'scatter') continue;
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
    setActiveMult(1);
    setLastWin(0);
    setBanner('');
    casinoAudio.chip();
    casinoAudio.spinTick();

    const roundNonce = consumeNonce();
    const fair = await createFairRoundSeed(clientSeed, roundNonce);
    const rng = new FairRng(fair.serverSeed, fair.clientSeed, fair.nonce);

    const g: Cell[][] = [];
    for (let c = 0; c < 5; c++) {
      const col: Cell[] = [];
      for (let r = 0; r < 4; r++) col.push(mk(await pickSym(rng, true)));
      g.push(col);
    }

    await new Promise((r) => setTimeout(r, turbo ? 420 : 1300));
    casinoAudio.reelStop(2);

    let totalWin = 0;
    let combo = 0;
    let maxMult = 1;

    for (let step = 0; step < 6; step++) {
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

      combo += 1;
      const mult = MULTS[Math.min(step, MULTS.length - 1)];
      maxMult = Math.max(maxMult, mult);
      setActiveMult(mult);
      setGrid(g.map((col) => col.map((x) => ({ ...x }))));
      setWinKeys(keys);
      const stepWin = roundChips(raw * mult);
      totalWin = roundChips(totalWin + stepWin);
      setLastWin(totalWin);
      casinoAudio.cascade(step);
      if (combo >= 3) casinoAudio.combo(combo);
      setBanner(`Combo ${combo}! ×${mult} · +${formatChips(stepWin)}`);
      await new Promise((r) => setTimeout(r, turbo ? 280 : 650));

      for (let c = 0; c < 5; c++) {
        const keep = g[c].filter((_, r) => !keys.has(`${c}-${r}`));
        const fresh: Cell[] = [];
        while (fresh.length < 4 - keep.length) fresh.push(mk(await pickSym(rng, false)));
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
      else if (combo >= 3) casinoAudio.combo(combo);
      else casinoAudio.win();
      setBanner(`Knockout Win ${formatChips(totalWin)} · ${combo} combo(s)`);
    } else {
      casinoAudio.loss();
    }

    await onSettleRound({
      game: 'boxing_king',
      betAmount: bet,
      payout: totalWin,
      outcome: totalWin > bet ? 'win' : totalWin === bet ? 'push' : 'loss',
      summary: `Ring Champion: ${combo} combo(s)`,
      serverSeedHash: fair.serverSeedHash,
      serverSeed: fair.serverSeed,
      clientSeed: fair.clientSeed,
      nonce: fair.nonce,
      resultDetail: `${combo} combo cascade(s) · max ×${maxMult}`,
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
      <div className="rounded-2xl border-2 border-[#B92B27]/70 bg-gradient-to-b from-[#331010] via-[#170E0E] to-[#0C0909] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#C9A25B]/25 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F5DC8E]">
              Ring Champion
            </h2>
            <p className="text-xs text-[#E4DFD4]/65">
              5×4 Combo Punch Reels · Escalating ×1 to ×8 Multipliers
            </p>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-[11px] uppercase text-[#C9A25B]">Balance</div>
            <div className="text-lg font-semibold text-[#F4F1EA]">{formatChips(balance)}</div>
          </div>
        </div>

        {/* Combo Bar */}
        <div className="px-5 pt-4 flex justify-center">
          <div className="w-full max-w-md rounded-full border border-[#FCA5A5]/45 bg-black/45 px-5 py-1.5 flex items-center justify-around">
            {MULTS.map((m) => (
              <span
                key={m}
                className={`font-mono font-bold transition-transform ${
                  activeMult === m ? 'text-2xl text-[#F5C542] scale-110' : 'text-sm text-[#E4DFD4]/45'
                }`}
              >
                ×{m}
              </span>
            ))}
          </div>
        </div>

        {/* 5x4 Ring Grid */}
        <div className="p-4 sm:p-6">
          <div className={`max-w-[620px] mx-auto grid grid-cols-5 gap-1.5 sm:gap-2.5 p-3 rounded-xl bg-[#0F1218] border border-[#B92B27]/35 ${spinning ? 'animate-reel-blur' : ''}`}>
            {[0, 1, 2, 3].map((r) =>
              [0, 1, 2, 3, 4].map((c) => {
                const cell = grid[c][r];
                const hit = winKeys.has(`${c}-${r}`);
                const bg =
                  cell.sym === 'wild'
                    ? 'bg-gradient-to-b from-[#0E3B2B] to-[#082118] border-[#6EE7B7]'
                    : cell.sym === 'scatter'
                    ? 'bg-gradient-to-b from-[#6E1A16] to-[#3B0C0A] border-[#F5DC8E]'
                    : 'bg-gradient-to-b from-[#232934] to-[#161A22] border-[#F4F1EA]/12';
                return (
                  <div
                    key={`${cell.id}-${c}-${r}`}
                    className={`aspect-[5/6] rounded-lg border-2 flex flex-col items-center justify-center animate-card-deal transition-transform ${bg} ${
                      hit ? 'ring-2 ring-[#F5C542] scale-[1.04]' : ''
                    }`}
                  >
                    {renderBK(cell.sym)}
                    {(cell.sym === 'wild' || cell.sym === 'scatter') && (
                      <span className="text-[9px] font-bold uppercase tracking-wider text-[#FFF0B8] mt-1">
                        {cell.sym}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
          <div className="h-6 mt-3 text-center text-sm font-medium text-[#FFF0B8]">
            {banner || 'Consecutive cascades punch up to ×8'}
          </div>
        </div>

        {/* Bottom Console */}
        <div className="px-5 py-4 border-t border-[#C9A25B]/25 bg-[#0A0707] flex flex-wrap items-center justify-between gap-4">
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
                    : 'bg-[#1D1515] border-[#F4F1EA]/15 text-[#F4F1EA]'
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
                autoLeft > 0 ? 'bg-[#C9A25B] text-[#0C100F] border-[#FFF0B8]' : 'bg-[#1D1515] text-[#F4F1EA] border-[#C9A25B]/45'
              }`}
              title="Autoplay"
            >
              {autoLeft > 0 ? <span className="text-xs font-mono font-bold px-1">{autoLeft}</span> : <RefreshCw className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setTurbo((v) => !v)}
              className={`p-2.5 rounded-full border ${
                turbo ? 'bg-[#D97706] text-[#0C100F] border-[#FDE68A]' : 'bg-[#1D1515] text-[#F4F1EA] border-[#C9A25B]/45'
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
