import React, { useEffect, useMemo, useState } from 'react';
import { Eraser, Shuffle } from 'lucide-react';
import { casinoAudio } from '../../../lib/sound';
import { fmtMult, KENO_PICKS, kenoDraw, kenoMult, kenoTables, pct } from '../../../lib/wheelGames';
import { BetBar, HowToPlay, OddsRow, ResultBanner, RulesSection, useWheelRound, WheelGameLayout, WheelGameProps } from './WheelKit';

const DRAW_REVEAL_MS = 95;

export const KenoGoldGame: React.FC<WheelGameProps> = (props) => {
  const { game, targetRtp } = props;
  const [bet, setBet] = useState(25);
  const tables = useMemo(() => kenoTables(targetRtp), [targetRtp]);
  const [count, setCount] = useState(5);
  const [picks, setPicks] = useState<number[]>([]);
  const [drawn, setDrawn] = useState<number[]>([]);
  const [revealed, setRevealed] = useState(0);
  const [marked, setMarked] = useState<number[]>([]);
  const { busy, result, error, spin } = useWheelRound({ ...props, bet });
  const table = tables[count];

  useEffect(() => {
    setPicks((p) => p.slice(0, count));
  }, [count]);

  const toggle = (n: number) => {
    if (busy) return;
    casinoAudio.button();
    setPicks((p) => (p.includes(n) ? p.filter((x) => x !== n) : p.length >= count ? p : [...p, n]));
  };

  const quickPick = () => {
    if (busy) return;
    const pool = Array.from({ length: 80 }, (_, i) => i + 1);
    const out: number[] = [];
    while (out.length < count) {
      const j = Math.floor(Math.random() * pool.length);
      out.push(pool.splice(j, 1)[0]);
    }
    setPicks(out.sort((a, b) => a - b));
  };

  const play = () =>
    spin(async (rng) => {
      const floats: number[] = [];
      for (let i = 0; i < 20; i++) floats.push(await rng.nextFloat());
      const draw = kenoDraw(floats);
      setDrawn(draw);
      setRevealed(0);
      setMarked([]);
      const picksNow = [...picks];
      for (let i = 1; i <= 20; i++) {
        await new Promise((r) => setTimeout(r, DRAW_REVEAL_MS));
        setRevealed(i);
        const n = draw[i - 1];
        if (picksNow.includes(n)) {
          casinoAudio.coins();
          setMarked((m) => [...m, n]);
        } else {
          casinoAudio.spinTick();
        }
      }
      await new Promise((r) => setTimeout(r, 450));
      // Payout is read from the visible hits against the printed paytable.
      const hits = picksNow.filter((n) => draw.includes(n)).length;
      const mult = kenoMult(count, hits, table);
      return {
        mult,
        headline: `${hits} of ${count} matched`,
        detail: `${game.title}: pick ${count}, hits ${hits}, ×${mult} (RTP ${pct(table.rtp, 2)})`,
      };
    });

  const drawSet = new Set(drawn);
  const pickSet = new Set(picks);

  return (
    <WheelGameLayout
      game={game}
      rtpLabel={`${(table.rtp * 100).toFixed(1)}%`}
      balance={props.balance}
      onBack={props.onBack}
      onOpenDeposit={props.onOpenDeposit}
      headerExtra={
        <div className="rounded-2xl border border-[#C9A25B]/30 bg-black/30 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-[#C9A25B]">
              Drawn balls {drawn.length ? `${Math.min(revealed, 20)}/20` : '· tap PLAY to draw'}
            </span>
            {marked.length > 0 && <span className="rounded-full bg-[#15803D] px-2 py-0.5 text-[10px] font-bold text-white">{marked.length} hit</span>}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: 20 }).map((_, i) => {
              const n = drawn[i];
              const shown = i < revealed;
              const hit = shown && pickSet.has(n);
              return (
                <span
                  key={i}
                  className={`flex h-8 w-8 items-center justify-center rounded-full border font-mono text-xs font-bold tabular-nums transition-all duration-200 ${
                    shown
                      ? hit
                        ? 'scale-105 border-white bg-[#15803D] text-white shadow-[0_0_12px_rgba(74,222,128,0.6)]'
                        : 'border-[#C9A25B]/70 bg-gradient-to-b from-[#FFF3C4] to-[#C9A25B] text-[#241A05]'
                      : 'border-white/10 bg-white/5 text-transparent'
                  }`}
                >
                  {shown ? n : '·'}
                </span>
              );
            })}
          </div>
        </div>
      }
      arena={
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-[#C9A25B]">Spots</span>
              <div className="flex gap-1">
                {KENO_PICKS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    disabled={busy}
                    onClick={() => setCount(k)}
                    className={`h-8 w-8 touch-manipulation rounded-lg font-mono text-xs font-bold ${
                      count === k ? 'bg-[#C9A25B] text-[#0C100F]' : 'bg-white/5 text-[#F4F1EA] border border-white/10'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={quickPick} disabled={busy} className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 text-xs text-[#F4F1EA]">
                <Shuffle className="h-3.5 w-3.5" /> Quick pick
              </button>
              <button type="button" onClick={() => setPicks([])} disabled={busy} className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 text-xs text-[#F4F1EA]">
                <Eraser className="h-3.5 w-3.5" /> Clear
              </button>
            </div>
          </div>
          <div className="mx-auto grid w-full max-w-[600px] grid-cols-10 gap-1 sm:gap-1.5" role="group" aria-label="Pick your keno numbers">
            {Array.from({ length: 80 }, (_, i) => i + 1).map((n) => {
              const picked = pickSet.has(n);
              const isDrawn = drawSet.has(n);
              const shownDrawn = isDrawn && revealed >= drawn.indexOf(n) + 1;
              const hit = picked && shownDrawn;
              return (
                <button
                  key={n}
                  type="button"
                  disabled={busy}
                  onClick={() => toggle(n)}
                  aria-pressed={picked}
                  className={`flex aspect-square touch-manipulation items-center justify-center rounded-md font-mono text-[11px] font-bold tabular-nums transition-all sm:text-sm ${
                    hit
                      ? 'scale-105 bg-[#15803D] text-white ring-2 ring-white'
                      : picked
                      ? shownDrawn
                        ? 'bg-[#7F1D1D] text-[#FECACA] ring-1 ring-[#FCA5A5]/60'
                        : 'bg-[#C9A25B] text-[#0C100F]'
                      : shownDrawn
                      ? 'bg-[#F5DC8E]/15 text-[#F5DC8E] ring-1 ring-[#F5DC8E]/60'
                      : 'bg-white/[0.04] text-[#B9C0BB] hover:bg-white/10'
                  }`}
                >
                  {n}
                </button>
              );
            })}
          </div>
          <div className="rounded-xl border border-white/10 bg-black/30 px-3 py-2">
            <div className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-widest text-[#C9A25B]">
              <span>Pays for {count} spots</span>
              <span className="normal-case tracking-normal text-[#9BA59E]">{picks.length}/{count} picked</span>
            </div>
            <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {table.entries.map((e) => (
                <div key={e.hits} className="shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-center">
                  <div className="font-mono text-[11px] text-[#9BA59E]">{e.hits} hits</div>
                  <div className="font-mono text-sm font-bold text-[#F5DC8E]">{fmtMult(e.mult)}</div>
                  <div className="font-mono text-[9px] text-[#9BA59E]">{pct(e.prob)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      }
      result={<ResultBanner result={result} error={error} hint={`Pick ${count} numbers, then draw 20 balls. Matches pay from the printed table.`} />}
      controls={
        <BetBar
          bet={bet}
          setBet={setBet}
          balance={props.balance}
          busy={busy}
          playLabel={`DRAW · ${bet}`}
          onPlay={play}
          canPlay={picks.length === count}
        />
      }
      rules={
        <>
          <RulesSection title="How Keno Gold works">
            <HowToPlay>
              <li>Choose how many spots to play (1 to 10) and mark exactly that many numbers from 1–80.</li>
              <li>Tap DRAW. Twenty unique balls are drawn from the same 80 numbers, one at a time.</li>
              <li>You are paid bet × the multiplier for your number of matches, from the table below for the spots you played.</li>
              <li>Your picks stay on the board for the next draw until you clear them.</li>
            </HowToPlay>
          </RulesSection>
          <RulesSection title="Paytables and odds">
            <div className="mb-2 flex flex-wrap gap-1">
              {KENO_PICKS.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setCount(k)}
                  className={`rounded-lg px-2.5 py-1 font-mono text-xs ${count === k ? 'bg-[#C9A25B] text-[#0C100F]' : 'bg-white/5 text-[#F4F1EA]'}`}
                >
                  {k} spots
                </button>
              ))}
            </div>
            {table.entries.map((e) => (
              <OddsRow key={e.hits} label={<span className="text-sm text-[#F4F1EA]">{e.hits} of {count}</span>} sub={`chance ${pct(e.prob)}`} right={fmtMult(e.mult)} />
            ))}
            <OddsRow label={<span className="text-sm text-[#B9C0BB]">fewer matches</span>} right="×0" />
          </RulesSection>
          <RulesSection title="Return to player">
            <p>
              {count} spots: theoretical RTP <b className="font-mono text-[#F5DC8E]">{pct(table.rtp, 2)}</b>, top prize <b className="font-mono">×{table.maxMult}</b>.
              Odds are exact hypergeometric probabilities for 20 of 80.
            </p>
          </RulesSection>
        </>
      }
    />
  );
};
