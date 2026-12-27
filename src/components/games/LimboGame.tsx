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

const BETS = [10, 25, 50, 100, 250];
const TARGET_PRESETS = [1.5, 2, 3, 5, 10, 25];

export const LimboGame: React.FC<Props> = ({
  balance,
  clientSeed,
  consumeNonce,
  onSettleRound,
  onNeedChips,
}) => {
  const [bet, setBet] = useState(50);
  const [target, setTarget] = useState(2.0);
  const [rolling, setRolling] = useState(false);
  const [result, setResult] = useState<number | null>(null);
  const [wonLast, setWonLast] = useState<boolean | null>(null);
  const [recent, setRecent] = useState<Array<{ val: number; win: boolean }>>([]);

  const winChance = Math.min(92, Math.max(0.9, (96 / Math.max(1.05, target))));
  const potentialPayout = roundChips(bet * target);

  const handleRoll = async () => {
    if (rolling) return;
    if (balance < bet) {
      onNeedChips();
      return;
    }
    setRolling(true);
    casinoAudio.chip();

    const roundNonce = consumeNonce();
    const fair = await createFairRoundSeed(clientSeed, roundNonce);
    const rng = new FairRng(fair.serverSeed, fair.clientSeed, fair.nonce);
    const r = await rng.nextFloat();
    const rolled = roundChips(Math.max(1.0, Math.min(1000, 0.96 / (1 - r))));
    const won = rolled >= target;

    await new Promise((res) => setTimeout(res, 180));
    setResult(rolled);
    setWonLast(won);
    setRecent((prev) => [{ val: rolled, win: won }, ...prev].slice(0, 10));

    if (won) {
      if (target >= 50) casinoAudio.megaWin();
      else if (target >= 10) casinoAudio.bigWin();
      else casinoAudio.win();
    } else {
      casinoAudio.loss();
    }

    await onSettleRound({
      game: 'limbo',
      betAmount: bet,
      payout: won ? potentialPayout : 0,
      outcome: won ? 'win' : 'loss',
      summary: `Limbo: rolled ×${rolled.toFixed(2)} vs target ×${target.toFixed(2)}`,
      serverSeedHash: fair.serverSeedHash,
      serverSeed: fair.serverSeed,
      clientSeed: fair.clientSeed,
      nonce: fair.nonce,
      resultDetail: `Rolled ×${rolled.toFixed(2)} (target ×${target.toFixed(2)})`,
    });

    setRolling(false);
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-5">
      <div className="rounded-2xl border-2 border-[#C9A25B]/45 bg-[#11151C] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#F4F1EA]/10 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-bold text-[#F5DC8E]">Limbo</h2>
            <p className="text-xs text-[#9BA59E]">
              Set any target multiplier — beat the roll to win instantly
            </p>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-[11px] uppercase text-[#C9A25B]">Balance</div>
            <div className="text-lg font-semibold text-[#F4F1EA]">{formatChips(balance)}</div>
          </div>
        </div>

        {/* Result Readout */}
        <div className="p-8 sm:p-12 flex flex-col items-center gap-5">
          <div
            className={`font-mono tabular-nums text-6xl sm:text-8xl font-bold transition-colors ${
              wonLast === true
                ? 'text-[#6EE7B7]'
                : wonLast === false
                ? 'text-[#FCA5A5]'
                : 'text-[#F4F1EA]'
            }`}
          >
            {result !== null ? `${result.toFixed(2)}×` : '—.—×'}
          </div>

          {recent.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap justify-center">
              {recent.map((r, i) => (
                <span
                  key={i}
                  className={`px-2 py-0.5 rounded text-xs font-mono tabular-nums font-semibold ${
                    r.win ? 'bg-[#1D8A5A]/25 text-[#6EE7B7]' : 'bg-[#B92B27]/25 text-[#FCA5A5]'
                  }`}
                >
                  {r.val.toFixed(2)}×
                </span>
              ))}
            </div>
          )}

          {/* Target Multiplier Input */}
          <div className="w-full max-w-lg grid sm:grid-cols-3 gap-3 text-center">
            <label className="rounded-xl bg-[#181E27] border border-[#F4F1EA]/12 p-3 flex flex-col gap-1">
              <span className="text-[11px] text-[#9BA59E]">Target Multiplier</span>
              <input
                type="number"
                min={1.1}
                max={100}
                step={0.1}
                value={target}
                onChange={(e) => setTarget(Math.max(1.1, Math.min(100, Number(e.target.value) || 2)))}
                className="bg-transparent text-center font-mono text-xl font-bold text-[#F5DC8E] focus:outline-none"
              />
            </label>
            <div className="rounded-xl bg-[#181E27] border border-[#F4F1EA]/12 p-3 flex flex-col gap-1">
              <span className="text-[11px] text-[#9BA59E]">Win Chance</span>
              <span className="font-mono text-xl font-bold text-[#F4F1EA]">
                {winChance.toFixed(1)}%
              </span>
            </div>
            <div className="rounded-xl bg-[#181E27] border border-[#F4F1EA]/12 p-3 flex flex-col gap-1">
              <span className="text-[11px] text-[#9BA59E]">Payout on Win</span>
              <span className="font-mono text-xl font-bold text-[#6EE7B7]">
                {formatChips(potentialPayout)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap justify-center">
            {TARGET_PRESETS.map((p) => (
              <button
                key={p}
                onClick={() => setTarget(p)}
                className={`px-3 py-1 rounded-md text-xs font-mono border ${
                  target === p
                    ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F] font-bold'
                    : 'bg-[#181E27] border-[#F4F1EA]/12 text-[#9BA59E] hover:text-[#F4F1EA]'
                }`}
              >
                {p}×
              </button>
            ))}
          </div>
        </div>

        {/* Bottom Controls */}
        <div className="px-5 py-4 bg-[#0D1016] border-t border-[#F4F1EA]/10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 flex-wrap">
            {BETS.map((b) => (
              <button
                key={b}
                onClick={() => {
                  setBet(b);
                  casinoAudio.chip();
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-mono font-semibold border ${
                  bet === b
                    ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                    : 'bg-[#181E27] border-[#F4F1EA]/15 text-[#F4F1EA]'
                }`}
              >
                {b}
              </button>
            ))}
          </div>

          <button
            onClick={handleRoll}
            disabled={rolling}
            className="px-8 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-bold hover:bg-[#D6B370] disabled:opacity-60 font-mono tabular-nums"
          >
            Roll · {bet}
          </button>
        </div>
      </div>
    </div>
  );
};
