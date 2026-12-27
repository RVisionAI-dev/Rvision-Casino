import React, { useEffect, useRef, useState } from 'react';
import { Rocket } from 'lucide-react';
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

const BETS = [10, 25, 50, 100, 250];

export const CrashGame: React.FC<Props> = ({
  balance,
  clientSeed,
  consumeNonce,
  onSettleRound,
  onNeedChips,
}) => {
  const [bet, setBet] = useState(50);
  const [autoTarget, setAutoTarget] = useState(2.0);
  const [phase, setPhase] = useState<'idle' | 'flying' | 'crashed' | 'cashed'>('idle');
  const [mult, setMult] = useState(1.0);
  const [crashPoint, setCrashPoint] = useState(1.0);
  const [history, setHistory] = useState<number[]>([2.41, 1.18, 5.72, 1.94, 12.3]);
  const [statusMsg, setStatusMsg] = useState('Cash out before the rocket crashes');

  const timerRef = useRef<number | null>(null);
  const seedRef = useRef<FairRoundSeed | null>(null);
  const cashedRef = useRef(false);
  const startTimeRef = useRef(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.cancelAnimationFrame(timerRef.current);
    };
  }, []);

  const settle = async (won: boolean, payoutMult: number, cp: number) => {
    const seed = seedRef.current;
    if (!seed) return;
    const payout = won ? roundChips(bet * payoutMult) : 0;
    setHistory((prev) => [cp, ...prev].slice(0, 10));
    await onSettleRound({
      game: 'crash',
      betAmount: bet,
      payout,
      outcome: won ? 'win' : 'loss',
      summary: won
        ? `Go Rush Crash: cashed ×${payoutMult.toFixed(2)}`
        : `Go Rush Crash: crashed at ×${cp.toFixed(2)}`,
      serverSeedHash: seed.serverSeedHash,
      serverSeed: seed.serverSeed,
      clientSeed: seed.clientSeed,
      nonce: seed.nonce,
      resultDetail: `Crash point ×${cp.toFixed(2)}`,
    });
  };

  const handleCashOut = (atMult: number, cp: number) => {
    if (cashedRef.current || phase !== 'flying') return;
    cashedRef.current = true;
    if (timerRef.current) window.cancelAnimationFrame(timerRef.current);
    setMult(atMult);
    setPhase('cashed');
    if (atMult >= 10) casinoAudio.megaWin();
    else if (atMult >= 5) casinoAudio.bigWin();
    else casinoAudio.cashout();
    setStatusMsg(`Cashed out at ×${atMult.toFixed(2)} · +${formatChips(roundChips(bet * atMult))}`);
    settle(true, atMult, cp);
  };

  const handleLaunch = async () => {
    if (balance < bet) {
      onNeedChips();
      return;
    }
    casinoAudio.chip();
    const roundNonce = consumeNonce();
    const fair = await createFairRoundSeed(clientSeed, roundNonce);
    const rng = new FairRng(fair.serverSeed, fair.clientSeed, fair.nonce);
    const r = await rng.nextFloat();
    // Classic crash distribution with 4% house edge
    const rawCrash = Math.max(1.0, Math.min(100, 0.96 / (1 - r)));
    const cp = roundChips(rawCrash);

    seedRef.current = fair;
    cashedRef.current = false;
    setCrashPoint(cp);
    setMult(1.0);
    setPhase('flying');
    setStatusMsg('Flying…');
    startTimeRef.current = performance.now();

    const tick = (now: number) => {
      if (cashedRef.current) return;
      const elapsedSec = (now - startTimeRef.current) / 1000;
      const cur = roundChips(Math.pow(Math.E, 0.28 * elapsedSec));

      if (autoTarget >= 1.1 && cur >= autoTarget && autoTarget <= cp) {
        cashedRef.current = true;
        setMult(autoTarget);
        setPhase('cashed');
        if (autoTarget >= 10) casinoAudio.megaWin();
        else if (autoTarget >= 5) casinoAudio.bigWin();
        else casinoAudio.cashout();
        setStatusMsg(`Auto-cashed ×${autoTarget.toFixed(2)} · +${formatChips(roundChips(bet * autoTarget))}`);
        settle(true, autoTarget, cp);
        return;
      }

      if (cur >= cp) {
        cashedRef.current = true;
        setMult(cp);
        setPhase('crashed');
        casinoAudio.explosion();
        setStatusMsg(`Crashed at ×${cp.toFixed(2)}`);
        settle(false, 0, cp);
        return;
      }

      setMult(cur);
      timerRef.current = window.requestAnimationFrame(tick);
    };

    timerRef.current = window.requestAnimationFrame(tick);
  };

  const progressX = Math.min(92, (Math.log(Math.max(1, mult)) / Math.log(15)) * 90);
  const progressY = Math.max(10, 90 - (Math.log(Math.max(1, mult)) / Math.log(15)) * 80);

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-5">
      <div className="rounded-2xl border-2 border-[#C9A25B]/45 bg-[#0D1318] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#F4F1EA]/10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-bold text-[#F5DC8E]">Go Rush Crash</h2>
            <p className="text-xs text-[#9BA59E]">
              Multiplier climbs in real time — cash out before the crash
            </p>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-[11px] uppercase text-[#C9A25B]">Balance</div>
            <div className="text-lg font-semibold text-[#F4F1EA]">{formatChips(balance)}</div>
          </div>
        </div>

        {/* History Ribbon */}
        <div className="px-5 py-2.5 border-b border-[#F4F1EA]/8 bg-black/25 flex items-center gap-2 overflow-x-auto">
          {history.map((h, i) => (
            <span
              key={i}
              className={`px-2.5 py-0.5 rounded font-mono text-xs font-semibold tabular-nums shrink-0 ${
                h >= 5
                  ? 'bg-[#C9A25B]/20 text-[#F5DC8E]'
                  : h >= 2
                  ? 'bg-[#1D8A5A]/25 text-[#6EE7B7]'
                  : 'bg-[#B92B27]/25 text-[#FCA5A5]'
              }`}
            >
              ×{h.toFixed(2)}
            </span>
          ))}
        </div>

        {/* Curve Arena */}
        <div className="relative h-[300px] sm:h-[340px] w-full bg-[radial-gradient(ellipse_at_50%_100%,#152B3B_0%,#0B1016_70%)] p-5 flex items-center justify-center">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
            <path
              d={`M 4 92 Q ${(4 + progressX) / 2} 92 ${progressX} ${progressY}`}
              fill="none"
              stroke={phase === 'crashed' ? '#EF4444' : phase === 'cashed' ? '#10B981' : '#C9A25B'}
              strokeWidth="1.4"
            />
          </svg>

          <div className="relative z-10 text-center flex flex-col items-center gap-2">
            <Rocket
              className={`w-10 h-10 transition-colors ${
                phase === 'crashed'
                  ? 'text-[#FCA5A5]'
                  : phase === 'cashed'
                  ? 'text-[#6EE7B7]'
                  : 'text-[#F5DC8E]'
              }`}
            />
            <div
              className={`font-mono tabular-nums text-6xl sm:text-7xl font-bold ${
                phase === 'crashed'
                  ? 'text-[#FCA5A5]'
                  : phase === 'cashed'
                  ? 'text-[#6EE7B7]'
                  : 'text-[#F4F1EA]'
              }`}
            >
              ×{mult.toFixed(2)}
            </div>
            <div className="text-xs sm:text-sm font-medium text-[#E4DFD4]/80">{statusMsg}</div>
          </div>
        </div>

        {/* Controls */}
        <div className="px-5 py-4 bg-[#0B1014] border-t border-[#F4F1EA]/10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1">
              {BETS.map((b) => (
                <button
                  key={b}
                  disabled={phase === 'flying'}
                  onClick={() => {
                    setBet(b);
                    casinoAudio.chip();
                  }}
                  className={`px-2.5 py-1.5 rounded-full text-xs font-mono font-semibold border ${
                    bet === b
                      ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                      : 'bg-[#17212A] border-[#F4F1EA]/15 text-[#F4F1EA]'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs text-[#9BA59E]">
              Auto ×
              <input
                type="number"
                min={1.1}
                max={50}
                step={0.1}
                value={autoTarget}
                disabled={phase === 'flying'}
                onChange={(e) => setAutoTarget(Math.max(1.1, Number(e.target.value) || 2))}
                className="w-16 px-2 py-1 rounded bg-[#17212A] border border-[#F4F1EA]/15 font-mono text-[#F4F1EA]"
              />
            </label>
          </div>

          {phase === 'flying' ? (
            <button
              onClick={() => handleCashOut(mult, crashPoint)}
              className="px-7 py-2.5 rounded-lg bg-[#1D8A5A] text-[#F4F1EA] text-sm font-bold hover:brightness-110 font-mono tabular-nums"
            >
              Cash Out {formatChips(roundChips(bet * mult))}
            </button>
          ) : (
            <button
              onClick={handleLaunch}
              className="px-7 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-bold hover:bg-[#D6B370] font-mono tabular-nums"
            >
              Launch · {bet}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
