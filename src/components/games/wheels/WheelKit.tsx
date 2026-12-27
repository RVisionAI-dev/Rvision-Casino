import React, { useCallback, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, ChevronDown, ChevronUp, Info, Minus, Plus, Wallet, X } from 'lucide-react';
import { ExtendedGameDef } from '../../../lib/extendedCatalog';
import { createFairRoundSeed, FairRng } from '../../../lib/provablyFair';
import { casinoAudio } from '../../../lib/sound';
import { fmtMult, payoutFor, ResultTier, tierFor } from '../../../lib/wheelGames';
import { formatChips, RoundSettlementInput } from '../../../types/casino';

export interface WheelGameProps {
  game: ExtendedGameDef;
  /** Admin target RTP (percent). Engines tune their odds to it and print the exact RTP. */
  targetRtp: number;
  balance: number;
  clientSeed: string;
  consumeNonce: () => number;
  onSettleRound: (input: RoundSettlementInput) => Promise<void>;
  onNeedChips: () => void;
  onOpenDeposit?: () => void;
  onBack: () => void;
  /** Per-game server max-win cap in chips (0 = no cap). The shown win is capped the same way. */
  maxWin: number;
}

export interface RoundOutput {
  /** Multiplier printed on the visible outcome. Payout is bet x this number, always. */
  mult: number;
  headline: string;
  detail: string;
}

export interface WheelRoundResult extends RoundOutput {
  payout: number;
  bet: number;
  capped: boolean;
  tier: ResultTier;
}

function playTier(tier: ResultTier) {
  if (tier === 'jackpot') casinoAudio.jackpot();
  else if (tier === 'mega') casinoAudio.megaWin();
  else if (tier === 'big') casinoAudio.bigWin();
  else if (tier === 'win') casinoAudio.win();
  else if (tier === 'push') casinoAudio.push();
  else casinoAudio.loss();
}

/** Shared round lifecycle: fair seed -> game animation/result -> capped payout -> settlement. */
export function useWheelRound(opts: {
  game: ExtendedGameDef;
  bet: number;
  balance: number;
  maxWin: number;
  clientSeed: string;
  consumeNonce: () => number;
  onSettleRound: (i: RoundSettlementInput) => Promise<void>;
  onNeedChips: () => void;
}) {
  const { game, bet, balance, maxWin, clientSeed, consumeNonce, onSettleRound, onNeedChips } = opts;
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<WheelRoundResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastSeeds, setLastSeeds] = useState<{ hash: string; nonce: number } | null>(null);

  const spin = useCallback(
    async (compute: (rng: FairRng) => Promise<RoundOutput> | RoundOutput): Promise<WheelRoundResult | null> => {
      if (busyRef.current) return null;
      if (balance < bet) {
        setError('Not enough chips for this bet.');
        onNeedChips();
        return null;
      }
      busyRef.current = true;
      setBusy(true);
      setError(null);
      setResult(null);
      casinoAudio.chip();
      try {
        const nonce = consumeNonce();
        const fair = await createFairRoundSeed(clientSeed, nonce);
        const rng = new FairRng(fair.serverSeed, fair.clientSeed, nonce);
        const out = await compute(rng);
        const { payout, capped } = payoutFor(bet, out.mult, maxWin);
        const tier = tierFor(payout, bet);
        playTier(tier);
        const res: WheelRoundResult = { ...out, payout, bet, capped, tier };
        setResult(res);
        setLastSeeds({ hash: fair.serverSeedHash, nonce });
        await onSettleRound({
          game: game.baseGameId,
          betAmount: bet,
          payout,
          outcome: payout > bet ? 'win' : payout === bet ? 'push' : 'loss',
          summary: `${game.title}: ${out.headline} — ${payout > 0 ? `paid ${formatChips(payout)}` : 'no payout'}`,
          serverSeedHash: fair.serverSeedHash,
          serverSeed: fair.serverSeed,
          clientSeed: fair.clientSeed,
          nonce,
          resultDetail: out.detail.slice(0, 120),
        });
        return res;
      } catch (e) {
        setError('Round could not be completed. Your balance was not changed for the visible result — please try again.');
        console.error(e);
        return null;
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [balance, bet, clientSeed, consumeNonce, game.baseGameId, game.title, maxWin, onNeedChips, onSettleRound]
  );

  const reset = useCallback(() => setResult(null), []);
  return { busy, result, error, spin, reset, lastSeeds };
}

/* ------------------------------------------------------------------ */

export const ChipButton: React.FC<{ children: React.ReactNode; onClick: () => void; disabled?: boolean; aria?: string }> = ({
  children,
  onClick,
  disabled,
  aria,
}) => (
  <button
    type="button"
    aria-label={aria}
    onClick={onClick}
    disabled={disabled}
    className="flex h-10 min-w-10 shrink-0 touch-manipulation items-center justify-center rounded-full border border-[#C9A25B]/40 bg-white/5 px-3 text-sm text-[#F4F1EA] active:scale-95 disabled:opacity-40"
  >
    {children}
  </button>
);

const CHIPS = [5, 10, 25, 50, 100, 250, 500, 1000];

export const BetBar: React.FC<{
  bet: number;
  setBet: (v: number) => void;
  balance: number;
  disabled?: boolean;
  busy: boolean;
  playLabel: string;
  onPlay: () => void;
  canPlay: boolean;
}> = ({ bet, setBet, balance, disabled, busy, playLabel, onPlay, canPlay }) => {
  const clamp = (v: number) => Math.max(1, Math.min(100000, Math.round(v * 100) / 100));
  return (
    <div className="sticky bottom-0 z-20 -mx-2 mt-2 border-t border-[#C9A25B]/30 bg-[#0C100F]/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md sm:mx-0 sm:rounded-b-3xl">
      <div className="mx-auto flex max-w-3xl flex-col gap-2.5">
        <div className="flex items-center justify-between gap-3 font-mono tabular-nums">
          <div className="flex items-center gap-2 text-xs text-[#9BA59E]">
            <Wallet className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only">Balance</span>
            <span className="text-base font-semibold text-[#F4F1EA]">{formatChips(balance)}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-[#9BA59E]">Bet</span>
            <ChipButton aria="Half bet" onClick={() => setBet(clamp(bet / 2))} disabled={disabled || busy}>
              <Minus className="h-4 w-4" />
            </ChipButton>
            <span className="w-20 text-center text-base font-semibold text-[#F5DC8E]">{formatChips(bet)}</span>
            <ChipButton aria="Double bet" onClick={() => setBet(clamp(bet * 2))} disabled={disabled || busy}>
              <Plus className="h-4 w-4" />
            </ChipButton>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="-mx-1 flex flex-1 gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {CHIPS.map((c) => (
              <button
                key={c}
                type="button"
                disabled={disabled || busy}
                onClick={() => {
                  setBet(c);
                  casinoAudio.chip();
                }}
                className={`h-10 shrink-0 touch-manipulation rounded-full border px-3.5 font-mono text-xs font-semibold tabular-nums active:scale-95 disabled:opacity-50 ${
                  bet === c ? 'border-[#FFF0B8] bg-[#C9A25B] text-[#0C100F]' : 'border-white/15 bg-white/5 text-[#F4F1EA]'
                }`}
              >
                {c >= 1000 ? `${c / 1000}k` : c}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onPlay}
            disabled={busy || disabled || !canPlay}
            className="h-12 shrink-0 touch-manipulation rounded-xl bg-gradient-to-b from-[#F0D68E] to-[#C9A25B] px-6 text-sm font-bold tracking-wide text-[#241A05] shadow-[0_6px_18px_rgba(201,162,91,0.35)] active:scale-95 disabled:opacity-60 sm:px-8"
          >
            {busy ? 'Playing…' : playLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

const TIER_STYLE: Record<ResultTier, string> = {
  jackpot: 'from-[#FF3D6E] via-[#F0D68E] to-[#FF3D6E] text-[#1B0A12]',
  mega: 'from-[#F5DC8E] via-[#FFE9A8] to-[#C9A25B] text-[#241A05]',
  big: 'from-[#E2C072] to-[#9C7A35] text-[#1B1406]',
  win: 'from-[#3F7D5A] to-[#24513A] text-[#EFFFF4]',
  push: 'from-[#3A4140] to-[#242A29] text-[#E4DFD4]',
  loss: 'from-[#2A2F2E] to-[#171B1A] text-[#B9C0BB]',
};

export const ResultBanner: React.FC<{ result: WheelRoundResult | null; error: string | null; hint?: string }> = ({
  result,
  error,
  hint,
}) => {
  if (error)
    return (
      <div role="alert" className="rounded-xl border border-[#B92B27]/50 bg-[#2A1010] px-4 py-3 text-center text-sm text-[#FCA5A5]">
        {error}
      </div>
    );
  if (!result)
    return (
      <div className="min-h-[64px] rounded-xl border border-white/5 bg-black/25 px-4 py-3 text-center text-sm text-[#9BA59E]">
        {hint ?? 'Set your bet and press play. Payouts always match what you see.'}
      </div>
    );
  const won = result.payout > 0;
  return (
    <div
      aria-live="polite"
      className={`rounded-xl bg-gradient-to-r ${TIER_STYLE[result.tier]} px-4 py-3 text-center shadow-lg ${
        result.tier === 'jackpot' || result.tier === 'mega' ? 'animate-[win-pulse_900ms_ease-out_2]' : ''
      }`}
    >
      <div className="text-[11px] font-semibold uppercase tracking-[0.18em] opacity-80">{result.headline}</div>
      <div className="mt-0.5 text-2xl font-bold tabular-nums">
        {won ? `+${formatChips(result.payout)}` : 'No payout'}
      </div>
      <div className="text-xs opacity-80">
        {result.bet} × {result.mult} = {formatChips(result.bet * result.mult)}
        {result.capped && ' · capped by the table max win'}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */

export const OddsRow: React.FC<{ label: React.ReactNode; right: React.ReactNode; sub?: React.ReactNode }> = ({
  label,
  right,
  sub,
}) => (
  <div className="flex items-center justify-between gap-3 border-b border-white/5 py-2 last:border-0">
    <div className="flex min-w-0 items-center gap-2">
      {label}
      {sub && <span className="truncate text-[11px] text-[#9BA59E]">{sub}</span>}
    </div>
    <div className="shrink-0 font-mono text-sm tabular-nums text-[#F5DC8E]">{right}</div>
  </div>
);

export const RulesSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
    <h3 className="mb-2 font-display text-lg font-semibold text-[#F5DC8E]">{title}</h3>
    <div className="text-sm leading-relaxed text-[#E4DFD4]">{children}</div>
  </section>
);

export const RulesSheet: React.FC<{ open: boolean; onClose: () => void; title: string; children: React.ReactNode }> = ({
  open,
  onClose,
  title,
  children,
}) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={`${title} rules and odds`}>
      <button type="button" aria-label="Close rules" className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-[#C9A25B]/40 bg-[#0F1513] shadow-2xl sm:max-w-lg sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#C9A25B]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[#F4F1EA]">{title}</h2>
          </div>
          <button type="button" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5 text-[#F4F1EA]" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex flex-col gap-3 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">{children}</div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */

export const WheelGameLayout: React.FC<{
  game: ExtendedGameDef;
  rtpLabel: string;
  balance: number;
  onBack: () => void;
  onOpenDeposit?: () => void;
  rules: React.ReactNode;
  arena: React.ReactNode;
  result: React.ReactNode;
  controls: React.ReactNode;
  headerExtra?: React.ReactNode;
}> = ({ game, rtpLabel, balance, onBack, onOpenDeposit, rules, arena, result, controls, headerExtra }) => {
  const [rulesOpen, setRulesOpen] = useState(false);
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 pb-2">
      <div className="flex items-center justify-between gap-2 px-1">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#9BA59E] hover:text-[#F4F1EA]"
        >
          <ArrowLeft className="h-4 w-4" />
          Lobby
        </button>
        <div className="flex items-center gap-2">
          <span className="hidden rounded-full border border-[#C9A25B]/40 bg-black/40 px-2.5 py-1 font-mono text-[10px] text-[#F5DC8E] sm:inline">
            {game.provider} · RTP {rtpLabel}
          </span>
          {onOpenDeposit && (
            <button
              type="button"
              onClick={onOpenDeposit}
              className="rounded-md border border-[#C9A25B]/55 bg-[#341D0E] px-2.5 py-1 text-xs font-semibold text-[#F5DC8E]"
            >
              + Deposit
            </button>
          )}
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#C9A25B]/50 bg-black/40 px-3 text-xs font-semibold text-[#F5DC8E]"
          >
            <Info className="h-4 w-4" aria-hidden="true" />
            Rules &amp; odds
          </button>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-[#C9A25B]/40 shadow-2xl" style={{ background: `linear-gradient(180deg, ${game.accentFrom} 0%, ${game.accentTo} 100%)` }}>
        {headerExtra && <div className="px-3 pt-3">{headerExtra}</div>}
        <div className="flex flex-col gap-3 px-3 py-3 sm:px-5 sm:py-4">
          {arena}
          {result}
        </div>
        {controls}
      </div>

      <p className="px-2 text-center text-[11px] text-[#9BA59E]">
        Balance <span className="font-mono tabular-nums text-[#F4F1EA]">{formatChips(balance)}</span> · RTP {rtpLabel} · Max win {game.maxMult} ·
        every round is SHA-256 seeded and verifiable in History
      </p>

      <RulesSheet open={rulesOpen} onClose={() => setRulesOpen(false)} title={`${game.title} — Rules & odds`}>
        {rules}
      </RulesSheet>
    </div>
  );
};

export const HowToPlay: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ul className="list-disc space-y-1 pl-5 marker:text-[#C9A25B]">{children}</ul>
);

export { ChevronDown, ChevronUp };
