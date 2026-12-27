import React, { useEffect, useState } from 'react';
import {
  Activity,
  Ban,
  Bell,
  Radio,
  UserCheck,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  History,
  LayoutDashboard,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Tag,
  Trash2,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  PromoCodeDef,
  SupportTicket,
  loadPromoCodes,
  loadTickets,
} from '../lib/community';
import {
  ClientErrorLogItem,
  deleteCloudPromoCode,
  deleteErrorLog,
  fetchErrorLogs,
  fetchPromoCodes,
  fetchSupportTickets,
  resolveCloudTicket,
  seedDefaultPromoCodesCloud,
  toggleCloudPromoCode,
  upsertPromoCode,
} from '../lib/communityCloud';
import { getTelemetryStatus } from '../lib/telemetry';
import {
  ALL_GAME_IDS,
  EngineDiagnosticResult,
  GAME_ENGINE_REGISTRY,
  runFairRngDiagnostics,
} from '../lib/gameEngine';
import { TOTAL_CATALOG_COUNT } from '../lib/extendedCatalog';
import { DepositCountdown } from './DepositCountdown';
import {
  AdminEvent,
  AdminOverview,
  AuditLog,
  CashierRequest,
  CheatFlag,
  GameEngineConfig,
  GameId,
  GAME_CATEGORIES,
  GAME_LABELS,
  PlatformSettings,
  UserProfile,
  formatChips,
} from '../types/casino';

interface Props {
  isAdmin: boolean;
  isCloudAccount: boolean;
  currentProfile: UserProfile;
  allUsers: UserProfile[];
  allRequests: CashierRequest[];
  localRequests: CashierRequest[];
  gameConfigs: Record<GameId, GameEngineConfig>;
  platformSettings: PlatformSettings;
  auditLogs: AuditLog[];
  overview?: AdminOverview | null;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onReviewRequest: (
    req: CashierRequest,
    decision: 'approved' | 'rejected',
    note: string,
    credit?: { creditAmount?: number; bonusAmount?: number }
  ) => Promise<boolean>;
  onAdjustBalance: (uid: string, delta: number, reason: string) => Promise<boolean>;
  onUpdateGameConfig: (gameId: GameId, patch: Partial<GameEngineConfig>) => Promise<boolean>;
  onUpdateSettings: (patch: Partial<PlatformSettings>) => Promise<boolean>;
  onSetPlayerStatus?: (uid: string, status: 'active' | 'banned', reason?: string) => Promise<boolean>;
  onRefreshOverview?: () => Promise<void>;
  onOpenAuth: () => void;
  onNotify: (msg: string) => void;
  adminEvents?: AdminEvent[];
  notifyEnabled?: boolean;
  onSetNotifications?: (on: boolean) => void;
}

type AdminTab =
  | 'overview'
  | 'monitor'
  | 'notifications'
  | 'cashier'
  | 'players'
  | 'engine'
  | 'settings'
  | 'audit';

function relTime(ms: number): string {
  if (!ms) return 'never';
  const diff = Date.now() - ms;
  if (diff < 60_000) return 'just now';
  const m = Math.floor(diff / 60_000);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export const AdminDashboardView: React.FC<Props> = ({
  isAdmin,
  isCloudAccount,
  currentProfile,
  allUsers,
  allRequests,
  localRequests,
  gameConfigs,
  platformSettings,
  auditLogs,
  overview,
  loading,
  onRefresh,
  onReviewRequest,
  onAdjustBalance,
  onUpdateGameConfig,
  onUpdateSettings,
  onSetPlayerStatus,
  onRefreshOverview,
  onOpenAuth,
  onNotify,
  adminEvents = [],
  notifyEnabled = false,
  onSetNotifications,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [reqFilter, setReqFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reviewCredit, setReviewCredit] = useState<Record<string, string>>({});
  const [reviewBonus, setReviewBonus] = useState<Record<string, string>>({});
  const [cheatFlags, setCheatFlags] = useState<CheatFlag[]>([]);
  const [depBonusOn, setDepBonusOn] = useState(platformSettings.depositBonusEnabled);
  const [depBonusThreshold, setDepBonusThreshold] = useState(platformSettings.depositBonusThreshold);
  const [depBonusChips, setDepBonusChips] = useState(platformSettings.depositBonusChips);
  const [depBonusX, setDepBonusX] = useState(platformSettings.depositBonusTurnoverX);
  const [refOn, setRefOn] = useState(platformSettings.referralEnabled);
  const [refReward, setRefReward] = useState(platformSettings.referralRewardChips);
  const [missionOn, setMissionOn] = useState(platformSettings.missionEnabled);
  const [missionReward, setMissionReward] = useState(platformSettings.missionRewardChips);
  const [checkinReward, setCheckinReward] = useState(platformSettings.checkinRewardChips);
  const [playerQuery, setPlayerQuery] = useState('');
  const [adjustTarget, setAdjustTarget] = useState<UserProfile | null>(null);
  const [adjustDelta, setAdjustDelta] = useState(500);
  const [adjustReason, setAdjustReason] = useState('');

  const [promoEnabled, setPromoEnabled] = useState(platformSettings.promo500Enabled);
  const [faucetAmount, setFaucetAmount] = useState(platformSettings.hourlyFaucetChips);
  const [targetRtp, setTargetRtp] = useState(platformSettings.targetRtp ?? 96.5);
  const [bannerText, setBannerText] = useState(platformSettings.maintenanceBanner);
  const [selfCreditOn, setSelfCreditOn] = useState(platformSettings.selfCreditEnabled);
  const [signupsOn, setSignupsOn] = useState(platformSettings.signupsOpen);
  const [welcomeChips, setWelcomeChips] = useState(platformSettings.welcomeChips);
  const [bonusOn, setBonusOn] = useState(platformSettings.signupBonusEnabled);
  const [bonusChips, setBonusChips] = useState(platformSettings.signupBonusChips);
  const [turnoverX, setTurnoverX] = useState(platformSettings.signupTurnoverX);
  const [creditQuick, setCreditQuick] = useState<AdminOverview['recentSignups'][number] | null>(null);
  const [quickAmount, setQuickAmount] = useState(1000);
  const [quickReason, setQuickReason] = useState('');

  useEffect(() => {
    setSelfCreditOn(platformSettings.selfCreditEnabled);
    setSignupsOn(platformSettings.signupsOpen);
    setWelcomeChips(platformSettings.welcomeChips);
    setBonusOn(platformSettings.signupBonusEnabled);
    setBonusChips(platformSettings.signupBonusChips);
    setTurnoverX(platformSettings.signupTurnoverX);
    setDepBonusOn(platformSettings.depositBonusEnabled);
    setDepBonusThreshold(platformSettings.depositBonusThreshold);
    setDepBonusChips(platformSettings.depositBonusChips);
    setDepBonusX(platformSettings.depositBonusTurnoverX);
    setRefOn(platformSettings.referralEnabled);
    setRefReward(platformSettings.referralRewardChips);
    setMissionOn(platformSettings.missionEnabled);
    setMissionReward(platformSettings.missionRewardChips);
    setCheckinReward(platformSettings.checkinRewardChips);
  }, [
    platformSettings.selfCreditEnabled,
    platformSettings.signupsOpen,
    platformSettings.welcomeChips,
    platformSettings.signupBonusEnabled,
    platformSettings.signupBonusChips,
    platformSettings.signupTurnoverX,
    platformSettings.depositBonusEnabled,
    platformSettings.depositBonusThreshold,
    platformSettings.depositBonusChips,
    platformSettings.depositBonusTurnoverX,
    platformSettings.referralEnabled,
    platformSettings.referralRewardChips,
    platformSettings.missionEnabled,
    platformSettings.missionRewardChips,
    platformSettings.checkinRewardChips,
  ]);

  // Anti-cheat signals for the Monitor tab
  useEffect(() => {
    if (!isAdmin || tab !== 'monitor') return;
    let active = true;
    const load = () => api.get<CheatFlag[]>('/api/admin/cheat-flags').then((f) => { if (active) setCheatFlags(f); }).catch(() => undefined);
    load();
    const id = window.setInterval(load, 30000);
    return () => { active = false; window.clearInterval(id); };
  }, [isAdmin, tab]);

  // Live monitoring refresh while the Monitor tab is open
  useEffect(() => {
    if (!isAdmin || tab !== 'monitor' || !onRefreshOverview) return;
    const id = window.setInterval(() => void onRefreshOverview(), 15000);
    return () => window.clearInterval(id);
  }, [isAdmin, tab, onRefreshOverview]);

  const [diagRunning, setDiagRunning] = useState(false);
  const [diagResult, setDiagResult] = useState<EngineDiagnosticResult | null>(null);
  const [tickets, setTickets] = useState<SupportTicket[]>(() => loadTickets());
  const [promoCodes, setPromoCodes] = useState<PromoCodeDef[]>(() => loadPromoCodes());
  const [errorLogs, setErrorLogs] = useState<ClientErrorLogItem[]>([]);
  const [newCode, setNewCode] = useState('');
  const [newCodeAmount, setNewCodeAmount] = useState(500);
  const [newCodeLabel, setNewCodeLabel] = useState('');
  const telemetryStatus = getTelemetryStatus();

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    Promise.all([
      fetchSupportTickets(currentProfile.uid, true),
      fetchPromoCodes(),
      fetchErrorLogs(true),
    ]).then(([tList, pList, eList]) => {
      if (!active) return;
      setTickets(tList);
      setPromoCodes(pList);
      setErrorLogs(eList);
    });
    return () => {
      active = false;
    };
  }, [isAdmin, currentProfile.uid]);
  const [seenUserCount, setSeenUserCount] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('casino_etoile_admin_seen_users') || 0);
    } catch {
      return 0;
    }
  });

  const visibleRequests = isAdmin ? allRequests : localRequests;
  const filteredRequests =
    reqFilter === 'all'
      ? visibleRequests
      : visibleRequests.filter((r) => r.status === reqFilter);

  const visibleUsers = isAdmin ? allUsers : [currentProfile];
  const filteredUsers = visibleUsers.filter((u) => {
    const q = playerQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.uid.toLowerCase().includes(q)
    );
  });

  const activeGamesCount = ALL_GAME_IDS.filter((gid) => gameConfigs[gid]?.enabled !== false).length;
  const pendingCount = visibleRequests.filter((r) => r.status === 'pending').length;
  const totalVolume = visibleUsers.reduce((acc, u) => acc + u.totalWagered, 0);

  const categoryCounts = {
    Slots: ALL_GAME_IDS.filter((g) => GAME_CATEGORIES[g] === 'slots').length,
    Tables: ALL_GAME_IDS.filter((g) => GAME_CATEGORIES[g] === 'tables').length,
    Arcade: ALL_GAME_IDS.filter((g) => GAME_CATEGORIES[g] === 'arcade').length,
    Fishing: ALL_GAME_IDS.filter((g) => GAME_CATEGORIES[g] === 'fishing').length,
  };

  const handleRunDiagnostics = async () => {
    setDiagRunning(true);
    const res = await runFairRngDiagnostics(400);
    setDiagResult(res);
    setDiagRunning(false);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onUpdateSettings({
      promo500Enabled: promoEnabled,
      hourlyFaucetChips: faucetAmount,
      targetRtp,
      maintenanceBanner: bannerText,
      selfCreditEnabled: selfCreditOn,
      signupsOpen: signupsOn,
      welcomeChips,
      signupBonusEnabled: bonusOn,
      signupBonusChips: bonusChips,
      signupTurnoverX: turnoverX,
      depositBonusEnabled: depBonusOn,
      depositBonusThreshold: depBonusThreshold,
      depositBonusChips: depBonusChips,
      depositBonusTurnoverX: depBonusX,
      referralEnabled: refOn,
      referralRewardChips: refReward,
      missionEnabled: missionOn,
      missionRewardChips: missionReward,
      checkinRewardChips: checkinReward,
    });
    if (ok) onNotify(`Platform settings saved (Target RTP ${targetRtp.toFixed(1)}%).`);
  };

  const handleSubmitAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget || adjustDelta === 0) return;
    const ok = await onAdjustBalance(adjustTarget.uid, adjustDelta, adjustReason);
    if (ok) {
      onNotify(`Adjusted ${adjustTarget.displayName} by ${adjustDelta >= 0 ? '+' : ''}${adjustDelta}.`);
      setAdjustTarget(null);
      setAdjustReason('');
    }
  };

  const saveControl = async (patch: Partial<PlatformSettings>, label: string) => {
    const ok = await onUpdateSettings(patch);
    onNotify(ok ? `${label} saved.` : 'Could not save control.');
    return ok;
  };

  const handleToggleSelfCredit = async (next: boolean) => {
    setSelfCreditOn(next);
    if (!(await saveControl({ selfCreditEnabled: next }, 'Self-credit mode'))) setSelfCreditOn(!next);
  };

  const handleToggleSignups = async (next: boolean) => {
    setSignupsOn(next);
    if (!(await saveControl({ signupsOpen: next }, 'New sign-ups'))) setSignupsOn(!next);
  };

  const handleSaveWelcome = async () => {
    await saveControl({ welcomeChips }, 'Starting chips for new accounts');
  };

  const handleToggleBan = async (uid: string, status: 'active' | 'banned') => {
    if (!onSetPlayerStatus) return;
    const ok = await onSetPlayerStatus(uid, status);
    onNotify(ok ? (status === 'banned' ? 'Account suspended.' : 'Account reinstated.') : 'Could not update account.');
  };

  const handleQuickCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creditQuick || !quickAmount) return;
    const ok = await onAdjustBalance(creditQuick.uid, Math.abs(quickAmount), quickReason || 'Admin chip credit');
    if (ok) {
      onNotify(`${formatChips(Math.abs(quickAmount))} chips credited to ${creditQuick.displayName}.`);
      setCreditQuick(null);
      setQuickReason('');
      if (onRefreshOverview) await onRefreshOverview();
    }
  };

  const openTicketsCount = tickets.filter((t) => t.status === 'open').length;
  const newUsersCount = Math.max(0, visibleUsers.length - seenUserCount);
  const totalAlerts = newUsersCount + pendingCount + openTicketsCount;

  const handleRefreshCloudOps = async () => {
    const [tList, pList, eList] = await Promise.all([
      fetchSupportTickets(currentProfile.uid, isAdmin),
      fetchPromoCodes(),
      fetchErrorLogs(isAdmin),
    ]);
    setTickets(tList);
    setPromoCodes(pList);
    setErrorLogs(eList);
  };

  const handleResolveTicket = async (id: string) => {
    try {
      await resolveCloudTicket(id, isAdmin);
      setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'resolved' } : t)));
      onNotify('Support ticket marked as resolved.');
    } catch {
      onNotify('Could not update ticket status.');
    }
  };

  const handleAddPromoCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const norm = newCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (norm.length < 3) {
      onNotify('Enter a promo code with at least 3 letters/numbers.');
      return;
    }
    const amt = Math.min(10000, Math.max(1, Math.round(Number(newCodeAmount) || 0)));
    if (promoCodes.some((c) => c.code === norm)) {
      onNotify(`Promo code ${norm} already exists.`);
      return;
    }
    try {
      const saved = await upsertPromoCode(
        { code: norm, amount: amt, label: newCodeLabel.trim() || 'Custom Bonus Code', active: true },
        isAdmin
      );
      setPromoCodes((prev) => [saved, ...prev.filter((c) => c.code !== saved.code)]);
      setNewCode('');
      setNewCodeAmount(500);
      setNewCodeLabel('');
      onNotify(`Published promo code ${saved.code} (+${formatChips(saved.amount)} virtual chips).`);
    } catch {
      onNotify('Failed to publish promo code to Firestore.');
    }
  };

  const handleTogglePromoCode = async (code: string) => {
    const target = promoCodes.find((c) => c.code === code);
    if (!target) return;
    const nextActive = !target.active;
    try {
      await toggleCloudPromoCode(code, nextActive, isAdmin);
      setPromoCodes((prev) => prev.map((c) => (c.code === code ? { ...c, active: nextActive } : c)));
      onNotify(`Updated promo code ${code}.`);
    } catch {
      onNotify('Failed to update promo code.');
    }
  };

  const handleDeletePromoCode = async (code: string) => {
    try {
      await deleteCloudPromoCode(code, isAdmin);
      setPromoCodes((prev) => prev.filter((c) => c.code !== code));
      onNotify(`Removed promo code ${code}.`);
    } catch {
      onNotify('Failed to remove promo code.');
    }
  };

  const handleSeedDefaultCodes = async () => {
    try {
      const seeded = await seedDefaultPromoCodesCloud(isAdmin);
      setPromoCodes(seeded);
      onNotify('Starter promo codes published to Firestore.');
    } catch {
      onNotify('Could not publish starter promo codes.');
    }
  };

  const markUsersSeen = () => {
    setSeenUserCount(visibleUsers.length);
    try {
      localStorage.setItem('casino_etoile_admin_seen_users', String(visibleUsers.length));
    } catch {
      // ignore
    }
    onNotify('All admin notifications marked as read.');
  };

  const NAV: Array<{ id: AdminTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'monitor', label: 'Monitor & Control', icon: Activity },
    { id: 'notifications', label: `Alerts (${totalAlerts})`, icon: Bell },
    { id: 'cashier', label: `Payments (${pendingCount})`, icon: Wallet },
    { id: 'players', label: 'Players', icon: Users },
    { id: 'engine', label: 'Gaming Engine', icon: Cpu },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'audit', label: 'Audit Log', icon: History },
  ];

  if (!isAdmin) return null;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#F4F1EA]/10 pb-5">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F4F1EA]">
            Admin Console
          </h1>
          <p className="text-sm text-[#9BA59E] mt-1">
            Operations, virtual payment queue, player wallets, gaming engine limits, and audit history.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={onRefresh}
            disabled={!isAdmin || loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1A221F] border border-[#F4F1EA]/15 text-xs font-medium text-[#F4F1EA] hover:border-[#C9A25B] disabled:opacity-45"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {!isCloudAccount && (
            <button
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-lg bg-[#C9A25B] text-[#0C100F] text-xs font-semibold hover:bg-[#D6B370]"
            >
              Admin Sign In
            </button>
          )}
        </div>
      </div>

      {/* Mode Notice */}
      {!isAdmin && (
        <div className="rounded-xl border border-[#C9A25B]/35 bg-[#1B1813] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#F5DC8E]">
            <Shield className="w-4 h-4 shrink-0" />
            <span>
              <strong>Local Sandbox Mode</strong> — changes apply in this browser only. Sign in with the verified Admin account to manage cloud players and global engine settings.
            </span>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-[#131917] border border-[#F4F1EA]/10 overflow-x-auto">
        {NAV.map((n) => {
          const Icon = n.icon;
          return (
            <button
              key={n.id}
              onClick={() => setTab(n.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                tab === n.id
                  ? 'bg-[#C9A25B] text-[#0C100F]'
                  : 'text-[#9BA59E] hover:text-[#F4F1EA]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {n.label}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-b border-[#F4F1EA]/10 pb-6">
            <div>
              <div className="text-xs text-[#9BA59E] mb-1">Players</div>
              <div className="font-mono tabular-nums text-3xl font-semibold text-[#F4F1EA]">
                {visibleUsers.length}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#9BA59E] mb-1">Active Games</div>
              <div className="font-mono tabular-nums text-3xl font-semibold text-[#6EE7B7]">
                {activeGamesCount} / {ALL_GAME_IDS.length}
              </div>
              <div className="text-[11px] text-[#9BA59E] mt-0.5">
                {TOTAL_CATALOG_COUNT} total catalog titles
              </div>
            </div>
            <div>
              <div className="text-xs text-[#9BA59E] mb-1">Pending Requests</div>
              <div className="font-mono tabular-nums text-3xl font-semibold text-[#F5DC8E]">
                {pendingCount}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#9BA59E] mb-1">Virtual Volume</div>
              <div className="font-mono tabular-nums text-3xl font-semibold text-[#C9A25B]">
                {formatChips(totalVolume)}
              </div>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 p-5 flex flex-col gap-4">
              <h2 className="text-sm font-semibold text-[#F4F1EA]">Catalog by Category</h2>
              <div className="flex flex-col gap-3">
                {Object.entries(categoryCounts).map(([label, count]) => (
                  <div key={label} className="flex flex-col gap-1">
                    <div className="flex justify-between text-xs font-mono tabular-nums">
                      <span className="text-[#E4DFD4] font-sans">{label}</span>
                      <span className="text-[#9BA59E]">{count} games</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#0C100F] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#C9A25B]"
                        style={{ width: `${(count / ALL_GAME_IDS.length) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-[#F4F1EA]">Recent Admin Activity</h2>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-[#9BA59E]">
                  No admin actions recorded yet. Approve a cashier request or toggle a game to populate the audit trail.
                </p>
              ) : (
                <div className="divide-y divide-[#F4F1EA]/6">
                  {auditLogs.slice(0, 5).map((log) => (
                    <div key={log.id} className="py-2.5 flex justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="text-[#F4F1EA] font-medium truncate">
                          {log.action} · {log.target}
                        </div>
                        <div className="text-[#9BA59E] truncate">{log.detail}</div>
                      </div>
                      <span className="font-mono tabular-nums text-[#9BA59E] shrink-0">
                        {new Date(log.createdAtMs).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Integrations & Runtime Monitoring */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-[#F4F1EA]">Cloud & Integration Status</h2>
              <div className="divide-y divide-[#F4F1EA]/6 text-xs">
                {[
                  { label: 'Firestore Sync (Codes, Tickets, Chat)', active: true, note: 'Live' },
                  {
                    label: 'First-party telemetry',
                    active: telemetryStatus.analyticsConfigured,
                    note: telemetryStatus.analyticsConfigured ? 'Active' : 'Signed-in only',
                  },
                  {
                    label: 'Sentry Error Tracking',
                    active: telemetryStatus.sentryConfigured,
                    note: telemetryStatus.sentryConfigured ? 'Active' : 'Set VITE_SENTRY_DSN',
                  },
                  {
                    label: 'Web Push Notifications',
                    active: telemetryStatus.pushConfigured,
                    note: telemetryStatus.pushConfigured ? 'Active' : 'Browser notifications',
                  },
                  { label: 'Vercel Config (vercel.json)', active: true, note: 'Ready' },
                ].map((row) => (
                  <div key={row.label} className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[#E4DFD4]">{row.label}</span>
                    <span className={`font-mono ${row.active ? 'text-[#6EE7B7]' : 'text-[#F5DC8E]'}`}>
                      {row.note}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#F4F1EA] flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-[#F5DC8E]" />
                  Recent Client Error Reports ({errorLogs.length})
                </h2>
                <button
                  type="button"
                  onClick={handleRefreshCloudOps}
                  className="text-[11px] text-[#9BA59E] hover:text-[#F4F1EA]"
                >
                  Refresh
                </button>
              </div>
              {errorLogs.length === 0 ? (
                <p className="text-xs text-[#9BA59E]">
                  No runtime error reports logged. Crashes captured by the ErrorBoundary or window handlers appear here.
                </p>
              ) : (
                <div className="divide-y divide-[#F4F1EA]/6 max-h-56 overflow-y-auto">
                  {errorLogs.map((item) => (
                    <div key={item.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="text-[#FCA5A5] font-medium truncate">
                          {item.source} · {item.path}
                        </div>
                        <div className="text-[#E4DFD4]/80 break-words">{item.message}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          deleteErrorLog(item.id, isAdmin)
                            .then(() => setErrorLogs((prev) => prev.filter((x) => x.id !== item.id)))
                            .catch(() => onNotify('Could not delete error log.'));
                        }}
                        aria-label="Dismiss error"
                        className="text-[#9BA59E] hover:text-[#FCA5A5] shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* NOTIFICATIONS */}
      {/* MONITOR & CONTROL */}
      {tab === 'monitor' && (
        <div className="flex flex-col gap-6">
          <div className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 overflow-hidden">
            <div className="px-4 py-3 border-b border-[#F4F1EA]/10 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F4F1EA] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-[#F5DC8E]" />
                Anti-fraud flags ({cheatFlags.length})
              </span>
              <span className="text-[11px] text-[#9BA59E]">Shared e-wallets · bet bursts · new-account withdrawals</span>
            </div>
            {cheatFlags.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-[#9BA59E]">No suspicious activity detected.</div>
            ) : (
              <div className="divide-y divide-[#F4F1EA]/6 max-h-64 overflow-y-auto">
                {cheatFlags.map((f, i) => (
                  <div key={`${f.type}-${i}`} className="px-4 py-2.5 flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className={`font-medium ${f.severity === 'high' ? 'text-[#FCA5A5]' : 'text-[#F5DC8E]'}`}>{f.title}</div>
                      <div className="text-[#9BA59E] truncate">{f.detail}</div>
                    </div>
                    {f.uids[0] && (
                      <button
                        onClick={() => {
                          const u = visibleUsers.find((x) => x.uid === f.uids[0]);
                          if (u) {
                            setPlayerQuery(u.displayName);
                            setTab('players');
                          }
                        }}
                        className="shrink-0 px-2 py-1 rounded bg-[#1A221F] border border-[#F4F1EA]/15 text-[11px] text-[#F4F1EA] hover:border-[#C9A25B]"
                      >
                        Review
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-[#9BA59E] flex items-center gap-2">
              <Radio className="w-3.5 h-3.5 text-[#6EE7B7]" />
              Live view · auto-refreshes every 15s
              {overview ? <span className="text-[#9BA59E]/70">· updated {relTime(overview.generatedAtMs)}</span> : null}
            </p>
            <button
              onClick={() => onRefreshOverview && void onRefreshOverview()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A221F] border border-[#F4F1EA]/15 text-xs text-[#F4F1EA] hover:border-[#C9A25B]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>

          {!overview ? (
            <div className="rounded-xl border border-[#F4F1EA]/10 bg-[#131917] p-6 text-xs text-[#9BA59E]">
              Loading monitoring data…
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: 'Online now (5 min)', value: String(overview.players.online), tone: 'text-[#6EE7B7]' },
                  { label: 'New sign-ups (24h)', value: String(overview.players.signups24h), tone: 'text-[#F4F1EA]' },
                  { label: 'Total players', value: `${overview.players.total}${overview.players.banned ? ` · ${overview.players.banned} suspended` : ''}`, tone: 'text-[#F4F1EA]' },
                  { label: 'Chips in wallets', value: formatChips(overview.players.chipsOutstanding), tone: 'text-[#C9A25B]' },
                  { label: 'Bets (24h)', value: String(overview.bets24h.count), tone: 'text-[#F4F1EA]' },
                  { label: 'Wagered (24h)', value: formatChips(overview.bets24h.wagered), tone: 'text-[#F4F1EA]' },
                  { label: 'Paid out (24h)', value: formatChips(overview.bets24h.paidOut), tone: 'text-[#F4F1EA]' },
                  { label: 'House margin (24h)', value: formatChips(overview.bets24h.houseMargin), tone: 'text-[#6EE7B7]' },
                  { label: 'Pending deposits', value: `${overview.cashier.pendingDeposits} · ${formatChips(overview.cashier.pendingDepositsChips)}`, tone: 'text-[#F5DC8E]' },
                  { label: 'Pending cash-outs', value: `${overview.cashier.pendingWithdrawals} · ${formatChips(overview.cashier.pendingWithdrawalsChips)}`, tone: 'text-[#F5DC8E]' },
                  { label: 'Open tickets', value: String(overview.community.openTickets), tone: 'text-[#F4F1EA]' },
                  { label: 'Errors (24h)', value: `${overview.community.errors24h} · chat ${overview.community.chat24h}`, tone: overview.community.errors24h > 0 ? 'text-[#FCA5A5]' : 'text-[#F4F1EA]' },
                ].map((s) => (
                  <div key={s.label} className="rounded-xl border border-[#F4F1EA]/10 bg-[#131917] p-4">
                    <div className="text-[11px] text-[#9BA59E]">{s.label}</div>
                    <div className={`font-mono tabular-nums text-xl font-semibold mt-1 ${s.tone}`}>{s.value}</div>
                  </div>
                ))}
              </div>

              <section className="rounded-2xl border border-[#F4F1EA]/10 bg-[#131917] p-5 flex flex-col gap-4">
                <h3 className="text-sm font-semibold text-[#F4F1EA] flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#C9A25B]" />
                  Platform controls
                </h3>
                <label className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm text-[#F4F1EA]">Self-credit for players</div>
                    <div className="text-xs text-[#9BA59E]">
                      Off = hourly refills, reloads, streaks, missions and promo codes are disabled. Admin credit always works.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={selfCreditOn}
                    onChange={(e) => void handleToggleSelfCredit(e.target.checked)}
                    className="w-5 h-5 accent-[#C9A25B]"
                  />
                </label>
                <label className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm text-[#F4F1EA]">Accept new sign-ups</div>
                    <div className="text-xs text-[#9BA59E]">Off = first-time Manus sign-ins are rejected; existing players are unaffected.</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={signupsOn}
                    onChange={(e) => void handleToggleSignups(e.target.checked)}
                    className="w-5 h-5 accent-[#C9A25B]"
                  />
                </label>
                <div className="rounded-xl border border-[#F4F1EA]/10 bg-[#0C100F] p-4 flex flex-col gap-3">
                  <label className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm text-[#F4F1EA]">Register & get bonus promo</div>
                      <div className="text-xs text-[#9BA59E]">
                        New accounts receive the bonus on first sign-in. It must be wagered N times (turnover) before withdrawals unlock. Expected house margin ≈ turnover × house edge.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={bonusOn}
                      onChange={(e) => setBonusOn(e.target.checked)}
                      className="w-5 h-5 accent-[#C9A25B]"
                    />
                  </label>
                  <div className="flex flex-wrap items-end gap-3">
                    <div>
                      <div className="text-[11px] text-[#9BA59E] mb-1">Bonus chips</div>
                      <input
                        type="number"
                        min={0}
                        max={100000}
                        value={bonusChips}
                        onChange={(e) => setBonusChips(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                        className="w-28 rounded bg-[#131917] border border-[#F4F1EA]/15 px-3 py-2 font-mono text-sm text-[#F4F1EA]"
                      />
                    </div>
                    <div>
                      <div className="text-[11px] text-[#9BA59E] mb-1">Turnover (×)</div>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={turnoverX}
                        onChange={(e) => setTurnoverX(Math.max(1, Math.round(Number(e.target.value) || 1)))}
                        className="w-28 rounded bg-[#131917] border border-[#F4F1EA]/15 px-3 py-2 font-mono text-sm text-[#F4F1EA]"
                      />
                    </div>
                    <div className="text-[11px] text-[#9BA59E] pb-2 font-mono">
                      = {formatChips(bonusChips * turnoverX)} wagered before withdrawal
                    </div>
                    <button
                      onClick={async () => {
                        const ok = await onUpdateSettings({
                          signupBonusEnabled: bonusOn,
                          signupBonusChips: bonusChips,
                          signupTurnoverX: turnoverX,
                        });
                        onNotify(ok ? 'Signup promo saved.' : 'Could not save signup promo.');
                      }}
                      className="px-4 py-2 rounded bg-[#C9A25B] text-[#0C100F] text-xs font-semibold"
                    >
                      Save
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <div className="text-sm text-[#F4F1EA]">Starting chips for new accounts</div>
                    <div className="text-xs text-[#9BA59E]">0 = every new player starts at zero (recommended).</div>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    value={welcomeChips}
                    onChange={(e) => setWelcomeChips(Math.max(0, Number(e.target.value) || 0))}
                    className="w-32 rounded bg-[#0C100F] border border-[#F4F1EA]/15 px-3 py-2 font-mono text-sm text-[#F4F1EA]"
                  />
                  <button
                    onClick={() => void handleSaveWelcome()}
                    className="px-4 py-2 rounded bg-[#C9A25B] text-[#0C100F] text-xs font-semibold"
                  >
                    Save
                  </button>
                </div>
              </section>

              <section className="rounded-2xl border border-[#F4F1EA]/10 bg-[#131917] p-5 flex flex-col gap-3">
                <h3 className="text-sm font-semibold text-[#F4F1EA] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#C9A25B]" />
                  Recent accounts
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#F4F1EA]/10 text-[#9BA59E]">
                        <th className="py-2 pr-4 font-medium">Player</th>
                        <th className="py-2 pr-4 font-medium text-right">Balance</th>
                        <th className="py-2 pr-4 font-medium">Joined</th>
                        <th className="py-2 pr-4 font-medium">Last seen</th>
                        <th className="py-2 pr-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F4F1EA]/6">
                      {overview.recentSignups.map((u) => (
                        <tr key={u.uid}>
                          <td className="py-2.5 pr-4">
                            <div className="font-medium text-[#F4F1EA]">
                              {u.displayName}
                              {u.status === 'banned' && (
                                <span className="ml-2 px-1.5 py-0.5 rounded bg-[#B92B27]/25 text-[#FCA5A5] text-[10px]">Suspended</span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#9BA59E]">{u.email || '—'}</div>
                          </td>
                          <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-[#C9A25B]">{formatChips(u.balance)}</td>
                          <td className="py-2.5 pr-4 text-[#9BA59E]">{relTime(u.createdAtMs)}</td>
                          <td className="py-2.5 pr-4 text-[#9BA59E]">{relTime(u.lastSeenMs)}</td>
                          <td className="py-2.5 pr-4 text-right whitespace-nowrap">
                            <button
                              onClick={() => {
                                setCreditQuick(u);
                                setQuickReason('');
                              }}
                              className="px-2.5 py-1 rounded bg-[#1A221F] border border-[#C9A25B]/35 text-[#F5DC8E] hover:bg-[#C9A25B] hover:text-[#0C100F]"
                            >
                              Credit
                            </button>
                            <button
                              onClick={() => void handleToggleBan(u.uid, u.status === 'banned' ? 'active' : 'banned')}
                              className={`ml-2 px-2.5 py-1 rounded border ${
                                u.status === 'banned'
                                  ? 'bg-[#0E241C] border-[#6EE7B7]/40 text-[#6EE7B7]'
                                  : 'bg-[#1B1212] border-[#B92B27]/45 text-[#FCA5A5]'
                              }`}
                            >
                              {u.status === 'banned' ? 'Reinstate' : 'Suspend'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {creditQuick && (
                  <form onSubmit={handleQuickCredit} className="rounded-xl border border-[#C9A25B]/45 bg-[#0C100F] p-4 flex flex-wrap items-end gap-3">
                    <div>
                      <div className="text-xs text-[#9BA59E] mb-1">Credit {creditQuick.displayName}</div>
                      <input
                        type="number"
                        min={1}
                        value={quickAmount}
                        onChange={(e) => setQuickAmount(Number(e.target.value) || 0)}
                        className="w-32 rounded bg-[#131917] border border-[#F4F1EA]/15 px-3 py-2 font-mono text-sm text-[#F4F1EA]"
                      />
                    </div>
                    <div className="flex-1 min-w-[180px]">
                      <div className="text-xs text-[#9BA59E] mb-1">Reason (audit log)</div>
                      <input
                        type="text"
                        value={quickReason}
                        onChange={(e) => setQuickReason(e.target.value)}
                        placeholder="e.g. deposit 1,000 verified via GCash ref #123"
                        className="w-full rounded bg-[#131917] border border-[#F4F1EA]/15 px-3 py-2 text-sm text-[#F4F1EA]"
                      />
                    </div>
                    <button type="submit" className="px-4 py-2 rounded bg-[#C9A25B] text-[#0C100F] text-xs font-semibold">
                      Credit chips
                    </button>
                    <button type="button" onClick={() => setCreditQuick(null)} className="px-3 py-2 rounded bg-[#1A221F] text-[#9BA59E] text-xs">
                      Cancel
                    </button>
                  </form>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {tab === 'notifications' && (
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-[#F4F1EA]">
                Admin Notifications
              </h2>
              <p className="text-xs text-[#9BA59E]">
                Live alerts for newly registered accounts and pending deposit requests.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => onSetNotifications?.(!notifyEnabled)}
                className={`px-3.5 py-1.5 rounded-lg border text-xs font-medium ${
                  notifyEnabled
                    ? 'bg-[#103828] border-[#6EE7B7]/40 text-[#6EE7B7]'
                    : 'bg-[#1A221F] border-[#F4F1EA]/15 text-[#9BA59E]'
                }`}
              >
                <Bell className="w-3.5 h-3.5 inline mr-1" />
                Browser alerts: {notifyEnabled ? 'ON' : 'OFF'}
              </button>
              <button
                onClick={markUsersSeen}
                className="px-3.5 py-1.5 rounded-lg bg-[#1A221F] border border-[#C9A25B]/35 text-xs font-medium text-[#F5DC8E] hover:bg-[#C9A25B] hover:text-[#0C100F]"
              >
                Mark Users Read
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 overflow-hidden">
            <div className="px-4 py-3 border-b border-[#F4F1EA]/10 flex items-center gap-1.5 text-xs font-semibold text-[#F4F1EA]">
              <Radio className="w-3.5 h-3.5 text-[#6EE7B7]" />
              Live activity — sign-ups, deposits &amp; withdrawals
              {!notifyEnabled && (
                <span className="text-[11px] text-[#9BA59E] font-normal ml-2">
                  Turn on browser alerts to get a desktop notification for each new sign-up or deposit.
                </span>
              )}
            </div>
            <div className="divide-y divide-[#F4F1EA]/6 max-h-72 overflow-y-auto">
              {adminEvents.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[#9BA59E]">No events in the last 2 days.</div>
              ) : adminEvents.slice(0, 30).map((e) => (
                <div key={e.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <span className={`font-medium mr-2 ${e.kind === 'signup' ? 'text-[#6EE7B7]' : e.kind === 'deposit' ? 'text-[#F5DC8E]' : 'text-[#F4F1EA]'}`}>
                      {e.title}
                    </span>
                    <span className="text-[#9BA59E] truncate">{e.detail}</span>
                  </div>
                  <span className="text-[#9BA59E] font-mono shrink-0">{relTime(e.createdAtMs)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            {/* Newly Registered Users */}
            <div className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 overflow-hidden">
              <div className="px-4 py-3 border-b border-[#F4F1EA]/10 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F4F1EA] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#C9A25B]" />
                  Registered Users ({visibleUsers.length})
                </span>
                {newUsersCount > 0 && (
                  <span className="text-[11px] font-mono text-[#6EE7B7]">
                    +{newUsersCount} new
                  </span>
                )}
              </div>
              <div className="divide-y divide-[#F4F1EA]/6 max-h-80 overflow-y-auto">
                {visibleUsers.slice(0, 12).map((u) => (
                  <button
                    key={u.uid}
                    onClick={() => setTab('players')}
                    className="w-full px-4 py-3 text-left hover:bg-[#1A221F] flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="text-[#F4F1EA] font-medium truncate">{u.displayName}</div>
                      <div className="text-[#9BA59E] truncate">{u.email}</div>
                    </div>
                    <span className="font-mono tabular-nums text-[#C9A25B] shrink-0">
                      {formatChips(u.balance)}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Pending Deposit Requests */}
            <div className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 overflow-hidden">
              <div className="px-4 py-3 border-b border-[#F4F1EA]/10 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F4F1EA] flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-[#F5DC8E]" />
                  Pending Deposits ({visibleRequests.filter((r) => r.status === 'pending' && r.type === 'deposit').length})
                </span>
              </div>
              {visibleRequests.filter((r) => r.status === 'pending' && r.type === 'deposit').length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-[#9BA59E]">
                  No pending deposits waiting for review.
                </div>
              ) : (
                <div className="divide-y divide-[#F4F1EA]/6 max-h-80 overflow-y-auto">
                  {visibleRequests
                    .filter((r) => r.status === 'pending' && r.type === 'deposit')
                    .map((r) => (
                      <button
                        key={r.id}
                        onClick={() => {
                          setReqFilter('pending');
                          setTab('cashier');
                        }}
                        className="w-full px-4 py-3 text-left hover:bg-[#1A221F] flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="text-[#F4F1EA] font-medium truncate">
                            {r.displayName} · {r.referenceCode}
                          </div>
                          <div className="text-[#9BA59E]">
                            {r.channel === 'cash_handover' ? 'Personal Cash Handover' : 'QR / Link'}
                          </div>
                        </div>
                        <div className="text-right shrink-0 flex flex-col items-end gap-0.5">
                          <span className="font-mono tabular-nums text-[#6EE7B7] font-semibold">
                            +{formatChips(r.amount)}
                          </span>
                          <DepositCountdown createdAtMs={r.createdAtMs} channel={r.channel} />
                        </div>
                      </button>
                    ))}
                </div>
              )}
            </div>
          </div>

          {/* Support Tickets Inbox */}
          <div className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 overflow-hidden">
            <div className="px-4 py-3 border-b border-[#F4F1EA]/10 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F4F1EA] flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[#7DD3FC]" />
                Support & Feedback Inbox ({openTicketsCount} open)
              </span>
              <button
                type="button"
                onClick={handleRefreshCloudOps}
                className="text-[11px] text-[#9BA59E] hover:text-[#F4F1EA]"
              >
                Refresh
              </button>
            </div>
            {tickets.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#9BA59E]">
                No support messages submitted yet.
              </div>
            ) : (
              <div className="divide-y divide-[#F4F1EA]/6 max-h-80 overflow-y-auto">
                {tickets.map((tkt) => (
                  <div
                    key={tkt.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#F4F1EA] truncate">
                          {tkt.subject}
                        </span>
                        <span
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                            tkt.status === 'open'
                              ? 'bg-[#341D0E] text-[#F5DC8E]'
                              : 'bg-[#103828] text-[#6EE7B7]'
                          }`}
                        >
                          {tkt.status}
                        </span>
                      </div>
                      <div className="text-[#E4DFD4]/80 mt-0.5 break-words">{tkt.message}</div>
                      <div className="text-[11px] text-[#9BA59E] mt-1">
                        {tkt.displayName} · {new Date(tkt.createdAtMs).toLocaleString()}
                      </div>
                    </div>
                    {tkt.status === 'open' && (
                      <button
                        type="button"
                        onClick={() => handleResolveTicket(tkt.id)}
                        className="px-3 py-1.5 rounded bg-[#1D8A5A] text-[#F4F1EA] text-[11px] font-medium hover:brightness-110 shrink-0 self-start sm:self-center"
                      >
                        Mark Resolved
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CASHIER QUEUE */}
      {tab === 'cashier' && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-1">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setReqFilter(s)}
                className={`px-3 py-1.5 rounded text-xs capitalize ${
                  reqFilter === s
                    ? 'bg-[#1F2A26] text-[#F4F1EA] font-medium'
                    : 'text-[#9BA59E] hover:text-[#F4F1EA]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {filteredRequests.length === 0 ? (
            <div className="rounded-xl border border-[#F4F1EA]/10 bg-[#131917] py-12 text-center text-sm text-[#9BA59E]">
              No {reqFilter === 'all' ? '' : reqFilter} cashier requests.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#F4F1EA]/10 bg-[#131917]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#F4F1EA]/10 text-[#9BA59E]">
                    <th className="py-3 px-4 font-medium">Ref</th>
                    <th className="py-3 px-4 font-medium">Player</th>
                    <th className="py-3 px-4 font-medium">Type</th>
                    <th className="py-3 px-4 font-medium text-right">Amount</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Credit / Bonus</th>
                    <th className="py-3 px-4 font-medium">Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F4F1EA]/6">
                  {filteredRequests.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3 px-4 font-mono tabular-nums text-[#F4F1EA]">
                        {r.referenceCode}
                      </td>
                      <td className="py-3 px-4 text-[#E4DFD4]">{r.displayName}</td>
                      <td className="py-3 px-4 capitalize text-[#9BA59E]">{r.type}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#F4F1EA]">
                        {formatChips(r.amount)}
                        {r.bonusAmount > 0 && (
                          <span className="text-[#6EE7B7] ml-1">+{formatChips(r.bonusAmount)}</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-col gap-0.5">
                          <span
                            className={`capitalize ${
                              r.status === 'approved'
                                ? 'text-[#6EE7B7]'
                                : r.status === 'rejected'
                                ? 'text-[#FCA5A5]'
                                : 'text-[#F5DC8E]'
                            }`}
                          >
                            {r.status}
                          </span>
                          {r.status === 'pending' && r.type === 'deposit' && (
                            <DepositCountdown createdAtMs={r.createdAtMs} channel={r.channel} />
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {r.status === 'pending' && r.type === 'deposit' ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <input
                              type="number"
                              min={0}
                              placeholder={String(r.amount)}
                              title="Chips to credit (leave empty = request amount)"
                              value={reviewCredit[r.id] ?? ''}
                              onChange={(e) => setReviewCredit((p) => ({ ...p, [r.id]: e.target.value }))}
                              className="w-20 rounded bg-[#0C100F] border border-[#6EE7B7]/40 px-2 py-1 text-xs text-[#F4F1EA] font-mono"
                            />
                            <input
                              type="number"
                              min={0}
                              placeholder={platformSettings.depositBonusEnabled && r.amount >= platformSettings.depositBonusThreshold ? String(platformSettings.depositBonusChips) : '0'}
                              title="Bonus chips (empty = auto promo rule)"
                              value={reviewBonus[r.id] ?? ''}
                              onChange={(e) => setReviewBonus((p) => ({ ...p, [r.id]: e.target.value }))}
                              className="w-20 rounded bg-[#0C100F] border border-[#C9A25B]/40 px-2 py-1 text-xs text-[#F5DC8E] font-mono"
                            />
                          </div>
                        ) : (
                          <span className="text-[#9BA59E] text-[11px]">
                            {r.status === 'approved' && r.type === 'deposit'
                              ? `${formatChips(r.amount)}${r.bonusAmount > 0 ? ` + ${formatChips(r.bonusAmount)} bonus` : ''}`
                              : r.status === 'pending' ? 'withdrawals debit balance' : '—'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {r.status === 'pending' ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              placeholder="Note…"
                              value={reviewNotes[r.id] || ''}
                              onChange={(e) =>
                                setReviewNotes((p) => ({ ...p, [r.id]: e.target.value }))
                              }
                              className="w-32 rounded bg-[#0C100F] border border-[#F4F1EA]/15 px-2 py-1 text-xs text-[#F4F1EA]"
                            />
                            <button
                              onClick={async () => {
                                const creditAmt = reviewCredit[r.id]?.trim();
                                const bonusAmt = reviewBonus[r.id]?.trim();
                                const credit: { creditAmount?: number; bonusAmount?: number } = {};
                                if (creditAmt !== undefined && creditAmt !== '') credit.creditAmount = Math.max(0, Number(creditAmt) || 0);
                                if (bonusAmt !== undefined && bonusAmt !== '') credit.bonusAmount = Math.max(0, Number(bonusAmt) || 0);
                                const ok = await onReviewRequest(
                                  r,
                                  'approved',
                                  reviewNotes[r.id] || '',
                                  credit
                                );
                                if (ok) onNotify(`Approved ${r.referenceCode}${credit.creditAmount !== undefined ? ` — credited ${formatChips(credit.creditAmount)}` : ''}${credit.bonusAmount ? ` + ${formatChips(credit.bonusAmount)} bonus` : ''}.`);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1D8A5A] text-[#F4F1EA] font-medium hover:brightness-110"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              onClick={async () => {
                                const ok = await onReviewRequest(
                                  r,
                                  'rejected',
                                  reviewNotes[r.id] || ''
                                );
                                if (ok) onNotify(`Rejected ${r.referenceCode}.`);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#B92B27] text-[#F4F1EA] font-medium hover:brightness-110"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-[#9BA59E]">{r.adminNote || 'Reviewed'}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* PLAYERS */}
      {tab === 'players' && (
        <div className="flex flex-col gap-4">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-[#9BA59E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search name, email, or UID…"
              value={playerQuery}
              onChange={(e) => setPlayerQuery(e.target.value)}
              className="w-full rounded-lg bg-[#131917] border border-[#F4F1EA]/12 pl-9 pr-3 py-2 text-xs text-[#F4F1EA] focus:outline-none focus:border-[#C9A25B]"
            />
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#F4F1EA]/10 bg-[#131917]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#F4F1EA]/10 text-[#9BA59E]">
                  <th className="py-3 px-4 font-medium">Player</th>
                  <th className="py-3 px-4 font-medium text-right">Balance</th>
                  <th className="py-3 px-4 font-medium text-right">Wagered</th>
                  <th className="py-3 px-4 font-medium text-right">Biggest Win</th>
                  <th className="py-3 px-4 font-medium text-right">Rounds</th>
                  <th className="py-3 px-4 font-medium">Last seen</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F1EA]/6">
                {filteredUsers.map((u) => (
                  <tr key={u.uid} className="hover:bg-[#1A221F]/60">
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#F4F1EA]">
                        {u.displayName}
                        {u.status === 'banned' && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-[#B92B27]/25 text-[#FCA5A5] text-[10px]">Suspended</span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#9BA59E]">{u.email}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#C9A25B] font-semibold">
                      {formatChips(u.balance)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#E4DFD4]">
                      {formatChips(u.totalWagered)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#6EE7B7]">
                      {formatChips(u.biggestWin)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#9BA59E]">
                      {u.gamesPlayed}
                    </td>
                    <td className="py-3 px-4 text-[#9BA59E]">{relTime(Number(u.lastSeenMs || 0))}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        disabled={!isAdmin}
                        onClick={() => setAdjustTarget(u)}
                        className="px-3 py-1 rounded bg-[#1A221F] border border-[#C9A25B]/35 text-[#F5DC8E] hover:bg-[#C9A25B] hover:text-[#0C100F] disabled:opacity-40"
                      >
                        Credit / Adjust
                      </button>
                      {isAdmin && onSetPlayerStatus && (
                        <button
                          onClick={() => void handleToggleBan(u.uid, u.status === 'banned' ? 'active' : 'banned')}
                          className={`ml-2 inline-flex items-center gap-1 px-2.5 py-1 rounded border ${
                            u.status === 'banned'
                              ? 'bg-[#0E241C] border-[#6EE7B7]/40 text-[#6EE7B7]'
                              : 'bg-[#1B1212] border-[#B92B27]/45 text-[#FCA5A5]'
                          }`}
                        >
                          {u.status === 'banned' ? <UserCheck className="w-3 h-3" /> : <Ban className="w-3 h-3" />}
                          {u.status === 'banned' ? 'Reinstate' : 'Suspend'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {adjustTarget && (
            <form
              onSubmit={handleSubmitAdjust}
              className="rounded-xl border border-[#C9A25B]/45 bg-[#131917] p-5 flex flex-wrap items-end gap-4"
            >
              <div>
                <div className="text-xs text-[#9BA59E] mb-1">
                  Adjusting {adjustTarget.displayName}
                </div>
                <input
                  type="number"
                  value={adjustDelta}
                  onChange={(e) => setAdjustDelta(Number(e.target.value) || 0)}
                  className="w-32 rounded bg-[#0C100F] border border-[#F4F1EA]/15 px-3 py-2 font-mono text-sm text-[#F4F1EA]"
                />
              </div>
              <div className="flex-1 min-w-[200px]">
                <div className="text-xs text-[#9BA59E] mb-1">Reason</div>
                <input
                  type="text"
                  required
                  placeholder="Audit note…"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  className="w-full rounded bg-[#0C100F] border border-[#F4F1EA]/15 px-3 py-2 text-sm text-[#F4F1EA]"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-[#C9A25B] text-[#0C100F] text-xs font-semibold"
                >
                  Apply
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="px-3 py-2 rounded bg-[#1A221F] text-[#9BA59E] text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* GAMING ENGINE */}
      {tab === 'engine' && (
        <div className="flex flex-col gap-6">
          {/* FairRng Diagnostic Runner */}
          <div className="rounded-xl border border-[#C9A25B]/35 bg-[#131917] p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#F4F1EA] flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#C9A25B]" />
                  SHA-256 seeded SHA-256 Engine Self-Test
                </h2>
                <p className="text-xs text-[#9BA59E] mt-0.5">
                  Samples 400 deterministic draws from the Web Crypto FairRng to confirm uniform distribution.
                </p>
              </div>
              <button
                onClick={handleRunDiagnostics}
                disabled={diagRunning}
                className="px-4 py-2 rounded-lg bg-[#C9A25B] text-[#0C100F] text-xs font-semibold hover:bg-[#D6B370] disabled:opacity-60"
              >
                {diagRunning ? 'Testing…' : 'Run Diagnostic'}
              </button>
            </div>

            {diagResult && (
              <div className="flex flex-col gap-3 border-t border-[#F4F1EA]/10 pt-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                  <div>
                    <div className="text-[#9BA59E]">Result</div>
                    <div className={diagResult.passed ? 'text-[#6EE7B7] font-semibold' : 'text-[#FCA5A5]'}>
                      {diagResult.passed ? 'Uniform Pass' : 'Skew Detected'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#9BA59E]">Mean (ideal 0.50)</div>
                    <div className="text-[#F4F1EA]">{diagResult.mean.toFixed(4)}</div>
                  </div>
                  <div>
                    <div className="text-[#9BA59E]">Min / Max</div>
                    <div className="text-[#F4F1EA]">
                      {diagResult.min.toFixed(3)} / {diagResult.max.toFixed(3)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#9BA59E]">Duration</div>
                    <div className="text-[#F4F1EA]">{diagResult.durationMs} ms</div>
                  </div>
                </div>
                <div className="grid grid-cols-10 gap-1.5 h-16 items-end pt-2">
                  {diagResult.buckets.map((count, i) => (
                    <div key={i} className="flex flex-col items-center gap-1 h-full justify-end">
                      <div
                        className="w-full rounded-t bg-[#C9A25B]/80"
                        style={{ height: `${Math.min(100, (count / 65) * 100)}%` }}
                      />
                      <span className="text-[10px] font-mono text-[#9BA59E]">{count}</span>
                    </div>
                  ))}
                </div>
                <div className="text-[11px] font-mono text-[#9BA59E] truncate">
                  Sample SHA-256 hash: {diagResult.sampleHash}
                </div>
              </div>
            )}
          </div>

          {/* Per-Game Engine Control Matrix */}
          <div className="overflow-x-auto rounded-xl border border-[#F4F1EA]/10 bg-[#131917]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#F4F1EA]/10 text-[#9BA59E]">
                  <th className="py-3 px-4 font-medium">Game</th>
                  <th className="py-3 px-4 font-medium">Provider</th>
                  <th className="py-3 px-4 font-medium">Volatility</th>
                  <th className="py-3 px-4 font-medium text-right">RTP %</th>
                  <th className="py-3 px-4 font-medium text-right">Min Bet</th>
                  <th className="py-3 px-4 font-medium text-right">Max Bet</th>
                  <th className="py-3 px-4 font-medium text-right" title="Server-enforced maximum payout per round. 0 = unlimited.">Max Win</th>
                  <th className="py-3 px-4 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F1EA]/6">
                {ALL_GAME_IDS.map((gid) => {
                  const meta = GAME_ENGINE_REGISTRY[gid];
                  const cfg = gameConfigs[gid];
                  return (
                    <tr key={gid} className="hover:bg-[#1A221F]/60">
                      <td className="py-3 px-4 font-medium text-[#F4F1EA]">
                        {GAME_LABELS[gid]}
                      </td>
                      <td className="py-3 px-4 text-[#9BA59E]">{meta.provider}</td>
                      <td className="py-3 px-4 text-[#9BA59E]">{meta.volatility}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#E4DFD4]">
                        {cfg.rtpDisplay.toFixed(1)}%
                      </td>
                      <td className="py-3 px-4 text-right">
                        <input
                          type="number"
                          min={1}
                          max={cfg.maxBet}
                          value={cfg.minBet}
                          onChange={(e) =>
                            onUpdateGameConfig(gid, { minBet: Number(e.target.value) || 1 })
                          }
                          className="w-16 text-right rounded bg-[#0C100F] border border-[#F4F1EA]/12 px-1.5 py-1 font-mono text-[#F4F1EA]"
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <input
                          type="number"
                          min={cfg.minBet}
                          max={1000000}
                          value={cfg.maxBet}
                          onChange={(e) =>
                            onUpdateGameConfig(gid, { maxBet: Number(e.target.value) || 100 })
                          }
                          className="w-20 text-right rounded bg-[#0C100F] border border-[#F4F1EA]/12 px-1.5 py-1 font-mono text-[#F4F1EA]"
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <input
                          type="number"
                          min={0}
                          max={100000000}
                          title="0 = unlimited"
                          placeholder="∞"
                          value={cfg.maxWin || 0}
                          onChange={(e) =>
                            onUpdateGameConfig(gid, { maxWin: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="w-20 text-right rounded bg-[#0C100F] border border-[#F4F1EA]/12 px-1.5 py-1 font-mono text-[#F4F1EA]"
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => onUpdateGameConfig(gid, { enabled: !cfg.enabled })}
                          className={`px-3 py-1 rounded text-xs font-medium ${
                            cfg.enabled
                              ? 'bg-[#103828] text-[#6EE7B7] border border-[#6EE7B7]/30'
                              : 'bg-[#451A1A] text-[#FCA5A5] border border-[#FCA5A5]/30'
                          }`}
                        >
                          {cfg.enabled ? 'Active' : 'Paused'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SETTINGS */}
      {tab === 'settings' && (
        <div className="flex flex-col gap-6 max-w-2xl">
          <form
            onSubmit={handleSaveSettings}
            className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 p-6 flex flex-col gap-5"
          >
            {/* Transparent Difficulty / Target RTP */}
            <div className="rounded-xl border border-[#C9A25B]/35 bg-[#0C100F]/60 p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-[#F4F1EA]">
                    Global Target RTP (Difficulty)
                  </div>
                  <div className="text-xs text-[#9BA59E] mt-0.5">
                    Applies transparently and equally to all players—shown publicly in the Lobby and games.
                  </div>
                </div>
                <span className="font-mono tabular-nums text-xl font-bold text-[#C9A25B] shrink-0">
                  {targetRtp.toFixed(1)}%
                </span>
              </div>

              <input
                type="range"
                min={80}
                max={98.5}
                step={0.5}
                value={targetRtp}
                onChange={(e) => setTargetRtp(Number(e.target.value))}
                className="w-full accent-[#C9A25B]"
              />

              <div className="flex flex-wrap gap-2">
                {[
                  { label: 'Hard (86%)', val: 86 },
                  { label: 'Challenging (92%)', val: 92 },
                  { label: 'Standard (96.5%)', val: 96.5 },
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => setTargetRtp(preset.val)}
                    className={`px-3 py-1 rounded text-xs font-medium border ${
                      targetRtp === preset.val
                        ? 'bg-[#C9A25B] border-[#C9A25B] text-[#0C100F]'
                        : 'bg-[#1A221F] border-[#F4F1EA]/15 text-[#E4DFD4]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="text-[11px] text-[#9BA59E]">
                Implied house edge: <span className="font-mono text-[#F4F1EA]">{(100 - targetRtp).toFixed(1)}%</span> · Equal odds enforced via SHA-256 provable fairness.
              </div>
            </div>

            <div className="rounded-xl border border-[#C9A25B]/35 bg-[#0C100F]/60 p-4 flex flex-col gap-4">
              <div className="text-sm font-medium text-[#F4F1EA]">Player credit policy</div>
              <label className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm text-[#F4F1EA]">Self-credit for players</div>
                  <div className="text-xs text-[#9BA59E]">Off (default): only admins add chips. Also switches off the promo and hourly refill below.</div>
                </div>
                <input
                  type="checkbox"
                  checked={selfCreditOn}
                  onChange={(e) => setSelfCreditOn(e.target.checked)}
                  className="w-5 h-5 accent-[#C9A25B]"
                />
              </label>
              <label className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm text-[#F4F1EA]">Accept new sign-ups</div>
                  <div className="text-xs text-[#9BA59E]">Off: first-time sign-ins are rejected.</div>
                </div>
                <input
                  type="checkbox"
                  checked={signupsOn}
                  onChange={(e) => setSignupsOn(e.target.checked)}
                  className="w-5 h-5 accent-[#C9A25B]"
                />
              </label>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm text-[#F4F1EA]">Starting chips for new accounts</div>
                  <div className="text-xs text-[#9BA59E]">0 = new players start at zero.</div>
                </div>
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  value={welcomeChips}
                  onChange={(e) => setWelcomeChips(Math.max(0, Number(e.target.value) || 0))}
                  className="w-28 rounded bg-[#131917] border border-[#F4F1EA]/15 px-3 py-2 font-mono text-sm text-[#F4F1EA]"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#C9A25B]/35 bg-[#0C100F]/60 p-4 flex flex-col gap-4">
              <div>
                <div className="text-sm font-medium text-[#F4F1EA]">Deposit promo — only after a real deposit</div>
                <div className="text-xs text-[#9BA59E]">
                  Applied when you approve a deposit request (not on sign-up). Players see it on the Lobby and Cashier. The bonus is locked behind turnover.
                </div>
              </div>
              <label className="flex items-center justify-between gap-4">
                <div className="text-sm text-[#F4F1EA]">Deposit &lt;N&gt;, get &lt;M&gt; active</div>
                <input type="checkbox" checked={depBonusOn} onChange={(e) => setDepBonusOn(e.target.checked)} className="w-5 h-5 accent-[#C9A25B]" />
              </label>
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <div className="text-[11px] text-[#9BA59E] mb-1">Min deposit</div>
                  <input type="number" min={1} max={100000} value={depBonusThreshold}
                    onChange={(e) => setDepBonusThreshold(Math.max(1, Math.round(Number(e.target.value) || 1)))}
                    className="w-24 rounded bg-[#131917] border border-[#F4F1EA]/15 px-3 py-2 font-mono text-sm text-[#F4F1EA]" />
                </div>
                <div>
                  <div className="text-[11px] text-[#9BA59E] mb-1">Bonus chips</div>
                  <input type="number" min={0} max={100000} value={depBonusChips}
                    onChange={(e) => setDepBonusChips(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                    className="w-24 rounded bg-[#131917] border border-[#F4F1EA]/15 px-3 py-2 font-mono text-sm text-[#F4F1EA]" />
                </div>
                <div>
                  <div className="text-[11px] text-[#9BA59E] mb-1">Bonus turnover (×)</div>
                  <input type="number" min={1} max={200} value={depBonusX}
                    onChange={(e) => setDepBonusX(Math.max(1, Math.round(Number(e.target.value) || 1)))}
                    className="w-24 rounded bg-[#131917] border border-[#F4F1EA]/15 px-3 py-2 font-mono text-sm text-[#F4F1EA]" />
                </div>
                <div className="text-[11px] text-[#9BA59E] pb-2 font-mono">
                  = {formatChips(depBonusChips * depBonusX)} wagered
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#C9A25B]/35 bg-[#0C100F]/60 p-4 flex flex-col gap-4">
              <div>
                <div className="text-sm font-medium text-[#F4F1EA]">Referral &amp; daily rewards</div>
                <div className="text-xs text-[#9BA59E]">
                  Referral reward is paid to the inviter only after the invited player finishes their turnover. Missions and check-in respect the self-credit switch.
                </div>
              </div>
              <label className="flex items-center justify-between gap-4">
                <div className="text-sm text-[#F4F1EA]">Referral program</div>
                <input type="checkbox" checked={refOn} onChange={(e) => setRefOn(e.target.checked)} className="w-5 h-5 accent-[#C9A25B]" />
              </label>
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <div className="text-[11px] text-[#9BA59E] mb-1">Referral reward</div>
                  <input type="number" min={0} max={100000} value={refReward}
                    onChange={(e) => setRefReward(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                    className="w-24 rounded bg-[#131917] border border-[#F4F1EA]/15 px-3 py-2 font-mono text-sm text-[#F4F1EA]" />
                </div>
              </div>
              <label className="flex items-center justify-between gap-4">
                <div className="text-sm text-[#F4F1EA]">Daily missions &amp; check-in streak</div>
                <input type="checkbox" checked={missionOn} onChange={(e) => setMissionOn(e.target.checked)} className="w-5 h-5 accent-[#C9A25B]" />
              </label>
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <div className="text-[11px] text-[#9BA59E] mb-1">Per mission</div>
                  <input type="number" min={0} max={100000} value={missionReward}
                    onChange={(e) => setMissionReward(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                    className="w-24 rounded bg-[#131917] border border-[#F4F1EA]/15 px-3 py-2 font-mono text-sm text-[#F4F1EA]" />
                </div>
                <div>
                  <div className="text-[11px] text-[#9BA59E] mb-1">Check-in</div>
                  <input type="number" min={0} max={100000} value={checkinReward}
                    onChange={(e) => setCheckinReward(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                    className="w-24 rounded bg-[#131917] border border-[#F4F1EA]/15 px-3 py-2 font-mono text-sm text-[#F4F1EA]" />
                </div>
              </div>
            </div>

            <label className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-[#F4F1EA]">
                  Cash In 500, Get 500 Promo
                </div>
                <div className="text-xs text-[#9BA59E]">
                  Enable or pause the welcome match bonus across the Lobby and Deposit page.
                </div>
              </div>
              <input
                type="checkbox"
                checked={promoEnabled}
                onChange={(e) => setPromoEnabled(e.target.checked)}
                className="w-5 h-5 accent-[#C9A25B]"
              />
            </label>

            <div>
              <label className="text-xs text-[#9BA59E] block mb-1.5">
                Hourly Complimentary Refill (virtual chips)
              </label>
              <input
                type="number"
                min={100}
                max={50000}
                value={faucetAmount}
                onChange={(e) => setFaucetAmount(Number(e.target.value) || 2500)}
                className="w-full rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 px-3.5 py-2.5 font-mono text-sm text-[#F4F1EA]"
              />
            </div>

            <div>
              <label className="text-xs text-[#9BA59E] block mb-1.5">
                Global Notice Banner (leave empty to hide)
              </label>
              <input
                type="text"
                maxLength={200}
                placeholder="e.g., Scheduled maintenance tonight at 02:00 UTC"
                value={bannerText}
                onChange={(e) => setBannerText(e.target.value)}
                className="w-full rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 px-3.5 py-2.5 text-sm text-[#F4F1EA]"
              />
            </div>

            <button
              type="submit"
              className="w-fit px-6 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370]"
            >
              Save Platform Settings
            </button>
          </form>

          {/* Custom Promo Codes Manager */}
          <div className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 p-6 flex flex-col gap-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#F4F1EA] flex items-center gap-2">
                  <Tag className="w-4 h-4 text-[#C9A25B]" />
                  Custom Promo Codes (Cloud Synced)
                </h2>
                <p className="text-xs text-[#9BA59E] mt-0.5">
                  Published codes are validated directly by Firestore security rules and limited to one redemption per player across all devices.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSeedDefaultCodes}
                className="px-3 py-1.5 rounded-lg bg-[#1A221F] border border-[#C9A25B]/35 text-[11px] font-medium text-[#F5DC8E] hover:bg-[#C9A25B] hover:text-[#0C100F]"
              >
                Publish Starter Codes
              </button>
            </div>

            <form onSubmit={handleAddPromoCode} className="grid sm:grid-cols-4 gap-2.5 items-end">
              <div>
                <label className="text-[11px] text-[#9BA59E] block mb-1">Code</label>
                <input
                  type="text"
                  maxLength={20}
                  placeholder="SALON777"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                  className="w-full rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 px-3 py-2 font-mono text-xs text-[#F4F1EA]"
                />
              </div>
              <div>
                <label className="text-[11px] text-[#9BA59E] block mb-1">Chips (1–10k)</label>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={newCodeAmount}
                  onChange={(e) => setNewCodeAmount(Number(e.target.value) || 0)}
                  className="w-full rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 px-3 py-2 font-mono text-xs text-[#F4F1EA]"
                />
              </div>
              <div>
                <label className="text-[11px] text-[#9BA59E] block mb-1">Label</label>
                <input
                  type="text"
                  maxLength={40}
                  placeholder="Weekend Gift"
                  value={newCodeLabel}
                  onChange={(e) => setNewCodeLabel(e.target.value)}
                  className="w-full rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 px-3 py-2 text-xs text-[#F4F1EA]"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-lg bg-[#C9A25B] text-[#0C100F] text-xs font-semibold hover:bg-[#D6B370]"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Code
              </button>
            </form>

            <div className="divide-y divide-[#F4F1EA]/8 border-t border-[#F4F1EA]/10">
              {promoCodes.map((c) => (
                <div key={c.code} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-[#F5DC8E]">{c.code}</span>
                      <span className="font-mono text-[#6EE7B7]">+{formatChips(c.amount)}</span>
                    </div>
                    <div className="text-[#9BA59E] truncate">{c.label}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTogglePromoCode(c.code)}
                      className={`px-3 py-1 rounded text-xs font-medium ${
                        c.active
                          ? 'bg-[#103828] text-[#6EE7B7] border border-[#6EE7B7]/30'
                          : 'bg-[#451A1A] text-[#FCA5A5] border border-[#FCA5A5]/30'
                      }`}
                    >
                      {c.active ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePromoCode(c.code)}
                      aria-label={`Delete ${c.code}`}
                      className="p-1.5 rounded bg-[#1A221F] text-[#9BA59E] hover:text-[#FCA5A5]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* AUDIT LOG */}
      {tab === 'audit' && (
        <div className="overflow-x-auto rounded-xl border border-[#F4F1EA]/10 bg-[#131917]">
          {auditLogs.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#9BA59E]">
              No audit log entries recorded yet.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#F4F1EA]/10 text-[#9BA59E]">
                  <th className="py-3 px-4 font-medium">Action</th>
                  <th className="py-3 px-4 font-medium">Target</th>
                  <th className="py-3 px-4 font-medium">Details</th>
                  <th className="py-3 px-4 font-medium">Actor</th>
                  <th className="py-3 px-4 font-medium text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F1EA]/6">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 px-4 font-mono text-[#F5DC8E]">{log.action}</td>
                    <td className="py-3 px-4 font-mono text-[#F4F1EA]">{log.target}</td>
                    <td className="py-3 px-4 text-[#E4DFD4]">{log.detail}</td>
                    <td className="py-3 px-4 text-[#9BA59E]">{log.actorEmail}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#9BA59E] whitespace-nowrap">
                      {new Date(log.createdAtMs).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};
