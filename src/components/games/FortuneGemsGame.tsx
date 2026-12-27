import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, RotateCw, Zap } from 'lucide-react';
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

type GemSymbol = 'ruby' | 'emerald' | 'sapphire' | 'topaz' | 'A' | 'K' | 'Q' | 'wild';

const PAYOUTS: Record<Exclude<GemSymbol, 'wild'>, number> = {
  ruby: 4.0,
  emerald: 3.0,
  sapphire: 2.0,
  topaz: 1.5,
  A: 1.0,
  K: 0.8,
  Q: 0.5,
};

const WILD_LINE_PAYOUT = 6.0;

const GEM_WEIGHTS: Array<{ sym: GemSymbol; w: number }> = [
  { sym: 'wild', w: 7 },
  { sym: 'ruby', w: 9 },
  { sym: 'emerald', w: 12 },
  { sym: 'sapphire', w: 14 },
  { sym: 'topaz', w: 16 },
  { sym: 'A', w: 18 },
  { sym: 'K', w: 20 },
  { sym: 'Q', w: 22 },
];
const GEM_TOTAL = GEM_WEIGHTS.reduce((s, r) => s + r.w, 0);

const MULT_WEIGHTS_NORMAL: Array<{ m: number; w: number }> = [
  { m: 1, w: 48 },
  { m: 2, w: 24 },
  { m: 3, w: 14 },
  { m: 5, w: 8 },
  { m: 10, w: 4 },
  { m: 15, w: 2 },
];
const MULT_WEIGHTS_EXTRA: Array<{ m: number; w: number }> = [
  { m: 2, w: 38 },
  { m: 3, w: 26 },
  { m: 5, w: 19 },
  { m: 10, w: 11 },
  { m: 15, w: 6 },
];

const PAYLINES: Array<Array<[number, number]>> = [
  [[0, 0], [1, 0], [2, 0]], // Top row
  [[0, 1], [1, 1], [2, 1]], // Mid row
  [[0, 2], [1, 2], [2, 2]], // Bottom row
  [[0, 0], [1, 1], [2, 2]], // Diagonal 1
  [[0, 2], [1, 1], [2, 0]], // Diagonal 2
];

const BET_STEPS = [5, 10, 20, 50, 100, 250, 500];

function GemTile({ sym, highlighted }: { sym: GemSymbol; highlighted: boolean }) {
  const ring = highlighted ? 'ring-2 ring-[#F5C542] shadow-[0_0_20px_rgba(245,197,66,0.6)] scale-[1.03]' : '';
  return (
    <div
      className={`aspect-square rounded-xl border border-[#C9A25B]/35 bg-gradient-to-b from-[#2B1B0F] via-[#1C120B] to-[#120B07] flex items-center justify-center p-2 transition-transform duration-150 ${ring}`}
    >
      {sym === 'wild' && (
        <svg viewBox="0 0 80 80" className="w-[88%] h-[88%]">
          <path d="M12 52 L16 24 L30 36 L40 16 L50 36 L64 24 L68 52 Z" fill="#E6B44C" stroke="#FFF0B8" strokeWidth="2.5" strokeLinejoin="round" />
          <rect x="12" y="52" width="56" height="14" rx="4" fill="#B92B27" stroke="#FFF0B8" strokeWidth="2" />
          <text x="40" y="62.5" textAnchor="middle" fill="#FFF8E3" fontSize="10.5" fontWeight="800" fontFamily="Plus Jakarta Sans, sans-serif">
            WILD
          </text>
        </svg>
      )}
      {sym === 'ruby' && (
        <svg viewBox="0 0 80 80" className="w-[80%] h-[80%]">
          <polygon points="40,8 68,28 58,68 22,68 12,28" fill="#C92A2A" stroke="#FF8787" strokeWidth="2.5" />
          <polygon points="40,18 54,32 48,58 32,58 26,32" fill="#E03131" />
          <polygon points="40,8 54,32 40,18" fill="#FFA8A8" opacity="0.65" />
        </svg>
      )}
      {sym === 'emerald' && (
        <svg viewBox="0 0 80 80" className="w-[80%] h-[80%]">
          <polygon points="24,10 56,10 68,26 68,54 56,70 24,70 12,54 12,26" fill="#0E7A4B" stroke="#6EE7B7" strokeWidth="2.5" />
          <rect x="24" y="24" width="32" height="32" rx="4" fill="#16A366" />
          <polygon points="24,10 56,10 46,24 34,24" fill="#A7F3D0" opacity="0.5" />
        </svg>
      )}
      {sym === 'sapphire' && (
        <svg viewBox="0 0 80 80" className="w-[80%] h-[80%]">
          <polygon points="40,8 66,40 40,72 14,40" fill="#1D4ED8" stroke="#93C5FD" strokeWidth="2.5" />
          <polygon points="40,20 54,40 40,60 26,40" fill="#2563EB" />
          <polygon points="40,8 54,40 40,20" fill="#BFDBFE" opacity="0.6" />
        </svg>
      )}
      {sym === 'topaz' && (
        <svg viewBox="0 0 80 80" className="w-[80%] h-[80%]">
          <circle cx="40" cy="40" r="28" fill="#D97706" stroke="#FDE68A" strokeWidth="2.5" />
          <polygon points="40,16 58,40 40,64 22,40" fill="#F59E0B" />
          <circle cx="32" cy="30" r="6" fill="#FEF3C7" opacity="0.55" />
        </svg>
      )}
      {(sym === 'A' || sym === 'K' || sym === 'Q') && (
        <span className="font-display text-4xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-b from-[#FFF3C8] via-[#E4B853] to-[#9B6B16]">
          {sym}
        </span>
      )}
    </div>
  );
}

const PREVIEW_GRID: GemSymbol[][] = [
  ['ruby', 'emerald', 'A'],
  ['wild', 'ruby', 'sapphire'],
  ['K', 'topaz', 'ruby'],
];

export const FortuneGemsGame: React.FC<Props> = ({
  balance,
  clientSeed,
  consumeNonce,
  onSettleRound,
  onNeedChips,
}) => {
  const [grid, setGrid] = useState<GemSymbol[][]>(PREVIEW_GRID);
  const [multStrip, setMultStrip] = useState<[number, number, number]>([2, 5, 10]);
  const [bet, setBet] = useState(20);
  const [extraBet, setExtraBet] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [autoLeft, setAutoLeft] = useState(0);
  const [winCells, setWinCells] = useState<Set<string>>(new Set());
  const [lastWin, setLastWin] = useState(0);
  const [banner, setBanner] = useState('');

  const busyRef = useRef(false);
  const effectiveBet = extraBet ? roundChips(bet * 1.5) : bet;

  const pickGem = async (rng: FairRng): Promise<GemSymbol> => {
    let t = (await rng.nextFloat()) * GEM_TOTAL;
    for (const item of GEM_WEIGHTS) {
      t -= item.w;
      if (t <= 0) return item.sym;
    }
    return 'Q';
  };

  const pickMult = async (rng: FairRng, useExtra: boolean): Promise<number> => {
    const list = useExtra ? MULT_WEIGHTS_EXTRA : MULT_WEIGHTS_NORMAL;
    const total = list.reduce((s, r) => s + r.w, 0);
    let t = (await rng.nextFloat()) * total;
    for (const item of list) {
      t -= item.w;
      if (t <= 0) return item.m;
    }
    return 1;
  };

  const executeSpin = async () => {
    if (busyRef.current) return;
    if (balance < effectiveBet) {
      setAutoLeft(0);
      setBanner('Insufficient virtual chips.');
      onNeedChips();
      return;
    }

    busyRef.current = true;
    setSpinning(true);
    setWinCells(new Set());
    setLastWin(0);
    setBanner('');
    casinoAudio.chip();
    casinoAudio.spinTick();

    const roundNonce = consumeNonce();
    const fair = await createFairRoundSeed(clientSeed, roundNonce);
    const rng = new FairRng(fair.serverSeed, fair.clientSeed, fair.nonce);

    const nextGrid: GemSymbol[][] = [];
    for (let c = 0; c < 3; c++) {
      const col: GemSymbol[] = [];
      for (let r = 0; r < 3; r++) col.push(await pickGem(rng));
      nextGrid.push(col);
    }

    const topMult = await pickMult(rng, extraBet);
    const centerMult = await pickMult(rng, extraBet);
    const botMult = await pickMult(rng, extraBet);

    await new Promise((res) => setTimeout(res, turbo ? 450 : 1400));
    casinoAudio.reelStop(1);

    // Evaluate 5 paylines
    let baseWin = 0;
    const hitSet = new Set<string>();
    const lineNotes: string[] = [];

    for (const line of PAYLINES) {
      const syms = line.map(([c, r]) => nextGrid[c][r]);
      const nonWild = syms.find((s) => s !== 'wild');
      if (!nonWild) {
        baseWin = roundChips(baseWin + bet * WILD_LINE_PAYOUT);
        line.forEach(([c, r]) => hitSet.add(`${c}-${r}`));
        lineNotes.push('Triple WILD');
      } else if (syms.every((s) => s === nonWild || s === 'wild')) {
        const pay = roundChips(bet * PAYOUTS[nonWild]);
        baseWin = roundChips(baseWin + pay);
        line.forEach(([c, r]) => hitSet.add(`${c}-${r}`));
        lineNotes.push(nonWild);
      }
    }

    const totalWin = roundChips(baseWin * centerMult);
    setGrid(nextGrid);
    setMultStrip([topMult, centerMult, botMult]);
    setWinCells(hitSet);
    setLastWin(totalWin);

    if (totalWin > 0) {
      if (totalWin >= effectiveBet * 25 && effectiveBet > 0) casinoAudio.megaWin();
      else if (totalWin >= effectiveBet * 10 && effectiveBet > 0) casinoAudio.bigWin();
      else if (centerMult >= 10) casinoAudio.combo(centerMult);
      else casinoAudio.win();
      setBanner(`Won ${formatChips(totalWin)} · ${lineNotes.length} line(s) × ${centerMult}`);
    } else {
      casinoAudio.loss();
    }

    const outcome =
      totalWin > effectiveBet ? 'win' : totalWin === effectiveBet ? 'push' : 'loss';

    await onSettleRound({
      game: 'fortune_gems',
      betAmount: effectiveBet,
      payout: totalWin,
      outcome,
      summary:
        totalWin > 0
          ? `Triple Gems: ${lineNotes.slice(0, 2).join(', ')} ×${centerMult}`
          : `Triple Gems: ×${centerMult} no line`,
      serverSeedHash: fair.serverSeedHash,
      serverSeed: fair.serverSeed,
      clientSeed: fair.clientSeed,
      nonce: fair.nonce,
      resultDetail: `Mult ×${centerMult} · ${lineNotes.length} winning line(s)`,
    });

    busyRef.current = false;
    setSpinning(false);
  };

  useEffect(() => {
    if (autoLeft > 0 && !spinning) {
      const t = window.setTimeout(() => {
        setAutoLeft((p) => Math.max(0, p - 1));
        executeSpin();
      }, turbo ? 220 : 520);
      return () => window.clearTimeout(t);
    }
  }, [autoLeft, spinning, turbo]);

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-5">
      <div className="rounded-2xl border-2 border-[#A07026] bg-gradient-to-b from-[#3E2010] via-[#27150A] to-[#170C05] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#C9A25B]/25 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-b from-[#FFF3C8] to-[#D9A73E]">
              Triple Gems
            </h2>
            <p className="text-xs text-[#E4DFD4]/65">
              3×3 Paylines + 4th Multiplier Reel (×1 to ×15)
            </p>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={() => setExtraBet((v) => !v)}
              disabled={spinning}
              className={`px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                extraBet
                  ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                  : 'bg-[#1A130D] border-[#C9A25B]/45 text-[#F5DC8E]'
              }`}
            >
              Extra Bet {extraBet ? 'ON' : 'OFF'}
            </button>
            <div className="text-right font-mono tabular-nums">
              <div className="text-[11px] uppercase text-[#C9A25B]">Balance</div>
              <div className="text-lg font-semibold text-[#F4F1EA]">{formatChips(balance)}</div>
            </div>
          </div>
        </div>

        {/* 3x3 Reels + 4th Multiplier Reel */}
        <div className="p-5 sm:p-8 flex flex-col items-center gap-5 bg-[radial-gradient(ellipse_at_50%_40%,rgba(168,108,28,0.22)_0%,rgba(23,12,5,0)_75%)]">
          <div className={`w-full max-w-[540px] grid grid-cols-[1fr_1fr_1fr_84px] sm:grid-cols-[1fr_1fr_1fr_104px] gap-2 sm:gap-3 items-stretch ${spinning ? 'animate-reel-blur' : ''}`}>
            {/* 3x3 Gem Grid */}
            <div className="col-span-3 grid grid-cols-3 gap-2 sm:gap-3">
              {[0, 1, 2].map((r) =>
                [0, 1, 2].map((c) => (
                  <GemTile
                    key={`${c}-${r}`}
                    sym={grid[c][r]}
                    highlighted={winCells.has(`${c}-${r}`)}
                  />
                ))
              )}
            </div>

            {/* 4th Multiplier Reel */}
            <div className="rounded-xl border-2 border-[#C9A25B]/65 bg-gradient-to-b from-[#2A1809] via-[#4A2E11] to-[#2A1809] p-1.5 flex flex-col justify-between gap-1.5">
              {multStrip.map((m, idx) => {
                const isCenter = idx === 1;
                return (
                  <div
                    key={idx}
                    className={`flex-1 rounded-lg flex items-center justify-center font-mono font-bold transition-all ${
                      isCenter
                        ? 'bg-gradient-to-b from-[#FFF0B8] via-[#E4B853] to-[#A67121] text-[#3B2404] text-xl sm:text-2xl ring-2 ring-[#FFF5D1] shadow-lg'
                        : 'bg-black/35 text-[#E4DFD4]/45 text-sm'
                    }`}
                  >
                    ×{m}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="h-6 text-center text-sm font-medium text-[#FFF0B8]">
            {banner || (extraBet ? 'Extra Bet active: boosted ×2–×15 multiplier reel' : 'Match 3 symbols on any row or diagonal')}
          </div>
        </div>

        {/* Bottom Console */}
        <div className="px-5 py-4 border-t border-[#C9A25B]/25 bg-[#120A05] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 flex-wrap">
            {BET_STEPS.map((b) => (
              <button
                key={b}
                disabled={spinning}
                onClick={() => {
                  setBet(b);
                  casinoAudio.chip();
                }}
                className={`px-2.5 py-1.5 rounded-full text-xs font-mono tabular-nums font-semibold border transition-colors ${
                  bet === b
                    ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                    : 'bg-[#1F150E] border-[#F4F1EA]/15 text-[#F4F1EA]'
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
                autoLeft > 0 ? 'bg-[#C9A25B] text-[#0C100F] border-[#FFF0B8]' : 'bg-[#1F150E] text-[#F4F1EA] border-[#C9A25B]/45'
              }`}
              title="Autoplay"
            >
              {autoLeft > 0 ? <span className="text-xs font-mono font-bold px-1">{autoLeft}</span> : <RefreshCw className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setTurbo((v) => !v)}
              className={`p-2.5 rounded-full border ${
                turbo ? 'bg-[#D97706] text-[#0C100F] border-[#FDE68A]' : 'bg-[#1F150E] text-[#F4F1EA] border-[#C9A25B]/45'
              }`}
              title="Turbo"
            >
              <Zap className="w-4 h-4" />
            </button>
            <button
              onClick={executeSpin}
              disabled={spinning}
              className="px-6 py-2.5 rounded-full bg-gradient-to-b from-[#FFF0B8] via-[#D9A73E] to-[#9B6B16] text-[#3B2404] text-sm font-bold inline-flex items-center gap-2 hover:brightness-105 disabled:opacity-65 font-mono tabular-nums"
            >
              <RotateCw className={`w-4 h-4 ${spinning ? 'animate-spin' : ''}`} />
              Spin · {formatChips(effectiveBet)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
