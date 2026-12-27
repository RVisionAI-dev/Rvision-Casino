import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Crown, Flame, Gift, Gift as GiftIcon, Link2, Sparkles, Trophy } from 'lucide-react';
import { api } from '../lib/api';
import {
  formatChips,
  GAME_LABELS,
  GrowthData,
  LiveFeed,
  PlatformSettings,
} from '../types/casino';

interface Props {
  isSignedIn: boolean;
  settings: PlatformSettings;
  onOpenCashier: () => void;
  onNotify: (msg: string) => void;
  onProfileChanged: () => Promise<void> | void;
}

function rel(ms: number): string {
  const diff = Math.max(0, Date.now() - ms);
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  return `${Math.floor(m / 60)}h ago`;
}

const VIP_COLORS = ['#B08D57', '#C9D1D3', '#E3C16F', '#B9C6D8', '#8FE3F0'];

export const GrowthPanel: React.FC<Props> = ({ isSignedIn, settings, onOpenCashier, onNotify, onProfileChanged }) => {
  const [growth, setGrowth] = useState<GrowthData | null>(null);
  const [feed, setFeed] = useState<LiveFeed | null>(null);
  const [refInput, setRefInput] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadGrowth = useCallback(async () => {
    if (!isSignedIn) {
      setGrowth(null);
      return;
    }
    try {
      setGrowth(await api.get<GrowthData>('/api/me/growth'));
    } catch (err) {
      console.error('Growth load failed:', err);
    }
  }, [isSignedIn]);

  useEffect(() => {
    loadGrowth();
    let active = true;
    const loadFeed = () =>
      api.get<LiveFeed>('/api/feed').then((f) => { if (active) setFeed(f); }).catch(() => undefined);
    loadFeed();
    const id = window.setInterval(loadFeed, 20000);
    return () => { active = false; window.clearInterval(id); };
  }, [loadGrowth]);

  const claimMission = async (id: string) => {
    setBusy(id);
    try {
      const r = await api.post<{ amount: number }>('/api/me/missions/claim', { id });
      onNotify(`Mission reward: +${formatChips(r.amount)} chips`);
      await loadGrowth();
      await onProfileChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not claim mission.');
    } finally {
      setBusy(null);
    }
  };

  const checkIn = async () => {
    setBusy('checkin');
    try {
      const r = await api.post<{ amount: number; streakDays: number }>('/api/me/checkin', {});
      onNotify(`Checked in — day ${r.streakDays} streak · +${formatChips(r.amount)} chips`);
      await loadGrowth();
      await onProfileChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not check in.');
    } finally {
      setBusy(null);
    }
  };

  const linkReferral = async () => {
    setBusy('referral');
    try {
      await api.post('/api/me/referral', { code: refInput });
      onNotify('Referral code linked.');
      setRefInput('');
      await loadGrowth();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not link referral code.');
    } finally {
      setBusy(null);
    }
  };

  const copyCode = async () => {
    if (!growth) return;
    try {
      await navigator.clipboard.writeText(growth.referral.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      onNotify(`Your code: ${growth.referral.code}`);
    }
  };

  const depositPromo = settings.depositBonusEnabled && settings.depositBonusChips > 0;

  return (
    <div className="flex flex-col gap-4">
      {/* Deposit promo banner */}
      {depositPromo && (
        <section className="relative overflow-hidden rounded-2xl border border-[#C9A25B]/45 bg-gradient-to-r from-[#2A1D0C] via-[#1B1813] to-[#0C100F] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-xl bg-[#C9A25B]/15 border border-[#C9A25B]/40 shrink-0">
              <Gift className="w-6 h-6 text-[#F5DC8E]" />
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-[#C9A25B] font-semibold">Deposit promo</div>
              <div className="font-display text-2xl sm:text-3xl text-[#F4F1EA] font-semibold">
                Deposit {formatChips(settings.depositBonusThreshold)}, get {formatChips(settings.depositBonusChips)} extra
              </div>
              <div className="text-xs text-[#9BA59E] mt-1">
                Bonus credited after your deposit is confirmed · wagered {settings.depositBonusTurnoverX}× before withdrawal. Only for players who actually deposit.
              </div>
            </div>
          </div>
          <button
            onClick={onOpenCashier}
            className="shrink-0 px-5 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] inline-flex items-center gap-2"
          >
            Deposit now <GiftIcon className="w-4 h-4" />
          </button>
        </section>
      )}

      <div className="grid lg:grid-cols-3 gap-4">
        {/* VIP */}
        <section className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2 text-xs text-[#9BA59E]">
            <Crown className="w-4 h-4 text-[#C9A25B]" /> VIP level
          </div>
          {(() => {
            const vip = growth?.vip;
            const level = vip?.level ?? 1;
            const color = VIP_COLORS[level - 1] || VIP_COLORS[0];
            const pct = vip?.nextAt ? Math.min(100, Math.round((vip.wagered / vip.nextAt) * 100)) : 100;
            return (
              <>
                <div className="flex items-end justify-between">
                  <div className="font-display text-2xl font-semibold" style={{ color }}>{vip?.name ?? 'Bronze'}</div>
                  <div className="text-xs text-[#9BA59E] font-mono">Lv {level}</div>
                </div>
                <div className="w-full h-2 rounded-full bg-[#0C100F] overflow-hidden">
                  <div className="h-full" style={{ width: `${pct}%`, background: color }} />
                </div>
                <div className="text-xs text-[#9BA59E]">
                  {vip?.nextAt
                    ? `${formatChips(vip.wagered)} / ${formatChips(vip.nextAt)} wagered to ${vip.nextName}`
                    : 'Top tier reached — Diamond'}
                </div>
                {feed?.topPlayers?.length ? (
                  <div className="mt-2 pt-3 border-t border-[#F4F1EA]/8 flex flex-col gap-1.5">
                    {feed.topPlayers.slice(0, 4).map((p) => (
                      <div key={p.name} className="flex items-center justify-between text-xs">
                        <span className="text-[#E4DFD4] truncate">{p.name}</span>
                        <span style={{ color: VIP_COLORS[p.vip.level - 1] }} className="font-medium">{p.vip.name}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </>
            );
          })()}
        </section>

        {/* Daily missions + check-in */}
        <section className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-[#9BA59E]">
              <Sparkles className="w-4 h-4 text-[#C9A25B]" /> Daily missions
            </div>
            {growth && (
              <button
                onClick={checkIn}
                disabled={!growth.enabled.checkin || growth.checkin.claimedToday || busy === 'checkin'}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium ${
                  growth.checkin.claimedToday
                    ? 'bg-[#1A221F] text-[#6EE7B7]'
                    : 'bg-[#341D0E] text-[#F5DC8E] border border-[#C9A25B]/40'
                } disabled:opacity-70`}
              >
                <Flame className="w-3.5 h-3.5" />
                {growth.checkin.claimedToday
                  ? `Day ${growth.checkin.streakDays} done`
                  : `Check in +${formatChips(growth.checkin.reward)}`}
              </button>
            )}
          </div>
          {!isSignedIn ? (
            <div className="text-xs text-[#9BA59E]">Sign in to unlock daily missions.</div>
          ) : !growth ? (
            <div className="text-xs text-[#9BA59E]">Loading…</div>
          ) : !growth.enabled.missions ? (
            <div className="text-xs text-[#9BA59E]">Daily missions are paused by the operator.</div>
          ) : (
            <div className="flex flex-col gap-3">
              {growth.missions.map((m) => {
                const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
                const done = m.progress >= m.target;
                return (
                  <div key={m.id} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#E4DFD4]">{m.title}</span>
                      {m.claimed ? (
                        <span className="text-[#6EE7B7] inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" /> Claimed</span>
                      ) : done ? (
                        <button
                          onClick={() => claimMission(m.id)}
                          disabled={busy === m.id}
                          className="px-2.5 py-1 rounded bg-[#C9A25B] text-[#0C100F] font-semibold disabled:opacity-60"
                        >
                          Claim +{formatChips(m.reward)}
                        </button>
                      ) : (
                        <span className="font-mono text-[#9BA59E]">{formatChips(m.progress)}/{formatChips(m.target)}</span>
                      )}
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#0C100F] overflow-hidden">
                      <div className="h-full bg-[#C9A25B]/80" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Referral */}
        <section className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2 text-xs text-[#9BA59E]">
            <Link2 className="w-4 h-4 text-[#C9A25B]" /> Invite &amp; earn
          </div>
          {!isSignedIn ? (
            <div className="text-xs text-[#9BA59E]">Sign in to get your referral code.</div>
          ) : !growth ? (
            <div className="text-xs text-[#9BA59E]">Loading…</div>
          ) : !growth.enabled.referral ? (
            <div className="text-xs text-[#9BA59E]">The referral program is currently closed.</div>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <div className="flex-1 rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 px-3 py-2 font-mono text-sm text-[#F5DC8E]">
                  {growth.referral.code}
                </div>
                <button
                  onClick={copyCode}
                  className="p-2 rounded-lg bg-[#1A221F] border border-[#F4F1EA]/15 text-[#F4F1EA]"
                  aria-label="Copy referral code"
                >
                  {copied ? <Check className="w-4 h-4 text-[#6EE7B7]" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
              <div className="text-xs text-[#9BA59E]">
                Earn <span className="text-[#F5DC8E] font-semibold">{formatChips(growth.referral.reward)} chips</span> when a friend you invited finishes their first turnover.
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-[#0C100F] py-2">
                  <div className="font-mono text-sm text-[#F4F1EA]">{growth.referral.invited}</div>
                  <div className="text-[10px] text-[#9BA59E]">Invited</div>
                </div>
                <div className="rounded-lg bg-[#0C100F] py-2">
                  <div className="font-mono text-sm text-[#F4F1EA]">{growth.referral.qualified}</div>
                  <div className="text-[10px] text-[#9BA59E]">Qualified</div>
                </div>
                <div className="rounded-lg bg-[#0C100F] py-2">
                  <div className="font-mono text-sm text-[#6EE7B7]">{formatChips(growth.referral.earned)}</div>
                  <div className="text-[10px] text-[#9BA59E]">Earned</div>
                </div>
              </div>
              {!growth.referral.referredBy && (
                <div className="flex items-center gap-2">
                  <input
                    value={refInput}
                    onChange={(e) => setRefInput(e.target.value.toUpperCase())}
                    placeholder="Enter friend's code"
                    className="flex-1 rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 px-3 py-2 font-mono text-xs text-[#F4F1EA]"
                  />
                  <button
                    onClick={linkReferral}
                    disabled={busy === 'referral' || refInput.trim().length < 4}
                    className="px-3 py-2 rounded-lg bg-[#1A221F] border border-[#C9A25B]/40 text-xs font-medium text-[#F5DC8E] disabled:opacity-50"
                  >
                    Link
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Live wins */}
      <section className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 p-5">
        <div className="flex items-center gap-2 text-xs text-[#9BA59E] mb-3">
          <Trophy className="w-4 h-4 text-[#C9A25B]" /> Recent big wins
        </div>
        {feed?.bigWins?.length ? (
          <div className="flex gap-3 overflow-x-auto pb-1">
            {feed.bigWins.map((w, i) => (
              <div key={`${w.createdAtMs}-${i}`} className="shrink-0 rounded-xl bg-[#0C100F] border border-[#C9A25B]/25 px-4 py-3 min-w-[180px]">
                <div className="text-xs text-[#E4DFD4] truncate">{w.name}</div>
                <div className="font-mono text-lg text-[#F5DC8E] font-semibold">+{formatChips(w.payout)}</div>
                <div className="text-[11px] text-[#9BA59E]">
                  {GAME_LABELS[w.game] ?? w.game} · {rel(w.createdAtMs)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-xs text-[#9BA59E]">No big wins yet — be the first.</div>
        )}
      </section>
    </div>
  );
};
