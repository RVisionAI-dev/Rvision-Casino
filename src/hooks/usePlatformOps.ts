import { useCallback, useEffect, useRef, useState } from 'react';
import { api, fetchMe, type CloudUser } from '../lib/api';
import { getDefaultGameConfigs } from '../lib/gameEngine';
import {
  AdminEvent,
  AdminOverview,
  AuditLog,
  CashierChannel,
  CashierRequest,
  CashierRequestType,
  GameEngineConfig,
  GameId,
  PlatformSettings,
  UserProfile,
  roundChips,
  sanitizeString,
} from '../types/casino';

const LOCAL_REQUESTS_KEY = 'casino_etoile_local_cashier_requests_v1';
const LOCAL_CONFIGS_KEY = 'casino_etoile_local_game_configs_v1';
const LOCAL_SETTINGS_KEY = 'casino_etoile_local_platform_settings_v1';
const LOCAL_AUDIT_KEY = 'casino_etoile_local_audit_logs_v1';

const DEFAULT_SETTINGS: PlatformSettings = {
  promo500Enabled: true,
  hourlyFaucetChips: 2500,
  targetRtp: 96.5,
  maintenanceBanner: '',
  selfCreditEnabled: false,
  welcomeChips: 0,
  signupsOpen: true,
  signupBonusEnabled: true,
  signupBonusChips: 500,
  signupTurnoverX: 45,
  depositBonusEnabled: true,
  depositBonusThreshold: 500,
  depositBonusChips: 500,
  depositBonusTurnoverX: 20,
  referralEnabled: true,
  referralRewardChips: 200,
  missionEnabled: true,
  missionRewardChips: 100,
  checkinRewardChips: 50,
};

const ADMIN_EVENTS_KEY = 'rvision_admin_events_seen_v1';

function clampInt(next: number | undefined, fallback: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(Number(next ?? fallback) || 0)));
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`.replace(
    /[^a-zA-Z0-9_\-]/g,
    ''
  );
}

function makeRefCode(): string {
  return `REF-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export function usePlatformOps(cloudUser: CloudUser | null, currentProfile: UserProfile) {
  const [isAdmin, setIsAdmin] = useState(false);
  const [gameConfigs, setGameConfigs] = useState<Record<GameId, GameEngineConfig>>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_CONFIGS_KEY);
      if (saved) return { ...getDefaultGameConfigs(), ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return getDefaultGameConfigs();
  });

  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_SETTINGS_KEY);
      if (saved) return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_SETTINGS;
  });

  const [myRequests, setMyRequests] = useState<CashierRequest[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_REQUESTS_KEY);
      if (saved) return JSON.parse(saved) as CashierRequest[];
    } catch {
      // ignore
    }
    return [];
  });

  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allRequests, setAllRequests] = useState<CashierRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_AUDIT_KEY);
      if (saved) return JSON.parse(saved) as AuditLog[];
    } catch {
      // ignore
    }
    return [];
  });
  const [adminOverview, setAdminOverview] = useState<AdminOverview | null>(null);
  const [opsLoading, setOpsLoading] = useState(false);
  const [opsError, setOpsError] = useState<string | null>(null);

  // Check admin privilege (server-resolved: roles_admin grant by openId)
  useEffect(() => {
    let active = true;
    async function checkAdmin() {
      if (!cloudUser) {
        if (active) setIsAdmin(false);
        return;
      }
      try {
        const me = await fetchMe();
        if (active) setIsAdmin(Boolean(me.isAdmin));
      } catch {
        if (active) setIsAdmin(false);
      }
    }
    checkAdmin();
    return () => {
      active = false;
    };
  }, [cloudUser]);

  // Persist local sandbox state when not using cloud admin/user
  useEffect(() => {
    if (cloudUser) return;
    try {
      localStorage.setItem(LOCAL_REQUESTS_KEY, JSON.stringify(myRequests.slice(0, 50)));
    } catch {
      // ignore
    }
  }, [cloudUser, myRequests]);

  useEffect(() => {
    if (isAdmin) return;
    try {
      localStorage.setItem(LOCAL_CONFIGS_KEY, JSON.stringify(gameConfigs));
      localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(platformSettings));
      localStorage.setItem(LOCAL_AUDIT_KEY, JSON.stringify(auditLogs.slice(0, 50)));
    } catch {
      // ignore
    }
  }, [isAdmin, gameConfigs, platformSettings, auditLogs]);

  // Load public game configs & platform settings from the API
  const loadPublicConfigs = useCallback(async () => {
    try {
      const configs = await api.get<Partial<Record<GameId, GameEngineConfig>>>(
        '/api/config/game-configs'
      );
      if (configs && Object.keys(configs).length > 0) {
        setGameConfigs((prev) => ({ ...prev, ...configs }));
      }
    } catch {
      // Gracefully keep defaults if configs aren't seeded yet
    }

    try {
      const settings = await api.get<PlatformSettings>('/api/config/platform-settings');
      if (settings) {
        setPlatformSettings({
          promo500Enabled: Boolean(settings.promo500Enabled ?? true),
          hourlyFaucetChips: Number(settings.hourlyFaucetChips ?? 2500),
          targetRtp: Math.max(80, Math.min(99, Number(settings.targetRtp ?? 96.5))),
          maintenanceBanner: String(settings.maintenanceBanner ?? ''),
          selfCreditEnabled: Boolean(settings.selfCreditEnabled),
          welcomeChips: Math.max(0, Math.min(1000000, Number(settings.welcomeChips ?? 0))),
          signupsOpen: settings.signupsOpen !== false,
          signupBonusEnabled: settings.signupBonusEnabled !== false,
          signupBonusChips: Math.max(0, Number(settings.signupBonusChips ?? 500)),
          signupTurnoverX: Math.max(1, Number(settings.signupTurnoverX ?? 45)),
          depositBonusEnabled: settings.depositBonusEnabled !== false,
          depositBonusThreshold: Math.max(1, Number(settings.depositBonusThreshold ?? 500)),
          depositBonusChips: Math.max(0, Number(settings.depositBonusChips ?? 500)),
          depositBonusTurnoverX: Math.max(1, Number(settings.depositBonusTurnoverX ?? 20)),
          referralEnabled: settings.referralEnabled !== false,
          referralRewardChips: Math.max(0, Number(settings.referralRewardChips ?? 200)),
          missionEnabled: settings.missionEnabled !== false,
          missionRewardChips: Math.max(0, Number(settings.missionRewardChips ?? 100)),
          checkinRewardChips: Math.max(0, Number(settings.checkinRewardChips ?? 50)),
          updatedAtMs: settings.updatedAtMs,
        });
      }
    } catch {
      // ignore
    }
  }, []);

  // Load player's own cashier requests
  const loadMyRequests = useCallback(async () => {
    if (!cloudUser) return;
    try {
      const rows = await api.get<CashierRequest[]>('/api/me/cashier-requests');
      setMyRequests(rows);
    } catch (err) {
      console.error('Could not load cashier requests:', err);
    }
  }, [cloudUser]);

  // Load full admin dataset
  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setOpsLoading(true);
    setOpsError(null);
    try {
      const data = await api.get<{
        users: UserProfile[];
        requests: CashierRequest[];
        auditLogs: AuditLog[];
      }>('/api/admin/data');
      setAllUsers(data.users);
      setAllRequests(data.requests);
      setAuditLogs(data.auditLogs);
    } catch (err) {
      setOpsError('Failed to load some admin collections.');
      console.error('Admin load error:', err);
    } finally {
      setOpsLoading(false);
    }
  }, [isAdmin]);

  const loadAdminOverview = useCallback(async () => {
    if (!isAdmin) return;
    try {
      setAdminOverview(await api.get<AdminOverview>('/api/admin/overview'));
    } catch (err) {
      console.error('Admin overview load error:', err);
    }
  }, [isAdmin]);

  const setPlayerStatus = useCallback(
    async (uid: string, status: 'active' | 'banned', reason?: string): Promise<boolean> => {
      if (!isAdmin) return false;
      try {
        await api.post('/api/admin/player-status', { uid, status, reason });
        await loadAdminOverview();
        await loadAdminData();
        return true;
      } catch (err) {
        console.error('Player status update failed:', err);
        setOpsError(err instanceof Error ? err.message : 'Failed to update player status.');
        return false;
      }
    },
    [isAdmin, loadAdminOverview, loadAdminData]
  );

  const [adminEvents, setAdminEvents] = useState<AdminEvent[]>([]);
  const [notifyEnabled, setNotifyEnabled] = useState<boolean>(() => {
    try { return localStorage.getItem('rvision_admin_notify') === '1'; } catch { return false; }
  });
  const seenEvents = useRef<Set<string>>((() => {
    try { return new Set(JSON.parse(localStorage.getItem(ADMIN_EVENTS_KEY) || '[]')); } catch { return new Set(); }
  })());
  const notifyRef = useRef(notifyEnabled);
  useEffect(() => { notifyRef.current = notifyEnabled; }, [notifyEnabled]);

  const setNotifications = useCallback(async (on: boolean) => {
    if (on && typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
      try { await Notification.requestPermission(); } catch { /* ignore */ }
    }
    setNotifyEnabled(on);
    try { localStorage.setItem('rvision_admin_notify', on ? '1' : '0'); } catch { /* ignore */ }
  }, []);

  const pollAdminEvents = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const since = Date.now() - 2 * 86400000;
      const data = await api.get<{ events: AdminEvent[] }>(`/api/admin/events?since=${since}`);
      const fresh = data.events.filter((e) => !seenEvents.current.has(e.id));
      setAdminEvents(data.events);
      if (fresh.length) {
        for (const e of fresh) seenEvents.current.add(e.id);
        try { localStorage.setItem(ADMIN_EVENTS_KEY, JSON.stringify([...seenEvents.current].slice(-500))); } catch { /* ignore */ }
        if (notifyRef.current && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          for (const e of fresh.slice(0, 3)) {
            try {
              new Notification(`Rvision · ${e.title}`, { body: e.detail, tag: e.id, icon: '/favicon.svg' });
            } catch { /* ignore */ }
          }
        }
      }
    } catch (err) {
      console.error('Admin events load failed:', err);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    pollAdminEvents();
    const id = window.setInterval(pollAdminEvents, 15000);
    return () => window.clearInterval(id);
  }, [isAdmin, pollAdminEvents]);

  useEffect(() => {
    loadPublicConfigs();
  }, [loadPublicConfigs]);

  useEffect(() => {
    if (cloudUser) {
      loadMyRequests();
    }
  }, [cloudUser, loadMyRequests]);

  useEffect(() => {
    if (isAdmin) {
      loadAdminData();
      loadAdminOverview();
    }
  }, [isAdmin, loadAdminData, loadAdminOverview]);

  const appendLocalAudit = (action: string, target: string, detail: string) => {
    const entry: AuditLog = {
      id: makeId('log'),
      actorUid: cloudUser?.uid || 'sandbox_admin',
      actorEmail: cloudUser?.email || 'sandbox@local',
      action,
      target,
      detail,
      createdAtMs: Date.now(),
    };
    setAuditLogs((prev) => [entry, ...prev].slice(0, 60));
  };

  const submitCashierRequest = useCallback(
    async (params: {
      type: CashierRequestType;
      channel: CashierChannel;
      amount: number;
      bonusAmount?: number;
      note?: string;
    }): Promise<CashierRequest | null> => {
      const safeAmount = Math.max(1, Math.min(100000, roundChips(params.amount)));
      const safeBonus = Math.max(0, Math.min(100000, roundChips(params.bonusAmount || 0)));
      const safeNote = sanitizeString(params.note || 'Simulated virtual chip request', 160);
      const id = makeId('req');
      const now = Date.now();
      const req: CashierRequest = {
        id,
        ownerId: cloudUser?.uid || 'guest',
        displayName: sanitizeString(currentProfile.displayName, 60),
        type: params.type,
        channel: params.channel,
        amount: safeAmount,
        bonusAmount: safeBonus,
        status: 'pending',
        referenceCode: makeRefCode(),
        note: safeNote,
        adminNote: '',
        createdAtMs: now,
        updatedAtMs: now,
      };

      if (!cloudUser) {
        setMyRequests((prev) => [req, ...prev].slice(0, 50));
        return req;
      }

      try {
        const saved = await api.post<CashierRequest>('/api/me/cashier-requests', {
          type: params.type,
          channel: params.channel,
          amount: safeAmount,
          bonusAmount: safeBonus,
          note: safeNote,
        });
        setMyRequests((prev) => [saved, ...prev]);
        if (isAdmin) setAllRequests((prev) => [saved, ...prev]);
        return saved;
      } catch (err) {
        console.error('Submit cashier request error:', err);
        setOpsError('Could not submit request. Check your connection.');
        return null;
      }
    },
    [cloudUser, currentProfile.displayName, isAdmin]
  );

  const reviewCashierRequest = useCallback(
    async (
      req: CashierRequest,
      decision: 'approved' | 'rejected',
      adminNote: string,
      credit?: { creditAmount?: number; bonusAmount?: number }
    ): Promise<boolean> => {
      const safeAdminNote = sanitizeString(
        adminNote || (decision === 'approved' ? 'Approved (virtual chips)' : 'Declined by admin'),
        160
      );

      if (!isAdmin) {
        // Local sandbox review
        const updated: CashierRequest = {
          ...req,
          status: decision,
          adminNote: safeAdminNote,
          updatedAtMs: Date.now(),
        };
        setMyRequests((prev) => prev.map((r) => (r.id === req.id ? updated : r)));
        appendLocalAudit(
          `cashier_${decision}`,
          req.referenceCode,
          `${req.type} ${req.amount}${req.bonusAmount ? ` +${req.bonusAmount}` : ''} — ${safeAdminNote}`
        );
        return true;
      }

      try {
        await api.post('/api/admin/cashier-review', {
          id: req.id,
          decision,
          adminNote: safeAdminNote,
          ...(decision === 'approved' && req.type === 'deposit' ? credit : {}),
        });
        await loadAdminData();
        await loadMyRequests();
        return true;
      } catch (err) {
        console.error('Review cashier request failed:', err);
        setOpsError('Failed to process cashier request.');
        return false;
      }
    },
    [isAdmin, loadAdminData, loadMyRequests]
  );

  const adjustUserBalance = useCallback(
    async (targetUid: string, delta: number, reason: string): Promise<boolean> => {
      if (!isAdmin) return false;
      const safeReason = sanitizeString(reason || 'Manual admin adjustment', 180);
      try {
        await api.post('/api/admin/adjust-balance', {
          targetUid,
          delta,
          reason: safeReason,
        });
        await loadAdminData();
        return true;
      } catch (err) {
        console.error('Balance adjustment failed:', err);
        setOpsError('Failed to adjust virtual chip balance.');
        return false;
      }
    },
    [isAdmin, loadAdminData]
  );

  const updateGameConfig = useCallback(
    async (gameId: GameId, patch: Partial<GameEngineConfig>): Promise<boolean> => {
      const merged: GameEngineConfig = {
        ...gameConfigs[gameId],
        ...patch,
        gameId,
      };
      merged.minBet = Math.max(1, Math.min(100000, Math.round(merged.minBet)));
      merged.maxBet = Math.max(merged.minBet, Math.min(1000000, Math.round(merged.maxBet)));
      merged.rtpDisplay = Math.max(80, Math.min(99.9, Number(merged.rtpDisplay.toFixed(2))));
    merged.maxWin = Math.max(0, Math.min(100000000, Math.round(merged.maxWin || 0)));

      setGameConfigs((prev) => ({ ...prev, [gameId]: merged }));

      if (!isAdmin) {
        appendLocalAudit(
          'engine_config',
          gameId,
          `enabled=${merged.enabled}, bets=${merged.minBet}-${merged.maxBet}, RTP=${merged.rtpDisplay}%`
        );
        return true;
      }

      try {
        await api.put('/api/admin/game-config', merged);
        await loadAdminData();
        return true;
      } catch (err) {
        console.error('Update game config failed:', err);
        setOpsError('Failed to save game config.');
        return false;
      }
    },
    [isAdmin, gameConfigs, loadAdminData]
  );

  const updatePlatformSettings = useCallback(
    async (patch: Partial<PlatformSettings>): Promise<boolean> => {
      const merged: PlatformSettings = {
        ...platformSettings,
        ...patch,
        hourlyFaucetChips: Math.max(
          100,
          Math.min(50000, Math.round(patch.hourlyFaucetChips ?? platformSettings.hourlyFaucetChips))
        ),
        targetRtp: Math.max(
          80,
          Math.min(99, Number(((patch.targetRtp ?? platformSettings.targetRtp)).toFixed(1)))
        ),
        maintenanceBanner: (patch.maintenanceBanner ?? platformSettings.maintenanceBanner).slice(
          0,
          200
        ),
        selfCreditEnabled: patch.selfCreditEnabled ?? platformSettings.selfCreditEnabled,
        welcomeChips: Math.max(
          0,
          Math.min(1000000, Math.round(patch.welcomeChips ?? platformSettings.welcomeChips))
        ),
        signupsOpen: patch.signupsOpen ?? platformSettings.signupsOpen,
        signupBonusEnabled: patch.signupBonusEnabled ?? platformSettings.signupBonusEnabled,
        signupBonusChips: Math.max(
          0,
          Math.min(100000, Math.round(patch.signupBonusChips ?? platformSettings.signupBonusChips))
        ),
        signupTurnoverX: Math.max(
          1,
          Math.min(200, Math.round(patch.signupTurnoverX ?? platformSettings.signupTurnoverX))
        ),
        depositBonusEnabled: patch.depositBonusEnabled ?? platformSettings.depositBonusEnabled,
        depositBonusThreshold: clampInt(patch.depositBonusThreshold, platformSettings.depositBonusThreshold, 1, 100000),
        depositBonusChips: clampInt(patch.depositBonusChips, platformSettings.depositBonusChips, 0, 100000),
        depositBonusTurnoverX: clampInt(patch.depositBonusTurnoverX, platformSettings.depositBonusTurnoverX, 1, 200),
        referralEnabled: patch.referralEnabled ?? platformSettings.referralEnabled,
        referralRewardChips: clampInt(patch.referralRewardChips, platformSettings.referralRewardChips, 0, 100000),
        missionEnabled: patch.missionEnabled ?? platformSettings.missionEnabled,
        missionRewardChips: clampInt(patch.missionRewardChips, platformSettings.missionRewardChips, 0, 100000),
        checkinRewardChips: clampInt(patch.checkinRewardChips, platformSettings.checkinRewardChips, 0, 100000),
      };
      setPlatformSettings(merged);

      if (!isAdmin) {
        appendLocalAudit(
          'platform_settings',
          'global',
          `promo500=${merged.promo500Enabled}, faucet=${merged.hourlyFaucetChips}, RTP=${merged.targetRtp}%`
        );
        return true;
      }

      try {
        await api.put('/api/admin/platform-settings', merged);
        await loadAdminData();
        return true;
      } catch (err) {
        console.error('Update platform settings failed:', err);
        setOpsError('Failed to save platform settings.');
        return false;
      }
    },
    [isAdmin, platformSettings, loadAdminData]
  );

  return {
    isAdmin,
    gameConfigs,
    platformSettings,
    myRequests,
    allUsers,
    allRequests,
    auditLogs,
    adminOverview,
    opsLoading,
    opsError,
    submitCashierRequest,
    reviewCashierRequest,
    adjustUserBalance,
    updateGameConfig,
    updatePlatformSettings,
    setPlayerStatus,
    refreshAdminOverview: loadAdminOverview,
    refreshAdminData: loadAdminData,
    refreshPublicConfigs: loadPublicConfigs,
    adminEvents,
    notifyEnabled,
    setNotifications,
  };
}
