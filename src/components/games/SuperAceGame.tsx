import React, { useEffect, useRef, useState } from 'react';
import { Info, Lock, RefreshCw, RotateCw, Sparkles, X, Zap } from 'lucide-react';
import { createFairRoundSeed, FairRng } from '../../lib/provablyFair';
import { casinoAudio } from '../../lib/sound';
import {
  BASE_MULTIPLIERS,
  createPreviewGrid,
  FREE_MULTIPLIERS,
  getJackpotValue,
  isJackpotUnlocked,
  JACKPOT_CONFIGS,
  runSuperAceSpin,
  SUPER_ACE_COLS,
  SUPER_ACE_PAYTABLE,
  SUPER_ACE_ROWS,
  SuperAceGrid,
} from '../../lib/superAceEngine';
import { formatChips, RoundSettlementInput, roundChips } from '../../types/casino';
import { SuperAceCard } from '../SuperAceCard';

interface Props {
  balance: number;
  clientSeed: string;
  consumeNonce: () => number;
  onSettleRound: (input: RoundSettlementInput) => Promise<void>;
  onNeedChips: () => void;
}

const BET_STEPS = [1, 2, 5, 10, 20, 40, 100, 250, 500];
const BUY_BONUS_MULTIPLIER = 45;

export const SuperAceGame: React.FC<Props> = ({
  balance,
  clientSeed,
  consumeNonce,
  onSettleRound,
  onNeedChips,
}) => {
  const [grid, setGrid] = useState<SuperAceGrid>(() => createPreviewGrid());
  const [bet, setBet] = useState<number>(10);
  const [showBetPicker, setShowBetPicker] = useState(false);
  const [showPaytable, setShowPaytable] = useState(false);
  const [showBuyConfirm, setShowBuyConfirm] = useState(false);

  const [isSpinning, setIsSpinning] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [autoRemaining, setAutoRemaining] = useState(0);
  const [freeSpinsLeft, setFreeSpinsLeft] = useState(0);

  const [activeMultiplier, setActiveMultiplier] = useState<number>(1);
  const [winningKeys, setWinningKeys] = useState<Set<string>>(new Set());
  const [transformKeys, setTransformKeys] = useState<Set<string>>(new Set());
  const [clonedKeys, setClonedKeys] = useState<Set<string>>(new Set());
  const [lastWin, setLastWin] = useState<number>(0);
  const [statusBanner, setStatusBanner] = useState<string>('');
  const [poolBoost, setPoolBoost] = useState<number>(420);
  const [lastSeedHash, setLastSeedHash] = useState<string>('');

  const busyRef = useRef(false);
  const autoTimerRef = useRef<number | null>(null);
  const freeTimerRef = useRef<number | null>(null);

  const isFreeMode = freeSpinsLeft > 0;
  const multipliers = isFreeMode ? FREE_MULTIPLIERS : BASE_MULTIPLIERS;
  const buyBonusCost = roundChips(bet * BUY_BONUS_MULTIPLIER);

  useEffect(() => {
    return () => {
      if (autoTimerRef.current) window.clearTimeout(autoTimerRef.current);
      if (freeTimerRef.current) window.clearTimeout(freeTimerRef.current);
    };
  }, []);

  const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

  const executeSpin = async (opts?: { buyBonus?: boolean; usingFreeSpin?: boolean }) => {
    if (busyRef.current) return;
    const isBuy = Boolean(opts?.buyBonus);
    const usingFree = Boolean(opts?.usingFreeSpin);
    const wager = usingFree ? 0 : isBuy ? buyBonusCost : bet;

    if (!usingFree && balance < wager) {
      setAutoRemaining(0);
      setStatusBanner('Insufficient virtual chips — claim free chips below.');
      onNeedChips();
      return;
    }

    busyRef.current = true;
    setIsSpinning(true);
    setShowBetPicker(false);
    setShowBuyConfirm(false);
    setWinningKeys(new Set());
    setTransformKeys(new Set());
    setClonedKeys(new Set());
    setActiveMultiplier(usingFree ? FREE_MULTIPLIERS[0] : BASE_MULTIPLIERS[0]);
    if (!usingFree) setLastWin(0);
    setStatusBanner(isBuy ? 'Bonus Buy — Guaranteeing 3 Scatters…' : usingFree ? `Free Game · ${freeSpinsLeft} remaining` : '');

    if (!usingFree) casinoAudio.chip();
    casinoAudio.spinTick();

    const spinNonce = consumeNonce();
    const fair = await createFairRoundSeed(clientSeed, spinNonce);
    setLastSeedHash(fair.serverSeedHash);
    const rng = new FairRng(fair.serverSeed, fair.clientSeed, fair.nonce);

    const spinResult = await runSuperAceSpin(
      rng,
      bet,
      usingFree,
      isBuy,
      poolBoost
    );

    if (!usingFree) {
      setPoolBoost((prev) => roundChips(prev + bet * 0.05));
    }

    // Brief tactile reel drop delay
    await sleep(turbo ? 450 : 1400);
    casinoAudio.reelStop(2);

    if (spinResult.steps.length === 0) {
      setGrid(spinResult.finalGrid);
    } else {
      let runningWin = 0;
      for (let i = 0; i < spinResult.steps.length; i++) {
        const step = spinResult.steps[i];
        setGrid(step.gridBefore);
        setActiveMultiplier(step.multiplier);

        const winSet = new Set<string>();
        step.wins.forEach((w) => w.positions.forEach(([c, r]) => winSet.add(`${c}-${r}`)));
        setWinningKeys(winSet);
        runningWin = roundChips(runningWin + step.stepWin);
        setLastWin(runningWin);
        casinoAudio.cascade(i);
        if (i + 1 >= 3) casinoAudio.combo(i + 1);
        setStatusBanner(
          `Cascade ${i + 1} · x${step.multiplier} · +${formatChips(step.stepWin)}`
        );

        await sleep(turbo ? 240 : 520);

        // Show golden -> joker transformations & big joker clones before collapsing
        if (step.goldenToJokerKeys.length > 0 || step.bigJokerClones.length > 0) {
          const tSet = new Set(step.goldenToJokerKeys.map((g) => `${g.col}-${g.row}`));
          const cSet = new Set(step.bigJokerClones.map((g) => `${g.col}-${g.row}`));
          setTransformKeys(tSet);
          setClonedKeys(cSet);
          await sleep(turbo ? 140 : 260);
        }

        setWinningKeys(new Set());
        setTransformKeys(new Set());
        setClonedKeys(new Set());
        setGrid(step.gridAfter);
        await sleep(turbo ? 130 : 260);
      }
      setGrid(spinResult.finalGrid);
    }

    setLastWin(spinResult.totalWin);

    if (spinResult.jackpotWin) {
      casinoAudio.megaWin();
      setStatusBanner(
        `${spinResult.jackpotWin.tier} JACKPOT! +${formatChips(spinResult.jackpotWin.amount)}`
      );
    } else if (spinResult.triggeredFreeSpins > 0) {
      casinoAudio.scatter(3);
      window.setTimeout(() => casinoAudio.freeSpins(), 450);
      setStatusBanner(
        `3+ Scatters! +${spinResult.triggeredFreeSpins} Free Games (x2–x10)`
      );
    } else if (spinResult.totalWin >= wager * 25 && wager > 0) {
      casinoAudio.megaWin();
      setStatusBanner(
        `MEGA WIN ${formatChips(spinResult.totalWin)} · ${spinResult.resultDetail}`
      );
    } else if (spinResult.totalWin >= wager * 10 && wager > 0) {
      casinoAudio.bigWin();
      setStatusBanner(
        `BIG WIN ${formatChips(spinResult.totalWin)} · ${spinResult.resultDetail}`
      );
    } else if (spinResult.totalWin > 0) {
      casinoAudio.win();
      setStatusBanner(
        `Won ${formatChips(spinResult.totalWin)} · ${spinResult.resultDetail}`
      );
    } else {
      casinoAudio.loss();
      setStatusBanner('');
    }

    // Update free spin counter
    if (usingFree) {
      setFreeSpinsLeft((prev) => Math.max(0, prev - 1 + spinResult.triggeredFreeSpins));
    } else if (spinResult.triggeredFreeSpins > 0) {
      setFreeSpinsLeft((prev) => prev + spinResult.triggeredFreeSpins);
    }

    // Record bet settlement (skip zero-cost free spin ledger spam if payout === 0)
    const effectiveBet = usingFree ? 0.01 : wager;
    if (!usingFree || spinResult.totalWin > 0) {
      const outcome =
        spinResult.totalWin > effectiveBet
          ? 'win'
          : spinResult.totalWin === effectiveBet
          ? 'push'
          : 'loss';

      await onSettleRound({
        game: 'super_ace',
        betAmount: usingFree ? bet : wager,
        payout: usingFree ? roundChips(spinResult.totalWin + bet) : spinResult.totalWin,
        outcome: usingFree ? 'win' : outcome,
        summary: usingFree
          ? `Free Spin: ${spinResult.resultDetail}`
          : isBuy
          ? `Buy Bonus: ${spinResult.resultDetail}`
          : `Ace Cascade: ${spinResult.resultDetail}`,
        serverSeedHash: fair.serverSeedHash,
        serverSeed: fair.serverSeed,
        clientSeed: fair.clientSeed,
        nonce: fair.nonce,
        resultDetail: spinResult.resultDetail,
      });
    }

    busyRef.current = false;
    setIsSpinning(false);
  };

  // Drive Free Spins automatically
  useEffect(() => {
    if (freeSpinsLeft > 0 && !isSpinning) {
      freeTimerRef.current = window.setTimeout(() => {
        executeSpin({ usingFreeSpin: true });
      }, turbo ? 280 : 620);
      return () => {
        if (freeTimerRef.current) window.clearTimeout(freeTimerRef.current);
      };
    }
  }, [freeSpinsLeft, isSpinning, turbo]);

  // Drive Autoplay automatically when not in free spins
  useEffect(() => {
    if (autoRemaining > 0 && freeSpinsLeft === 0 && !isSpinning) {
      autoTimerRef.current = window.setTimeout(() => {
        setAutoRemaining((prev) => Math.max(0, prev - 1));
        executeSpin();
      }, turbo ? 220 : 540);
      return () => {
        if (autoTimerRef.current) window.clearTimeout(autoTimerRef.current);
      };
    }
  }, [autoRemaining, freeSpinsLeft, isSpinning, turbo]);

  const toggleAutoplay = () => {
    if (autoRemaining > 0) {
      setAutoRemaining(0);
    } else {
      setAutoRemaining(25);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col gap-5">
      {/* Jackpot Legend Strip — Clean & Non-Overlapping */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {JACKPOT_CONFIGS.map((cfg) => {
          const unlocked = isJackpotUnlocked(cfg.tier, bet);
          const value = getJackpotValue(cfg.tier, bet, poolBoost);
          const tierStyles: Record<string, string> = {
            GRAND: 'border-[#B92B27]/60 bg-gradient-to-b from-[#3B1210] to-[#1D0B0A] text-[#F7C572]',
            MAJOR: 'border-[#8B5CF6]/45 bg-gradient-to-b from-[#2A173B] to-[#160D20] text-[#E4C7FF]',
            MINOR: 'border-[#2563EB]/45 bg-gradient-to-b from-[#13284A] to-[#0D182C] text-[#A9CEFF]',
            MINI: 'border-[#1D8A5A]/50 bg-gradient-to-b from-[#0E3625] to-[#0A1F16] text-[#96F0C5]',
          };
          return (
            <div
              key={cfg.tier}
              className={`rounded-lg border px-4 py-2.5 flex items-center justify-between gap-2 ${tierStyles[cfg.tier]}`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold tracking-wider">
                  {!unlocked && <Lock className="w-3 h-3 shrink-0 opacity-80" />}
                  <span>{cfg.tier}</span>
                </div>
                <div className="text-[11px] text-[#F4F1EA]/65 truncate">
                  {unlocked ? 'Eligible' : `Bet ${cfg.minBet} unlocks`}
                </div>
              </div>
              <div className="font-mono tabular-nums text-sm sm:text-base font-semibold text-[#F4F1EA]">
                {formatChips(value)}
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Ace Cascade Mahogany & Baize Cabinet */}
      <div className="relative rounded-2xl border-2 border-[#6B4423] bg-gradient-to-b from-[#4B2613] via-[#3A1C0E] to-[#261209] shadow-2xl overflow-hidden">
        {/* Mahogany Top Arch Header */}
        <div className="relative px-4 pt-4 pb-3 border-b border-[#C9A25B]/25 bg-[radial-gradient(ellipse_at_50%_0%,rgba(148,79,34,0.45)_0%,rgba(38,18,9,0)_75%)]">
          <div className="flex items-center justify-between gap-3 mb-2.5">
            <div className="flex items-center gap-2 text-xs text-[#E8D5B0]/80">
              <span>5×4 Ways</span>
              <span aria-hidden="true">·</span>
              <span>1,024 Ways</span>
              {isFreeMode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#F5C542] font-semibold">
                    {freeSpinsLeft} Free Spins
                  </span>
                </>
              )}
            </div>

            {/* Buy Bonus button */}
            <div className="relative">
              <button
                onClick={() => setShowBuyConfirm((v) => !v)}
                disabled={isSpinning || isFreeMode}
                className="px-3.5 py-1.5 rounded-lg bg-gradient-to-b from-[#D94036] to-[#8F1915] border border-[#F5C542]/80 text-[#FFF4D6] text-xs font-bold tracking-wide hover:brightness-110 disabled:opacity-50 transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Buy Bonus
              </button>
              {showBuyConfirm && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl bg-[#131917] border border-[#C9A25B]/40 p-4 shadow-2xl z-30">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold text-[#F4F1EA]">Buy Free Games</span>
                    <button
                      onClick={() => setShowBuyConfirm(false)}
                      className="text-[#9BA59E] hover:text-[#F4F1EA]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-[#9BA59E] mb-3 leading-relaxed">
                    Guarantees 3 Scatters immediately for 10 Free Games with doubled ×2–×10 multipliers.
                  </p>
                  <button
                    onClick={() => executeSpin({ buyBonus: true })}
                    disabled={balance < buyBonusCost}
                    className="w-full py-2 rounded-lg bg-[#C9A25B] text-[#0C100F] text-xs font-bold hover:bg-[#D6B370] disabled:opacity-50 transition-colors font-mono tabular-nums"
                  >
                    Buy for {formatChips(buyBonusCost)} chips
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Iconic Gold Title */}
          <div className="text-center mb-3">
            <h2
              className="font-display text-4xl sm:text-5xl font-bold tracking-wide text-transparent bg-clip-text bg-gradient-to-b from-[#FFF3C8] via-[#E4B853] to-[#A67121]"
            >
              Ace Cascade
            </h2>
          </div>

          {/* Iconic Gold Multiplier Ladder */}
          <div className="max-w-md mx-auto rounded-full border border-[#F0CA6E]/70 bg-gradient-to-r from-[#8E6A26] via-[#D8B254] to-[#8E6A26] px-4 py-1.5 shadow-inner flex items-center justify-around">
            {multipliers.map((m) => {
              const active = activeMultiplier === m;
              return (
                <span
                  key={m}
                  className={`font-mono font-bold transition-transform duration-150 ${
                    active
                      ? 'text-xl sm:text-2xl text-[#9E1B16] scale-110 drop-shadow-[0_1px_0_rgba(255,243,200,0.95)]'
                      : 'text-base sm:text-lg text-[#2C1D05]/85'
                  }`}
                >
                  ×{m}
                </span>
              );
            })}
          </div>
        </div>

        {/* 5×4 Emerald Baize Card Grid */}
        <div className="relative felt-surface p-3 sm:p-5">
          <div className={`max-w-[660px] mx-auto grid grid-cols-5 gap-1.5 sm:gap-2.5 ${isSpinning ? 'animate-reel-blur' : ''}`}>
            {Array.from({ length: SUPER_ACE_ROWS }).map((_, rowIdx) =>
              Array.from({ length: SUPER_ACE_COLS }).map((_, colIdx) => {
                const cell = grid[colIdx][rowIdx];
                const key = `${colIdx}-${rowIdx}`;
                return (
                  <div
                    key={`${cell.id}-${key}`}
                    className="aspect-[5/6] w-full animate-card-deal"
                  >
                    <SuperAceCard
                      symbol={cell.symbol}
                      isGolden={cell.isGolden}
                      isWinning={winningKeys.has(key)}
                      isTransforming={transformKeys.has(key)}
                      isClonedWild={clonedKeys.has(key)}
                    />
                  </div>
                );
              })
            )}
          </div>

          {/* Quiet Status Ribbon under grid */}
          <div className="h-7 mt-3 flex items-center justify-center">
            {statusBanner ? (
              <span className="text-xs sm:text-sm font-medium text-[#FFF0B8] tracking-wide text-center">
                {statusBanner}
              </span>
            ) : (
              <span className="text-xs text-[#E4DFD4]/55">
                Golden cards on reels 2–4 flip into Wild Jokers on every winning cascade
              </span>
            )}
          </div>
        </div>

        {/* Bottom Mahogany Control Deck */}
        <div className="px-4 sm:px-6 pt-3 pb-5 border-t border-[#C9A25B]/25 bg-gradient-to-b from-[#2A160D] to-[#170C07]">
          {/* Win & Balance row */}
          <div className="max-w-[660px] mx-auto flex items-center justify-between text-xs sm:text-sm mb-4">
            <div className="flex items-center gap-2">
              <span className="text-[#C9A25B] font-semibold uppercase tracking-wider">Win</span>
              <span className="font-mono tabular-nums text-base sm:text-lg font-semibold text-[#F4F1EA]">
                {formatChips(lastWin)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[#C9A25B] font-semibold uppercase tracking-wider">Balance</span>
              <span className="font-mono tabular-nums text-base sm:text-lg font-semibold text-[#F4F1EA]">
                {formatChips(balance)}
              </span>
            </div>
          </div>

          {/* Spin / Bet / Auto / Turbo Console */}
          <div className="max-w-[520px] mx-auto flex items-center justify-between gap-3">
            {/* Bet Picker Button */}
            <div className="relative flex flex-col items-center gap-1">
              <button
                onClick={() => setShowBetPicker((v) => !v)}
                disabled={isSpinning || isFreeMode}
                className="w-12 h-12 rounded-full border border-[#C9A25B]/50 bg-[#1B1714] hover:border-[#C9A25B] text-[#F4F1EA] font-mono tabular-nums text-xs font-bold transition-colors disabled:opacity-50"
                title="Change bet"
              >
                {bet}
              </button>
              <span className="text-[11px] text-[#9BA59E]">Bet {bet}</span>

              {showBetPicker && (
                <div className="absolute bottom-16 left-0 w-56 rounded-xl bg-[#131917] border border-[#C9A25B]/40 p-3 shadow-2xl z-30">
                  <div className="text-xs font-semibold text-[#F4F1EA] mb-2">Select Bet</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {BET_STEPS.map((step) => (
                      <button
                        key={step}
                        onClick={() => {
                          setBet(step);
                          casinoAudio.chip();
                          setShowBetPicker(false);
                        }}
                        className={`py-1.5 rounded-lg text-xs font-mono tabular-nums font-semibold transition-colors ${
                          bet === step
                            ? 'bg-[#C9A25B] text-[#0C100F]'
                            : 'bg-[#1A221F] text-[#F4F1EA] hover:bg-[#25302C]'
                        }`}
                      >
                        {step}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Iconic Golden Circular Spin Button */}
            <button
              onClick={() => executeSpin()}
              disabled={isSpinning || isFreeMode}
              className="w-20 h-20 sm:w-22 sm:h-22 rounded-full bg-gradient-to-b from-[#FFF0B8] via-[#D9A73E] to-[#9B6B16] border-4 border-[#F5DC8E] shadow-[0_6px_24px_rgba(201,162,91,0.45)] flex items-center justify-center text-[#3B2404] hover:brightness-105 active:scale-95 disabled:opacity-70 transition-all shrink-0"
              aria-label="Spin"
            >
              <RotateCw className={`w-9 h-9 stroke-[2.5] ${isSpinning ? 'animate-spin' : ''}`} />
            </button>

            {/* Autoplay & Turbo */}
            <div className="flex items-center gap-3">
              <div className="flex flex-col items-center gap-1">
                <button
                  onClick={toggleAutoplay}
                  disabled={isFreeMode}
                  className={`w-12 h-12 rounded-full border flex items-center justify-center transition-colors disabled:opacity-50 ${
                    autoRemaining > 0
                      ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                      : 'bg-[#1B1714] border-[#C9A25B]/50 text-[#F4F1EA] hover:border-[#C9A25B]'
                  }`}
                  title="Autoplay 25 spins"
                >
                  {autoRemaining > 0 ? (
                    <span className="font-mono text-xs font-bold tabular-nums">{autoRemaining}</span>
                  ) : (
                    <RefreshCw className="w-5 h-5" />
                  )}
                </button>
                <span className="text-[11px] text-[#9BA59E]">
                  {autoRemaining > 0 ? 'Stop' : 'Auto'}
                </span>
              </div>

              <div className="flex flex-col items-center gap-1">
                <button
                  onClick={() => setTurbo((v) => !v)}
                  className={`w-12 h-12 rounded-full border flex items-center justify-center transition-colors ${
                    turbo
                      ? 'bg-[#D97706] border-[#FDE68A] text-[#0C100F]'
                      : 'bg-[#1B1714] border-[#C9A25B]/50 text-[#F4F1EA] hover:border-[#C9A25B]'
                  }`}
                  title="Turbo speed"
                >
                  <Zap className="w-5 h-5" />
                </button>
                <span className="text-[11px] text-[#9BA59E]">Turbo</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Paytable & Fairness Footer Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-[#9BA59E]">
        <button
          onClick={() => setShowPaytable((v) => !v)}
          className="inline-flex items-center gap-1.5 hover:text-[#F4F1EA] transition-colors"
        >
          <Info className="w-3.5 h-3.5" />
          {showPaytable ? 'Hide paytable & rules' : 'View paytable & rules'}
        </button>

        {lastSeedHash && (
          <div className="font-mono text-[11px] truncate max-w-xs sm:max-w-md">
            Last hash: {lastSeedHash.slice(0, 20)}…
          </div>
        )}
      </div>

      {showPaytable && (
        <div className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 p-5 sm:p-6">
          <h3 className="font-display text-2xl font-semibold text-[#F4F1EA] mb-3">
            Ace Cascade Paytable (Multipliers × Bet)
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
            {Object.entries(SUPER_ACE_PAYTABLE).map(([sym, [p3, p4, p5]]) => (
              <div
                key={sym}
                className="rounded-lg bg-[#1A221F] border border-[#F4F1EA]/8 px-3 py-2.5 flex items-center justify-between"
              >
                <span className="font-semibold text-sm text-[#F4F1EA] capitalize">{sym}</span>
                <div className="font-mono tabular-nums text-[11px] text-[#C9A25B] text-right">
                  <div>3×: {p3}x</div>
                  <div>4×: {p4}x</div>
                  <div>5×: {p5}x</div>
                </div>
              </div>
            ))}
          </div>
          <div className="grid sm:grid-cols-3 gap-4 text-xs text-[#9BA59E] leading-relaxed">
            <div>
              <strong className="text-[#F4F1EA]">Elimination Multiplier:</strong> Consecutive wins cascade downward and step through ×1, ×2, ×3, ×5 (Free Games step through ×2, ×4, ×6, ×10).
            </div>
            <div>
              <strong className="text-[#F4F1EA]">Golden Cards & Jokers:</strong> Golden cards on reels 2–4 transform into Wild Jokers when eliminated. Big Joker clones additional Wilds onto reels 2–5.
            </div>
            <div>
              <strong className="text-[#F4F1EA]">Scatters & Jackpots:</strong> Land 3+ Scatter coins to earn 10 Free Games (+5 retrigger). All rolls use verifiable SHA-256 virtual-chip fairness.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
