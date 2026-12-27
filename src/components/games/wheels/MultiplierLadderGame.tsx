import React, { useMemo, useState } from 'react';
import { casinoAudio } from '../../../lib/sound';
import { fmtMult, LADDER_MULTS, ladderStop, pct, solveLadder } from '../../../lib/wheelGames';
import { BetBar, HowToPlay, OddsRow, ResultBanner, RulesSection, useWheelRound, WheelGameLayout, WheelGameProps } from './WheelKit';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const rungStyle = (m: number) => {
  if (m >= 25) return 'from-[#FF3D6E] to-[#B91C1C] text-white';
  if (m >= 10) return 'from-[#F5DC8E] to-[#C9A25B] text-[#241A05]';
  if (m >= 5) return 'from-[#E2C072] to-[#9C7A35] text-[#1B1406]';
  if (m >= 2) return 'from-[#3F7D5A] to-[#24513A] text-[#EFFFF4]';
  if (m > 0) return 'from-[#33403D] to-[#222B29] text-[#E4DFD4]';
  return 'from-[#2A1010] to-[#170A0A] text-[#FCA5A5]';
};

export const MultiplierLadderGame: React.FC<WheelGameProps> = (props) => {
  const { game, targetRtp } = props;
  const [bet, setBet] = useState(25);
  const table = useMemo(() => solveLadder(targetRtp, LADDER_MULTS), [targetRtp]);
  const [climb, setClimb] = useState(0);
  const [falling, setFalling] = useState(false);
  const [peak, setPeak] = useState<number | null>(null);
  const { busy, result, error, spin } = useWheelRound({ ...props, bet });
  const top = table.rungs.length - 1;

  const play = () =>
    spin(async (rng) => {
      const roll = await rng.nextFloat();
      const stop = ladderStop(roll, table.p, table.rungs.length);
      setFalling(false);
      setPeak(null);
      setClimb(0);
      for (let r = 1; r <= stop; r++) {
        await sleep(330);
        setClimb(r);
        casinoAudio.spinTick();
      }
      await sleep(520);
      if (stop < top) {
        setFalling(true);
        casinoAudio.loss();
        await sleep(650);
      }
      setPeak(stop);
      const rung = table.rungs[stop];
      return {
        mult: rung.mult,
        headline:
          stop === top ? `TOP RUNG ×${rung.mult}!` : stop === 0 ? 'Slipped on the first step' : `Stopped at ×${rung.mult}`,
        detail: `${game.title}: rung ${stop} ×${rung.mult} (stop chance ${pct(rung.stopChance)}, RTP ${pct(table.rtp, 2)})`,
      };
    });

  const rows = [...table.rungs].reverse(); // top first
  const tokenRung = falling ? -0.8 : climb;

  return (
    <WheelGameLayout
      game={game}
      rtpLabel={`${(table.rtp * 100).toFixed(1)}%`}
      balance={props.balance}
      onBack={props.onBack}
      onOpenDeposit={props.onOpenDeposit}
      arena={
        <div className="mx-auto flex w-full max-w-md flex-col gap-3">
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-[11px]">
            <span className="text-[#9BA59E]">Each step holds with <b className="font-mono text-[#F5DC8E]">{pct(table.p, 1)}</b> probability</span>
            <span className="text-[#9BA59E]">Top <b className="font-mono text-[#F5DC8E]">×{table.maxMult}</b></span>
          </div>
          <div className="relative flex flex-col gap-1.5 rounded-2xl border border-[#C9A25B]/40 bg-[radial-gradient(ellipse_at_top,#2E3B36,#0E1412_75%)] p-3">
            <div className="relative flex flex-col gap-1.5">
              {rows.map((rung) => {
                const active = tokenRung === rung.index;
                const peakHere = peak === rung.index;
                return (
                  <div
                    key={rung.index}
                    className={`relative flex h-9 items-center justify-between rounded-lg bg-gradient-to-r py-0 pl-10 pr-3 ${rungStyle(rung.mult)} transition-all ${
                      active ? 'scale-[1.02] shadow-[0_0_18px_rgba(255,243,196,0.45)]' : peak != null && !peakHere ? 'opacity-55' : ''
                    }`}
                  >
                    <span className="font-mono text-sm font-bold">{rung.mult > 0 ? fmtMult(rung.mult) : 'FALL'}</span>
                    <span className="font-mono text-[10px] opacity-80">
                      stop {pct(rung.stopChance, 1)} · reach {pct(rung.reachChance, 1)}
                    </span>
                    {peakHere && (
                      <span className="absolute -top-2 right-10 rounded-full bg-black/80 px-2 py-0.5 font-mono text-[10px] text-[#F5DC8E] ring-1 ring-[#C9A25B]">
                        PAID {fmtMult(rung.mult)}
                      </span>
                    )}
                  </div>
                );
              })}
              {/* climber token */}
              <span
                aria-hidden="true"
                className="absolute left-1.5 z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#0C100F] shadow-[0_0_10px_rgba(255,243,196,0.6)]"
                style={{
                  top: 4,
                  transform: `translateY(${(top - tokenRung) * 42}px)`,
                  transition: falling ? 'transform 600ms cubic-bezier(0.5,0,0.9,0.5), opacity 600ms' : 'transform 300ms ease-out',
                  opacity: falling ? 0 : 1,
                }}
              >
                <span className="h-3 w-3 rounded-full bg-[#F5DC8E] shadow-[0_0_8px_#F5DC8E]" />
              </span>
            </div>
            <div className="flex h-7 items-center justify-center rounded-lg border border-[#B92B27]/40 bg-black/40 text-[10px] font-semibold uppercase tracking-widest text-[#FCA5A5]">
              start
            </div>
          </div>
        </div>
      }
      result={<ResultBanner result={result} error={error} hint="Climb the ladder. Every step can hold or break — you are paid the rung where you stop." />}
      controls={<BetBar bet={bet} setBet={setBet} balance={props.balance} busy={busy} playLabel={`CLIMB · ${bet}`} onPlay={play} canPlay />}
      rules={
        <>
          <RulesSection title="How Multiplier Ladder works">
            <HowToPlay>
              <li>Choose a bet and tap CLIMB. Your climber starts at the bottom and tries to step up one rung at a time.</li>
              <li>Every rung prints the probability that your climb stops there and the probability of reaching it.</li>
              <li>You are paid bet × the multiplier of the highest rung you reach. FALL pays nothing; ×0.5 returns half your bet.</li>
              <li>Reaching the top rung ×{table.maxMult} pays the full top prize — no further steps.</li>
            </HowToPlay>
          </RulesSection>
          <RulesSection title="Rungs and odds">
            {[...table.rungs].reverse().map((r) => (
              <OddsRow
                key={r.index}
                label={<span className="text-sm text-[#F4F1EA]">Rung {r.index + 1} · {fmtMult(r.mult)}</span>}
                sub={`stop ${pct(r.stopChance)} · reach ${pct(r.reachChance)}`}
                right={fmtMult(r.mult)}
              />
            ))}
          </RulesSection>
          <RulesSection title="Return to player">
            <p>
              Theoretical RTP <b className="font-mono text-[#F5DC8E]">{pct(table.rtp, 2)}</b>. Step hold probability <b className="font-mono">{pct(table.p, 2)}</b> on every rung.
            </p>
          </RulesSection>
        </>
      }
    />
  );
};
