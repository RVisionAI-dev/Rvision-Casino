import React, { useState } from 'react';
import {
  cardLabel,
  createStandardDeck,
  PlayingCard,
  rankNumericValue,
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

type Side = 'dragon' | 'tiger' | 'tie' | 'suited_tie';
const CHIPS = [10, 25, 50, 100, 250, 500];

export const DragonTigerGame: React.FC<Props> = ({
  balance,
  clientSeed,
  consumeNonce,
  onSettleRound,
  onNeedChips,
}) => {
  const [bet, setBet] = useState(50);
  const [side, setSide] = useState<Side>('dragon');
  const [dealing, setDealing] = useState(false);
  const [dragonCard, setDragonCard] = useState<PlayingCard | null>(null);
  const [tigerCard, setTigerCard] = useState<PlayingCard | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [road, setRoad] = useState<Array<'D' | 'T' | 'X'>>([]);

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

    const dCard = deck[0];
    const tCard = deck[1];
    setDragonCard(dCard);
    setTigerCard(tCard);
    casinoAudio.card();

    const dVal = rankNumericValue(dCard.rank);
    const tVal = rankNumericValue(tCard.rank);
    const isSuitedTie = dVal === tVal && dCard.suit === tCard.suit;
    const winner: 'dragon' | 'tiger' | 'tie' =
      dVal > tVal ? 'dragon' : tVal > dVal ? 'tiger' : 'tie';

    const roadMark: 'D' | 'T' | 'X' =
      winner === 'dragon' ? 'D' : winner === 'tiger' ? 'T' : 'X';
    setRoad((prev) => [roadMark, ...prev].slice(0, 14));

    let payout = 0;
    let outcome: 'win' | 'loss' | 'push' = 'loss';

    if (side === 'suited_tie' && isSuitedTie) {
      payout = roundChips(bet * 51);
      outcome = 'win';
      casinoAudio.megaWin();
    } else if (side === 'tie' && winner === 'tie') {
      payout = roundChips(bet * 12);
      outcome = 'win';
      casinoAudio.bigWin();
    } else if (side === winner) {
      payout = roundChips(bet * 2);
      outcome = 'win';
      casinoAudio.win();
    } else if (winner === 'tie' && (side === 'dragon' || side === 'tiger')) {
      payout = roundChips(bet * 0.5);
      outcome = 'loss';
      casinoAudio.push();
    } else {
      casinoAudio.loss();
    }

    const msg =
      winner === 'tie'
        ? isSuitedTie
          ? `Suited Tie (${cardLabel(dCard)} vs ${cardLabel(tCard)})`
          : `Tie (${cardLabel(dCard)} vs ${cardLabel(tCard)}) — Half returned on Dragon/Tiger`
        : `${winner === 'dragon' ? 'Dragon' : 'Tiger'} wins (${cardLabel(dCard)} vs ${cardLabel(tCard)})`;
    setStatusMsg(msg);

    await onSettleRound({
      game: 'dragon_tiger',
      betAmount: bet,
      payout,
      outcome,
      summary: `${side.replace('_', ' ')} · ${msg}`,
      serverSeedHash: fair.serverSeedHash,
      serverSeed: fair.serverSeed,
      clientSeed: fair.clientSeed,
      nonce: fair.nonce,
      resultDetail: `D: ${cardLabel(dCard)} | T: ${cardLabel(tCard)}`,
    });

    setDealing(false);
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-5">
      <div className="rounded-2xl border-2 border-[#6B4423] felt-surface shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#C9A25B]/20 bg-black/25 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#F4F1EA]">Dragon Tiger</h2>
            <p className="text-xs text-[#E4DFD4]/65">
              Fast single-card duel · Dragon / Tiger 1:1 · Tie 11:1 · Suited Tie 50:1
            </p>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-[11px] uppercase text-[#C9A25B]">Balance</div>
            <div className="text-lg font-semibold text-[#F4F1EA]">{formatChips(balance)}</div>
          </div>
        </div>

        <div className="p-6 sm:p-10 flex flex-col gap-8">
          {/* Card Duel */}
          <div className="grid grid-cols-2 gap-6 max-w-lg mx-auto w-full items-center">
            <div className="flex flex-col items-center gap-3">
              <span className="font-display text-2xl font-bold text-[#FCA5A5]">Dragon</span>
              {dragonCard ? (
                <PlayingCardView card={dragonCard} size="lg" />
              ) : (
                <div className="w-24 h-34 rounded-lg border-2 border-dashed border-[#FCA5A5]/40" />
              )}
            </div>
            <div className="flex flex-col items-center gap-3">
              <span className="font-display text-2xl font-bold text-[#F5DC8E]">Tiger</span>
              {tigerCard ? (
                <PlayingCardView card={tigerCard} size="lg" />
              ) : (
                <div className="w-24 h-34 rounded-lg border-2 border-dashed border-[#F5DC8E]/40" />
              )}
            </div>
          </div>

          <div className="text-center min-h-[28px] text-sm sm:text-base font-medium text-[#FFF0B8]">
            {statusMsg || 'Highest rank wins (Ace high)'}
          </div>

          {/* Bet Zones */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl mx-auto w-full">
            {(
              [
                { id: 'dragon', label: 'Dragon', sub: '1:1' },
                { id: 'tiger', label: 'Tiger', sub: '1:1' },
                { id: 'tie', label: 'Tie', sub: '11:1' },
                { id: 'suited_tie', label: 'Suited Tie', sub: '50:1' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => setSide(opt.id)}
                className={`py-3 px-2 rounded-xl border text-center transition-colors ${
                  side === opt.id
                    ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                    : 'bg-black/30 border-[#F4F1EA]/20 text-[#F4F1EA] hover:border-[#C9A25B]/60'
                }`}
              >
                <div className="font-semibold text-sm">{opt.label}</div>
                <div className="text-[11px] opacity-80 font-mono">{opt.sub}</div>
              </button>
            ))}
          </div>

          {/* Bead Road */}
          {road.length > 0 && (
            <div className="flex items-center justify-center gap-1.5 flex-wrap">
              {road.map((r, i) => (
                <span
                  key={i}
                  className={`w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center border border-white/20 ${
                    r === 'D' ? 'bg-[#B92B27]' : r === 'T' ? 'bg-[#D97706]' : 'bg-[#1D8A5A]'
                  }`}
                >
                  {r}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="px-5 py-4 bg-[#121715]/95 border-t border-[#C9A25B]/20 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 flex-wrap">
            {CHIPS.map((c) => (
              <button
                key={c}
                onClick={() => {
                  setBet(c);
                  casinoAudio.chip();
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-mono tabular-nums font-semibold border ${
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
            className="px-7 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] disabled:opacity-60 font-mono tabular-nums"
          >
            Deal · {bet}
          </button>
        </div>
      </div>
    </div>
  );
};
