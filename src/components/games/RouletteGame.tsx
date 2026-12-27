import React, { useState } from 'react';
import { getRouletteColor, ROULETTE_WHEEL_ORDER } from '../../lib/cards';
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

type BetType =
  | { kind: 'straight'; num: number; label: string }
  | { kind: 'red'; label: string }
  | { kind: 'black'; label: string }
  | { kind: 'even'; label: string }
  | { kind: 'odd'; label: string }
  | { kind: 'low'; label: string }
  | { kind: 'high'; label: string }
  | { kind: 'dozen'; dozen: 1 | 2 | 3; label: string };

const CHIPS = [10, 25, 50, 100, 250];
const SLICE_DEG = 360 / ROULETTE_WHEEL_ORDER.length;

function calcPayout(bet: BetType, result: number, amount: number): number {
  const color = getRouletteColor(result);
  switch (bet.kind) {
    case 'straight':
      return result === bet.num ? roundChips(amount * 36) : 0;
    case 'red':
      return color === 'red' ? roundChips(amount * 2) : 0;
    case 'black':
      return color === 'black' ? roundChips(amount * 2) : 0;
    case 'even':
      return result !== 0 && result % 2 === 0 ? roundChips(amount * 2) : 0;
    case 'odd':
      return result !== 0 && result % 2 === 1 ? roundChips(amount * 2) : 0;
    case 'low':
      return result >= 1 && result <= 18 ? roundChips(amount * 2) : 0;
    case 'high':
      return result >= 19 && result <= 36 ? roundChips(amount * 2) : 0;
    case 'dozen': {
      const start = (bet.dozen - 1) * 12 + 1;
      return result >= start && result < start + 12 ? roundChips(amount * 3) : 0;
    }
  }
}

export const RouletteGame: React.FC<Props> = ({
  balance,
  clientSeed,
  consumeNonce,
  onSettleRound,
  onNeedChips,
}) => {
  const [chipAmount, setChipAmount] = useState(25);
  const [selectedBet, setSelectedBet] = useState<BetType>({ kind: 'red', label: 'Red' });
  const [spinning, setSpinning] = useState(false);
  const [wheelAngle, setWheelAngle] = useState(0);
  const [lastResult, setLastResult] = useState<number | null>(null);
  const [recentHistory, setRecentHistory] = useState<number[]>([]);
  const [resultMsg, setResultMsg] = useState('');

  const handleSpin = async () => {
    if (spinning) return;
    if (balance < chipAmount) {
      onNeedChips();
      return;
    }
    setSpinning(true);
    setResultMsg('');
    casinoAudio.chip();

    const roundNonce = consumeNonce();
    const fair = await createFairRoundSeed(clientSeed, roundNonce);
    const rng = new FairRng(fair.serverSeed, fair.clientSeed, fair.nonce);
    const resultNum = await rng.nextInt(37);
    const resultIdx = ROULETTE_WHEEL_ORDER.indexOf(resultNum);

    // Rotate wheel so resultIdx lands directly under top pointer (0 deg)
    const targetMod = (360 - resultIdx * SLICE_DEG - SLICE_DEG / 2) % 360;
    setWheelAngle((prev) => {
      const base = Math.ceil(prev / 360) * 360;
      return base + 360 * 5 + targetMod;
    });

    casinoAudio.spinTick();
    await new Promise((res) => setTimeout(res, 2200));

    const payout = calcPayout(selectedBet, resultNum, chipAmount);
    const color = getRouletteColor(resultNum);
    const won = payout > 0;
    setLastResult(resultNum);
    setRecentHistory((prev) => [resultNum, ...prev].slice(0, 10));

    const msg = won
      ? `Ball landed on ${resultNum} (${color}) · Won +${formatChips(payout - chipAmount)}`
      : `Ball landed on ${resultNum} (${color}) · No win`;
    setResultMsg(msg);

    if (won) {
      if (payout >= chipAmount * 25) casinoAudio.megaWin();
      else if (payout >= chipAmount * 10) casinoAudio.bigWin();
      else casinoAudio.win();
    } else casinoAudio.loss();

    await onSettleRound({
      game: 'roulette',
      betAmount: chipAmount,
      payout,
      outcome: won ? 'win' : 'loss',
      summary: `${selectedBet.label} vs ${resultNum} (${color})`,
      serverSeedHash: fair.serverSeedHash,
      serverSeed: fair.serverSeed,
      clientSeed: fair.clientSeed,
      nonce: fair.nonce,
      resultDetail: `Pocket ${resultNum} (${color})`,
    });

    setSpinning(false);
  };

  const betKey =
    selectedBet.kind === 'straight'
      ? `s-${selectedBet.num}`
      : selectedBet.kind === 'dozen'
      ? `d-${selectedBet.dozen}`
      : selectedBet.kind;

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col gap-5">
      <div className="rounded-2xl border-2 border-[#6B4423] felt-surface shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#C9A25B]/20 bg-black/25 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#F4F1EA]">
              European Roulette
            </h2>
            <p className="text-xs text-[#E4DFD4]/65">
              Single zero (0–36) · Straight pays 35:1 · Dozens pay 2:1
            </p>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-[11px] uppercase tracking-wider text-[#C9A25B]">Balance</div>
            <div className="text-lg font-semibold text-[#F4F1EA]">{formatChips(balance)}</div>
          </div>
        </div>

        <div className="p-5 sm:p-8 grid lg:grid-cols-[310px_1fr] gap-8 items-center">
          {/* Spinning SVG Wheel */}
          <div className="flex flex-col items-center gap-4">
            <div className="relative w-[264px] h-[264px]">
              {/* Top Pointer */}
              <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[9px] border-l-transparent border-r-[9px] border-r-transparent border-t-[16px] border-t-[#F5DC8E] z-20 drop-shadow" />
              <svg
                viewBox="-110 -110 220 220"
                className="w-full h-full drop-shadow-2xl"
                style={{
                  transform: `rotate(${wheelAngle}deg)`,
                  transition: spinning ? 'transform 2200ms cubic-bezier(0.14, 0.85, 0.2, 1)' : 'none',
                }}
              >
                <circle r="106" fill="#3B1E0F" stroke="#C9A25B" strokeWidth="4" />
                {ROULETTE_WHEEL_ORDER.map((num, idx) => {
                  const a1 = ((idx * SLICE_DEG - 90) * Math.PI) / 180;
                  const a2 = (((idx + 1) * SLICE_DEG - 90) * Math.PI) / 180;
                  const x1 = 96 * Math.cos(a1);
                  const y1 = 96 * Math.sin(a1);
                  const x2 = 96 * Math.cos(a2);
                  const y2 = 96 * Math.sin(a2);
                  const color = getRouletteColor(num);
                  const fill =
                    color === 'green' ? '#146E46' : color === 'red' ? '#A3201C' : '#161A1C';
                  const midAngle = (idx + 0.5) * SLICE_DEG;
                  return (
                    <g key={num}>
                      <path
                        d={`M 0 0 L ${x1} ${y1} A 96 96 0 0 1 ${x2} ${y2} Z`}
                        fill={fill}
                        stroke="#C9A25B"
                        strokeWidth="0.6"
                      />
                      <text
                        transform={`rotate(${midAngle}) translate(0, -82)`}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fill="#F4F1EA"
                        fontSize="7.2"
                        fontFamily="IBM Plex Mono, monospace"
                        fontWeight="600"
                      >
                        {num}
                      </text>
                    </g>
                  );
                })}
                <circle r="60" fill="#2A150B" stroke="#C9A25B" strokeWidth="2.2" />
                <circle r="18" fill="#C9A25B" stroke="#FFF0B8" strokeWidth="1.5" />
                <path d="M-12 0 L12 0 M0 -12 L0 12" stroke="#3B2404" strokeWidth="2" />
              </svg>
              {lastResult !== null && !spinning && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-12 h-12 rounded-full bg-[#0C100F]/90 border-2 border-[#C9A25B] flex items-center justify-center font-mono tabular-nums text-lg font-bold text-[#FFF0B8]">
                    {lastResult}
                  </div>
                </div>
              )}
            </div>

            {recentHistory.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap justify-center">
                {recentHistory.map((n, i) => {
                  const col = getRouletteColor(n);
                  const cls =
                    col === 'green'
                      ? 'bg-[#146E46]'
                      : col === 'red'
                      ? 'bg-[#A3201C]'
                      : 'bg-[#161A1C]';
                  return (
                    <span
                      key={`${n}-${i}`}
                      className={`w-7 h-7 rounded-full ${cls} border border-[#F4F1EA]/25 text-[11px] font-mono tabular-nums font-semibold flex items-center justify-center`}
                    >
                      {n}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* Betting Board */}
          <div className="flex flex-col gap-4">
            {/* Number Grid */}
            <div className="grid grid-cols-[44px_1fr] gap-1.5">
              <button
                onClick={() => setSelectedBet({ kind: 'straight', num: 0, label: 'Straight 0' })}
                className={`rounded-md bg-[#146E46] border text-sm font-mono font-bold transition-all min-h-[116px] ${
                  betKey === 's-0'
                    ? 'border-[#FFF0B8] ring-2 ring-[#C9A25B]'
                    : 'border-[#F4F1EA]/25 hover:border-[#F4F1EA]/60'
                }`}
              >
                0
              </button>
              <div className="grid grid-cols-6 sm:grid-cols-9 md:grid-cols-12 gap-1">
                {Array.from({ length: 36 }, (_, i) => i + 1).map((n) => {
                  const red = getRouletteColor(n) === 'red';
                  const active = betKey === `s-${n}`;
                  return (
                    <button
                      key={n}
                      onClick={() =>
                        setSelectedBet({ kind: 'straight', num: n, label: `Straight ${n}` })
                      }
                      className={`h-9 rounded text-xs font-mono tabular-nums font-semibold border transition-all ${
                        red ? 'bg-[#A3201C]' : 'bg-[#161A1C]'
                      } ${
                        active
                          ? 'border-[#FFF0B8] ring-2 ring-[#C9A25B] scale-105 z-10'
                          : 'border-[#F4F1EA]/20 hover:border-[#F4F1EA]/60'
                      }`}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Outside Bets */}
            <div className="grid grid-cols-3 gap-1.5">
              {([1, 2, 3] as const).map((d) => (
                <button
                  key={d}
                  onClick={() =>
                    setSelectedBet({
                      kind: 'dozen',
                      dozen: d,
                      label: d === 1 ? '1st 12' : d === 2 ? '2nd 12' : '3rd 12',
                    })
                  }
                  className={`py-2 rounded-md text-xs font-semibold border transition-colors ${
                    betKey === `d-${d}`
                      ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                      : 'bg-black/30 border-[#F4F1EA]/20 text-[#F4F1EA] hover:border-[#C9A25B]/60'
                  }`}
                >
                  {d === 1 ? '1st 12' : d === 2 ? '2nd 12' : '3rd 12'}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {(
                [
                  { kind: 'low', label: '1–18' },
                  { kind: 'even', label: 'Even' },
                  { kind: 'red', label: 'Red' },
                  { kind: 'black', label: 'Black' },
                  { kind: 'odd', label: 'Odd' },
                  { kind: 'high', label: '19–36' },
                ] as const
              ).map((item) => {
                const active = betKey === item.kind;
                const tint =
                  item.kind === 'red'
                    ? 'bg-[#A3201C]'
                    : item.kind === 'black'
                    ? 'bg-[#161A1C]'
                    : 'bg-black/30';
                return (
                  <button
                    key={item.kind}
                    onClick={() => setSelectedBet(item)}
                    className={`py-2.5 rounded-md text-xs font-semibold border transition-all ${tint} ${
                      active
                        ? 'border-[#FFF0B8] ring-2 ring-[#C9A25B] text-[#FFF0B8]'
                        : 'border-[#F4F1EA]/20 text-[#F4F1EA] hover:border-[#C9A25B]/60'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {resultMsg && (
              <div className="text-center font-medium text-sm text-[#FFF0B8] py-1">
                {resultMsg}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Spin Bar */}
        <div className="px-5 py-4 bg-[#121715]/95 border-t border-[#C9A25B]/20 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 flex-wrap justify-center">
            {CHIPS.map((c) => (
              <button
                key={c}
                disabled={spinning}
                onClick={() => {
                  setChipAmount(c);
                  casinoAudio.chip();
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-mono tabular-nums font-semibold border transition-colors ${
                  chipAmount === c
                    ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                    : 'bg-[#1A221F] border-[#F4F1EA]/15 text-[#F4F1EA]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <button
            onClick={handleSpin}
            disabled={spinning}
            className="px-7 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] disabled:opacity-60 transition-colors whitespace-nowrap font-mono tabular-nums"
          >
            {spinning ? 'Spinning…' : `Spin · ${selectedBet.label} (${chipAmount})`}
          </button>
        </div>
      </div>
    </div>
  );
};
