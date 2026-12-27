import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Hand } from 'lucide-react';
import { casinoAudio } from '../../../lib/sound';
import { fmtMult, pct, scratchFill, scratchPayout, scratchTable, ScratchTable } from '../../../lib/wheelGames';
import { BetBar, HowToPlay, OddsRow, ResultBanner, RulesSection, useWheelRound, WheelGameLayout, WheelGameProps } from './WheelKit';

const REVEAL_AT = 0.45;
const BRUSH = 20;

function paintFoil(canvas: HTMLCanvasElement) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.globalCompositeOperation = 'source-over';
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#E9E4DA');
  g.addColorStop(0.35, '#A8A29A');
  g.addColorStop(0.55, '#D8D2C6');
  g.addColorStop(0.8, '#8C867E');
  g.addColorStop(1, '#CFC8BC');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = dpr * 2;
  for (let i = -h; i < w; i += 14 * dpr) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h, h);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-Math.PI / 6);
  ctx.fillStyle = 'rgba(60,50,30,0.55)';
  ctx.font = `800 ${Math.round(w * 0.16)}px 'Plus Jakarta Sans', sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('SCRATCH', 0, 0);
  ctx.font = `600 ${Math.round(w * 0.08)}px 'IBM Plex Mono', monospace`;
  ctx.fillText('RVISION', 0, Math.round(w * 0.14));
  ctx.restore();
}

export const ScratchRvisionGame: React.FC<WheelGameProps> = (props) => {
  const { game, targetRtp } = props;
  const [bet, setBet] = useState(25);
  const table: ScratchTable = React.useMemo(() => scratchTable(targetRtp), [targetRtp]);
  const [cells, setCells] = useState<string[] | null>(null);
  const [revealed, setRevealed] = useState<boolean[]>(Array(9).fill(false));
  const canvasRefs = useRef<Array<HTMLCanvasElement | null>>([]);
  const cellsRef = useRef<string[] | null>(null);
  const revealedRef = useRef<boolean[]>(Array(9).fill(false));
  const resolver = useRef<{ fn: (() => void) | null; done: boolean }>({ fn: null, done: false });
  const { busy, result, error, spin } = useWheelRound({ ...props, bet });


  useEffect(() => {
    if (!cells) return;
    const id = window.setTimeout(() => canvasRefs.current.forEach((c) => c && paintFoil(c)), 30);
    return () => window.clearTimeout(id);
  }, [cells]);

  const counts = React.useMemo(() => {
    const c: Record<string, number> = {};
    (cells ?? []).forEach((id) => (c[id] = (c[id] ?? 0) + 1));
    return c;
  }, [cells]);

  const finish = useCallback(() => {
    if (resolver.current.done) return;
    resolver.current.done = true;
    resolver.current.fn?.();
  }, []);

  const revealCell = useCallback((i: number) => {
    if (revealedRef.current[i]) return;
    const next = [...revealedRef.current];
    next[i] = true;
    revealedRef.current = next;
    setRevealed(next);
    casinoAudio.button();
    const card = cellsRef.current;
    if (card && table.symbols.find((s) => s.id === card[i])!.mult > 0) {
      const id = card[i];
      const shown = next.filter((r, j) => r && card[j] === id).length;
      if (shown === 3) casinoAudio.coins();
    }
    if (next.every(Boolean)) finish();
  }, [finish, table]);

  const revealAll = useCallback(() => {
    revealedRef.current = Array(9).fill(true);
    setRevealed(Array(9).fill(true));
    canvasRefs.current.forEach((c) => c && c.getContext('2d')?.clearRect(0, 0, c.width, c.height));
    finish();
  }, [finish]);

  const scratch = (canvas: HTMLCanvasElement, clientX: number, clientY: number, index: number) => {
    const rect = canvas.getBoundingClientRect();
    const scale = canvas.width / rect.width;
    const x = (clientX - rect.left) * scale;
    const y = (clientY - rect.top) * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, BRUSH * scale, 0, Math.PI * 2);
    ctx.fill();
    const now = performance.now();
    if (now - lastSample.current[index] < 90) return;
    lastSample.current[index] = now;
    // sample cleared area (every 4th pixel)
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let clear = 0;
    let total = 0;
    for (let p = 3; p < data.length; p += 16) {
      total++;
      if (data[p] < 40) clear++;
    }
    if (total && clear / total > REVEAL_AT) revealCell(index);
  };

  const dragging = useRef<number | null>(null);
  const lastSample = useRef<number[]>(Array(9).fill(0));

  const [scratching, setScratching] = useState(false);
  const [showResult, setShowResult] = useState(true);

  // The card is generated and settled the moment it is bought; the result is only shown
  // once the player has finished scratching (or after 25s). Leaving mid-scratch still settles.
  const play = async () => {
    const res = await spin(async (rng) => {
      const floats: number[] = [];
      for (let i = 0; i < 9; i++) floats.push(await rng.nextFloat());
      const card = scratchFill(floats, table);
      cellsRef.current = card;
      revealedRef.current = Array(9).fill(false);
      resolver.current = { fn: null, done: false };
      setRevealed(Array(9).fill(false));
      setShowResult(false);
      setScratching(true);
      setCells(card);
      casinoAudio.card();
      // Payout is read directly from the visible card.
      const { mult, winners } = scratchPayout(card, table);
      return {
        mult,
        headline: mult > 0 ? `${winners.map((w) => table.symbols.find((s) => s.id === w)!.label).join(' + ')}` : 'No 3 of a kind',
        detail: `${game.title}: card ${card.join(',')} → ×${mult} (RTP ${pct(table.rtp, 2)})`,
      };
    });
    if (!res) {
      setScratching(false);
      return;
    }
    await new Promise<void>((resolve) => {
      if (resolver.current.done) return resolve();
      resolver.current.fn = resolve;
      window.setTimeout(() => {
        if (!resolver.current.done) {
          revealedRef.current = Array(9).fill(true);
          setRevealed(Array(9).fill(true));
          finish();
        }
      }, 25000);
    });
    setScratching(false);
    setShowResult(true);
  };

  const cellOf = (id: string | undefined) => table.symbols.find((s) => s.id === id);
  const allRevealed = revealed.every(Boolean);

  return (
    <WheelGameLayout
      game={game}
      rtpLabel={`${(table.rtp * 100).toFixed(1)}%`}
      balance={props.balance}
      onBack={props.onBack}
      onOpenDeposit={props.onOpenDeposit}
      arena={
        <div className="flex flex-col items-center gap-3">
          <div className="relative w-full max-w-[420px] overflow-hidden rounded-2xl border-2 border-[#C9A25B]/60 bg-[radial-gradient(circle_at_top,#3D0F14,#1A0608_70%)] p-3 shadow-[inset_0_0_30px_rgba(0,0,0,0.7)]">
            <div className="mb-2 flex items-center justify-between">
              <div>
                <div className="font-display text-lg font-bold text-[#F5DC8E]">Rvision Scratcher</div>
                <div className="text-[10px] text-[#E4DFD4]/70">Get 3 or more of a prize anywhere to win</div>
              </div>
              <div className="rounded-md bg-black/40 px-2 py-1 font-mono text-[10px] text-[#F5DC8E]">№ {result ? 'settled' : cells ? 'live' : 'new'}</div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 9 }).map((_, i) => {
                const sym = cellOf(cells?.[i]);
                const isWinner = sym && sym.mult > 0 && (counts[sym.id] ?? 0) >= 3;
                const showCanvas = !!cells && !revealed[i];
                return (
                  <div
                    key={i}
                    className={`relative aspect-square overflow-hidden rounded-xl border ${
                      isWinner && revealed[i] ? 'border-white shadow-[0_0_16px_rgba(255,243,196,0.7)]' : 'border-black/40'
                    }`}
                    style={{ background: sym ? sym.color : '#1F1B18' }}
                  >
                    <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ color: sym?.ink ?? '#6B6B6B' }}>
                      {sym ? (
                        <>
                          <span className="text-3xl leading-none sm:text-4xl" aria-hidden="true">
                            {sym.icon}
                          </span>
                          <span className="mt-1 font-mono text-xs font-bold">{sym.mult > 0 ? fmtMult(sym.mult) : '—'}</span>
                          <span className="sr-only">{sym.label}</span>
                        </>
                      ) : (
                        <span className="font-display text-2xl text-[#C9A25B]/50">R</span>
                      )}
                    </div>
                    {showCanvas && (
                      <canvas
                        ref={(el) => {
                          canvasRefs.current[i] = el;
                        }}
                        className="absolute inset-0 h-full w-full touch-none"
                        onPointerDown={(e) => {
                          dragging.current = i;
                          (e.target as HTMLElement).setPointerCapture(e.pointerId);
                          scratch(e.currentTarget, e.clientX, e.clientY, i);
                        }}
                        onPointerMove={(e) => {
                          if (dragging.current !== i) return;
                          scratch(e.currentTarget, e.clientX, e.clientY, i);
                        }}
                        onPointerUp={() => (dragging.current = null)}
                        onPointerCancel={() => (dragging.current = null)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            {cells && !allRevealed && (
              <button
                type="button"
                onClick={revealAll}
                className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 text-xs font-semibold text-[#F4F1EA]"
              >
                <Hand className="h-4 w-4" /> Reveal all
              </button>
            )}
          </div>
          <p className="text-center text-xs text-[#E4DFD4]/75">
            {cells && !allRevealed ? 'Scratch the silver foil with your finger (or press Reveal all).' : 'Tap SCRATCH to buy a new card.'}
          </p>
        </div>
      }
      result={
        <ResultBanner
          result={showResult ? result : null}
          error={error}
          hint={
            scratching
              ? 'Card bought and locked in — scratch it to reveal the result.'
              : 'Buy a card and scratch it. Three of a prize wins that prize; prizes shown are exactly what you are paid.'
          }
        />
      }
      controls={
        <BetBar
          bet={bet}
          setBet={setBet}
          balance={props.balance}
          busy={busy || scratching}
          playLabel={scratching ? 'SCRATCHING…' : `SCRATCH · ${bet}`}
          onPlay={play}
          canPlay
        />
      }
      rules={
        <>
          <RulesSection title="How Scratch Rvision works">
            <HowToPlay>
              <li>Each card costs your bet and has 9 cells.</li>
              <li>Scratch all the cells (or press Reveal all). Rvision logo cells are blanks.</li>
              <li>If any prize symbol appears 3 or more times anywhere on the card, you win that prize: bet × its multiplier.</li>
              <li>Two different prizes can both match — their multipliers are added together.</li>
            </HowToPlay>
          </RulesSection>
          <RulesSection title="Prizes and odds">
            {table.symbols
              .filter((s) => s.mult > 0)
              .map((s) => (
                <OddsRow
                  key={s.id}
                  label={
                    <span className="inline-flex items-center gap-2 text-sm text-[#F4F1EA]">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-md text-xs" style={{ background: s.color, color: s.ink }}>
                        {s.icon}
                      </span>
                      {s.label}
                    </span>
                  }
                  sub="chance of 3+"
                  right={`${pct(s.hitChance)} · ${fmtMult(s.mult)}`}
                />
              ))}
            <OddsRow label={<span className="text-sm text-[#B9C0BB]">Any win on a card</span>} right={pct(table.winChance)} />
          </RulesSection>
          <RulesSection title="Return to player">
            <p>
              Theoretical RTP <b className="font-mono text-[#F5DC8E]">{pct(table.rtp, 2)}</b>. Top card <b className="font-mono">×{table.maxMult}</b> (every prize matched at once).
            </p>
          </RulesSection>
        </>
      }
    />
  );
};
