import React, { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import {
  cardLabel,
  createStandardDeck,
  PlayingCard,
  rankNumericValue,
} from '../../lib/cards';
import { createFairRoundSeed, FairRng, FairRoundSeed } from '../../lib/provablyFair';
import { casinoAudio } from '../../lib/sound';
import { formatChips, RoundSettlementInput, roundChips } from '../../types/casino';
import { PlayingCardView } from '../PlayingCardView';

interface Props {
  balance: number;
  clientSeed: string;
  consumeNonce: () => number;
  onSettleRound: (input: RoundSettlementInput) => Promise<void>;
  onNeedChips: () => void;
}

const CHIPS = [10, 25, 50, 100, 250];

function stepMultiplier(currentRankVal: number, guess: 'high' | 'low'): number {
  // Exact 13-rank probability with 3% house edge
  const winCount =
    guess === 'high' ? 14 - currentRankVal : currentRankVal - 2;
  const effective = Math.max(1, Math.min(12, winCount));
  const fair = 13 / effective;
  return roundChips(Math.max(1.08, fair * 0.96));
}

export const HighLowGame: React.FC<Props> = ({
  balance,
  clientSeed,
  consumeNonce,
  onSettleRound,
  onNeedChips,
}) => {
  const [bet, setBet] = useState(50);
  const [phase, setPhase] = useState<'idle' | 'active'>('idle');
  const [deck, setDeck] = useState<PlayingCard[]>([]);
  const [currentCard, setCurrentCard] = useState<PlayingCard | null>(null);
  const [history, setHistory] = useState<PlayingCard[]>([]);
  const [multiplier, setMultiplier] = useState(1);
  const [seed, setSeed] = useState<FairRoundSeed | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  const curVal = currentCard ? rankNumericValue(currentCard.rank) : 8;
  const hiMult = stepMultiplier(curVal, 'high');
  const loMult = stepMultiplier(curVal, 'low');

  const handleStart = async () => {
    if (balance < bet) {
      onNeedChips();
      return;
    }
    casinoAudio.chip();
    const roundNonce = consumeNonce();
    const fair = await createFairRoundSeed(clientSeed, roundNonce);
    const rng = new FairRng(fair.serverSeed, fair.clientSeed, fair.nonce);
    const shuffled = await rng.shuffle(createStandardDeck());
    const first = shuffled.shift()!;

    setSeed(fair);
    setDeck(shuffled);
    setCurrentCard(first);
    setHistory([first]);
    setMultiplier(1);
    setPhase('active');
    setStatusMsg('Predict whether the next card is higher or lower.');
    casinoAudio.card();
  };

  const handleGuess = async (guess: 'high' | 'low') => {
    if (phase !== 'active' || !currentCard || !seed || deck.length === 0) return;
    const nextDeck = [...deck];
    const next = nextDeck.shift()!;
    const prevV = rankNumericValue(currentCard.rank);
    const nextV = rankNumericValue(next.rank);
    const gainMult = stepMultiplier(prevV, guess);

    const won =
      (guess === 'high' && nextV > prevV) ||
      (guess === 'low' && nextV < prevV);

    setHistory((prev) => [...prev, next].slice(-6));
    setCurrentCard(next);
    setDeck(nextDeck);

    if (won) {
      const newMult = roundChips(multiplier * gainMult);
      setMultiplier(newMult);
      setStatusMsg(`Correct! ${cardLabel(next)} · Cash out ${formatChips(roundChips(bet * newMult))}`);
      casinoAudio.cascade(history.length);
      if (history.length >= 3) casinoAudio.combo(history.length);
    } else if (nextV === prevV) {
      setStatusMsg(`Tie (${cardLabel(next)}) · Streak continues`);
      casinoAudio.card();
    } else {
      setPhase('idle');
      setStatusMsg(`Missed — ${cardLabel(next)} was not ${guess === 'high' ? 'higher' : 'lower'}.`);
      casinoAudio.loss();
      await onSettleRound({
        game: 'highlow',
        betAmount: bet,
        payout: 0,
        outcome: 'loss',
        summary: `High-Low busted on ${cardLabel(next)}`,
        serverSeedHash: seed.serverSeedHash,
        serverSeed: seed.serverSeed,
        clientSeed: seed.clientSeed,
        nonce: seed.nonce,
        resultDetail: `Trail: ${[...history, next].map(cardLabel).join(' → ')}`,
      });
    }
  };

  const handleCashOut = async () => {
    if (phase !== 'active' || !seed || multiplier <= 1) return;
    const payout = roundChips(bet * multiplier);
    setPhase('idle');
    setStatusMsg(`Cashed out ${formatChips(payout)} chips (×${multiplier})`);
    if (payout >= bet * 25) casinoAudio.megaWin();
    else if (payout >= bet * 10) casinoAudio.bigWin();
    else casinoAudio.cashout();

    await onSettleRound({
      game: 'highlow',
      betAmount: bet,
      payout,
      outcome: 'win',
      summary: `High-Low cash out ×${multiplier}`,
      serverSeedHash: seed.serverSeedHash,
      serverSeed: seed.serverSeed,
      clientSeed: seed.clientSeed,
      nonce: seed.nonce,
      resultDetail: `Trail: ${history.map(cardLabel).join(' → ')}`,
    });
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-5">
      <div className="rounded-2xl border-2 border-[#6B4423] felt-surface shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#C9A25B]/20 bg-black/25 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#F4F1EA]">High-Low</h2>
            <p className="text-xs text-[#E4DFD4]/65">
              Build a card streak and cash out at any multiplier · Aces high
            </p>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-[11px] uppercase tracking-wider text-[#C9A25B]">Balance</div>
            <div className="text-lg font-semibold text-[#F4F1EA]">{formatChips(balance)}</div>
          </div>
        </div>

        <div className="p-6 sm:p-10 min-h-[360px] flex flex-col items-center justify-between gap-8">
          <div className="flex items-center gap-6">
            {currentCard ? (
              <PlayingCardView card={currentCard} size="lg" />
            ) : (
              <div className="w-24 h-34 rounded-lg border-2 border-dashed border-[#C9A25B]/45 flex items-center justify-center text-xs text-[#E4DFD4]/60">
                Start Game
              </div>
            )}
            <div className="flex flex-col gap-1 font-mono tabular-nums">
              <span className="text-xs text-[#C9A25B] uppercase tracking-wider">Multiplier</span>
              <span className="text-3xl font-bold text-[#F4F1EA]">×{multiplier.toFixed(2)}</span>
              <span className="text-xs text-[#E4DFD4]/70">
                Value: {formatChips(roundChips(bet * multiplier))}
              </span>
            </div>
          </div>

          {history.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap justify-center">
              {history.map((c, i) => (
                <PlayingCardView key={`${c.rank}${c.suit}${i}`} card={c} size="sm" />
              ))}
            </div>
          )}

          <div className="text-center text-sm text-[#FFF0B8] min-h-[24px]">{statusMsg}</div>

          {phase === 'active' ? (
            <div className="flex items-center gap-3 flex-wrap justify-center">
              <button
                onClick={() => handleGuess('high')}
                disabled={curVal >= 14}
                className="px-5 py-2.5 rounded-lg bg-[#1D8A5A] text-[#F4F1EA] text-sm font-semibold hover:brightness-110 disabled:opacity-40 flex items-center gap-1.5 font-mono tabular-nums"
              >
                <ArrowUp className="w-4 h-4" />
                Higher ({hiMult}×)
              </button>
              <button
                onClick={() => handleGuess('low')}
                disabled={curVal <= 2}
                className="px-5 py-2.5 rounded-lg bg-[#B92B27] text-[#F4F1EA] text-sm font-semibold hover:brightness-110 disabled:opacity-40 flex items-center gap-1.5 font-mono tabular-nums"
              >
                <ArrowDown className="w-4 h-4" />
                Lower ({loMult}×)
              </button>
              {multiplier > 1 && (
                <button
                  onClick={handleCashOut}
                  className="px-6 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-bold hover:bg-[#D6B370] font-mono tabular-nums"
                >
                  Cash Out {formatChips(roundChips(bet * multiplier))}
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-4 flex-wrap justify-center">
              <div className="flex items-center gap-1.5">
                {CHIPS.map((c) => (
                  <button
                    key={c}
                    onClick={() => {
                      setBet(c);
                      casinoAudio.chip();
                    }}
                    className={`px-3 py-1.5 rounded-full text-xs font-mono tabular-nums font-semibold border transition-colors ${
                      bet === c
                        ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                        : 'bg-[#1A221F] border-[#F4F1EA]/15 text-[#F4F1EA]'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <button
                onClick={handleStart}
                className="px-7 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] font-mono tabular-nums"
              >
                Deal · {bet}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
