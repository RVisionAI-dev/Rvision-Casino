import React, { useMemo, useState } from 'react';
import { fortuneWheel, fmtMult, pct, pickWeighted } from '../../../lib/wheelGames';
import { BetBar, HowToPlay, OddsRow, ResultBanner, RulesSection, useWheelRound, WheelGameLayout, WheelGameProps } from './WheelKit';
import { segmentAngles, SpinWheel, useWheelRotation, WheelLegend } from './SpinWheel';

const SPIN_MS = 4200;

export const WheelOfFortuneGame: React.FC<WheelGameProps> = (props) => {
  const { game, targetRtp } = props;
  const [bet, setBet] = useState(25);
  const table = useMemo(() => fortuneWheel(targetRtp), [targetRtp]);
  const angles = useMemo(() => segmentAngles(table.weights), [table]);
  const { rotation, spinning, spinTo, reset } = useWheelRotation(SPIN_MS);
  const [landed, setLanded] = useState<number | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const { busy, result, error, spin } = useWheelRound({ ...props, bet });

  const play = () =>
    spin(async (rng) => {
      const roll = await rng.nextFloat();
      const idx = pickWeighted(roll, table.weights);
      setLanded(null);
      await spinTo(angles[idx].center);
      setLanded(idx);
      const face = table.faces[idx];
      setHistory((h) => [face.mult, ...h].slice(0, 12));
      return {
        mult: face.mult,
        headline: face.mult > 0 ? `Wheel stopped on ${face.label}` : 'Wheel stopped on TRY AGAIN',
        detail: `${game.title}: segment ×${face.mult} (chance ${pct(table.chances[idx])}, RTP ${pct(table.rtp, 1)})`,
      };
    });

  const rows = table.faces
    .map((f, i) => ({ f, chance: table.chances[i] }))
    .filter((r) => r.f.mult > 0)
    .sort((a, b) => b.f.mult - a.f.mult);

  return (
    <WheelGameLayout
      game={game}
      rtpLabel={`${(table.rtp * 100).toFixed(1)}%`}
      balance={props.balance}
      onBack={props.onBack}
      onOpenDeposit={props.onOpenDeposit}
      arena={
        <div className="flex flex-col items-center gap-3">
          <SpinWheel
            faces={table.faces}
            weights={table.weights}
            rotation={rotation}
            spinMs={SPIN_MS}
            spinning={spinning}
            landed={landed}
            variant="fortune"
            hubLabel="FORTUNE"
          />
          <WheelLegend faces={table.faces} chances={table.chances} landed={landed} />
          <div className="flex w-full max-w-md items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2">
            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-widest text-[#C9A25B]">Last spins</span>
            <div className="flex flex-1 gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {history.length === 0 && <span className="text-xs text-[#9BA59E]">—</span>}
              {history.map((m, i) => (
                <span
                  key={i}
                  className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                    m === 0 ? 'bg-white/5 text-[#9BA59E]' : m >= 10 ? 'bg-[#B92B27]/40 text-[#FFE9A8]' : 'bg-[#C9A25B]/20 text-[#F5DC8E]'
                  }`}
                >
                  {m === 0 ? '—' : fmtMult(m)}
                </span>
              ))}
            </div>
          </div>
        </div>
      }
      result={<ResultBanner result={result} error={error} hint="Spin the wheel. Wherever the pointer stops is exactly what you are paid." />}
      controls={
        <BetBar bet={bet} setBet={setBet} balance={props.balance} busy={busy || spinning} playLabel={`SPIN · ${bet}`} onPlay={play} canPlay />
      }
      rules={
        <>
          <RulesSection title="How the wheel works">
            <HowToPlay>
              <li>Pick a bet and tap SPIN. The wheel turns five or more full rotations and slows to a stop.</li>
              <li>The segment under the gold pointer is your result. You are paid your bet multiplied by the number printed on that segment.</li>
              <li>TRY AGAIN segments pay nothing. The wheel has {table.faces.length} segments and every one of them is shown, at its real size.</li>
              <li>Bigger segments are more likely to land. Each segment's chance is printed in the legend under the wheel.</li>
            </HowToPlay>
          </RulesSection>
          <RulesSection title="Prize segments and odds">
            {rows.map(({ f, chance }) => (
              <OddsRow
                key={f.id}
                label={
                  <span className="inline-flex items-center gap-2 text-sm text-[#F4F1EA]">
                    <span className="inline-block h-3 w-3 rounded-full" style={{ background: f.color, boxShadow: `0 0 0 1px ${f.ink}` }} />
                    {f.icon} {f.label}
                  </span>
                }
                sub={`1 in ${(1 / chance).toFixed(0)}`}
                right={`${pct(chance)} · pays ${fmtMult(f.mult)}`}
              />
            ))}
            <OddsRow label={<span className="text-sm text-[#B9C0BB]">TRY AGAIN (all blank segments)</span>} right={`${pct(table.blankChance)} · pays ×0`} />
          </RulesSection>
          <RulesSection title="Return to player">
            <p>
              Theoretical RTP <b className="font-mono text-[#F5DC8E]">{pct(table.rtp, 2)}</b> — the share of all bets this wheel returns over millions of spins.
              Highest prize <b className="font-mono text-[#F5DC8E]">×{table.maxMult}</b>. Payout = bet × segment multiplier, with no other adjustment.
            </p>
          </RulesSection>
        </>
      }
    />
  );
};
