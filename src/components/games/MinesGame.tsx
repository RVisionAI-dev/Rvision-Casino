import React, { useState } from 'react';
import { GemChip, GoldStar, NavalMine } from '../ThemedSymbols';
import { createFairRoundSeed, FairRng, FairRoundSeed } from '../../lib/provablyFair';
import { casinoAudio } from '../../lib/sound';
import { formatChips, RoundSettlementInput, roundChips } from '../../types/casino';

interface Props {
  balance: number;
  clientSeed: string;
  consumeNonce: () => number;
  onSettleRound: (input: RoundSettlementInput) => Promise<void>;
  onNeedChips: () => void;
}

const MINE_COUNTS = [1, 3, 5, 10, 15, 20];
const BETS = [10, 25, 50, 100, 250];

function calcMinesMultiplier(safePicked: number, mines: number): number {
  if (safePicked === 0) return 1;
  let prob = 1;
  for (let i = 0; i < safePicked; i++) {
    prob *= (25 - mines - i) / (25 - i);
  }
  return roundChips(Math.max(1.01, (0.96 / prob)));
}

export const MinesGame: React.FC<Props> = ({
  balance,
  clientSeed,
  consumeNonce,
  onSettleRound,
  onNeedChips,
}) => {
  const [bet, setBet] = useState(50);
  const [mineCount, setMineCount] = useState(5);
  const [phase, setPhase] = useState<'idle' | 'active' | 'ended'>('idle');
  const [mineSet, setMineSet] = useState<Set<number>>(new Set());
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [hitMine, setHitMine] = useState<number | null>(null);
  const [seed, setSeed] = useState<FairRoundSeed | null>(null);
  const [statusMsg, setStatusMsg] = useState('Choose mine count and press Start');

  const safeCount = phase === 'ended' && hitMine !== null ? Math.max(0, revealed.size - 1) : revealed.size;
  const currentMult = calcMinesMultiplier(safeCount, mineCount);
  const nextMult = calcMinesMultiplier(safeCount + 1, mineCount);

  const handleStart = async () => {
    if (balance < bet) {
      onNeedChips();
      return;
    }
    casinoAudio.chip();
    const roundNonce = consumeNonce();
    const fair = await createFairRoundSeed(clientSeed, roundNonce);
    const rng = new FairRng(fair.serverSeed, fair.clientSeed, fair.nonce);
    const indices = Array.from({ length: 25 }, (_, i) => i);
    const shuffled = await rng.shuffle(indices);
    const mines = new Set(shuffled.slice(0, mineCount));

    setSeed(fair);
    setMineSet(mines);
    setRevealed(new Set());
    setHitMine(null);
    setPhase('active');
    setStatusMsg('Pick tiles to uncover stars — cash out anytime');
  };

  const handleTile = async (idx: number) => {
    if (phase !== 'active' || revealed.has(idx) || !seed) return;
    const nextRev = new Set(revealed);
    nextRev.add(idx);
    setRevealed(nextRev);

    if (mineSet.has(idx)) {
      setHitMine(idx);
      setPhase('ended');
      casinoAudio.explosion();
      setStatusMsg('Boom! You hit a mine.');
      await onSettleRound({
        game: 'mines',
        betAmount: bet,
        payout: 0,
        outcome: 'loss',
        summary: `Mines (${mineCount}): hit mine after ${revealed.size} star(s)`,
        serverSeedHash: seed.serverSeedHash,
        serverSeed: seed.serverSeed,
        clientSeed: seed.clientSeed,
        nonce: seed.nonce,
        resultDetail: `${mineCount} mines · ${revealed.size} safe tiles`,
      });
    } else {
      const m = calcMinesMultiplier(nextRev.size, mineCount);
      casinoAudio.cascade(nextRev.size);
      if (nextRev.size >= 8) casinoAudio.combo(nextRev.size);
      setStatusMsg(`Safe! ×${m} · Cash out ${formatChips(roundChips(bet * m))}`);
    }
  };

  const handleCashOut = async () => {
    if (phase !== 'active' || safeCount === 0 || !seed) return;
    const payout = roundChips(bet * currentMult);
    setPhase('ended');
    if (payout >= bet * 25) casinoAudio.megaWin();
    else if (payout >= bet * 10) casinoAudio.bigWin();
    else casinoAudio.cashout();
    setStatusMsg(`Cashed out ${formatChips(payout)} chips (×${currentMult})`);
    await onSettleRound({
      game: 'mines',
      betAmount: bet,
      payout,
      outcome: 'win',
      summary: `Mines (${mineCount}): cashed ×${currentMult} (${safeCount} stars)`,
      serverSeedHash: seed.serverSeedHash,
      serverSeed: seed.serverSeed,
      clientSeed: seed.clientSeed,
      nonce: seed.nonce,
      resultDetail: `${safeCount} stars · ${mineCount} mines · ×${currentMult}`,
    });
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-5">
      <div className="rounded-2xl border-2 border-[#C9A25B]/45 bg-[#111816] shadow-2xl overflow-hidden grid md:grid-cols-[270px_1fr]">
        {/* Side Control Panel */}
        <div className="p-5 border-b md:border-b-0 md:border-r border-[#F4F1EA]/10 flex flex-col justify-between gap-5 bg-[#0D1211]">
          <div className="flex flex-col gap-4">
            <div>
              <h2 className="font-display text-3xl font-bold text-[#F5DC8E]">Mines</h2>
              <div className="text-xs text-[#9BA59E] font-mono tabular-nums">
                Balance: {formatChips(balance)}
              </div>
            </div>

            <div>
              <div className="text-xs text-[#9BA59E] mb-2">Bet Amount</div>
              <div className="grid grid-cols-3 gap-1.5">
                {BETS.map((b) => (
                  <button
                    key={b}
                    disabled={phase === 'active'}
                    onClick={() => {
                      setBet(b);
                      casinoAudio.chip();
                    }}
                    className={`py-1.5 rounded-lg text-xs font-mono font-semibold border disabled:opacity-45 ${
                      bet === b
                        ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                        : 'bg-[#1A221F] border-[#F4F1EA]/12 text-[#F4F1EA]'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs text-[#9BA59E] mb-2">Mines on Grid</div>
              <div className="grid grid-cols-3 gap-1.5">
                {MINE_COUNTS.map((mc) => (
                  <button
                    key={mc}
                    disabled={phase === 'active'}
                    onClick={() => setMineCount(mc)}
                    className={`py-1.5 rounded-lg text-xs font-mono font-semibold border disabled:opacity-45 ${
                      mineCount === mc
                        ? 'bg-[#B92B27] border-[#FCA5A5] text-[#F4F1EA]'
                        : 'bg-[#1A221F] border-[#F4F1EA]/12 text-[#F4F1EA]'
                    }`}
                  >
                    {mc}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg bg-[#151D1A] border border-[#F4F1EA]/8 p-3 text-xs font-mono tabular-nums flex flex-col gap-1">
              <div className="flex justify-between">
                <span className="text-[#9BA59E]">Current</span>
                <span className="text-[#F5DC8E] font-semibold">×{currentMult}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9BA59E]">Next Star</span>
                <span className="text-[#6EE7B7]">×{nextMult}</span>
              </div>
            </div>
          </div>

          {phase === 'active' ? (
            <button
              onClick={handleCashOut}
              disabled={safeCount === 0}
              className="w-full py-3 rounded-lg bg-[#1D8A5A] text-[#F4F1EA] text-sm font-bold hover:brightness-110 disabled:opacity-45 font-mono tabular-nums"
            >
              Cash Out {formatChips(roundChips(bet * currentMult))}
            </button>
          ) : (
            <button
              onClick={handleStart}
              className="w-full py-3 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-bold hover:bg-[#D6B370]"
            >
              Start Game
            </button>
          )}
        </div>

        {/* 5x5 Tile Grid */}
        <div className="p-5 sm:p-8 flex flex-col items-center justify-center gap-4">
          <div className="grid grid-cols-5 gap-2 sm:gap-2.5 w-full max-w-[390px]">
            {Array.from({ length: 25 }, (_, i) => {
              const isRev = revealed.has(i);
              const isMine = mineSet.has(i);
              const showAll = phase === 'ended';
              const isHitMine = hitMine === i;

              let cls = 'bg-[#1C2623] border-[#F4F1EA]/12 hover:bg-[#26342F] cursor-pointer';
              if (isRev && !isMine) cls = 'bg-[#103828] border-[#6EE7B7]/60';
              else if (isHitMine) cls = 'bg-[#6E1A16] border-[#FCA5A5]';
              else if (showAll && isMine) cls = 'bg-[#2C1615] border-[#B92B27]/50 opacity-85';
              else if (showAll && !isMine) cls = 'bg-[#161E1C] border-[#F4F1EA]/8 opacity-55';

              return (
                <button
                  key={i}
                  onClick={() => handleTile(i)}
                  disabled={phase !== 'active' || isRev}
                  className={`aspect-square rounded-xl border-2 flex items-center justify-center transition-all active:scale-95 ${cls}`}
                  aria-label={`Tile ${i + 1}`}
                >
                  {phase === 'active' && !isRev && (
                    <div className="w-7 h-7 sm:w-9 sm:h-9 opacity-45"><GemChip /></div>
                  )}
                  {isRev && !isMine && <div className="w-8 h-8 sm:w-10 sm:h-10 animate-chip-pop"><GoldStar /></div>}
                  {(isHitMine || (showAll && isMine)) && (
                    <div className="w-8 h-8 sm:w-10 sm:h-10"><NavalMine /></div>
                  )}
                </button>
              );
            })}
          </div>
          <div className="text-xs sm:text-sm font-medium text-[#FFF0B8] text-center min-h-[20px]">
            {statusMsg}
          </div>
        </div>
      </div>
    </div>
  );
};
