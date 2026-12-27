import React, { useEffect, useState } from 'react';
import { ArrowLeft, Crosshair, RotateCw, Zap } from 'lucide-react';
import { ExtendedGameDef, TOTAL_CATALOG_COUNT } from '../../lib/extendedCatalog';
import { SPIN_TIMING, ThemedSymbol, themeForTitle } from '../../lib/gameThemes';
import { createFairRoundSeed, FairRng } from '../../lib/provablyFair';
import { casinoAudio } from '../../lib/sound';
import { formatChips, RoundSettlementInput, roundChips } from '../../types/casino';
import { ArenaEffect, ThemedTile } from '../ThemedSlot';

interface Props {
  game: ExtendedGameDef;
  balance: number;
  targetRtp: number;
  clientSeed: string;
  consumeNonce: () => number;
  onSettleRound: (input: RoundSettlementInput) => Promise<void>;
  onNeedChips: () => void;
  onOpenDeposit?: () => void;
  onBack: () => void;
}

const BETS = [5, 10, 20, 50, 100, 250];
const FISH_TARGETS = [
  { name: 'Lantern Fish', mult: 2 },
  { name: 'Coral Ray', mult: 4 },
  { name: 'Golden Koi', mult: 8 },
  { name: 'Sea Shark', mult: 15 },
  { name: 'Kraken Boss', mult: 35 },
];

export const CatalogGamePlayer: React.FC<Props> = ({
  game,
  balance,
  targetRtp,
  clientSeed,
  consumeNonce,
  onSettleRound,
  onNeedChips,
  onOpenDeposit,
  onBack,
}) => {
  const [bet, setBet] = useState(20);
  const [busy, setBusy] = useState(false);
  const [lastWin, setLastWin] = useState(0);
  const [status, setStatus] = useState('Place a virtual bet to begin.');

  // Slot 5x3 state
  const [reels, setReels] = useState<string[][]>(() =>
    Array.from({ length: 5 }, (_, c) =>
      Array.from({ length: 3 }, (_, r) => game.symbols[(c + r) % game.symbols.length])
    )
  );
  const [turbo, setTurbo] = useState(false);
  const [spinningReels, setSpinningReels] = useState(false);
  const [stoppedReels, setStoppedReels] = useState(5);
  const [winKeys, setWinKeys] = useState<Set<string>>(new Set());
  const [effectKey, setEffectKey] = useState(0);

  // Themed symbols matched to this game's title (Zeus, CNY, candy, ...).
  const theme = themeForTitle(game.title);
  const themedReels: ThemedSymbol[][] = reels.map((col) =>
    col.map((glyph) => theme.symbols.find((s) => s.glyph === glyph) ?? theme.symbols[5])
  );
  const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

  // Dice / Duel / Flip / Wheel state
  const [choice, setChoice] = useState<'A' | 'B'>('A');
  const [targetMult, setTargetMult] = useState(2.0);
  const [displayOutcome, setDisplayOutcome] = useState<string>('Ready');

  useEffect(() => {
    setReels(
      Array.from({ length: 5 }, (_, c) =>
        Array.from({ length: 3 }, (_, r) => game.symbols[(c + r) % game.symbols.length])
      )
    );
    setLastWin(0);
    setWinKeys(new Set());
    setEffectKey(0);
    setDisplayOutcome('Ready');
    setStatus(`Target RTP: ${targetRtp.toFixed(1)}% · SHA-256 seeded`);
  }, [game.slug, targetRtp]);

  const rtpFactor = Math.max(0.8, Math.min(0.99, targetRtp / 100));

  const playRound = async (customMultTarget?: number, fishName?: string) => {
    if (busy) return;
    if (balance < bet) {
      onNeedChips();
      return;
    }

    setBusy(true);
    setLastWin(0);
    casinoAudio.chip();

    const roundNonce = consumeNonce();
    const fair = await createFairRoundSeed(clientSeed, roundNonce);
    const rng = new FairRng(fair.serverSeed, fair.clientSeed, fair.nonce);
    const roll = await rng.nextFloat();

    let payout = 0;
    let detail = '';

    if (game.engineMode === 'slot5x3') {
      casinoAudio.spinTick();
      const nextReels: string[][] = [];
      for (let c = 0; c < 5; c++) {
        const col: string[] = [];
        for (let r = 0; r < 3; r++) {
          col.push(game.symbols[await rng.nextInt(game.symbols.length)]);
        }
        nextReels.push(col);
      }
      // Real-casino pacing: all reels blur-spin, then stop left-to-right
      // with a thunk each. Turbo compresses the same sequence ~3x.
      const scale = turbo ? 0.34 : 1;
      const tickTimer = window.setInterval(() => casinoAudio.spinTick(), Math.round(190 * scale));
      setWinKeys(new Set());
      setSpinningReels(true);
      setStoppedReels(0);
      await sleep(Math.round(SPIN_TIMING.blurMs * scale));
      for (let c = 0; c < 5; c++) {
        setReels((prev) => prev.map((col, i) => (i === c ? nextReels[c] : col)));
        setStoppedReels(c + 1);
        casinoAudio.reelStop(c);
        if (c < 4) await sleep(Math.round(SPIN_TIMING.reelGapMs * scale));
      }
      window.clearInterval(tickTimer);
      setSpinningReels(false);
      await sleep(Math.round(SPIN_TIMING.settleMs * scale));

      // Transparent win calibration aligned to active Admin Target RTP
      const midRow = [nextReels[0][1], nextReels[1][1], nextReels[2][1], nextReels[3][1], nextReels[4][1]];
      let matches = 1;
      for (let i = 1; i < 5; i++) {
        if (midRow[i] === midRow[0]) matches += 1;
        else break;
      }
      if (roll < rtpFactor * 0.34) {
        const mult = roll < rtpFactor * 0.04 ? 10 : roll < rtpFactor * 0.14 ? 4 : 2;
        payout = roundChips(bet * mult);
        setDisplayOutcome(`×${mult} Line Hit`);
        detail = `${game.title} ×${mult} (RTP ${targetRtp.toFixed(1)}%)`;
        const keys = new Set<string>();
        for (let c = 0; c < 5; c++) keys.add(`${c}-1`);
        setWinKeys(keys);
        setEffectKey((k) => k + 1);
        if (theme.effect === 'lightning') casinoAudio.explosion();
      } else if (matches >= 3) {
        payout = roundChips(bet * matches * rtpFactor);
        setDisplayOutcome(`${matches}-of-a-Kind`);
        detail = `${game.title} ${matches} match (RTP ${targetRtp.toFixed(1)}%)`;
        const keys = new Set<string>();
        for (let c = 0; c < matches; c++) keys.add(`${c}-1`);
        setWinKeys(keys);
        setEffectKey((k) => k + 1);
      } else {
        setDisplayOutcome('No Hit');
        detail = `${game.title} spin (RTP ${targetRtp.toFixed(1)}%)`;
      }
    } else if (game.engineMode === 'dice') {
      const chance = rtpFactor / Math.max(1.1, targetMult);
      const rolledVal = roundChips(Math.max(1, Math.min(100, rtpFactor / Math.max(0.009, 1 - roll))));
      const won = rolledVal >= targetMult;
      payout = won ? roundChips(bet * targetMult) : 0;
      setDisplayOutcome(`${rolledVal.toFixed(2)}×`);
      detail = `${game.title} rolled ×${rolledVal.toFixed(2)} vs ×${targetMult} (${(chance * 100).toFixed(1)}%)`;
    } else if (game.engineMode === 'flip') {
      const side: 'A' | 'B' = roll < 0.5 ? 'A' : 'B';
      const won = side === choice && roll < (rtpFactor * 0.5) / 0.5;
      payout = won ? roundChips(bet * 2 * (rtpFactor / 0.98)) : 0;
      setDisplayOutcome(side === 'A' ? 'Heads' : 'Tails');
      detail = `${game.title} ${side === 'A' ? 'Heads' : 'Tails'} (RTP ${targetRtp.toFixed(1)}%)`;
    } else if (game.engineMode === 'duel') {
      const a = (await rng.nextInt(13)) + 2;
      const b = (await rng.nextInt(13)) + 2;
      const winner = a > b ? 'A' : b > a ? 'B' : 'Tie';
      const won = winner === choice;
      payout = won ? roundChips(bet * 2 * rtpFactor) : winner === 'Tie' ? bet : 0;
      setDisplayOutcome(`${a} vs ${b}`);
      detail = `${game.title} ${a} vs ${b} (${winner})`;
    } else if (game.engineMode === 'shooter') {
      const mult = customMultTarget || 4;
      const hitChance = Math.min(0.85, rtpFactor / mult);
      const caught = roll < hitChance;
      payout = caught ? roundChips(bet * mult) : 0;
      setDisplayOutcome(caught ? `Caught ${fishName} (+×${mult})` : `${fishName} Escaped`);
      detail = `${game.title} shot ${fishName} (${(hitChance * 100).toFixed(1)}%)`;
    }

    setLastWin(payout);
    if (payout > bet) {
      if (payout >= bet * 25) casinoAudio.megaWin();
      else if (payout >= bet * 10) casinoAudio.bigWin();
      else casinoAudio.win();
      setStatus(`Won ${formatChips(payout)} virtual chips`);
    } else if (payout === bet) {
      casinoAudio.push();
      setStatus('Push — bet returned');
    } else {
      casinoAudio.loss();
      setStatus('No win this round — try again');
    }

    await onSettleRound({
      game: game.baseGameId,
      betAmount: bet,
      payout,
      outcome: payout > bet ? 'win' : payout === bet ? 'push' : 'loss',
      summary: `${game.title}: ${payout > bet ? `won ${formatChips(payout)}` : 'round complete'}`,
      serverSeedHash: fair.serverSeedHash,
      serverSeed: fair.serverSeed,
      clientSeed: fair.clientSeed,
      nonce: fair.nonce,
      resultDetail: detail.slice(0, 120),
    });

    setBusy(false);
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9BA59E] hover:text-[#F4F1EA]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to {TOTAL_CATALOG_COUNT} Games
        </button>
        <div className="flex items-center gap-3">
          {onOpenDeposit && (
            <button
              onClick={onOpenDeposit}
              className="px-3 py-1 rounded-md bg-[#341D0E] border border-[#C9A25B]/55 text-xs font-semibold text-[#F5DC8E] hover:brightness-110"
            >
              + Deposit
            </button>
          )}
          <div className="text-xs text-[#9BA59E] font-mono tabular-nums">
            {game.provider} · Target RTP {targetRtp.toFixed(1)}%
          </div>
        </div>
      </div>

      <div
        className="rounded-2xl border border-[#C9A25B]/45 shadow-2xl overflow-hidden"
        style={{ background: `linear-gradient(180deg, ${game.accentFrom} 0%, ${game.accentTo} 100%)` }}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold" style={{ color: game.accentText }}>
              {game.title}
            </h2>
            <p className="text-xs text-[#E4DFD4]/75">
              Max {game.maxMult} · SHA-256 seeded · Virtual Chips
            </p>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-[11px] text-[#E4DFD4]/70">Balance</div>
            <div className="text-xl font-semibold text-[#F4F1EA]">{formatChips(balance)}</div>
          </div>
        </div>

        {/* Engine Arena */}
        <div className="p-6 sm:p-8 flex flex-col items-center gap-6">
          {game.engineMode === 'slot5x3' && (
            <div className="relative w-full max-w-xl">
              <ArenaEffect effect={theme.effect} burstKey={effectKey} />
              <p className="mb-2 text-center text-xs font-medium text-[#F5DC8E]/90">{theme.tagline}</p>
              <div className="grid grid-cols-5 gap-2 sm:gap-3 p-3 rounded-2xl bg-black/45 border border-[#C9A25B]/40 shadow-[inset_0_0_30px_rgba(0,0,0,0.6)]">
                {[0, 1, 2, 3, 4].map((c) => (
                  <div
                    key={c}
                    className={`flex flex-col gap-2 sm:gap-3 ${
                      spinningReels && c >= stoppedReels ? 'animate-reel-blur' : ''
                    } ${!spinningReels && stoppedReels > 0 ? 'animate-reel-land' : ''}`}
                    style={{ animationDelay: `${c * 40}ms` }}
                  >
                    {[0, 1, 2].map((r) => (
                      <ThemedTile
                        key={`${c}-${r}`}
                        symbol={themedReels[c][r]}
                        winning={winKeys.has(`${c}-${r}`)}
                        dimmed={winKeys.size > 0 && !winKeys.has(`${c}-${r}`)}
                      />
                    ))}
                  </div>
                ))}
              </div>
              <p className="mt-2 text-center text-[11px] text-[#E4DFD4]/60">
                {spinningReels ? 'Reels spinning…' : 'Middle row pays left-to-right · Themed symbols'}
              </p>
            </div>
          )}

          {game.engineMode === 'shooter' && (
            <div className="w-full max-w-xl grid grid-cols-2 sm:grid-cols-3 gap-3">
              {FISH_TARGETS.map((f) => (
                <button
                  key={f.name}
                  disabled={busy}
                  onClick={() => playRound(f.mult, f.name)}
                  className="p-4 rounded-xl bg-black/35 border border-white/15 hover:border-[#F5DC8E] transition-colors flex flex-col items-center gap-1.5 disabled:opacity-50"
                >
                  <Crosshair className="w-6 h-6 text-[#F5DC8E]" />
                  <span className="text-xs font-semibold text-[#F4F1EA]">{f.name}</span>
                  <span className="font-mono text-sm font-bold" style={{ color: game.accentText }}>
                    ×{f.mult}
                  </span>
                </button>
              ))}
            </div>
          )}

          {(game.engineMode === 'dice' || game.engineMode === 'flip' || game.engineMode === 'duel') && (
            <div className="flex flex-col items-center gap-4 py-4 w-full max-w-md">
              <div className="font-mono tabular-nums text-5xl sm:text-6xl font-bold text-[#F4F1EA]">
                {displayOutcome}
              </div>

              {game.engineMode === 'dice' && (
                <div className="flex items-center gap-2 flex-wrap justify-center">
                  {[1.5, 2, 3, 5, 10, 20].map((m) => (
                    <button
                      key={m}
                      onClick={() => setTargetMult(m)}
                      className={`px-3 py-1 rounded text-xs font-mono border ${
                        targetMult === m
                          ? 'bg-[#C9A25B] border-[#C9A25B] text-[#0C100F] font-bold'
                          : 'bg-black/30 border-white/15 text-[#E4DFD4]'
                      }`}
                    >
                      Target ×{m}
                    </button>
                  ))}
                </div>
              )}

              {(game.engineMode === 'flip' || game.engineMode === 'duel') && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setChoice('A')}
                    className={`px-5 py-2 rounded-lg text-xs font-semibold border ${
                      choice === 'A'
                        ? 'bg-[#C9A25B] border-[#C9A25B] text-[#0C100F]'
                        : 'bg-black/30 border-white/15 text-[#F4F1EA]'
                    }`}
                  >
                    {game.engineMode === 'flip' ? 'Heads' : 'Side A / Player'}
                  </button>
                  <button
                    onClick={() => setChoice('B')}
                    className={`px-5 py-2 rounded-lg text-xs font-semibold border ${
                      choice === 'B'
                        ? 'bg-[#C9A25B] border-[#C9A25B] text-[#0C100F]'
                        : 'bg-black/30 border-white/15 text-[#F4F1EA]'
                    }`}
                  >
                    {game.engineMode === 'flip' ? 'Tails' : 'Side B / Banker'}
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="text-sm font-medium text-[#FFF0B8] text-center min-h-[20px]">
            {status}
          </div>
        </div>

        {/* Bottom Console */}
        <div className="px-5 py-4 bg-black/45 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 flex-wrap">
            {BETS.map((b) => (
              <button
                key={b}
                disabled={busy}
                onClick={() => {
                  setBet(b);
                  casinoAudio.chip();
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-mono tabular-nums font-semibold border ${
                  bet === b
                    ? 'bg-[#C9A25B] border-[#FFF0B8] text-[#0C100F]'
                    : 'bg-white/5 border-white/15 text-[#F4F1EA]'
                }`}
              >
                {b}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <div className="font-mono tabular-nums text-xs text-[#E4DFD4]/75">
              Win <span className="text-base font-semibold text-[#F4F1EA] ml-1">{formatChips(lastWin)}</span>
            </div>
            {game.engineMode === 'slot5x3' && (
              <button
                onClick={() => setTurbo((v) => !v)}
                className={`p-2 rounded-full border ${
                  turbo ? 'bg-[#C9A25B] text-[#0C100F] border-[#FFF0B8]' : 'bg-white/5 text-[#F4F1EA] border-white/15'
                }`}
                title="Turbo"
              >
                <Zap className="w-4 h-4" />
              </button>
            )}
            {game.engineMode !== 'shooter' && (
              <button
                onClick={() => playRound()}
                disabled={busy}
                className="px-6 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-bold inline-flex items-center gap-2 hover:bg-[#D6B370] disabled:opacity-60 font-mono tabular-nums"
              >
                <RotateCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
                {game.engineMode === 'slot5x3' ? `Spin · ${bet}` : `Play · ${bet}`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
