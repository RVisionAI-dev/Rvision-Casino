import React, { useEffect, useRef, useState } from 'react';
import { Crosshair } from 'lucide-react';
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

interface FishKind {
  id: string;
  name: string;
  mult: number;
  catchChance: number;
  color: string;
  size: number;
  speed: number;
}

const FISH_KINDS: FishKind[] = [
  { id: 'clown', name: 'Reef Fish', mult: 2, catchChance: 0.48, color: '#F97316', size: 28, speed: 0.015 },
  { id: 'angel', name: 'Angel Fish', mult: 4, catchChance: 0.24, color: '#38BDF8', size: 34, speed: 0.013 },
  { id: 'turtle', name: 'Gold Turtle', mult: 10, catchChance: 0.1, color: '#EAB308', size: 44, speed: 0.009 },
  { id: 'shark', name: 'Silver Shark', mult: 20, catchChance: 0.052, color: '#CBD5E1', size: 58, speed: 0.012 },
  { id: 'dragon', name: 'Boss Dragon', mult: 60, catchChance: 0.019, color: '#EF4444', size: 70, speed: 0.008 },
];

interface SwimmingFish {
  uid: number;
  kind: FishKind;
  x: number; // 0..100 %
  y: number; // 12..82 %
  dir: 1 | -1;
  flashing: boolean;
}

interface FloatingPop {
  id: number;
  x: number;
  y: number;
  text: string;
  positive: boolean;
}

const CANNON_BETS = [1, 5, 10, 25, 50];

let fishUid = 1;
function spawnFish(): SwimmingFish {
  const roll = Math.random();
  const kind =
    roll < 0.06
      ? FISH_KINDS[4]
      : roll < 0.18
      ? FISH_KINDS[3]
      : roll < 0.36
      ? FISH_KINDS[2]
      : roll < 0.65
      ? FISH_KINDS[1]
      : FISH_KINDS[0];
  const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  fishUid += 1;
  return {
    uid: fishUid,
    kind,
    x: dir === 1 ? -10 : 110,
    y: 14 + Math.random() * 64,
    dir,
    flashing: false,
  };
}

export const FishingGame: React.FC<Props> = ({
  balance,
  clientSeed,
  consumeNonce,
  onSettleRound,
  onNeedChips,
}) => {
  const [cannon, setCannon] = useState(10);
  const [fishes, setFishes] = useState<SwimmingFish[]>(() =>
    Array.from({ length: 10 }, (_, i) => {
      const f = spawnFish();
      f.x = 8 + i * 9;
      return f;
    })
  );
  const [pops, setPops] = useState<FloatingPop[]>([]);
  const [statusMsg, setStatusMsg] = useState('Click any fish to fire your cannon');
  const [cannonAngle, setCannonAngle] = useState(0);
  const popRef = useRef(1);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setFishes((prev) => {
        const moved = prev
          .map((f) => ({
            ...f,
            x: f.x + f.dir * (f.kind.speed * 22),
          }))
          .filter((f) => f.x > -18 && f.x < 118);
        while (moved.length < 10) {
          moved.push(spawnFish());
        }
        return moved;
      });
    }, 60);
    return () => window.clearInterval(interval);
  }, []);

  const handleShoot = async (fish: SwimmingFish) => {
    if (balance < cannon) {
      onNeedChips();
      return;
    }

    const dx = fish.x - 50;
    const dy = 96 - fish.y;
    setCannonAngle(Math.atan2(dx, dy) * (180 / Math.PI));
    casinoAudio.chip();

    // Flash hit feedback
    setFishes((prev) =>
      prev.map((f) => (f.uid === fish.uid ? { ...f, flashing: true } : f))
    );

    const roundNonce = consumeNonce();
    const fair = await createFairRoundSeed(clientSeed, roundNonce);
    const rng = new FairRng(fair.serverSeed, fair.clientSeed, fair.nonce);
    const hitRoll = await rng.nextFloat();
    const caught = hitRoll < fish.kind.catchChance;
    const payout = caught ? roundChips(cannon * fish.kind.mult) : 0;

    popRef.current += 1;
    const popId = popRef.current;
    setPops((prev) => [
      ...prev,
      {
        id: popId,
        x: fish.x,
        y: fish.y,
        text: caught ? `+${formatChips(payout)}` : 'Miss',
        positive: caught,
      },
    ]);
    window.setTimeout(() => {
      setPops((prev) => prev.filter((p) => p.id !== popId));
    }, 900);

    if (caught) {
      casinoAudio.splash();
      if (fish.kind.mult >= 50) casinoAudio.megaWin();
      else if (fish.kind.mult >= 20) casinoAudio.bigWin();
      else casinoAudio.win();
      setStatusMsg(`Caught ${fish.kind.name} (×${fish.kind.mult}) · +${formatChips(payout)}`);
      setFishes((prev) => prev.filter((f) => f.uid !== fish.uid));
    } else {
      window.setTimeout(() => {
        setFishes((prev) =>
          prev.map((f) => (f.uid === fish.uid ? { ...f, flashing: false } : f))
        );
      }, 150);
    }

    await onSettleRound({
      game: 'fishing',
      betAmount: cannon,
      payout,
      outcome: caught ? 'win' : 'loss',
      summary: caught
        ? `Ocean King: Caught ${fish.kind.name} (×${fish.kind.mult})`
        : `Ocean King: Hit ${fish.kind.name} (escaped)`,
      serverSeedHash: fair.serverSeedHash,
      serverSeed: fair.serverSeed,
      clientSeed: fair.clientSeed,
      nonce: fair.nonce,
      resultDetail: `${fish.kind.name} · ${caught ? 'Caught' : 'Escaped'}`,
    });
  };

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col gap-5">
      <div className="rounded-2xl border-2 border-[#1E5F74] bg-[#061A26] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#38BDF8]/20 bg-black/30 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#F4F1EA]">Ocean King</h2>
            <p className="text-xs text-[#A9CEFF]/75">
              Tap swimming sea creatures to fire · Boss Dragon pays ×60
            </p>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-[11px] uppercase text-[#C9A25B]">Balance</div>
            <div className="text-lg font-semibold text-[#F4F1EA]">{formatChips(balance)}</div>
          </div>
        </div>

        {/* Ocean Arena */}
        <div className="relative h-[420px] sm:h-[460px] w-full overflow-hidden bg-[radial-gradient(ellipse_at_50%_0%,#0E4B68_0%,#08283B_55%,#04131E_100%)] select-none">
          {/* Subtle light rays */}
          <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(125deg,rgba(56,189,248,0.08)_0%,transparent_40%,rgba(56,189,248,0.05)_65%,transparent_100%)]" />

          {/* Swimming Fish Targets */}
          {fishes.map((fish) => (
            <button
              key={fish.uid}
              onClick={() => handleShoot(fish)}
              style={{
                left: `${fish.x}%`,
                top: `${fish.y}%`,
                width: `${fish.kind.size * 1.4}px`,
                height: `${fish.kind.size}px`,
                transform: `translate(-50%, -50%) scaleX(${fish.dir})`,
              }}
              className={`absolute cursor-crosshair transition-opacity hover:brightness-125 ${
                fish.flashing ? 'opacity-60' : 'opacity-100'
              }`}
              aria-label={`Fire at ${fish.kind.name} (${fish.kind.mult}x)`}
            >
              <svg viewBox="0 0 80 50" className="w-full h-full drop-shadow-lg">
                {/* Tail fin */}
                <polygon points="6,25 22,12 22,38" fill={fish.kind.color} opacity="0.85" />
                {/* Body */}
                <ellipse cx="46" cy="25" rx="28" ry="17" fill={fish.kind.color} stroke="#FFF8E3" strokeWidth="2" />
                {/* Dorsal fin */}
                <path d="M32 10 Q44 2 56 12" fill={fish.kind.color} opacity="0.9" />
                {/* Eye */}
                <circle cx="62" cy="21" r="3.5" fill="#0C100F" />
                <circle cx="63" cy="20" r="1.2" fill="#FFFFFF" />
              </svg>
              <span
                style={{ transform: `scaleX(${fish.dir})` }}
                className="absolute -top-4 left-1/2 -translate-x-1/2 text-[10px] font-mono font-bold text-[#FFF0B8] whitespace-nowrap drop-shadow"
              >
                ×{fish.kind.mult}
              </span>
            </button>
          ))}

          {/* Floating Payouts */}
          {pops.map((p) => (
            <div
              key={p.id}
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none animate-chip-pop font-mono font-bold text-sm drop-shadow ${
                p.positive ? 'text-[#6EE7B7]' : 'text-[#F4F1EA]/70'
              }`}
            >
              {p.text}
            </div>
          ))}

          {/* Bottom Brass Cannon Turret */}
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 pointer-events-none flex flex-col items-center">
            <div
              className="w-12 h-14 flex items-center justify-center transition-transform duration-100 origin-bottom"
              style={{ transform: `rotate(${cannonAngle}deg)` }}
            >
              <div className="w-5 h-12 rounded-t-full bg-gradient-to-b from-[#FFF0B8] via-[#C9A25B] to-[#7A5416] border-2 border-[#3B2404] flex items-start justify-center pt-1">
                <Crosshair className="w-3 h-3 text-[#3B2404]" />
              </div>
            </div>
            <div className="w-16 h-5 rounded-t-full bg-[#1C2A33] border-t-2 border-[#C9A25B]" />
          </div>
        </div>

        {/* Bottom Cannon Controls */}
        <div className="px-5 py-4 bg-[#07131B] border-t border-[#38BDF8]/20 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[#9BA59E] mr-1">Cannon Bet</span>
            {CANNON_BETS.map((b) => (
              <button
                key={b}
                onClick={() => {
                  setCannon(b);
                  casinoAudio.chip();
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-mono tabular-nums font-semibold border ${
                  cannon === b
                    ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                    : 'bg-[#0F2433] border-[#38BDF8]/30 text-[#F4F1EA]'
                }`}
              >
                {b}
              </button>
            ))}
          </div>

          <div className="text-xs font-medium text-[#FFF0B8]">{statusMsg}</div>
        </div>
      </div>

      {/* Fish Multiplier Legend */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
        {FISH_KINDS.map((fk) => (
          <div
            key={fk.id}
            className="rounded-lg bg-[#131917] border border-[#F4F1EA]/10 px-3 py-2 flex items-center justify-between"
          >
            <span className="text-[#F4F1EA]">{fk.name}</span>
            <span className="font-mono font-semibold text-[#C9A25B]">×{fk.mult}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
