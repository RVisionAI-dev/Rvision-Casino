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

type DigitToken = '' | '0' | '00' | '1' | '5' | '10';
type SpecialToken = 'blank' | 'x2' | 'x5' | 'x10' | 'respin' | 'wheel';

const REEL1: Array<{ t: DigitToken; w: number }> = [
  { t: '', w: 48 },
  { t: '1', w: 26 },
  { t: '5', w: 14 },
  { t: '10', w: 6 },
];
const REEL2: Array<{ t: DigitToken; w: number }> = [
  { t: '', w: 36 },
  { t: '0', w: 34 },
  { t: '1', w: 14 },
  { t: '5', w: 8 },
];
const REEL3: Array<{ t: DigitToken; w: number }> = [
  { t: '', w: 34 },
  { t: '0', w: 34 },
  { t: '00', w: 14 },
  { t: '5', w: 8 },
];
const SPECIAL_REEL: Array<{ t: SpecialToken; w: number }> = [
  { t: 'blank', w: 50 },
  { t: 'x2', w: 22 },
  { t: 'x5', w: 12 },
  { t: 'x10', w: 4 },
  { t: 'respin', w: 7 },
  { t: 'wheel', w: 5 },
];

const WHEEL_PRIZES = [1, 2, 3, 5, 10, 15, 25, 50];
const BET_STEPS = [5, 10, 20, 50, 100, 250];

async function pick<T extends { w: number }>(rng: FairRng, list: T[]): Promise<T> {
  const total = list.reduce((s, r) => s + r.w, 0);
  let target = (await rng.nextFloat()) * total;
  for (const item of list) {
    target -= item.w;
    if (target <= 0) return item;
  }
  return list[0];
}

function specialLabel(t: SpecialToken): string {
  switch (t) {
    case 'x2':
      return '×2';
    case 'x5':
      return '×5';
    case 'x10':
      return '×10';
    case 'respin':
      return 'RE-SPIN';
    case 'wheel':
      return 'WHEEL';
    default:
      return '—';
  }
}

export const MoneyComingGame: React.FC<Props> = ({
  balance,
  clientSeed,
  consumeNonce,
  onSettleRound,
  onNeedChips,
}) => {
  const [bet, setBet] = useState(20);
  const [digits, setDigits] = useState<[DigitToken, DigitToken, DigitToken]>(['1', '0', '0']);
  const [special, setSpecial] = useState<SpecialToken>('x2');
  const [spinning, setSpinning] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [autoLeft, setAutoLeft] = useState(0);
  const [lastWin, setLastWin] = useState(0);
  const [banner, setBanner] = useState('Digits read left-to-right directly as your prize');
  const busyRef = useRef(false);

  const runSpin = async () => {
    if (busyRef.current) return;
    if (balance < bet) {
      setAutoLeft(0);
      setBanner('Insufficient virtual chips.');
      onNeedChips();
      return;
    }

    busyRef.current = true;
    setSpinning(true);
    setLastWin(0);
    setBanner('');
    casinoAudio.chip();
    casinoAudio.spinTick();

    const roundNonce = consumeNonce();
    const fair = await createFairRoundSeed(clientSeed, roundNonce);
    const rng = new FairRng(fair.serverSeed, fair.clientSeed, fair.nonce);

    const d1 = (await pick(rng, REEL1)).t;
    const d2 = (await pick(rng, REEL2)).t;
    const d3 = (await pick(rng, REEL3)).t;
    const sp = (await pick(rng, SPECIAL_REEL)).t;

    await new Promise((res) => setTimeout(res, turbo ? 450 : 1400));
    casinoAudio.reelStop(1);

    const scale = bet / 10;
    const combinedStr = `${d1}${d2}${d3}`.replace(/^0+/, '');
    const baseNum = combinedStr ? Number(combinedStr) : 0;
    let totalWin = roundChips(baseNum * scale);
    let note = '';

    if (sp === 'x2' || sp === 'x5' || sp === 'x10') {
      const mult = sp === 'x2' ? 2 : sp === 'x5' ? 5 : 10;
      totalWin = roundChips(totalWin * mult);
      if (totalWin > 0) note = `${baseNum} × ${mult}`;
    } else if (sp === 'wheel') {
      const prizeMult = WHEEL_PRIZES[await rng.nextInt(WHEEL_PRIZES.length)];
      const wheelWin = roundChips(bet * prizeMult);
      totalWin = roundChips(totalWin + wheelWin);
      note = `Lucky Wheel ×${prizeMult}!`;
    } else if (sp === 'respin') {
      const r1 = (await pick(rng, REEL1)).t;
      const r2 = (await pick(rng, REEL2)).t;
      const r3 = (await pick(rng, REEL3)).t;
      const rs = `${r1}${r2}${r3}`.replace(/^0+/, '');
      const bonusNum = rs ? Number(rs) : 0;
      const respinWin = roundChips(bonusNum * scale);
      totalWin = roundChips(totalWin + respinWin);
      note = bonusNum > 0 ? `Respin +${formatChips(respinWin)}!` : 'Free Respin';
    } else if (baseNum > 0) {
      note = `Read ${baseNum}`;
    }

    setDigits([d1, d2, d3]);
    setSpecial(sp);
    setLastWin(totalWin);

    if (totalWin > 0) {
      if (totalWin >= bet * 25 && bet > 0) casinoAudio.megaWin();
      else if (sp === 'wheel' || sp === 'x10' || totalWin >= bet * 10) casinoAudio.bigWin();
      else casinoAudio.win();
      setBanner(`Won ${formatChips(totalWin)} · ${note}`);
    } else {
      casinoAudio.loss();
      setBanner(note || 'No value landed — spin again');
    }

    await onSettleRound({
      game: 'money_coming',
      betAmount: bet,
      payout: totalWin,
      outcome: totalWin > bet ? 'win' : totalWin === bet ? 'push' : 'loss',
      summary: `Coin Rush: ${combinedStr || '0'} · ${specialLabel(sp)}`,
      serverSeedHash: fair.serverSeedHash,
      serverSeed: fair.serverSeed,
      clientSeed: fair.clientSeed,
      nonce: fair.nonce,
      resultDetail: `Reels [${d1 || '-'}${d2 || '-'}${d3 || '-'}] · ${specialLabel(sp)}`,
    });

    busyRef.current = false;
    setSpinning(false);
  };

  useEffect(() => {
    if (autoLeft > 0 && !spinning) {
      const t = window.setTimeout(() => {
        setAutoLeft((p) => Math.max(0, p - 1));
        runSpin();
      }, turbo ? 220 : 520);
      return () => window.clearTimeout(t);
    }
  }, [autoLeft, spinning, turbo]);

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-5">
      <div className="rounded-2xl border-2 border-[#C9A25B]/60 bg-gradient-to-b from-[#0E3625] via-[#0B2218] to-[#081510] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#C9A25B]/25 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F5DC8E]">
              Coin Rush
            </h2>
            <p className="text-xs text-[#E4DFD4]/70">
              Single-line Number Reels + 4th Multiplier / Respin / Lucky Wheel
            </p>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-[11px] uppercase text-[#C9A25B]">Balance</div>
            <div className="text-lg font-semibold text-[#F4F1EA]">{formatChips(balance)}</div>
          </div>
        </div>

        {/* Mechanical Number Reels */}
        <div className="p-6 sm:p-10 flex flex-col items-center gap-6">
          <div className={`relative w-full max-w-xl grid grid-cols-[1fr_1fr_1fr_1.15fr] gap-2.5 sm:gap-4 items-center ${spinning ? 'animate-reel-blur' : ''}`}>
            {digits.map((tok, i) => (
              <div
                key={i}
                className={`h-32 sm:h-40 rounded-xl border-2 border-[#C9A25B]/75 bg-gradient-to-b from-[#FAF8F2] via-[#EFECE2] to-[#DDD5C1] shadow-inner flex items-center justify-center ${
                  spinning ? 'opacity-65' : ''
                }`}
              >
                <span className="font-display text-5xl sm:text-6xl font-bold text-[#153A28] tabular-nums">
                  {tok || '·'}
                </span>
              </div>
            ))}

            {/* 4th Special Reel */}
            <div
              className={`h-32 sm:h-40 rounded-xl border-2 border-[#FFF0B8] bg-gradient-to-b from-[#8F1D19] via-[#B92B27] to-[#6E1210] shadow-xl flex items-center justify-center px-2 ${
                spinning ? 'opacity-65' : ''
              }`}
            >
              <span className="font-mono text-lg sm:text-2xl font-bold text-[#FFF0B8] text-center leading-tight">
                {specialLabel(special)}
              </span>
            </div>
          </div>

          <div className="h-6 text-center text-sm sm:text-base font-medium text-[#FFF0B8]">
            {banner}
          </div>
        </div>

        {/* Controls */}
        <div className="px-5 py-4 border-t border-[#C9A25B]/25 bg-[#08130E] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 flex-wrap">
            {BET_STEPS.map((b) => (
              <button
                key={b}
                disabled={spinning}
                onClick={() => {
                  setBet(b);
                  casinoAudio.chip();
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-mono tabular-nums font-semibold border ${
                  bet === b
                    ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                    : 'bg-[#13261D] border-[#F4F1EA]/15 text-[#F4F1EA]'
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
                autoLeft > 0 ? 'bg-[#C9A25B] text-[#0C100F] border-[#FFF0B8]' : 'bg-[#13261D] text-[#F4F1EA] border-[#C9A25B]/45'
              }`}
              title="Autoplay"
            >
              {autoLeft > 0 ? <span className="text-xs font-mono font-bold px-1">{autoLeft}</span> : <RefreshCw className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setTurbo((v) => !v)}
              className={`p-2.5 rounded-full border ${
                turbo ? 'bg-[#D97706] text-[#0C100F] border-[#FDE68A]' : 'bg-[#13261D] text-[#F4F1EA] border-[#C9A25B]/45'
              }`}
              title="Turbo"
            >
              <Zap className="w-4 h-4" />
            </button>
            <button
              onClick={runSpin}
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
