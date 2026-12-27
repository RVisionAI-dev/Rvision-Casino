import React, { useState } from 'react';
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

type PeryaColor = 'yellow' | 'white' | 'pink' | 'blue' | 'red' | 'green';

const COLORS: Array<{ id: PeryaColor; label: string; bg: string; text: string; border: string }> = [
  { id: 'yellow', label: 'Yellow', bg: 'bg-[#FACC15]', text: 'text-[#2B1F00]', border: 'border-[#FEF08A]' },
  { id: 'white', label: 'White', bg: 'bg-[#F4F1EA]', text: 'text-[#1A1A1A]', border: 'border-white' },
  { id: 'pink', label: 'Pink', bg: 'bg-[#EC4899]', text: 'text-white', border: 'border-[#FBCFE8]' },
  { id: 'blue', label: 'Blue', bg: 'bg-[#2563EB]', text: 'text-white', border: 'border-[#93C5FD]' },
  { id: 'red', label: 'Red', bg: 'bg-[#DC2626]', text: 'text-white', border: 'border-[#FCA5A5]' },
  { id: 'green', label: 'Green', bg: 'bg-[#16A34A]', text: 'text-white', border: 'border-[#86EFAC]' },
];

const CHIPS = [10, 25, 50, 100, 250];

export const ColorGame: React.FC<Props> = ({
  balance,
  clientSeed,
  consumeNonce,
  onSettleRound,
  onNeedChips,
}) => {
  const [chip, setChip] = useState(25);
  const [bets, setBets] = useState<Partial<Record<PeryaColor, number>>>({ red: 25 });
  const [dice, setDice] = useState<[PeryaColor, PeryaColor, PeryaColor]>([
    'yellow',
    'red',
    'blue',
  ]);
  const [rolling, setRolling] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const totalStake = Object.values(bets).reduce((s, v) => s + (v || 0), 0);

  const toggleColorBet = (color: PeryaColor) => {
    if (rolling) return;
    casinoAudio.chip();
    setBets((prev) => {
      const next = { ...prev };
      next[color] = (next[color] || 0) + chip;
      return next;
    });
  };

  const clearBets = () => {
    if (rolling) return;
    casinoAudio.button();
    setBets({});
    setStatusMsg('');
  };

  const handleRoll = async () => {
    if (rolling || totalStake <= 0) return;
    if (balance < totalStake) {
      onNeedChips();
      return;
    }

    setRolling(true);
    setStatusMsg('Dropping the 3 dice…');
    casinoAudio.spinTick();

    const roundNonce = consumeNonce();
    const fair = await createFairRoundSeed(clientSeed, roundNonce);
    const rng = new FairRng(fair.serverSeed, fair.clientSeed, fair.nonce);

    const d1 = COLORS[await rng.nextInt(6)].id;
    const d2 = COLORS[await rng.nextInt(6)].id;
    const d3 = COLORS[await rng.nextInt(6)].id;

    // Brief tumble animation ticks
    for (let i = 0; i < 4; i++) {
      setDice([
        COLORS[(i * 2) % 6].id,
        COLORS[(i * 2 + 2) % 6].id,
        COLORS[(i * 2 + 4) % 6].id,
      ]);
      await new Promise((r) => setTimeout(r, 110));
    }

    const landed: [PeryaColor, PeryaColor, PeryaColor] = [d1, d2, d3];
    setDice(landed);

    let grossPayout = 0;
    const hits: string[] = [];
    for (const c of COLORS) {
      const stake = bets[c.id] || 0;
      if (stake <= 0) continue;
      const matches = landed.filter((x) => x === c.id).length;
      if (matches > 0) {
        // Return original stake + matches * stake (1x / 2x / 3x win)
        grossPayout = roundChips(grossPayout + stake * (matches + 1));
        hits.push(`${c.label} ×${matches}`);
      }
    }

    const net = roundChips(grossPayout - totalStake);
    if (net > 0) {
      const triple = landed.every((x) => x === landed[0]);
      const maxMatches = Math.max(
        0,
        ...COLORS.map((c) => landed.filter((x) => x === c.id).length)
      );
      if (triple) {
        casinoAudio.megaWin();
      } else if (maxMatches >= 2) {
        casinoAudio.bigWin();
      } else {
        casinoAudio.win();
      }
      setStatusMsg(`Won +${formatChips(net)} chips (${hits.join(', ')})`);
    } else if (grossPayout === totalStake) {
      casinoAudio.push();
      setStatusMsg('Even break — stake returned');
    } else {
      casinoAudio.loss();
      setStatusMsg(`Landed: ${d1}, ${d2}, ${d3}`);
    }

    await onSettleRound({
      game: 'color_game',
      betAmount: totalStake,
      payout: grossPayout,
      outcome: net > 0 ? 'win' : net === 0 ? 'push' : 'loss',
      summary: `Color Game: ${d1} / ${d2} / ${d3}`,
      serverSeedHash: fair.serverSeedHash,
      serverSeed: fair.serverSeed,
      clientSeed: fair.clientSeed,
      nonce: fair.nonce,
      resultDetail: `Dice: ${d1}, ${d2}, ${d3}`,
    });

    setRolling(false);
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-5">
      <div className="rounded-2xl border-2 border-[#6B4423] felt-surface shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#C9A25B]/20 bg-black/25 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#F4F1EA]">Color Game</h2>
            <p className="text-xs text-[#E4DFD4]/65">
              Classic 3-Dice Perya board · Match 1, 2, or 3 dice for 1× / 2× / 3× profit
            </p>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-[11px] uppercase text-[#C9A25B]">Balance</div>
            <div className="text-lg font-semibold text-[#F4F1EA]">{formatChips(balance)}</div>
          </div>
        </div>

        <div className="p-6 sm:p-10 flex flex-col gap-8 items-center">
          {/* 3 Tumbling Color Dice */}
          <div className="flex items-center justify-center gap-5 sm:gap-8">
            {dice.map((dColor, idx) => {
              const info = COLORS.find((c) => c.id === dColor)!;
              return (
                <div
                  key={idx}
                  className={`w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border-4 shadow-2xl flex items-center justify-center transition-transform duration-150 ${info.bg} ${info.border} ${
                    rolling ? 'rotate-12 scale-95' : 'rotate-0 scale-100'
                  }`}
                >
                  <span className={`font-bold text-xs sm:text-sm uppercase tracking-wider ${info.text}`}>
                    {info.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="h-6 text-center text-sm font-medium text-[#FFF0B8]">
            {statusMsg || 'Tap colors below to place chips'}
          </div>

          {/* 6-Color Betting Mat */}
          <div className="w-full max-w-2xl grid grid-cols-2 sm:grid-cols-3 gap-3">
            {COLORS.map((c) => {
              const staked = bets[c.id] || 0;
              return (
                <button
                  key={c.id}
                  onClick={() => toggleColorBet(c.id)}
                  className={`relative h-22 rounded-xl border-2 shadow-lg flex flex-col items-center justify-center transition-transform active:scale-95 ${c.bg} ${c.border} ${c.text}`}
                >
                  <span className="font-bold text-base tracking-wide">{c.label}</span>
                  {staked > 0 && (
                    <span className="mt-1 px-2.5 py-0.5 rounded-full bg-[#0C100F] text-[#F5DC8E] font-mono tabular-nums text-xs font-semibold">
                      {formatChips(staked)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Console */}
        <div className="px-5 py-4 bg-[#121715]/95 border-t border-[#C9A25B]/20 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 flex-wrap">
            {CHIPS.map((c) => (
              <button
                key={c}
                onClick={() => {
                  setChip(c);
                  casinoAudio.chip();
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-mono tabular-nums font-semibold border ${
                  chip === c
                    ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                    : 'bg-[#1A221F] border-[#F4F1EA]/15 text-[#F4F1EA]'
                }`}
              >
                +{c}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={clearBets}
              disabled={rolling}
              className="px-4 py-2.5 rounded-lg bg-[#1A221F] border border-[#F4F1EA]/20 text-xs font-semibold text-[#F4F1EA] hover:bg-[#26312D]"
            >
              Clear
            </button>
            <button
              onClick={handleRoll}
              disabled={rolling || totalStake === 0}
              className="px-7 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] disabled:opacity-50 font-mono tabular-nums"
            >
              {rolling ? 'Rolling…' : `Roll · ${formatChips(totalStake)}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
