import React, { useState } from 'react';
import {
  baccaratCardValue,
  baccaratTotal,
  cardLabel,
  createStandardDeck,
  PlayingCard,
} from '../../lib/cards';
import { createFairRoundSeed, FairRng } from '../../lib/provablyFair';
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

type Side = 'player' | 'banker' | 'tie';
const CHIPS = [10, 25, 50, 100, 250, 500];

export const BaccaratGame: React.FC<Props> = ({
  balance,
  clientSeed,
  consumeNonce,
  onSettleRound,
  onNeedChips,
}) => {
  const [bet, setBet] = useState(50);
  const [side, setSide] = useState<Side>('player');
  const [dealing, setDealing] = useState(false);
  const [playerCards, setPlayerCards] = useState<PlayingCard[]>([]);
  const [bankerCards, setBankerCards] = useState<PlayingCard[]>([]);
  const [statusMsg, setStatusMsg] = useState('');

  const handleDeal = async () => {
    if (dealing) return;
    if (balance < bet) {
      onNeedChips();
      return;
    }
    setDealing(true);
    setStatusMsg('');
    casinoAudio.chip();

    const roundNonce = consumeNonce();
    const fair = await createFairRoundSeed(clientSeed, roundNonce);
    const rng = new FairRng(fair.serverSeed, fair.clientSeed, fair.nonce);
    const deck = await rng.shuffle(createStandardDeck());

    const pHand: PlayingCard[] = [deck.shift()!, deck.shift()!];
    const bHand: PlayingCard[] = [deck.shift()!, deck.shift()!];

    let pTot = baccaratTotal(pHand);
    let bTot = baccaratTotal(bHand);

    // Authentic Punto Banco third-card rules
    const natural = pTot >= 8 || bTot >= 8;
    if (!natural) {
      let playerThirdVal: number | null = null;
      if (pTot <= 5) {
        const third = deck.shift()!;
        pHand.push(third);
        playerThirdVal = baccaratCardValue(third);
        pTot = baccaratTotal(pHand);
      }

      if (playerThirdVal === null) {
        if (bTot <= 5) bHand.push(deck.shift()!);
      } else {
        const bankerDraws =
          bTot <= 2 ||
          (bTot === 3 && playerThirdVal !== 8) ||
          (bTot === 4 && playerThirdVal >= 2 && playerThirdVal <= 7) ||
          (bTot === 5 && playerThirdVal >= 4 && playerThirdVal <= 7) ||
          (bTot === 6 && (playerThirdVal === 6 || playerThirdVal === 7));
        if (bankerDraws) bHand.push(deck.shift()!);
      }
      bTot = baccaratTotal(bHand);
    }

    casinoAudio.card();
    setPlayerCards(pHand);
    setBankerCards(bHand);

    const winner: Side = pTot > bTot ? 'player' : bTot > pTot ? 'banker' : 'tie';
    let payout = 0;
    let outcome: 'win' | 'loss' | 'push' = 'loss';

    if (winner === side) {
      outcome = 'win';
      payout =
        side === 'tie'
          ? roundChips(bet * 9)
          : side === 'banker'
          ? roundChips(bet * 1.95)
          : roundChips(bet * 2);
      if (side === 'tie') {
        casinoAudio.megaWin();
      } else if (payout >= bet * 2 || natural) {
        casinoAudio.bigWin();
      } else {
        casinoAudio.win();
      }
    } else if (winner === 'tie' && side !== 'tie') {
      outcome = 'push';
      payout = bet;
      casinoAudio.push();
    } else {
      casinoAudio.loss();
    }

    const label =
      winner === 'tie'
        ? `Tie (${pTot}–${bTot})`
        : `${winner === 'player' ? 'Player' : 'Banker'} wins (${pTot} vs ${bTot})`;
    setStatusMsg(label);

    await onSettleRound({
      game: 'baccarat',
      betAmount: bet,
      payout,
      outcome,
      summary: `${side.charAt(0).toUpperCase() + side.slice(1)} · ${label}`,
      serverSeedHash: fair.serverSeedHash,
      serverSeed: fair.serverSeed,
      clientSeed: fair.clientSeed,
      nonce: fair.nonce,
      resultDetail: `P: ${pHand.map(cardLabel).join(' ')} (${pTot}) | B: ${bHand.map(cardLabel).join(' ')} (${bTot})`,
    });

    setDealing(false);
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-5">
      <div className="rounded-2xl border-2 border-[#6B4423] felt-surface shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#C9A25B]/20 bg-black/25 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#F4F1EA]">Baccarat</h2>
            <p className="text-xs text-[#E4DFD4]/65">
              Punto Banco · Player 1:1 · Banker 0.95:1 · Tie 8:1
            </p>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-[11px] uppercase tracking-wider text-[#C9A25B]">Balance</div>
            <div className="text-lg font-semibold text-[#F4F1EA]">{formatChips(balance)}</div>
          </div>
        </div>

        <div className="p-6 sm:p-10 min-h-[340px] flex flex-col justify-between gap-8">
          <div className="grid sm:grid-cols-2 gap-8 items-start">
            <div className="flex flex-col items-center gap-3">
              <div className="text-sm font-semibold text-[#93C5FD]">
                Player {playerCards.length > 0 && `· ${baccaratTotal(playerCards)}`}
              </div>
              <div className="flex items-center justify-center gap-2.5 min-h-[112px]">
                {playerCards.length === 0 ? (
                  <div className="w-16 h-23 rounded-lg border border-dashed border-[#F4F1EA]/25" />
                ) : (
                  playerCards.map((c, i) => <PlayingCardView key={`${c.rank}${c.suit}${i}`} card={c} />)
                )}
              </div>
            </div>

            <div className="flex flex-col items-center gap-3">
              <div className="text-sm font-semibold text-[#FCA5A5]">
                Banker {bankerCards.length > 0 && `· ${baccaratTotal(bankerCards)}`}
              </div>
              <div className="flex items-center justify-center gap-2.5 min-h-[112px]">
                {bankerCards.length === 0 ? (
                  <div className="w-16 h-23 rounded-lg border border-dashed border-[#F4F1EA]/25" />
                ) : (
                  bankerCards.map((c, i) => <PlayingCardView key={`${c.rank}${c.suit}${i}`} card={c} />)
                )}
              </div>
            </div>
          </div>

          <div className="text-center min-h-[32px]">
            {statusMsg && (
              <span className="font-display text-2xl sm:text-3xl font-semibold text-[#FFF0B8]">
                {statusMsg}
              </span>
            )}
          </div>

          {/* Side Selector */}
          <div className="max-w-lg mx-auto w-full grid grid-cols-3 gap-3">
            {(
              [
                { id: 'player', label: 'Player', odds: 'Pays 1:1' },
                { id: 'tie', label: 'Tie', odds: 'Pays 8:1' },
                { id: 'banker', label: 'Banker', odds: 'Pays 0.95:1' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  setSide(opt.id);
                  casinoAudio.button();
                }}
                className={`py-3 px-2 rounded-xl border text-center transition-colors ${
                  side === opt.id
                    ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                    : 'bg-black/30 border-[#F4F1EA]/20 text-[#F4F1EA] hover:border-[#C9A25B]/60'
                }`}
              >
                <div className="font-semibold text-sm">{opt.label}</div>
                <div className="text-[11px] opacity-80">{opt.odds}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="px-5 py-4 bg-[#121715]/95 border-t border-[#C9A25B]/20 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 flex-wrap justify-center">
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
            onClick={handleDeal}
            disabled={dealing}
            className="px-7 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] disabled:opacity-60 transition-colors whitespace-nowrap font-mono tabular-nums"
          >
            Deal · {side.charAt(0).toUpperCase() + side.slice(1)} ({bet})
          </button>
        </div>
      </div>
    </div>
  );
};
