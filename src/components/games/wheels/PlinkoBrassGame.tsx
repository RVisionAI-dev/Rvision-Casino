import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { casinoAudio } from '../../../lib/sound';
import { fmtMult, pct, pickWeighted, plinkoPath, plinkoTable } from '../../../lib/wheelGames';
import { BetBar, HowToPlay, OddsRow, ResultBanner, RulesSection, useWheelRound, WheelGameLayout, WheelGameProps } from './WheelKit';

const ROWS = 12;
const W = 420;
const TOP_Y = 46;
const ROW_H = 27;
const BUCKET_Y = TOP_Y + ROWS * ROW_H + 6;
const H = BUCKET_Y + 40;
const CX = W / 2;
const GAP = 27;

const BUCKET_STYLE = (m: number) => {
  if (m >= 25) return { bg: '#9B1C1C', fg: '#FFE9A8' };
  if (m >= 10) return { bg: '#C2410C', fg: '#FFF3C4' };
  if (m >= 5) return { bg: '#B45309', fg: '#FFF3C4' };
  if (m >= 3) return { bg: '#A16207', fg: '#FFF8DB' };
  if (m >= 2) return { bg: '#854D0E', fg: '#FFF8DB' };
  if (m >= 1.5) return { bg: '#57534E', fg: '#F5F5F4' };
  return { bg: '#E8C877', fg: '#2B1B04' };
};

type Pt = { x: number; y: number };

/** Peg positions + ball keyframes for a path (guaranteed to end in `bucket`). */
function buildPath(rights: boolean[], bucket: number): Pt[] {
  const pts: Pt[] = [{ x: CX, y: 14 }];
  let k = 0;
  for (let r = 0; r < ROWS; r++) {
    pts.push({ x: CX + (k - r / 2) * GAP, y: TOP_Y + r * ROW_H });
    if (rights[r]) k++;
  }
  pts.push({ x: CX + (bucket - ROWS / 2) * GAP, y: BUCKET_Y + 14 });
  return pts;
}

const easeIn = (t: number) => t * t;

export const PlinkoBrassGame: React.FC<WheelGameProps> = (props) => {
  const { game, targetRtp } = props;
  const [bet, setBet] = useState(25);
  const table = useMemo(() => plinkoTable(targetRtp), [targetRtp]);
  const [ball, setBall] = useState<Pt | null>(null);
  const [landed, setLanded] = useState<number | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const rafRef = useRef(0);
  const { busy, result, error, spin } = useWheelRound({ ...props, bet });

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const animate = useCallback(
    (rights: boolean[], bucket: number) =>
      new Promise<void>((resolve) => {
        const pts = buildPath(rights, bucket);
        const hopMs = 70;
        const dropMs = 260;
        const total = (pts.length - 2) * hopMs + dropMs;
        const start = performance.now();
        let lastPeg = -1;
        const frame = (now: number) => {
          const t = Math.min(1, (now - start) / total);
          const elapsed = t * total;
          if (t >= 1) {
            setBall({ x: pts[pts.length - 1].x, y: pts[pts.length - 1].y });
            setLanded(bucket);
            rafRef.current = window.setTimeout(resolve, 120) as unknown as number;
            return;
          }
          // The first rAF timestamp can predate `start`, so clamp to the first hop.
          const hopIndex = Math.max(0, Math.min(pts.length - 2, Math.floor(Math.max(0, elapsed) / hopMs) || 0));
          if (hopIndex !== lastPeg) {
            lastPeg = hopIndex;
            casinoAudio.spinTick();
          }
          if (hopIndex < pts.length - 2) {
            const f = (elapsed - hopIndex * hopMs) / hopMs;
            const a = pts[hopIndex] ?? pts[0];
            const b = pts[hopIndex + 1] ?? a;
            const bounce = Math.sin(Math.PI * f) * 7;
            setBall({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f - bounce });
          } else {
            const f = (elapsed - hopIndex * hopMs) / dropMs;
            const a = pts[hopIndex] ?? pts[0];
            const b = pts[pts.length - 1];
            const e = easeIn(f);
            // small rebound inside the bucket
            const rebound = f > 0.75 ? Math.sin(((f - 0.75) / 0.25) * Math.PI) * 9 : 0;
            setBall({ x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e - rebound });
          }
          rafRef.current = requestAnimationFrame(frame);
        };
        rafRef.current = requestAnimationFrame(frame);
      }),
    []
  );

  const play = () =>
    spin(async (rng) => {
      const roll = await rng.nextFloat();
      const bucket = pickWeighted(roll, table.weights);
      const rights = plinkoPath(ROWS, bucket, Array.from({ length: ROWS }, () => rngSync()));
      setLanded(null);
      await animate(rights, bucket);
      const mult = table.mults[bucket];
      setHistory((h) => [mult, ...h].slice(0, 12));
      return {
        mult,
        headline: `Ball landed in ${fmtMult(mult)}`,
        detail: `${game.title}: bucket ${bucket} ×${mult} (chance ${pct(table.chances[bucket])}, RTP ${pct(table.rtp, 2)})`,
      };
    });

  // Path randomness does not affect the result (the bucket is already fixed by the RNG);
  // it only varies the bounces the player sees.
  function rngSync() {
    return Math.random();
  }

  const pegs: Array<{ x: number; y: number }> = [];
  for (let r = 0; r < ROWS; r++) for (let k = 0; k <= r; k++) pegs.push({ x: CX + (k - r / 2) * GAP, y: TOP_Y + r * ROW_H });

  return (
    <WheelGameLayout
      game={game}
      rtpLabel={`${(table.rtp * 100).toFixed(1)}%`}
      balance={props.balance}
      onBack={props.onBack}
      onOpenDeposit={props.onOpenDeposit}
      arena={
        <div className="flex flex-col items-center gap-3">
          <div className="relative w-full max-w-[460px] overflow-hidden rounded-2xl border border-[#C9A25B]/40 bg-[radial-gradient(ellipse_at_top,#3B2A12_0%,#140D06_70%)] shadow-[inset_0_0_40px_rgba(0,0,0,0.7)]">
            <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Plinko peg board">
              <defs>
                <radialGradient id="peg" cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#FFF3C4" />
                  <stop offset="60%" stopColor="#C9A25B" />
                  <stop offset="100%" stopColor="#5A3B12" />
                </radialGradient>
                <radialGradient id="ball" cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="35%" stopColor="#F0D68E" />
                  <stop offset="100%" stopColor="#7A5A1E" />
                </radialGradient>
              </defs>
              {/* drop slot */}
              <rect x={CX - 22} y={0} width={44} height={8} rx={4} fill="#C9A25B" />
              {pegs.map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r={3.4} fill="url(#peg)" />
              ))}
              {table.mults.map((m, i) => {
                const x = CX + (i - ROWS / 2) * GAP;
                const st = BUCKET_STYLE(m);
                const isLanded = landed === i;
                return (
                  <g key={i} transform={`translate(${x - GAP / 2 + 1.5} ${BUCKET_Y})`}>
                    <rect
                      width={GAP - 3}
                      height={30}
                      rx={5}
                      fill={st.bg}
                      stroke={isLanded ? '#FFFFFF' : 'rgba(0,0,0,0.5)'}
                      strokeWidth={isLanded ? 2.5 : 1}
                      style={isLanded ? { filter: 'drop-shadow(0 0 8px #FFF3C4)' } : undefined}
                    />
                    <text
                      x={(GAP - 3) / 2}
                      y={15}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={m >= 10 ? 10.5 : 11}
                      fontWeight={800}
                      fill={st.fg}
                      style={{ fontFamily: 'IBM Plex Mono, ui-monospace, monospace' }}
                    >
                      {m}×
                    </text>
                  </g>
                );
              })}
              {ball && <circle cx={ball.x} cy={ball.y} r={7} fill="url(#ball)" style={{ filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.6))' }} />}
            </svg>
          </div>
          <div className="flex w-full max-w-[460px] items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2">
            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-widest text-[#C9A25B]">Last drops</span>
            <div className="flex flex-1 gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {history.length === 0 && <span className="text-xs text-[#9BA59E]">—</span>}
              {history.map((m, i) => (
                <span key={i} className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums" style={{ background: BUCKET_STYLE(m).bg, color: BUCKET_STYLE(m).fg }}>
                  {m}×
                </span>
              ))}
            </div>
          </div>
        </div>
      }
      result={<ResultBanner result={result} error={error} hint="Drop a brass ball. The bucket it lands in is the multiplier you are paid." />}
      controls={<BetBar bet={bet} setBet={setBet} balance={props.balance} busy={busy} playLabel={`DROP · ${bet}`} onPlay={play} canPlay />}
      rules={
        <>
          <RulesSection title="How Plinko Brass works">
            <HowToPlay>
              <li>Choose a bet and tap DROP. A ball falls from the top of the brass board.</li>
              <li>It bounces off 12 rows of pegs and lands in one of 13 buckets at the bottom.</li>
              <li>You are paid bet × the number printed on that bucket. The middle bucket returns half your bet; the edge buckets pay ×25.</li>
              <li>The board is drawn so that centre buckets are the widest. Their real odds are listed below and on the Rules table.</li>
            </HowToPlay>
          </RulesSection>
          <RulesSection title="Bucket odds">
            {table.mults.map((m, i) => (
              <OddsRow
                key={i}
                label={
                  <span className="inline-flex items-center gap-2 text-sm text-[#F4F1EA]">
                    <span className="inline-block h-3 w-3 rounded" style={{ background: BUCKET_STYLE(m).bg }} />
                    {(() => {
                      const d = Math.abs(i - ROWS / 2);
                      return d === 0 ? 'Centre bucket' : d === ROWS / 2 ? `${i < ROWS / 2 ? 'Left' : 'Right'} edge bucket` : `${i < ROWS / 2 ? 'Left' : 'Right'} bucket ${d}`;
                    })()}
                  </span>
                }
                sub={table.chances[i] >= 0.5 ? 'most likely' : table.chances[i] < 0.0005 ? '' : `1 in ${Math.round(1 / table.chances[i]).toLocaleString('en-US')}`}
                right={`${fmtMult(m)} · ${pct(table.chances[i])}`}
              />
            ))}
          </RulesSection>
          <RulesSection title="Return to player">
            <p>
              Theoretical RTP <b className="font-mono text-[#F5DC8E]">{pct(table.rtp, 2)}</b>. Highest payout <b className="font-mono">×{table.maxMult}</b> (bet ×25).
            </p>
          </RulesSection>
        </>
      }
    />
  );
};
