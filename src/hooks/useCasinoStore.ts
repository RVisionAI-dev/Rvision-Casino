import { useCallback, useEffect, useRef, useState } from 'react';
import {
  api,
  fetchMe,
  logoutManus,
  startManusLogin,
  type BootstrapResponse,
  type CloudUser,
} from '../lib/api';
import { generateRandomSeed } from '../lib/provablyFair';
import {
  BetRecord,
  CashierTransaction,
  LeaderboardEntry,
  RoundSettlementInput,
  UserProfile,
  roundChips,
  sanitizeString,
} from '../types/casino';

const LOCAL_PROFILE_KEY = 'casino_etoile_guest_profile_v1';
const LOCAL_BETS_KEY = 'casino_etoile_guest_bets_v1';
const LOCAL_TXS_KEY = 'casino_etoile_guest_txs_v1';
const LOCAL_SEED_KEY = 'casino_etoile_client_seed_v1';
const LOCAL_NONCE_KEY = 'casino_etoile_nonce_v1';

// Admin-only credit: new and guest wallets start at zero.
const WELCOME_CHIPS = 0;
const FAUCET_CHIPS = 2500;
const FAUCET_COOLDOWN_MS = 60 * 60 * 1000; // 1 hour

function makeGuestProfile(): UserProfile {
  return {
    uid: 'guest',
    displayName: 'Guest Player',
    email: 'guest@local',
    balance: WELCOME_CHIPS,
    totalWagered: 0,
    totalWon: 0,
    biggestWin: 0,
    gamesPlayed: 0,
    gamesWon: 0,
    lastFaucetMs: Date.now(),
  };
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export function useCasinoStore() {
  const [authReady, setAuthReady] = useState(false);
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_PROFILE_KEY);
      if (saved) return JSON.parse(saved) as UserProfile;
    } catch {
      // ignore storage errors
    }
    return makeGuestProfile();
  });

  const [bets, setBets] = useState<BetRecord[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_BETS_KEY);
      if (saved) return JSON.parse(saved) as BetRecord[];
    } catch {
      // ignore
    }
    return [];
  });

  const [transactions, setTransactions] = useState<CashierTransaction[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_TXS_KEY);
      if (saved) return JSON.parse(saved) as CashierTransaction[];
    } catch {
      // ignore
    }
    return [];
  });

  const profileRef = useRef<UserProfile>(profile);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [clientSeed, setClientSeedState] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_SEED_KEY);
      if (saved && saved.length >= 4) return saved;
    } catch {
      // ignore
    }
    const fresh = generateRandomSeed(8);
    try {
      localStorage.setItem(LOCAL_SEED_KEY, fresh);
    } catch {
      // ignore
    }
    return fresh;
  });

  const [nonce, setNonceState] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(LOCAL_NONCE_KEY));
      if (Number.isInteger(saved) && saved >= 0) return saved;
    } catch {
      // ignore
    }
    return 0;
  });

  const setClientSeed = useCallback((seed: string) => {
    const cleaned = seed.trim().slice(0, 64) || generateRandomSeed(8);
    setClientSeedState(cleaned);
    try {
      localStorage.setItem(LOCAL_SEED_KEY, cleaned);
    } catch {
      // ignore
    }
  }, []);

  const consumeNonce = useCallback((): number => {
    let current = 0;
    setNonceState((prev) => {
      current = prev;
      const next = prev + 1;
      try {
        localStorage.setItem(LOCAL_NONCE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
    return current;
  }, []);

  // Persist guest data to localStorage when not signed in
  useEffect(() => {
    if (cloudUser) return;
    try {
      localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(profile));
      localStorage.setItem(LOCAL_BETS_KEY, JSON.stringify(bets.slice(0, 80)));
      localStorage.setItem(LOCAL_TXS_KEY, JSON.stringify(transactions.slice(0, 40)));
    } catch {
      // ignore
    }
  }, [cloudUser, profile, bets, transactions]);

  const loadLeaderboard = useCallback(async () => {
    setLeaderboardLoading(true);
    try {
      const rows = await api.get<LeaderboardEntry[]>('/api/leaderboard');
      setLeaderboard(rows.slice(0, 25));
    } catch (err) {
      console.error('Leaderboard load failed:', err);
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);

  const loadCloudUserData = useCallback(async () => {
    try {
      const data = await api.get<BootstrapResponse>('/api/me/bootstrap');
      profileRef.current = data.profile;
      setProfile(data.profile);
      setBets(data.bets);
      setTransactions(data.transactions);
      setDataError(null);
    } catch (error) {
      console.error('Cloud wallet load failed:', error);
      setDataError('Could not load your cloud wallet. Please try refreshing.');
    }
  }, []);

  const applyGuestProfile = useCallback(() => {
    try {
      const saved = localStorage.getItem(LOCAL_PROFILE_KEY);
      const guest = saved ? (JSON.parse(saved) as UserProfile) : makeGuestProfile();
      profileRef.current = guest;
      setProfile(guest);
    } catch {
      const guest = makeGuestProfile();
      profileRef.current = guest;
      setProfile(guest);
    }
  }, []);

  useEffect(() => {
    loadLeaderboard();
    let active = true;
    (async () => {
      try {
        const me = await fetchMe();
        if (!active) return;
        if (me.user) {
          setCloudUser(me.user);
          setAuthReady(true);
          await loadCloudUserData();
          loadLeaderboard();
        } else {
          applyGuestProfile();
          setAuthReady(true);
        }
      } catch {
        if (!active) return;
        applyGuestProfile();
        setAuthReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadCloudUserData, loadLeaderboard, applyGuestProfile]);

  const signInWithGoogle = useCallback(async () => {
    // Manus login (Google/Microsoft/GitHub providers per project settings).
    setAuthBusy(true);
    setAuthError(null);
    startManusLogin();
  }, []);

  const authenticateWithCredentials = useCallback(
    async (_params: {
      mode: 'login' | 'register';
      method: 'username' | 'mobile';
      identifier: string;
      password: string;
      displayName?: string;
    }): Promise<boolean> => {
      setAuthError(
        'Username/mobile accounts from the previous version are not carried over. Please sign in with Manus to sync your wallet across devices.'
      );
      return false;
    },
    []
  );

  const signOutUser = useCallback(async () => {
    await logoutManus();
    setCloudUser(null);
    applyGuestProfile();
    loadLeaderboard();
  }, [applyGuestProfile, loadLeaderboard]);

  const settleRound = useCallback(
    async (input: RoundSettlementInput) => {
      const betAmount = Math.max(0.01, Math.min(1000000, roundChips(input.betAmount)));
      const payout = Math.max(0, Math.min(100000000, roundChips(input.payout)));
      const netChange = roundChips(payout - betAmount);
      const safeSummary = sanitizeString(input.summary, 160);
      const safeDetail = sanitizeString(input.resultDetail, 120);
      const safeClientSeed = sanitizeString(input.clientSeed, 64);
      const safeServerSeed = input.serverSeed.slice(0, 128);
      const safeHash = input.serverSeedHash.toLowerCase().slice(0, 64);
      const safeNonce = Math.max(0, Math.floor(input.nonce));

      const prev = profileRef.current;
      const nextBalance = Math.max(0, Math.min(1000000000, roundChips(prev.balance + netChange)));
      const finalProfile: UserProfile = {
        ...prev,
        balance: nextBalance,
        totalWagered: roundChips(prev.totalWagered + betAmount),
        totalWon: roundChips(prev.totalWon + payout),
        biggestWin: Math.max(prev.biggestWin, payout),
        gamesPlayed: prev.gamesPlayed + 1,
        gamesWon: prev.gamesWon + (input.outcome === 'win' ? 1 : 0),
      };
      profileRef.current = finalProfile;
      setProfile(finalProfile);

      const betId = makeDocId('bet');
      const betEntry: BetRecord = {
        id: betId,
        ownerId: cloudUser?.uid || 'guest',
        game: input.game,
        betAmount,
        payout,
        netChange,
        outcome: input.outcome,
        summary: safeSummary,
        serverSeedHash: safeHash,
        serverSeed: safeServerSeed,
        clientSeed: safeClientSeed,
        nonce: safeNonce,
        resultDetail: safeDetail,
        createdAtMs: Date.now(),
      };

      setBets((prevBets) => [betEntry, ...prevBets].slice(0, 60));

      if (!cloudUser) return;
      try {
        const saved = await api.post<{
          ok: boolean;
          betId: string;
          balance: number;
          gamesPlayed: number;
          gamesWon: number;
          biggestWin: number;
          turnoverDone?: number;
          turnoverRequired?: number;
          payout?: number;
          netChange?: number;
        }>('/api/me/settle', {
          game: input.game,
          betAmount,
          payout,
          outcome: input.outcome,
          summary: safeSummary,
          serverSeedHash: safeHash,
          serverSeed: safeServerSeed,
          clientSeed: safeClientSeed,
          nonce: safeNonce,
          resultDetail: safeDetail,
        });
        setBets((prevBets) =>
          prevBets.map((b) =>
            b.id === betId
              ? {
                  ...b,
                  id: saved.betId,
                  // Server is authoritative (per-game max win; games cap the shown win the same way).
                  payout: typeof saved.payout === 'number' ? saved.payout : b.payout,
                  netChange: typeof saved.netChange === 'number' ? saved.netChange : b.netChange,
                }
              : b
          )
        );
        const reconciled: UserProfile = {
          ...profileRef.current,
          balance: saved.balance,
          totalWon: roundChips(profileRef.current.totalWon + ((saved.payout ?? payout) - payout)),
          turnoverDone: typeof saved.turnoverDone === 'number' ? saved.turnoverDone : profileRef.current.turnoverDone,
          turnoverRemaining:
            typeof saved.turnoverRequired === 'number'
              ? Math.max(0, roundChips(saved.turnoverRequired - (saved.turnoverDone ?? 0)))
              : profileRef.current.turnoverRemaining,
          gamesPlayed: saved.gamesPlayed,
          gamesWon: saved.gamesWon,
          biggestWin: saved.biggestWin,
        };
        profileRef.current = reconciled;
        setProfile(reconciled);
      } catch (error) {
        console.error('Round settlement sync failed:', error);
      }
    },
    [cloudUser]
  );

  const promoClaimed = transactions.some((t) => t.type === 'promo_match_bonus');

  const claimFreeChips = useCallback(
    async (
      kind: 'daily_faucet' | 'reload_bonus' | 'promo_match_bonus' = 'daily_faucet'
    ) => {
      if (kind === 'promo_match_bonus' && promoClaimed) return;
      // Guests cannot self-credit; chips are added by the admin to registered accounts only.
      if (!cloudUser) return;
      const amount =
        kind === 'promo_match_bonus'
          ? 1000
          : kind === 'reload_bonus'
          ? 5000
          : FAUCET_CHIPS;
      const nowMs = Date.now();
      const prev = profileRef.current;
      const balanceAfter = Math.min(1000000000, roundChips(prev.balance + amount));
      const updatedProfile: UserProfile = {
        ...prev,
        balance: balanceAfter,
        lastFaucetMs: kind === 'promo_match_bonus' ? prev.lastFaucetMs : nowMs,
      };
      profileRef.current = updatedProfile;
      setProfile(updatedProfile);

      const txId = makeDocId('tx');
      const note =
        kind === 'promo_match_bonus'
          ? 'Cash In 500, Get 500 match bonus (virtual chips)'
          : kind === 'reload_bonus'
          ? 'Low-balance reload (virtual chips)'
          : 'Hourly complimentary chips';

      const newTx: CashierTransaction = {
        id: txId,
        ownerId: cloudUser?.uid || 'guest',
        type: kind,
        amount,
        balanceAfter,
        note,
        createdAtMs: nowMs,
      };
      setTransactions((prevTxs) => [newTx, ...prevTxs].slice(0, 40));

      try {
        const saved = await api.post<{ txId: string; balanceAfter: number; lastFaucetMs: number }>(
          '/api/me/claim-chips',
          { kind }
        );
        setTransactions((prevTxs) =>
          prevTxs.map((t) =>
            t.id === txId ? { ...t, id: saved.txId, balanceAfter: saved.balanceAfter } : t
          )
        );
        const reconciled: UserProfile = {
          ...profileRef.current,
          balance: saved.balanceAfter,
          lastFaucetMs: saved.lastFaucetMs,
        };
        profileRef.current = reconciled;
        setProfile(reconciled);
        loadLeaderboard();
      } catch (error) {
        console.error('Chip claim sync failed:', error);
      }
    },
    [cloudUser, promoClaimed, loadLeaderboard]
  );

  const claimCustomBonus = useCallback(
    async (rawAmount: number, rawNote: string) => {
      // Admin-only credit: no local streak/mission credit, signed-in or guest.
      if (!cloudUser) return;
      const amount = Math.max(1, Math.min(10000, Math.floor(rawAmount)));
      const note = sanitizeString(rawNote || 'Daily login streak bonus (virtual chips)', 120);
      const nowMs = Date.now();
      const prev = profileRef.current;
      const balanceAfter = Math.min(1000000000, roundChips(prev.balance + amount));
      const updatedProfile: UserProfile = { ...prev, balance: balanceAfter };
      profileRef.current = updatedProfile;
      setProfile(updatedProfile);
      const txId = makeDocId('tx');
      const newTx: CashierTransaction = {
        id: txId,
        ownerId: cloudUser?.uid || 'guest',
        type: 'daily_faucet',
        amount,
        balanceAfter,
        note,
        createdAtMs: nowMs,
      };
      setTransactions((prevTxs) => [newTx, ...prevTxs].slice(0, 40));
    },
    [cloudUser]
  );

  const applyPromoCredit = useCallback(
    (newBalance: number, amount: number, note: string) => {
      // Local-first promo credit. Promo codes redeemed via /api/me/promo-redeem
      // are credited server-side; this path only updates local display state.
      const updatedProfile: UserProfile = {
        ...profileRef.current,
        balance: roundChips(newBalance),
      };
      profileRef.current = updatedProfile;
      setProfile(updatedProfile);
      setTransactions((prevTxs) => [
        {
          id: makeDocId('tx'),
          ownerId: cloudUser?.uid || 'guest',
          type: 'daily_faucet' as const,
          amount,
          balanceAfter: roundChips(newBalance),
          note: sanitizeString(note, 120),
          createdAtMs: Date.now(),
        },
        ...prevTxs,
      ].slice(0, 40));
    },
    [cloudUser]
  );

  const canClaimFaucet =
    profile.balance < 50 || Date.now() - profile.lastFaucetMs >= FAUCET_COOLDOWN_MS;
  const faucetCooldownMinutes = Math.max(
    0,
    Math.ceil((FAUCET_COOLDOWN_MS - (Date.now() - profile.lastFaucetMs)) / 60000)
  );

  return {
    authReady,
    cloudUser,
    firebaseUser: cloudUser,
    isCloudAccount: Boolean(cloudUser),
    authBusy,
    authError,
    dataError,
    profile,
    bets,
    transactions,
    leaderboard,
    leaderboardLoading,
    clientSeed,
    nonce,
    setClientSeed,
    consumeNonce,
    signInWithGoogle,
    authenticateWithCredentials,
    signOutUser,
    settleRound,
    claimFreeChips,
    claimCustomBonus,
    applyPromoCredit,
    promoClaimed,
    canClaimFaucet,
    faucetCooldownMinutes,
    refreshLeaderboard: loadLeaderboard,
    reloadProfile: loadCloudUserData,
  };
}
