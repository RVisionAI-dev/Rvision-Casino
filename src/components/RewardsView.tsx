import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Flame,
  Gift,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  AVATAR_FRAMES,
  ChatMessage,
  PlayerPrefs,
  PromoCodeDef,
  getRedeemedCodes,
  loadChatMessages,
  loadClaimedMissions,
  loadPromoCodes,
  markMissionClaimed,
  sendBrowserAlert,
} from '../lib/community';
import {
  deleteLoungeMessage,
  fetchPromoCodes,
  fetchRedeemedCodes,
  postLoungeMessage,
  redeemPromoCodeAtomic,
  subscribeLoungeChat,
} from '../lib/communityCloud';
import { enablePushNotifications } from '../lib/pushNotifications';
import { trackEvent } from '../lib/telemetry';
import { LeaderboardEntry, UserProfile, formatChips } from '../types/casino';
import { SelfCreditNotice } from './SelfCreditNotice';

interface Props {
  uid?: string | null;
  isAdmin?: boolean;
  profile: UserProfile;
  isCloudAccount: boolean;
  leaderboard: LeaderboardEntry[];
  prefs: PlayerPrefs;
  claimedMissions?: string[];
  onUpdatePrefs: (next: PlayerPrefs, extras?: { fcmToken?: string; claimedMissions?: string[] }) => void;
  onClaimStreakBonus: (amount: number, note: string) => Promise<void>;
  onPromoCredited?: (newBalance: number, amount: number, note: string) => void;
  onNotify: (msg: string) => void;
  /** When false (admin-only credit mode) every self-credit action is disabled. */
  selfCreditEnabled?: boolean;
}

const STREAK_KEY = 'rvision_daily_streak_v1';
const STREAK_REWARDS = [250, 500, 750, 1000, 1500, 2000, 5000];

const VIP_TIERS = [
  { name: 'Bronze', minWagered: 0, color: '#CD7F32', perk: 'Hourly refill & daily streak access' },
  { name: 'Silver', minWagered: 5000, color: '#CBD5E1', perk: 'Priority leaderboard badge' },
  { name: 'Gold', minWagered: 25000, color: '#F5DC8E', perk: 'Gold crest frame & VIP showcase' },
  { name: 'Platinum', minWagered: 100000, color: '#7DD3FC', perk: 'High-roller status across Lobby' },
  { name: 'Diamond', minWagered: 500000, color: '#C4B5FD', perk: 'Signature Diamond salon crest' },
];

interface StreakState {
  dayIndex: number;
  lastClaimDate: string;
}

function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getYesterdayKey(): string {
  const d = new Date(Date.now() - 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function loadStreakState(): StreakState {
  if (typeof window === 'undefined') return { dayIndex: 0, lastClaimDate: '' };
  try {
    const saved = window.localStorage.getItem(STREAK_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as StreakState;
      const today = getTodayKey();
      const yesterday = getYesterdayKey();
      if (parsed.lastClaimDate === today || parsed.lastClaimDate === yesterday) {
        return {
          dayIndex: Math.max(0, Math.min(6, parsed.dayIndex || 0)),
          lastClaimDate: parsed.lastClaimDate || '',
        };
      }
      return { dayIndex: 0, lastClaimDate: '' };
    }
  } catch {
    // ignore
  }
  return { dayIndex: 0, lastClaimDate: '' };
}

function getNextSundayCountdown(): string {
  const now = new Date();
  const daysToSun = (7 - now.getDay()) % 7 || 7;
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysToSun);
  const diff = Math.max(0, target.getTime() - now.getTime());
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  return `${d}d ${h}h ${m}m`;
}

export const RewardsView: React.FC<Props> = ({
  uid,
  isAdmin = false,
  profile,
  isCloudAccount,
  leaderboard,
  prefs,
  claimedMissions: syncedMissions,
  onUpdatePrefs,
  onClaimStreakBonus,
  onPromoCredited,
  onNotify,
  selfCreditEnabled = false,
}) => {
  const [tab, setTab] = useState<'vip' | 'codes' | 'missions' | 'chat'>('vip');
  const [streak, setStreak] = useState<StreakState>(() => loadStreakState());
  const [busy, setBusy] = useState(false);

  // Promo codes & referrals (cloud-synced)
  const [promoInput, setPromoInput] = useState('');
  const [promoCodes, setPromoCodes] = useState<PromoCodeDef[]>(() => loadPromoCodes());
  const [redeemed, setRedeemed] = useState<string[]>(() => getRedeemedCodes());
  const [copiedRef, setCopiedRef] = useState(false);

  // Missions & tournament countdown
  const [localClaimedMissions, setLocalClaimedMissions] = useState<string[]>(() => loadClaimedMissions());
  const claimedMissions = syncedMissions ?? localClaimedMissions;
  const [countdown, setCountdown] = useState(() => getNextSundayCountdown());

  // Lounge Chat (real-time Firestore listener)
  const [chatMsgs, setChatMsgs] = useState<ChatMessage[]>(() => loadChatMessages());
  const [chatDraft, setChatDraft] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setCountdown(getNextSundayCountdown()), 60000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    fetchPromoCodes().then((codes) => {
      if (active) setPromoCodes(codes);
    });
    fetchRedeemedCodes(uid).then((list) => {
      if (active) setRedeemed(list);
    });
    return () => {
      active = false;
    };
  }, [uid]);

  useEffect(() => {
    if (tab !== 'chat') return;
    return subscribeLoungeChat((msgs) => setChatMsgs(msgs));
  }, [tab]);

  const today = getTodayKey();
  const claimedToday = streak.lastClaimDate === today;
  const todayReward = STREAK_REWARDS[streak.dayIndex] ?? 250;

  const referralUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?ref=${encodeURIComponent(
          profile.displayName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 14) || 'rvision'
        )}`
      : 'https://rvision-casino.app/?ref=rvision';

  const blockSelfCredit = () => {
    onNotify('Chips are added by the admin only. Open Cashier → Deposit to request chips.');
  };

  const handleClaimStreak = async () => {
    if (!selfCreditEnabled) return blockSelfCredit();
    if (claimedToday || busy) return;
    setBusy(true);
    const reward = STREAK_REWARDS[streak.dayIndex] ?? 250;
    const dayNum = streak.dayIndex + 1;
    await onClaimStreakBonus(reward, `Day ${dayNum} daily login streak (virtual chips)`);
    const nextState: StreakState = {
      dayIndex: (streak.dayIndex + 1) % STREAK_REWARDS.length,
      lastClaimDate: today,
    };
    setStreak(nextState);
    try {
      window.localStorage.setItem(STREAK_KEY, JSON.stringify(nextState));
    } catch {
      // ignore
    }
    setBusy(false);
    onNotify(`Day ${dayNum} streak claimed: +${formatChips(reward)} virtual chips.`);
  };

  const handleRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selfCreditEnabled) return blockSelfCredit();
    const norm = promoInput.trim().toUpperCase();
    if (!norm || busy) return;
    setBusy(true);
    const res = await redeemPromoCodeAtomic({ uid, profile, code: norm });
    setBusy(false);
    if (!res.ok) {
      onNotify(res.error || `Invalid or inactive promo code: ${norm}`);
      return;
    }
    if (uid && typeof res.newBalance === 'number' && onPromoCredited) {
      onPromoCredited(res.newBalance, res.amount, `Promo code ${norm} (${res.label})`);
    } else {
      await onClaimStreakBonus(res.amount, `Promo code ${norm} (${res.label})`);
    }
    setRedeemed((prev) => (prev.includes(norm) ? prev : [...prev, norm]));
    setPromoInput('');
    trackEvent('promo_redeemed', { code: norm, amount: res.amount });
    onNotify(`Code ${norm} redeemed: +${formatChips(res.amount)} virtual chips!`);
  };

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopiedRef(true);
      trackEvent('referral_copied');
      onNotify('Referral link copied!');
      window.setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      onNotify('Could not copy referral link.');
    }
  };

  const handleEnableAlerts = async () => {
    if (prefs.browserAlerts) {
      onUpdatePrefs({ ...prefs, browserAlerts: false }, { fcmToken: '' });
      onNotify('Push & browser alerts turned off.');
      return;
    }
    try {
      const res = await enablePushNotifications();
      if (res.mode === 'unsupported') {
        onNotify('Browser notifications are not supported on this device.');
        return;
      }
      if (!res.granted) {
        onNotify('Notification permission was declined in your browser.');
        return;
      }
      onUpdatePrefs({ ...prefs, browserAlerts: true }, { fcmToken: res.fcmToken });
      sendBrowserAlert('Rvision Casino', 'Alerts enabled for refills, deposits, and streaks!');
      onNotify(
        res.mode === 'fcm'
          ? 'Cross-device push notifications enabled.'
          : 'Browser alerts enabled.'
      );
    } catch {
      onNotify('Could not enable notifications in this browser context.');
    }
  };

  const missions = useMemo(
    () => [
      {
        id: 'm_10_rounds',
        title: 'Warm-Up Spin Streak',
        detail: 'Play 10 rounds across any Rvision Casino game',
        progress: Math.min(10, profile.gamesPlayed),
        target: 10,
        reward: 500,
      },
      {
        id: 'm_big_win',
        title: 'Big Win Hunter',
        detail: 'Score a single payout of 500+ virtual chips',
        progress: Math.min(500, Math.floor(profile.biggestWin)),
        target: 500,
        reward: 750,
      },
      {
        id: 'm_5k_wagered',
        title: 'Salon High Roller',
        detail: 'Wager 5,000+ cumulative virtual chips',
        progress: Math.min(5000, Math.floor(profile.totalWagered)),
        target: 5000,
        reward: 1500,
      },
    ],
    [profile.gamesPlayed, profile.biggestWin, profile.totalWagered]
  );

  const handleClaimMission = async (id: string, title: string, reward: number) => {
    if (!selfCreditEnabled) return blockSelfCredit();
    if (claimedMissions.includes(id)) return;
    await onClaimStreakBonus(reward, `Mission reward: ${title}`);
    const next = markMissionClaimed(id);
    setLocalClaimedMissions(next);
    onUpdatePrefs(prefs, { claimedMissions: Array.from(new Set([...claimedMissions, id])) });
    trackEvent('mission_claimed', { mission_id: id, reward });
    onNotify(`Mission completed: +${formatChips(reward)} virtual chips!`);
  };

  const handleSendChat = async (textToSend?: string) => {
    const content = textToSend ?? chatDraft;
    try {
      const res = await postLoungeMessage(uid, profile.displayName, prefs.frameColor, content);
      if (!res.ok) {
        onNotify(res.error || 'Message empty or blocked by lounge chat safety filter.');
        return;
      }
      if (!uid) setChatMsgs(loadChatMessages());
      if (!textToSend) setChatDraft('');
      trackEvent('chat_message_sent');
    } catch {
      onNotify('Could not send message. Please sign in and try again.');
    }
  };

  const vipInfo = useMemo(() => {
    let idx = 0;
    for (let i = 0; i < VIP_TIERS.length; i++) {
      if (profile.totalWagered >= VIP_TIERS[i].minWagered) idx = i;
    }
    const current = VIP_TIERS[idx];
    const next = VIP_TIERS[idx + 1] ?? null;
    const progressPct = next
      ? Math.min(
          100,
          Math.round(
            ((profile.totalWagered - current.minWagered) /
              (next.minWagered - current.minWagered)) *
              100
          )
        )
      : 100;
    return { current, next, progressPct, tierIndex: idx };
  }, [profile.totalWagered]);

  const badges = useMemo(
    () => [
      { label: 'First Spin', detail: 'Play 1+ round', unlocked: profile.gamesPlayed >= 1, icon: Sparkles },
      { label: 'Regular', detail: 'Play 10+ rounds', unlocked: profile.gamesPlayed >= 10, icon: Flame },
      { label: 'Big Winner', detail: 'Payout ≥ 1,000', unlocked: profile.biggestWin >= 1000, icon: Trophy },
      { label: 'High Roller', detail: 'Wagered ≥ 10,000', unlocked: profile.totalWagered >= 10000, icon: Crown },
      { label: 'Verified', detail: 'Cloud account', unlocked: isCloudAccount, icon: ShieldCheck },
    ],
    [profile.gamesPlayed, profile.biggestWin, profile.totalWagered, isCloudAccount]
  );

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col gap-7">
      {/* Header */}
      <div className="border-b border-[#F4F1EA]/10 pb-5">
        <div className="inline-flex items-center gap-1.5 text-xs text-[#C9A25B] mb-1.5">
          <Award className="w-4 h-4" />
          Rvision Loyalty & Community Hub
        </div>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F4F1EA]">
          Rewards, Codes & Community
        </h1>
        <p className="text-sm text-[#9BA59E] mt-1">
          Daily streaks, VIP tiers, promo codes, referrals, weekly missions, profile customization, and lounge chat.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#131917] border border-[#F4F1EA]/10 w-fit">
        {(
          [
            { id: 'vip', label: 'Streak & VIP', icon: Crown },
            { id: 'codes', label: 'Promo Codes', icon: Tag },
            { id: 'missions', label: 'Missions & Tourney', icon: Trophy },
            { id: 'chat', label: 'Lounge Chat', icon: MessageSquare },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                active ? 'bg-[#C9A25B] text-[#0C100F]' : 'text-[#9BA59E] hover:text-[#F4F1EA]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'vip' && (
        <div className="flex flex-col gap-6">
          {/* VIP Card + Profile Customization */}
          <section className="rounded-2xl border border-[#C9A25B]/45 bg-gradient-to-br from-[#2B2012] via-[#131917] to-[#0E2B20] p-6 sm:p-8 flex flex-col gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div
                  className="w-14 h-14 rounded-2xl border-2 flex items-center justify-center shrink-0 bg-[#0C100F]"
                  style={{ borderColor: prefs.frameColor }}
                >
                  <Crown className="w-7 h-7" style={{ color: vipInfo.current.color }} />
                </div>
                <div>
                  <div className="text-xs text-[#9BA59E]">{profile.displayName} · Current VIP Tier</div>
                  <div
                    className="font-display text-4xl font-bold leading-tight"
                    style={{ color: vipInfo.current.color }}
                  >
                    {vipInfo.current.name}
                  </div>
                  <div className="text-xs text-[#E4DFD4]/75 mt-0.5">{vipInfo.current.perk}</div>
                </div>
              </div>
              <div className="text-left sm:text-right font-mono tabular-nums">
                <div className="text-xs text-[#9BA59E]">Lifetime Wagered</div>
                <div className="text-2xl font-semibold text-[#F4F1EA]">
                  {formatChips(profile.totalWagered)}
                </div>
                {vipInfo.next && (
                  <div className="text-[11px] text-[#C9A25B]">
                    {formatChips(vipInfo.next.minWagered - profile.totalWagered)} to {vipInfo.next.name}
                  </div>
                )}
              </div>
            </div>

            <div className="w-full h-2.5 rounded-full bg-[#0C100F] overflow-hidden border border-[#F4F1EA]/10">
              <div
                className="h-full transition-all duration-500"
                style={{ width: `${vipInfo.progressPct}%`, backgroundColor: vipInfo.current.color }}
              />
            </div>

            {/* Profile Frame, Turbo & Push Alerts */}
            <div className="border-t border-[#F4F1EA]/10 pt-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#9BA59E]">Avatar Frame:</span>
                {AVATAR_FRAMES.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ ...prefs, frameColor: f.color })}
                    className={`w-6 h-6 rounded-full border-2 transition-transform ${
                      prefs.frameColor === f.color ? 'scale-110 border-[#F4F1EA]' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: f.color }}
                    title={f.label}
                    aria-label={f.label}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onUpdatePrefs({ ...prefs, turboDefault: !prefs.turboDefault })}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 ${
                    prefs.turboDefault
                      ? 'bg-[#1D2723] border-[#C9A25B] text-[#F5DC8E]'
                      : 'bg-[#0C100F] border-[#F4F1EA]/12 text-[#9BA59E]'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  Turbo {prefs.turboDefault ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={handleEnableAlerts}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 ${
                    prefs.browserAlerts
                      ? 'bg-[#0E241C] border-[#6EE7B7]/50 text-[#6EE7B7]'
                      : 'bg-[#0C100F] border-[#F4F1EA]/12 text-[#9BA59E]'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  Alerts {prefs.browserAlerts ? 'On' : 'Off'}
                </button>
              </div>
            </div>
          </section>

          {!selfCreditEnabled && <SelfCreditNotice />}

          {/* 7-Day Login Streak */}
          <section className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 p-6 flex flex-col gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-3xl font-semibold text-[#F4F1EA] flex items-center gap-2">
                  <Gift className="w-5 h-5 text-[#C9A25B]" />
                  7-Day Login Streak
                </h2>
                <p className="text-xs text-[#9BA59E] mt-0.5">
                  Claim once daily up to the Day 7 reward of 5,000 virtual chips.
                </p>
              </div>
              <button
                onClick={handleClaimStreak}
                disabled={!selfCreditEnabled || claimedToday || busy}
                className="px-5 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                {!selfCreditEnabled
                  ? 'Admin credit only'
                  : claimedToday
                  ? 'Claimed Today'
                  : busy
                  ? 'Claiming…'
                  : `Claim +${formatChips(todayReward)} Chips`}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {STREAK_REWARDS.map((reward, idx) => {
                const isPast = claimedToday && streak.dayIndex === 0 ? true : idx < streak.dayIndex;
                const isCurrent = !claimedToday && idx === streak.dayIndex;
                return (
                  <div
                    key={idx}
                    className={`rounded-xl border p-3.5 flex flex-col items-center text-center gap-1.5 ${
                      isCurrent
                        ? 'bg-[#261E12] border-[#C9A25B] text-[#F4F1EA]'
                        : isPast
                        ? 'bg-[#0E241C] border-[#6EE7B7]/35 text-[#6EE7B7]'
                        : 'bg-[#0C100F] border-[#F4F1EA]/10 text-[#9BA59E]'
                    }`}
                  >
                    <span className="text-[11px] font-medium">Day {idx + 1}</span>
                    {isPast ? (
                      <CheckCircle2 className="w-5 h-5 text-[#6EE7B7]" />
                    ) : (
                      <Gift className={`w-5 h-5 ${isCurrent ? 'text-[#F5DC8E]' : 'text-[#9BA59E]/60'}`} />
                    )}
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#F4F1EA]">
                      +{formatChips(reward)}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Badges */}
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {badges.map((b) => {
              const Icon = b.icon;
              return (
                <div
                  key={b.label}
                  className={`rounded-xl border p-4 flex flex-col items-center text-center gap-1.5 ${
                    b.unlocked
                      ? 'bg-[#131917] border-[#C9A25B]/50 text-[#F4F1EA]'
                      : 'bg-[#0C100F]/60 border-[#F4F1EA]/8 text-[#9BA59E]/65'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${b.unlocked ? 'text-[#C9A25B]' : 'text-[#9BA59E]/40'}`} />
                  <div className="text-xs font-semibold">{b.label}</div>
                  <div className="text-[11px]">{b.detail}</div>
                </div>
              );
            })}
          </section>
        </div>
      )}

      {tab === 'codes' && (
        <div className="grid md:grid-cols-2 gap-6">
          <form
            onSubmit={handleRedeemCode}
            className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 p-6 flex flex-col gap-4"
          >
            <h2 className="font-display text-3xl font-semibold text-[#F4F1EA]">Redeem Promo Code</h2>
            <p className="text-xs text-[#9BA59E]">
              Enter a promotional bonus code (for example <span className="font-mono text-[#F5DC8E]">RVISION500</span> or official Rvision event codes) for instant virtual chips.
            </p>
            {!selfCreditEnabled ? (
              <SelfCreditNotice title="Promo codes are paused" />
            ) : (
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={24}
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                placeholder="ENTER CODE…"
                className="flex-1 rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 px-3.5 py-2.5 font-mono text-sm text-[#F4F1EA] uppercase focus:outline-none focus:border-[#C9A25B]"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370]"
              >
                Redeem
              </button>
            </div>
            )}
            <div className="flex flex-col gap-2 pt-2 border-t border-[#F4F1EA]/8">
              <div className="text-xs text-[#9BA59E]">Active Codes</div>
              {promoCodes.filter((c) => c.active).map((c) => {
                const used = redeemed.includes(c.code.toUpperCase());
                return (
                  <div
                    key={c.code}
                    className="flex items-center justify-between text-xs py-1.5 border-b border-[#F4F1EA]/6 last:border-b-0"
                  >
                    <div>
                      <span className="font-mono font-semibold text-[#F5DC8E]">{c.code}</span>
                      <span className="text-[#9BA59E] ml-2">{c.label}</span>
                    </div>
                    <span className={used ? 'text-[#6EE7B7]' : 'font-mono text-[#E4DFD4]'}>
                      {used ? 'Claimed' : `+${formatChips(c.amount)}`}
                    </span>
                  </div>
                );
              })}
            </div>
          </form>

          <div className="rounded-2xl bg-[#131917] border border-[#C9A25B]/35 p-6 flex flex-col gap-4">
            <h2 className="font-display text-3xl font-semibold text-[#F4F1EA]">Invite Friends</h2>
            <p className="text-xs text-[#9BA59E] leading-relaxed">
              Share your personal **Rvision Casino** invite link so friends can jump straight into 136 provably fair virtual games and claim starter bonuses.
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={referralUrl}
                className="flex-1 min-w-0 rounded-lg bg-[#0C100F] border border-[#F4F1EA]/12 px-3 py-2.5 font-mono text-xs text-[#E4DFD4] truncate"
              />
              <button
                type="button"
                onClick={handleCopyRef}
                className="px-4 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedRef ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'missions' && (
        <div className="flex flex-col gap-5">
          <div className="rounded-2xl border border-[#C9A25B]/45 bg-gradient-to-r from-[#2A1D12] to-[#0E2B20] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs text-[#F5DC8E] mb-1">Weekly Virtual Tournament</div>
              <h2 className="font-display text-3xl font-semibold text-[#F4F1EA]">
                Grand Salon Cup · 50,000 Pool
              </h2>
              <p className="text-xs text-[#E4DFD4]/80 mt-0.5">
                Ranked by biggest single virtual payout & total rounds played.
              </p>
            </div>
            <div className="text-left sm:text-right font-mono shrink-0">
              <div className="text-[11px] text-[#9BA59E]">Ends in</div>
              <div className="text-2xl font-bold text-[#F5DC8E]">{countdown}</div>
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            {missions.map((m) => {
              const done = m.progress >= m.target;
              const claimed = claimedMissions.includes(m.id);
              const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
              return (
                <div
                  key={m.id}
                  className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 p-5 flex flex-col gap-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#F4F1EA]">{m.title}</div>
                    <div className="text-xs text-[#9BA59E] mt-0.5">{m.detail}</div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#0C100F] overflow-hidden">
                    <div className="h-full bg-[#C9A25B]" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-[#9BA59E]">
                      {formatChips(m.progress)} / {formatChips(m.target)}
                    </span>
                    <span className="text-[#F5DC8E]">+{formatChips(m.reward)}</span>
                  </div>
                  <button
                    disabled={!selfCreditEnabled || !done || claimed}
                    onClick={() => handleClaimMission(m.id, m.title, m.reward)}
                    className="w-full py-2 rounded-lg bg-[#C9A25B] text-[#0C100F] text-xs font-semibold disabled:opacity-45"
                  >
                    {claimed ? 'Claimed' : done ? 'Claim Reward' : 'In Progress'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'chat' && (
        <div className="grid lg:grid-cols-[1.4fr_1fr] gap-5">
          {/* Lounge Chat */}
          <div className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#F4F1EA]/10 text-sm font-semibold text-[#F4F1EA]">
              Moderated Lounge Chat
            </div>
            <div className="p-4 flex flex-col gap-2.5 h-72 overflow-y-auto">
              {chatMsgs.map((m) => (
                <div key={m.id} className="text-xs flex flex-col gap-0.5 group">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold" style={{ color: m.frameColor }}>
                      {m.author}
                    </span>
                    {isAdmin && uid && (
                      <button
                        type="button"
                        onClick={() => {
                          deleteLoungeMessage(m.id, isAdmin)
                            .then(() => onNotify('Chat message removed.'))
                            .catch(() => onNotify('Could not remove message.'));
                        }}
                        aria-label="Remove message"
                        className="opacity-60 hover:opacity-100 text-[#FCA5A5]"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <span className="text-[#E4DFD4]/90 bg-[#0C100F] rounded-lg px-3 py-2 w-fit max-w-full">
                    {m.text}
                  </span>
                </div>
              ))}
            </div>
            <div className="p-3 border-t border-[#F4F1EA]/10 flex flex-col gap-2">
              <div className="flex gap-1.5">
                {['🔥 Big win!', '🎉 Nice hit!', '🍀 Good luck!', '👑 GG'].map((quick) => (
                  <button
                    key={quick}
                    type="button"
                    onClick={() => handleSendChat(quick)}
                    className="px-2.5 py-1 rounded bg-[#1A221F] border border-[#F4F1EA]/10 text-[11px] text-[#E4DFD4] hover:border-[#C9A25B]/50"
                  >
                    {quick}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendChat();
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  maxLength={180}
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder="Say hello in the lounge…"
                  className="flex-1 rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 px-3 py-2 text-xs text-[#F4F1EA] focus:outline-none focus:border-[#C9A25B]"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg bg-[#C9A25B] text-[#0C100F]"
                  aria-label="Send message"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>

          {/* Big Wins Ticker */}
          <div className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#F4F1EA]/10 text-sm font-semibold text-[#F4F1EA]">
              Top Virtual Wins Ticker
            </div>
            <div className="divide-y divide-[#F4F1EA]/6">
              {(leaderboard.length > 0
                ? leaderboard.slice(0, 6)
                : [
                    {
                      userId: 'local',
                      displayName: profile.displayName,
                      balance: profile.balance,
                      biggestWin: profile.biggestWin,
                      gamesPlayed: profile.gamesPlayed,
                      isPublic: true,
                    },
                  ]
              ).map((entry, idx) => (
                <div
                  key={entry.userId}
                  className="px-5 py-3 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-[#C9A25B]">#{idx + 1}</span>
                    <span className="text-[#F4F1EA] truncate font-medium">{entry.displayName}</span>
                  </div>
                  <span className="font-mono text-[#6EE7B7] shrink-0">
                    {formatChips(entry.biggestWin)} best
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
