import React, { useState } from 'react';
import {
  blackjackHandValue,
  cardLabel,
  createStandardDeck,
  PlayingCard,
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

const CHIPS = [10, 25, 50, 100, 250, 500];

export const BlackjackGame: React.FC<Props> = ({
  balance,
  clientSeed,
  consumeNonce,
  onSettleRound,
  onNeedChips,
}) => {
  const [bet, setBet] = useState(50);
  const [activeBet, setActiveBet] = useState(0);
  const [phase, setPhase] = useState<'betting' | 'playing' | 'settled'>('betting');
  const [deck, setDeck] = useState<PlayingCard[]>([]);
  const [playerHand, setPlayerHand] = useState<PlayingCard[]>([]);
  const [dealerHand, setDealerHand] = useState<PlayingCard[]>([]);
  const [roundSeed, setRoundSeed] = useState<FairRoundSeed | null>(null);
  const [resultText, setResultText] = useState('');
  const [lastDelta, setLastDelta] = useState<number | null>(null);

  const playerVal = blackjackHandValue(playerHand);
  const dealerVal = blackjackHandValue(dealerHand);

  const finishRound = async (
    pHand: PlayingCard[],
    dHand: PlayingCard[],
    remainingDeck: PlayingCard[],
    wager: number,
    seed: FairRoundSeed,
    playerStood: boolean
  ) => {
    const revealedDealer: PlayingCard[] = dHand.map((c) => ({ ...c, faceDown: false }));
    let curDeck = [...remainingDeck];
    let pVal = blackjackHandValue(pHand);
    let dVal = blackjackHandValue(revealedDealer);

    if (playerStood && pVal <= 21) {
      while (dVal < 17 && curDeck.length > 0) {
        revealedDealer.push(curDeck.shift()!);
        dVal = blackjackHandValue(revealedDealer);
      }
    }

    setDealerHand(revealedDealer);
    setDeck(curDeck);
    setPhase('settled');

    const pBJ = pHand.length === 2 && pVal === 21;
    const dBJ = revealedDealer.length === 2 && dVal === 21;

    let payout = 0;
    let outcome: 'win' | 'loss' | 'push' = 'loss';
    let msg = '';

    if (pVal > 21) {
      msg = `Bust (${pVal}) — Dealer wins`;
      casinoAudio.loss();
    } else if (pBJ && !dBJ) {
      payout = roundChips(wager * 2.5);
      outcome = 'win';
      msg = `Blackjack! Pays 3:2 (+${formatChips(payout - wager)})`;
      casinoAudio.bigWin();
    } else if (dBJ && !pBJ) {
      msg = 'Dealer has Blackjack';
      casinoAudio.loss();
    } else if (dVal > 21) {
      payout = roundChips(wager * 2);
      outcome = 'win';
      msg = `Dealer busts (${dVal}) — You win`;
      casinoAudio.win();
    } else if (pVal > dVal) {
      payout = roundChips(wager * 2);
      outcome = 'win';
      msg = `You win ${pVal} vs ${dVal}`;
      casinoAudio.win();
    } else if (pVal < dVal) {
      msg = `Dealer wins ${dVal} vs ${pVal}`;
      casinoAudio.loss();
    } else {
      payout = wager;
      outcome = 'push';
      msg = `Push (${pVal}–${dVal}) — Bet returned`;
      casinoAudio.push();
    }

    setResultText(msg);
    setLastDelta(roundChips(payout - wager));

    await onSettleRound({
      game: 'blackjack',
      betAmount: wager,
      payout,
      outcome,
      summary: msg,
      serverSeedHash: seed.serverSeedHash,
      serverSeed: seed.serverSeed,
      clientSeed: seed.clientSeed,
      nonce: seed.nonce,
      resultDetail: `P: ${pHand.map(cardLabel).join(' ')} (${pVal}) | D: ${revealedDealer.map(cardLabel).join(' ')} (${dVal})`,
    });
  };

  const handleDeal = async () => {
    if (balance < bet) {
      onNeedChips();
      return;
    }
    casinoAudio.chip();
    const roundNonce = consumeNonce();
    const seed = await createFairRoundSeed(clientSeed, roundNonce);
    const rng = new FairRng(seed.serverSeed, seed.clientSeed, seed.nonce);
    const shuffled = await rng.shuffle(createStandardDeck());

    const pHand = [shuffled.shift()!, shuffled.shift()!];
    const dHand = [shuffled.shift()!, { ...shuffled.shift()!, faceDown: true }];

    setRoundSeed(seed);
    setActiveBet(bet);
    setPlayerHand(pHand);
    setDealerHand(dHand);
    setDeck(shuffled);
    setResultText('');
    setLastDelta(null);
    casinoAudio.card();

    const pVal = blackjackHandValue(pHand);
    if (pVal === 21) {
      await finishRound(pHand, dHand, shuffled, bet, seed, true);
    } else {
      setPhase('playing');
    }
  };

  const handleHit = async () => {
    if (phase !== 'playing' || !roundSeed || deck.length === 0) return;
    const nextDeck = [...deck];
    const card = nextDeck.shift()!;
    const nextPlayer = [...playerHand, card];
    setPlayerHand(nextPlayer);
    setDeck(nextDeck);
    casinoAudio.card();

    if (blackjackHandValue(nextPlayer) >= 21) {
      await finishRound(
        nextPlayer,
        dealerHand,
        nextDeck,
        activeBet,
        roundSeed,
        blackjackHandValue(nextPlayer) === 21
      );
    }
  };

  const handleStand = async () => {
    if (phase !== 'playing' || !roundSeed) return;
    await finishRound(playerHand, dealerHand, deck, activeBet, roundSeed, true);
  };

  const handleDouble = async () => {
    if (phase !== 'playing' || !roundSeed || playerHand.length !== 2) return;
    if (balance < activeBet * 2) {
      onNeedChips();
      return;
    }
    const doubled = roundChips(activeBet * 2);
    setActiveBet(doubled);
    const nextDeck = [...deck];
    const nextPlayer = [...playerHand, nextDeck.shift()!];
    setPlayerHand(nextPlayer);
    setDeck(nextDeck);
    casinoAudio.chip();
    await finishRound(nextPlayer, dealerHand, nextDeck, doubled, roundSeed, true);
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-5">
      <div className="rounded-2xl border-2 border-[#6B4423] felt-surface shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#C9A25B]/20 bg-black/25 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#F4F1EA]">Blackjack</h2>
            <p className="text-xs text-[#E4DFD4]/65">
              Blackjack pays 3:2 · Dealer stands on 17 · SHA-256 seeded shuffle
            </p>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-[11px] uppercase tracking-wider text-[#C9A25B]">Balance</div>
            <div className="text-lg font-semibold text-[#F4F1EA]">{formatChips(balance)}</div>
          </div>
        </div>

        {/* Card Arena */}
        <div className="p-6 sm:p-10 min-h-[380px] flex flex-col justify-between gap-10">
          {/* Dealer Zone */}
          <div className="flex flex-col items-center gap-3">
            <div className="flex items-center gap-2 text-xs text-[#E4DFD4]/80">
              <span>Dealer</span>
              {dealerHand.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums font-semibold text-[#F4F1EA]">
                    {dealerVal}
                  </span>
                </>
              )}
            </div>
            <div className="flex items-center justify-center gap-2.5 min-h-[112px]">
              {dealerHand.length === 0 ? (
                <div className="w-16 h-23 rounded-lg border border-dashed border-[#F4F1EA]/25" />
              ) : (
                dealerHand.map((c, i) => <PlayingCardView key={`${c.rank}${c.suit}${i}`} card={c} />)
              )}
            </div>
          </div>

          {/* Center Result Callout */}
          <div className="text-center min-h-[36px] flex flex-col items-center justify-center">
            {resultText && (
              <div className="animate-chip-pop flex flex-col items-center gap-1">
                <span className="font-display text-2xl sm:text-3xl font-semibold text-[#FFF0B8]">
                  {resultText}
                </span>
                {lastDelta !== null && (
                  <span
                    className={`font-mono tabular-nums text-xs font-semibold ${
                      lastDelta > 0
                        ? 'text-[#6EE7B7]'
                        : lastDelta < 0
                        ? 'text-[#FCA5A5]'
                        : 'text-[#E4DFD4]'
                    }`}
                  >
                    {lastDelta > 0 ? `+${formatChips(lastDelta)}` : formatChips(lastDelta)} chips
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Player Zone */}
          <div className="flex flex-col items-center gap-3">
            <div className="flex items-center justify-center gap-2.5 min-h-[112px]">
              {playerHand.length === 0 ? (
                <div className="w-16 h-23 rounded-lg border border-dashed border-[#F4F1EA]/25" />
              ) : (
                playerHand.map((c, i) => <PlayingCardView key={`${c.rank}${c.suit}${i}`} card={c} />)
              )}
            </div>
            <div className="flex items-center gap-2 text-xs text-[#E4DFD4]/80">
              <span>Your Hand</span>
              {playerHand.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums font-semibold text-[#F4F1EA]">
                    {playerVal}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Action Deck */}
        <div className="px-5 py-4 bg-[#121715]/95 border-t border-[#C9A25B]/20 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 flex-wrap justify-center">
            {CHIPS.map((c) => (
              <button
                key={c}
                disabled={phase === 'playing'}
                onClick={() => {
                  setBet(c);
                  casinoAudio.chip();
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-mono tabular-nums font-semibold border transition-colors disabled:opacity-45 ${
                  bet === c
                    ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                    : 'bg-[#1A221F] border-[#F4F1EA]/15 text-[#F4F1EA] hover:border-[#C9A25B]/60'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5">
            {phase === 'playing' ? (
              <>
                <button
                  onClick={handleHit}
                  className="px-5 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] transition-colors whitespace-nowrap"
                >
                  Hit
                </button>
                <button
                  onClick={handleStand}
                  className="px-5 py-2.5 rounded-lg bg-[#1A221F] border border-[#F4F1EA]/20 text-[#F4F1EA] text-sm font-semibold hover:bg-[#26312D] transition-colors whitespace-nowrap"
                >
                  Stand
                </button>
                {playerHand.length === 2 && (
                  <button
                    onClick={handleDouble}
                    className="px-4 py-2.5 rounded-lg bg-[#B92B27] text-[#F4F1EA] text-sm font-semibold hover:brightness-110 transition-all whitespace-nowrap"
                  >
                    Double
                  </button>
                )}
              </>
            ) : (
              <button
                onClick={handleDeal}
                className="px-7 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] transition-colors whitespace-nowrap font-mono tabular-nums"
              >
                Deal · {formatChips(bet)}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
