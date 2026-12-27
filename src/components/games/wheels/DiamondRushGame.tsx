import React, { useMemo, useState } from 'react';
import { diamondWheel, fmtMult, pct, pickWeighted, WheelFace } from '../../../lib/wheelGames';
import { BetBar, HowToPlay, OddsRow, ResultBanner, RulesSection, useWheelRound, WheelGameLayout, WheelGameProps } from './WheelKit';
import { segmentAngles, SpinWheel, useWheelRotation, WheelLegend } from './SpinWheel';

const SPIN_MS = 3600;

export const DiamondRushGame: React.FC<WheelGameProps> = (props) => {
  const { game, targetRtp } = props;
  const [bet, setBet] = useState(25);
  const table = useMemo(() => diamondWheel(targetRtp), [targetRtp]);
  const angles = useMemo(() => segmentAngles(table.weights), [table]);
  const { rotation, spinning, spinTo } = useWheelRotation(SPIN_MS);
  const [landed, setLanded] = useState<number | null>(null);
  const [found, setFound] = useState<WheelFace[]>([]);
  const { busy, result, error, spin } = useWheelRound({ ...props, bet });

  const play = () =>
    spin(async (rng) => {
      const roll = await rng.nextFloat();
      const idx = pickWeighted(roll, table.weights);
      setLanded(null);
      await spinTo(angles[idx].center);
      setLanded(idx);
      const gem = table.faces[idx];
      setFound((f) => [gem, ...f].slice(0, 6));
      return {
        mult: gem.mult,
        headline:
          gem.mult > 0 ? `${gem.id === 'giant' ? 'GIANT DIAMOND' : gem.id.toUpperCase()} ${gem.icon} · ${gem.label}` : 'Only rock in this seam',
        detail: `${game.title}: ${gem.id} ×${gem.mult} (chance ${pct(table.chances[idx])}, RTP ${pct(table.rtp, 2)})`,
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
            variant="diamond"
            hubLabel="DIAMOND"
          />
          <WheelLegend faces={table.faces} chances={table.chances} landed={landed} />
          <div className="w-full max-w-md rounded-2xl border border-[#7DD3FC]/25 bg-[#071B26]/80 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-[#7DD3FC]">Gem pouch</span>
              <span className="text-[10px] text-[#9BA59E]">last 6 finds</span>
            </div>
            <div className="grid grid-cols-6 gap-2">
              {Array.from({ length: 6 }).map((_, i) => {
                const g = found[i];
                return (
                  <div
                    key={i}
                    className="flex aspect-square items-center justify-center rounded-xl border text-lg"
                    style={g ? { background: g.color, color: g.ink, borderColor: g.ink + '66' } : { borderColor: 'rgba(255,255,255,0.08)', color: '#4B5563' }}
                    title={g ? `${g.label}` : undefined}
                  >
                    {g ? g.icon ?? '◆' : '·'}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      }
      result={<ResultBanner result={result} error={error} hint="Spin to mine the seam. The gem under the pointer pays exactly its printed value." />}
      controls={
        <BetBar bet={bet} setBet={setBet} balance={props.balance} busy={busy || spinning} playLabel={`SPIN · ${bet}`} onPlay={play} canPlay />
      }
      rules={
        <>
          <RulesSection title="How Diamond Rush works">
            <HowToPlay>
              <li>Spin the gem wheel. It stops under the gold pointer on one segment.</li>
              <li>Each gem pays bet × its multiplier: Sapphire ×1, Amethyst ×2, Emerald ×3, Ruby ×5, Diamond ×10, Giant Diamond ×25.</li>
              <li>Quartz (×0.5) returns half your bet. Rock pays nothing.</li>
              <li>Your last 6 finds are kept in the gem pouch for the session.</li>
            </HowToPlay>
          </RulesSection>
          <RulesSection title="Gems and odds">
            {rows.map(({ f, chance }) => (
              <OddsRow
                key={f.id}
                label={
                  <span className="inline-flex items-center gap-2 text-sm text-[#F4F1EA]">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md text-xs" style={{ background: f.color, color: f.ink }}>
                      {f.icon}
                    </span>
                    {f.id === 'giant' ? 'Giant Diamond' : f.id[0].toUpperCase() + f.id.slice(1)}
                  </span>
                }
                sub={`${f.label} · 1 in ${(1 / chance).toFixed(0)}`}
                right={pct(chance)}
              />
            ))}
            <OddsRow label={<span className="text-sm text-[#B9C0BB]">Rock</span>} right={`${pct(table.blankChance)} · pays ×0`} />
          </RulesSection>
          <RulesSection title="Return to player">
            <p>
              Theoretical RTP <b className="font-mono text-[#F5DC8E]">{pct(table.rtp, 2)}</b>. The ×25 Giant Diamond pays 25 times your bet. No hidden adjustment:
              what the pointer shows is what you are paid.
            </p>
          </RulesSection>
        </>
      }
    />
  );
};
