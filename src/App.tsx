import { lazy, Suspense } from 'react';
import React, { useEffect, useRef, useState } from 'react';
import {
  Gamepad2,
  Gift,
  History,
  Home,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AuthModal } from './components/AuthModal';
import { BrandLogo } from './components/BrandLogo';
import { CashierView } from './components/CashierView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FairnessView } from './components/FairnessView';
import { GameAmbience } from './components/GameAmbience';
import { HistoryView } from './components/HistoryView';
import { LeaderboardView } from './components/LeaderboardView';
import { LobbyView } from './components/LobbyView';
import { MobileAppView } from './components/MobileAppView';
import { OfflineIndicator } from './components/PWAInstallBanner';
import { PromoCashierModal } from './components/PromoCashierModal';
import {
  GAME_FRAME_ART,
  GAME_FRAME_SUBTITLES,
  PremiumGameFrame,
  categoryLabelForExtended,
  categoryLabelForGame,
  extendedFrameArt,
} from './components/PremiumGameFrame';
import { RewardsView } from './components/RewardsView';
import { TrustCenterView, TrustTab } from './components/TrustCenterView';
const BaccaratGame = lazy(() => import('./components/games/BaccaratGame').then((m) => ({ default: m.BaccaratGame })));
const BlackjackGame = lazy(() => import('./components/games/BlackjackGame').then((m) => ({ default: m.BlackjackGame })));
const BoxingKingGame = lazy(() => import('./components/games/BoxingKingGame').then((m) => ({ default: m.BoxingKingGame })));
const WheelGameRouter = lazy(() => import('./components/games/wheels/WheelRouter').then((m) => ({ default: m.WheelGameRouter })));
const ColorGame = lazy(() => import('./components/games/ColorGame').then((m) => ({ default: m.ColorGame })));
const CrashGame = lazy(() => import('./components/games/CrashGame').then((m) => ({ default: m.CrashGame })));
const DragonTigerGame = lazy(() => import('./components/games/DragonTigerGame').then((m) => ({ default: m.DragonTigerGame })));
const FishingGame = lazy(() => import('./components/games/FishingGame').then((m) => ({ default: m.FishingGame })));
const FortuneGemsGame = lazy(() => import('./components/games/FortuneGemsGame').then((m) => ({ default: m.FortuneGemsGame })));
const GoldenEmpireGame = lazy(() => import('./components/games/GoldenEmpireGame').then((m) => ({ default: m.GoldenEmpireGame })));
const HighLowGame = lazy(() => import('./components/games/HighLowGame').then((m) => ({ default: m.HighLowGame })));
const LimboGame = lazy(() => import('./components/games/LimboGame').then((m) => ({ default: m.LimboGame })));
const MahjongWaysGame = lazy(() => import('./components/games/MahjongWaysGame').then((m) => ({ default: m.MahjongWaysGame })));
const MinesGame = lazy(() => import('./components/games/MinesGame').then((m) => ({ default: m.MinesGame })));
const MoneyComingGame = lazy(() => import('./components/games/MoneyComingGame').then((m) => ({ default: m.MoneyComingGame })));
const RouletteGame = lazy(() => import('./components/games/RouletteGame').then((m) => ({ default: m.RouletteGame })));
const SuperAceGame = lazy(() => import('./components/games/SuperAceGame').then((m) => ({ default: m.SuperAceGame })));
import { useCasinoStore } from './hooks/useCasinoStore';
import { usePlatformOps } from './hooks/usePlatformOps';
import {
  PlayerPrefs,
  loadClaimedMissions,
  loadFavorites,
  loadPlayerPrefs,
  sendBrowserAlert,
  toggleFavorite,
} from './lib/community';
import {
  SyncedPlayerPrefs,
  loadCloudPlayerPrefs,
  saveCloudPlayerPrefs,
} from './lib/communityCloud';
import { ExtendedGameDef } from './lib/extendedCatalog';
import { ALL_GAME_IDS } from './lib/gameEngine';
import { GrowthPanel } from './components/GrowthPanel';
import { TRANSLATIONS } from './lib/i18n';
import { AmbienceMode, casinoAudio } from './lib/sound';
import { initTelemetry, trackEvent } from './lib/telemetry';
import {
  BetRecord,
  formatChips,
  GAME_CATEGORIES,
  GAME_LABELS,
  GameId,
  ViewTab,
} from './types/casino';

function CasinoShell() {
  const store = useCasinoStore();
  const ops = usePlatformOps(store.cloudUser, store.profile);
  const [view, setView] = useState<ViewTab>('lobby');
  const [activeExtendedGame, setActiveExtendedGame] = useState<ExtendedGameDef | null>(null);
  const [muted, setMuted] = useState(false);
  const [fxEnabled, setFxEnabled] = useState(true);
  const [verifyTarget, setVerifyTarget] = useState<BetRecord | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [promoModalOpen, setPromoModalOpen] = useState(false);
  const [trustTab, setTrustTab] = useState<TrustTab>('faq');
  const [sessionMinutes, setSessionMinutes] = useState(0);
  const [syncedPrefs, setSyncedPrefs] = useState<SyncedPlayerPrefs>(() => ({
    ...loadPlayerPrefs(),
    fcmToken: '',
    favorites: loadFavorites(),
    claimedMissions: loadClaimedMissions(),
  }));
  const prefs: PlayerPrefs = syncedPrefs;
  const prevPendingRef = useRef<number | null>(null);
  const sessionStartRef = useRef<number>(Date.now());
  const sessionWarnedRef = useRef<boolean>(false);
  const t = TRANSLATIONS[prefs.lang];

  useEffect(() => {
    initTelemetry();
  }, []);

  useEffect(() => {
    const uid = store.cloudUser?.uid;
    if (!uid) return;
    let active = true;
    loadCloudPlayerPrefs(uid).then((loaded) => {
      if (active) setSyncedPrefs(loaded);
    });
    return () => {
      active = false;
    };
  }, [store.cloudUser?.uid]);

  const handleUpdatePrefs = (
    next: PlayerPrefs,
    extras?: { fcmToken?: string; favorites?: string[]; claimedMissions?: string[] }
  ) => {
    const merged: SyncedPlayerPrefs = {
      ...syncedPrefs,
      ...next,
      fcmToken: extras?.fcmToken ?? syncedPrefs.fcmToken,
      favorites: extras?.favorites ?? syncedPrefs.favorites,
      claimedMissions: extras?.claimedMissions ?? syncedPrefs.claimedMissions,
    };
    setSyncedPrefs(merged);
    saveCloudPlayerPrefs(store.cloudUser?.uid, merged);
  };

  const handleToggleFavorite = (key: string) => {
    const nextLocal = toggleFavorite(key);
    const nextFavs = store.cloudUser?.uid
      ? syncedPrefs.favorites.includes(key)
        ? syncedPrefs.favorites.filter((k) => k !== key)
        : [key, ...syncedPrefs.favorites]
      : nextLocal;
    handleUpdatePrefs(prefs, { favorites: nextFavs });
  };

  useEffect(() => {
    const id = window.setInterval(() => {
      const mins = Math.floor((Date.now() - sessionStartRef.current) / 60000);
      setSessionMinutes(mins);
      if (!sessionWarnedRef.current && mins > 0) {
        try {
          const raw = window.localStorage.getItem('rvision_responsible_play_v1');
          if (raw) {
            const parsed = JSON.parse(raw) as { sessionLimitMin?: number };
            if (parsed.sessionLimitMin && mins >= parsed.sessionLimitMin) {
              sessionWarnedRef.current = true;
              setToast(`Responsible Play reminder: you've played ${mins} minutes this session.`);
              window.setTimeout(() => setToast(null), 5000);
            }
          }
        } catch {
          // ignore storage errors
        }
      }
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  };

  const isInGame = ALL_GAME_IDS.includes(view as GameId);
  const ambienceMode: AmbienceMode =
    view === 'extended_game' && activeExtendedGame
      ? activeExtendedGame.category === 'tables' ||
        activeExtendedGame.category === 'fishing' ||
        activeExtendedGame.category === 'arcade'
        ? activeExtendedGame.category
        : 'slots'
      : isInGame
      ? GAME_CATEGORIES[view as GameId]
      : 'off';

  useEffect(() => {
    casinoAudio.startAmbience(ambienceMode);
    return () => {
      casinoAudio.stopAmbience();
    };
  }, [ambienceMode]);

  // Browsers block audio before the first gesture — start the music bed
  // (and resume the Web Audio context) on the first tap/click/key press.
  useEffect(() => {
    const unlock = () => casinoAudio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const pendingDepositCount = (ops.isAdmin ? ops.allRequests : ops.myRequests).filter(
    (r) => r.status === 'pending' && r.type === 'deposit'
  ).length;

  useEffect(() => {
    if (prevPendingRef.current !== null && pendingDepositCount > prevPendingRef.current) {
      casinoAudio.notification();
      if (prefs.browserAlerts) {
        sendBrowserAlert(
          'Rvision Casino — Pending Deposit',
          `You have ${pendingDepositCount} pending deposit request(s).`
        );
      }
    }
    prevPendingRef.current = pendingDepositCount;
  }, [pendingDepositCount, prefs.browserAlerts]);

  // Keep Admin panel hidden from non-admin accounts while allowing #admin for verified admins
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const checkHash = () => {
      const wantsAdmin =
        window.location.hash === '#admin' ||
        new URLSearchParams(window.location.search).get('panel') === 'admin';
      if (wantsAdmin && ops.isAdmin) {
        setView('admin');
      }
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, [ops.isAdmin]);

  useEffect(() => {
    if (view === 'admin' && !ops.isAdmin) {
      setView('lobby');
    }
  }, [view, ops.isAdmin]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    casinoAudio.setMuted(next);
    if (!next && ambienceMode !== 'off') {
      casinoAudio.startAmbience(ambienceMode);
    }
  };

  // Admin-only credit mode: every player-initiated credit is off; admin credits still work.
  const selfCredit = ops.platformSettings.selfCreditEnabled === true;
  const effectiveSettings = {
    ...ops.platformSettings,
    promo500Enabled: ops.platformSettings.depositBonusEnabled,
  };
  const canClaimFaucet = selfCredit && store.canClaimFaucet;

  const handleClaimChips = async () => {
    if (!selfCredit) {
      showToast('Chips are added by the admin only. Open Deposit to request chips.');
      return;
    }
    if (!canClaimFaucet) {
      showToast(`Next complimentary refill in ${store.faucetCooldownMinutes} minutes.`);
      return;
    }
    const kind = store.profile.balance < 50 ? 'reload_bonus' : 'daily_faucet';
    await store.claimFreeChips(kind);
    casinoAudio.win();
    showToast(
      kind === 'reload_bonus'
        ? '+5,000 reload virtual chips added.'
        : `+${formatChips(ops.platformSettings.hourlyFaucetChips)} complimentary virtual chips added.`
    );
  };

  const handleClaimPromo500 = async () => {
    if (!selfCredit) {
      showToast('Bonuses are off — chips are added by the admin only.');
      return;
    }
    if (!ops.platformSettings.promo500Enabled) {
      showToast('Cash In 500, Get 500 offer is temporarily paused.');
      return;
    }
    if (store.promoClaimed) {
      showToast('Cash In 500, Get 500 bonus already claimed.');
      return;
    }
    await store.claimFreeChips('promo_match_bonus');
    casinoAudio.jackpot();
    showToast('Cash In 500, Get 500 credited: +1,000 virtual chips.');
    setPromoModalOpen(false);
  };

  const handleNeedChips = () => {
    if (!selfCredit) {
      showToast('Out of chips? Open Deposit to send a chip request — the admin credits your wallet.');
      setView('cashier');
      return;
    }
    if (!store.promoClaimed && ops.platformSettings.promo500Enabled) {
      setPromoModalOpen(true);
    } else if (store.canClaimFaucet) {
      handleClaimChips();
    } else {
      showToast('Low virtual chips — visit Deposit or wait for refill.');
    }
  };

  const handleVerifyBet = (bet: BetRecord) => {
    setVerifyTarget(bet);
    setView('fairness');
  };

  const currentGamePaused = isInGame && ops.gameConfigs[view as GameId]?.enabled === false;

  const gameProps = {
    balance: store.profile.balance,
    clientSeed: store.clientSeed,
    consumeNonce: store.consumeNonce,
    onSettleRound: store.settleRound,
    onNeedChips: handleNeedChips,
  };

  return (
    <div className="min-h-screen bg-[#0C100F] text-[#F4F1EA] flex flex-col pb-16 md:pb-0 relative overflow-x-hidden">
      <GameAmbience mode={ambienceMode} enabled={fxEnabled && ambienceMode !== 'off'} />
      {/* Strictly 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 bg-[#0C100F]/92 backdrop-blur-md border-b border-[#F4F1EA]/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            onClick={() => setView('lobby')}
            className="whitespace-nowrap shrink-0"
            aria-label="Rvision Casino Home"
          >
            <BrandLogo size="md" />
          </button>

          {/* Zone 2: Concise single-line text nav links (Admin hidden for regular players) */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#9BA59E]">
            {(
              [
                { id: 'lobby', label: t.navLobby },
                { id: 'cashier', label: t.navDeposit },
                { id: 'fairness', label: t.navFairness },
                { id: 'app', label: t.navApp },
                ...(ops.isAdmin
                  ? [
                      {
                        id: 'admin' as const,
                        label: pendingDepositCount > 0 ? `${t.navAdmin} (${pendingDepositCount})` : t.navAdmin,
                      },
                    ]
                  : []),
              ] as Array<{ id: ViewTab; label: string }>
            ).map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setView(item.id)}
                  className={`transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b ${
                    active
                      ? 'text-[#F4F1EA] border-[#C9A25B]'
                      : 'border-transparent hover:text-[#F4F1EA]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            {store.isCloudAccount ? (
              <button
                onClick={store.signOutUser}
                className="px-4 py-2 rounded-lg bg-[#1A221F] border border-[#C9A25B]/40 text-xs font-semibold text-[#F4F1EA] hover:border-[#C9A25B] transition-colors whitespace-nowrap shrink-0 font-mono tabular-nums"
                title="Sign out"
              >
                {formatChips(store.profile.balance)} · Out
              </button>
            ) : (
              <button
                onClick={() => setAuthModalOpen(true)}
                disabled={store.authBusy}
                className="px-4 py-2 rounded-lg bg-[#C9A25B] text-[#0C100F] text-xs font-semibold hover:bg-[#D6B370] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {store.authBusy ? 'Signing In…' : t.signIn}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Global Admin Notice Banner */}
      {ops.platformSettings.maintenanceBanner && (
        <div className="bg-[#341D0E] border-b border-[#C9A25B]/35 px-4 py-2 text-center text-xs text-[#F5DC8E]">
          {ops.platformSettings.maintenanceBanner}
        </div>
      )}

      {/* Main Content */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Compact Game Switcher & Utility Toolbar when playing a game */}
        {isInGame && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#131917] border border-[#F4F1EA]/8 overflow-x-auto max-w-full">
              {ALL_GAME_IDS.map((gid) => (
                <button
                  key={gid}
                  onClick={() => setView(gid)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    view === gid
                      ? 'bg-[#C9A25B] text-[#0C100F]'
                      : 'text-[#9BA59E] hover:text-[#F4F1EA]'
                  }`}
                >
                  {GAME_LABELS[gid]}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setPromoModalOpen(true)}
                className="px-3 py-1.5 rounded-md bg-[#341D0E] border border-[#C9A25B]/55 text-xs font-semibold text-[#F5DC8E] hover:brightness-110 transition-all inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Gift className="w-3.5 h-3.5" />
                Deposit
              </button>
              {canClaimFaucet && (
                <button
                  onClick={handleClaimChips}
                  className="px-3 py-1.5 rounded-md bg-[#1A221F] border border-[#C9A25B]/35 text-xs font-medium text-[#C9A25B] hover:bg-[#C9A25B] hover:text-[#0C100F] transition-colors whitespace-nowrap"
                >
                  + Free Chips
                </button>
              )}
              <button
                onClick={() => setFxEnabled((v) => !v)}
                className={`p-2 rounded-md border transition-colors ${
                  fxEnabled
                    ? 'bg-[#1A221F] border-[#C9A25B]/40 text-[#C9A25B]'
                    : 'bg-[#131917] border-[#F4F1EA]/10 text-[#9BA59E] hover:text-[#F4F1EA]'
                }`}
                aria-label={fxEnabled ? 'Disable background effects' : 'Enable background effects'}
                title={fxEnabled ? 'Background FX On' : 'Background FX Off'}
              >
                <Sparkles className="w-4 h-4" />
              </button>
              <button
                onClick={handleToggleMute}
                className="p-2 rounded-md bg-[#131917] border border-[#F4F1EA]/10 text-[#9BA59E] hover:text-[#F4F1EA] transition-colors"
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                title={muted ? 'Audio Muted' : 'Audio On'}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        {(store.authError || store.dataError || ops.opsError) && (
          <div className="mb-4 rounded-lg bg-[#B92B27]/20 border border-[#B92B27]/50 px-4 py-2.5 text-xs text-[#FCA5A5]">
            {store.authError || store.dataError || ops.opsError}
          </div>
        )}

        {currentGamePaused && (
          <div className="rounded-2xl border border-[#B92B27]/40 bg-[#1B1212] p-10 text-center flex flex-col items-center gap-4">
            <h2 className="font-display text-3xl font-semibold text-[#F4F1EA]">
              {GAME_LABELS[view as GameId]} is Temporarily Paused
            </h2>
            <p className="text-sm text-[#9BA59E] max-w-md">
              This game is temporarily undergoing maintenance. Choose another game from the Lobby.
            </p>
            <button
              onClick={() => setView('lobby')}
              className="px-5 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold"
            >
              Return to Lobby
            </button>
          </div>
        )}

        {view === 'lobby' && (
          <LobbyView
            profile={store.profile}
            promoClaimed={store.promoClaimed}
            targetRtp={ops.platformSettings.targetRtp ?? 96.5}
            gameConfigs={ops.gameConfigs}
            extras={
              <GrowthPanel
                isSignedIn={store.isCloudAccount}
                settings={ops.platformSettings}
                onOpenCashier={() => setView('cashier')}
                onNotify={showToast}
                onProfileChanged={store.reloadProfile}
              />
            }
            onSelectGame={(g) => {
              trackEvent('game_open', { game: g });
              setView(g);
            }}
            onSelectExtendedGame={(g) => {
              trackEvent('game_open', { game: g.slug, category: g.category });
              setActiveExtendedGame(g);
              setView('extended_game');
            }}
            onOpenFairness={() => setView('fairness')}
            onOpenPromo={() => setView('cashier')}
            onOpenLeaderboard={() => setView('leaderboard')}
            onOpenHistory={() => setView('history')}
            onOpenRewards={() => setView('rewards')}
            onOpenTrust={(tab = 'faq') => {
              setTrustTab(tab);
              setView('trust');
            }}
            onOpenApp={() => setView('app')}
            onClaimChips={handleClaimChips}
            canClaimFaucet={canClaimFaucet}
            selfCreditEnabled={selfCredit}
            faucetCooldownMinutes={store.faucetCooldownMinutes}
            lang={prefs.lang}
            favorites={syncedPrefs.favorites}
            onToggleFavorite={handleToggleFavorite}
          />
        )}

        {view === 'extended_game' && activeExtendedGame && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setFxEnabled((v) => !v)}
                className={`p-2 rounded-md border transition-colors ${
                  fxEnabled
                    ? 'bg-[#1A221F] border-[#C9A25B]/40 text-[#C9A25B]'
                    : 'bg-[#131917] border-[#F4F1EA]/10 text-[#9BA59E] hover:text-[#F4F1EA]'
                }`}
                aria-label={fxEnabled ? 'Disable background effects' : 'Enable background effects'}
                title={fxEnabled ? 'Background FX On' : 'Background FX Off'}
              >
                <Sparkles className="w-4 h-4" />
              </button>
              <button
                onClick={handleToggleMute}
                className="p-2 rounded-md bg-[#131917] border border-[#F4F1EA]/10 text-[#9BA59E] hover:text-[#F4F1EA] transition-colors"
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                title={muted ? 'Audio Muted' : 'Audio On'}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
            <PremiumGameFrame
              title={activeExtendedGame.title}
              subtitle={`${activeExtendedGame.provider} · Max win ${activeExtendedGame.maxMult}`}
              image={extendedFrameArt(activeExtendedGame)}
              categoryLabel={categoryLabelForExtended(activeExtendedGame)}
            >
              <Suspense fallback={<p className="p-6 text-center">Loading game…</p>}><WheelGameRouter
                game={activeExtendedGame}
                balance={store.profile.balance}
                maxWin={ops.gameConfigs[activeExtendedGame.baseGameId]?.maxWin ?? 0}
                targetRtp={ops.platformSettings.targetRtp ?? 96.5}
                clientSeed={store.clientSeed}
                consumeNonce={store.consumeNonce}
                onSettleRound={store.settleRound}
                onNeedChips={handleNeedChips}
                onOpenDeposit={() => setPromoModalOpen(true)}
                onBack={() => setView('lobby')}
              /></Suspense>
            </PremiumGameFrame>
          </div>
        )}

        {!currentGamePaused && isInGame && (
          <PremiumGameFrame
            title={GAME_LABELS[view as GameId]}
            subtitle={GAME_FRAME_SUBTITLES[view as GameId]}
            image={GAME_FRAME_ART[view as GameId]}
            categoryLabel={categoryLabelForGame(view as GameId)}
          >
            {view === 'super_ace' && <Suspense fallback={<p className="p-6 text-center">Loading game…</p>}><SuperAceGame {...gameProps} /></Suspense>}
            {view === 'fortune_gems' && <Suspense fallback={<p className="p-6 text-center">Loading game…</p>}><FortuneGemsGame {...gameProps} /></Suspense>}
            {view === 'money_coming' && <Suspense fallback={<p className="p-6 text-center">Loading game…</p>}><MoneyComingGame {...gameProps} /></Suspense>}
            {view === 'boxing_king' && <Suspense fallback={<p className="p-6 text-center">Loading game…</p>}><BoxingKingGame {...gameProps} /></Suspense>}
            {view === 'golden_empire' && <Suspense fallback={<p className="p-6 text-center">Loading game…</p>}><GoldenEmpireGame {...gameProps} /></Suspense>}
            {view === 'mines' && <Suspense fallback={<p className="p-6 text-center">Loading game…</p>}><MinesGame {...gameProps} /></Suspense>}
            {view === 'crash' && <Suspense fallback={<p className="p-6 text-center">Loading game…</p>}><CrashGame {...gameProps} /></Suspense>}
            {view === 'limbo' && <Suspense fallback={<p className="p-6 text-center">Loading game…</p>}><LimboGame {...gameProps} /></Suspense>}
            {view === 'mahjong_ways' && <Suspense fallback={<p className="p-6 text-center">Loading game…</p>}><MahjongWaysGame {...gameProps} /></Suspense>}
            {view === 'dragon_tiger' && <Suspense fallback={<p className="p-6 text-center">Loading game…</p>}><DragonTigerGame {...gameProps} /></Suspense>}
            {view === 'fishing' && <Suspense fallback={<p className="p-6 text-center">Loading game…</p>}><FishingGame {...gameProps} /></Suspense>}
            {view === 'color_game' && <Suspense fallback={<p className="p-6 text-center">Loading game…</p>}><ColorGame {...gameProps} /></Suspense>}
            {view === 'blackjack' && <Suspense fallback={<p className="p-6 text-center">Loading game…</p>}><BlackjackGame {...gameProps} /></Suspense>}
            {view === 'roulette' && <Suspense fallback={<p className="p-6 text-center">Loading game…</p>}><RouletteGame {...gameProps} /></Suspense>}
            {view === 'baccarat' && <Suspense fallback={<p className="p-6 text-center">Loading game…</p>}><BaccaratGame {...gameProps} /></Suspense>}
            {view === 'highlow' && <Suspense fallback={<p className="p-6 text-center">Loading game…</p>}><HighLowGame {...gameProps} /></Suspense>}
          </PremiumGameFrame>
        )}

        {view === 'cashier' && (
          <CashierView
            balance={store.profile.balance}
            turnover={
              (store.profile.turnoverRequired ?? 0) > 0
                ? {
                    required: store.profile.turnoverRequired ?? 0,
                    done: store.profile.turnoverDone ?? 0,
                    bonus: store.profile.bonusBalance ?? 0,
                  }
                : null
            }
            isCloudAccount={store.isCloudAccount}
            promoClaimed={store.promoClaimed}
            canClaimFaucet={canClaimFaucet}
            faucetCooldownMinutes={store.faucetCooldownMinutes}
            settings={effectiveSettings}
            requests={ops.myRequests}
            transactions={store.transactions}
            onClaimPromo500={handleClaimPromo500}
            onClaimFaucet={handleClaimChips}
            onSubmitRequest={ops.submitCashierRequest}
            onOpenAuth={() => setAuthModalOpen(true)}
            onNotify={showToast}
          />
        )}

        {view === 'leaderboard' && (
          <LeaderboardView
            entries={store.leaderboard}
            loading={store.leaderboardLoading}
            currentUid={store.cloudUser?.uid}
            onRefresh={store.refreshLeaderboard}
            onSignIn={() => setAuthModalOpen(true)}
            isCloudAccount={store.isCloudAccount}
          />
        )}

        {view === 'history' && (
          <HistoryView
            bets={store.bets}
            transactions={store.transactions}
            onVerifyBet={handleVerifyBet}
          />
        )}

        {view === 'fairness' && (
          <FairnessView
            clientSeed={store.clientSeed}
            nonce={store.nonce}
            onChangeClientSeed={(seed) => {
              store.setClientSeed(seed);
              showToast('Client seed updated.');
            }}
            selectedBet={verifyTarget}
          />
        )}

        {view === 'rewards' && (
          <RewardsView
            uid={store.cloudUser?.uid}
            isAdmin={ops.isAdmin}
            profile={store.profile}
            isCloudAccount={store.isCloudAccount}
            leaderboard={store.leaderboard}
            prefs={prefs}
            claimedMissions={syncedPrefs.claimedMissions}
            onUpdatePrefs={handleUpdatePrefs}
            onClaimStreakBonus={store.claimCustomBonus}
            onPromoCredited={store.applyPromoCredit}
            selfCreditEnabled={selfCredit}
            onNotify={(msg) => {
              casinoAudio.win();
              showToast(msg);
            }}
          />
        )}

        {view === 'trust' && (
          <TrustCenterView
            uid={store.cloudUser?.uid}
            initialTab={trustTab}
            targetRtp={ops.platformSettings.targetRtp ?? 96.5}
            sessionMinutes={sessionMinutes}
            totalWageredToday={store.profile.totalWagered}
            displayName={store.profile.displayName}
            lang={prefs.lang}
            onNotify={showToast}
          />
        )}

        {view === 'app' && <MobileAppView />}

        {view === 'admin' && ops.isAdmin && (
          <AdminDashboardView
            isAdmin={ops.isAdmin}
            isCloudAccount={store.isCloudAccount}
            currentProfile={store.profile}
            allUsers={ops.allUsers}
            allRequests={ops.allRequests}
            localRequests={ops.myRequests}
            gameConfigs={ops.gameConfigs}
            platformSettings={ops.platformSettings}
            auditLogs={ops.auditLogs}
            overview={ops.adminOverview}
            loading={ops.opsLoading}
            onRefresh={ops.refreshAdminData}
            onReviewRequest={ops.reviewCashierRequest}
            onAdjustBalance={ops.adjustUserBalance}
            onUpdateGameConfig={ops.updateGameConfig}
            onUpdateSettings={ops.updatePlatformSettings}
            onSetPlayerStatus={ops.setPlayerStatus}
            onRefreshOverview={ops.refreshAdminOverview}
            onOpenAuth={() => setAuthModalOpen(true)}
            onNotify={showToast}
            adminEvents={ops.adminEvents}
            notifyEnabled={ops.notifyEnabled}
            onSetNotifications={(on) => void ops.setNotifications(on)}
          />
        )}
      </main>

      {/* Mobile Android Thumb-Zone Bottom Tab Bar (56px, keeps aggregate sticky ≤ 15%) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#0C100F]/95 backdrop-blur-md border-t border-[#F4F1EA]/12 grid grid-cols-5 items-center"
      >
        {(
          [
            { id: 'lobby', label: 'Lobby', icon: Home },
            { id: 'super_ace', label: 'Play', icon: Gamepad2 },
            { id: 'cashier', label: 'Deposit', icon: Wallet },
            ops.isAdmin
              ? { id: 'app', label: 'App', icon: Smartphone }
              : { id: 'history', label: 'History', icon: History },
            ops.isAdmin
              ? { id: 'admin', label: 'Admin', icon: ShieldCheck }
              : { id: 'app', label: 'App', icon: Smartphone },
          ] as Array<{ id: ViewTab; label: string; icon: React.FC<{ className?: string }> }>
        ).map((item) => {
          const Icon = item.icon;
          const active = item.id === 'super_ace' ? isInGame : view === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setView(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                active ? 'text-[#C9A25B]' : 'text-[#9BA59E]'
              }`}
            >
              <span className="relative">
                <Icon className="w-4 h-4" />
                {item.id === 'admin' && pendingDepositCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#B92B27] text-[#F4F1EA] text-[9px] font-mono leading-[14px] text-center">
                    {pendingDepositCount > 9 ? '9+' : pendingDepositCount}
                  </span>
                )}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <AuthModal
        open={authModalOpen}
        busy={store.authBusy}
        error={store.authError}
        onClose={() => setAuthModalOpen(false)}
        onGoogleSignIn={store.signInWithGoogle}
        onCredentialAuth={store.authenticateWithCredentials}
      />

      <PromoCashierModal
        open={promoModalOpen}
        balance={store.profile.balance}
        isCloudAccount={store.isCloudAccount}
        promoClaimed={store.promoClaimed}
        canClaimFaucet={canClaimFaucet}
        faucetCooldownMinutes={store.faucetCooldownMinutes}
        settings={effectiveSettings}
        onClose={() => setPromoModalOpen(false)}
        onClaimPromo500={handleClaimPromo500}
        onClaimFaucet={handleClaimChips}
        onSubmitDepositRequest={ops.submitCashierRequest}
        onOpenAuth={() => setAuthModalOpen(true)}
        onNotify={showToast}
      />

      <OfflineIndicator />

      {/* Quiet Toast */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-lg bg-[#1A221F] border border-[#C9A25B]/50 text-xs font-medium text-[#F4F1EA] shadow-2xl whitespace-nowrap">
          {toast}
        </div>
      )}

      {/* Quiet Footer */}
      <footer className="relative z-10 border-t border-[#F4F1EA]/8 py-6 mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col items-center gap-3 text-xs text-[#9BA59E]">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center">
            <span className="inline-flex items-center justify-center rounded-full border-2 border-[#B92B27] px-1.5 py-0.5 text-[10px] font-bold text-[#FCA5A5]">18+</span>
            <span>{t.footerDisclaimer}</span>
            <span aria-hidden="true">·</span>
            <span>Virtual chips only — no real-money gambling. Play responsibly.</span>
            <span aria-hidden="true">·</span>
            <span>Provably fair rounds, verifiable in History.</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <button onClick={() => setView('rewards')} className="hover:text-[#F4F1EA]">
              Rewards & VIP
            </button>
            <button onClick={() => setView('leaderboard')} className="hover:text-[#F4F1EA]">
              Leaderboard
            </button>
            <button onClick={() => setView('history')} className="hover:text-[#F4F1EA]">
              History
            </button>
            <button onClick={() => setView('fairness')} className="hover:text-[#F4F1EA]">
              {t.navFairness}
            </button>
            <button
              onClick={() => {
                setTrustTab('faq');
                setView('trust');
              }}
              className="hover:text-[#F4F1EA]"
            >
              Support & FAQ
            </button>
            <button
              onClick={() => {
                setTrustTab('responsible');
                setView('trust');
              }}
              className="hover:text-[#F4F1EA]"
            >
              Responsible Play
            </button>
            <button
              onClick={() => {
                setTrustTab('terms');
                setView('trust');
              }}
              className="hover:text-[#F4F1EA]"
            >
              Terms & Privacy
            </button>
            <button
              type="button"
              onClick={() =>
                handleUpdatePrefs({
                  ...prefs,
                  lang: prefs.lang === 'en' ? 'tl' : 'en',
                })
              }
              aria-label="Toggle language between English and Tagalog"
              className="px-2 py-0.5 rounded border border-[#F4F1EA]/15 bg-[#131917] font-mono text-[11px] text-[#F4F1EA] hover:border-[#C9A25B]/60 transition-colors"
            >
              <span className={prefs.lang === 'en' ? 'text-[#C9A25B] font-semibold' : 'text-[#9BA59E]'}>
                EN
              </span>
              <span className="mx-1 text-[#9BA59E]">|</span>
              <span className={prefs.lang === 'tl' ? 'text-[#C9A25B] font-semibold' : 'text-[#9BA59E]'}>
                TL
              </span>
            </button>
            <span>
              {store.isCloudAccount
                ? `Synced as ${store.profile.displayName}`
                : 'Guest mode'}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CasinoShell />
    </ErrorBoundary>
  );
}
