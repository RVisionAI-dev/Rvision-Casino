import React from 'react';
import {
  CheckCircle2,
  Download,
  ShieldCheck,
  Smartphone,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const MobileAppView: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, swReady, install } = usePWAInstall();
  const isOnline = useOnlineStatus();

  const checks = [
    {
      label: 'Web App Manifest & Icons',
      detail: '192px, 512px, and maskable Android PNG assets ready',
      ok: true,
    },
    {
      label: 'Offline Service Worker',
      detail: swReady
        ? 'Registered and caching shell & font assets'
        : 'Preparing service worker cache on next navigation',
      ok: swReady,
    },
    {
      label: 'Network Status',
      detail: isOnline ? 'Online · cloud wallet sync ready' : 'Offline · cached shell active',
      ok: isOnline,
    },
    {
      label: 'Launch Mode',
      detail: isInstalled ? 'Running standalone full-screen' : 'Running inside web browser',
      ok: isInstalled,
    },
  ];

  return (
    <div className="flex flex-col gap-10">
      {/* Hero Split */}
      <section className="rounded-2xl border border-[#C9A25B]/35 bg-gradient-to-br from-[#131917] via-[#0E1815] to-[#0C100F] p-7 sm:p-10 grid md:grid-cols-[1.2fr_auto] gap-8 items-center">
        <div className="flex flex-col gap-4 max-w-xl">
          <div className="text-xs text-[#C9A25B] tracking-wide">
            Android & Mobile Web App · Installable PWA
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F4F1EA] leading-tight headline-balance">
            Rvision Casino on your Home Screen.
          </h1>
          <p className="text-sm text-[#E4DFD4]/80 leading-relaxed">
            Install Rvision Casino directly onto Android or iOS for instant full-screen launch, thumb-zone bottom navigation, offline app shell caching, and cloud-synced virtual chip wallets—with no external APK sideloading required.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {isInstalled ? (
              <div className="inline-flex items-center gap-2 text-sm font-medium text-[#6EE7B7]">
                <CheckCircle2 className="w-4 h-4" />
                Already installed as a standalone app
              </div>
            ) : isInstallable ? (
              <button
                onClick={install}
                className="px-6 py-3 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] transition-colors inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Install Android App
              </button>
            ) : (
              <div className="text-xs text-[#F5DC8E]">
                {isIOS
                  ? 'On iOS Safari, tap Share → Add to Home Screen.'
                  : isAndroid
                  ? 'On Android Chrome, open browser menu (⋮) → Install app.'
                  : 'Open in Chrome/Edge on Android or desktop to trigger one-tap installation.'}
              </div>
            )}
          </div>
        </div>

        {/* Crisp Brand Icon Preview */}
        <div className="flex flex-col items-center gap-3 shrink-0">
          <img
            src="/pwa-192x192.png"
            alt="Rvision Casino Android App Icon"
            className="w-28 h-28 sm:w-36 sm:h-36 rounded-3xl border border-[#C9A25B]/45 shadow-2xl"
          />
          <span className="text-xs text-[#9BA59E]">Rvision · Standalone</span>
        </div>
      </section>

      {/* Install Instructions Split */}
      <section className="grid md:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 p-6 flex flex-col gap-3">
          <div className="flex items-center gap-2 text-[#C9A25B]">
            <Smartphone className="w-5 h-5" />
            <h2 className="font-display text-2xl font-semibold text-[#F4F1EA]">
              Android Installation
            </h2>
          </div>
          <ol className="text-sm text-[#E4DFD4]/80 space-y-2.5 list-decimal list-inside leading-relaxed">
            <li>Open this site in <strong>Google Chrome</strong> on your Android device.</li>
            <li>Tap <strong>Install Android App</strong> above, or tap the browser menu (<strong>⋮</strong>).</li>
            <li>Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
            <li>Launch <strong>Rvision</strong> from your app drawer in full-screen portrait mode.</li>
          </ol>
        </div>

        <div className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 p-6 flex flex-col gap-3">
          <div className="flex items-center gap-2 text-[#C9A25B]">
            <ShieldCheck className="w-5 h-5" />
            <h2 className="font-display text-2xl font-semibold text-[#F4F1EA]">
              iPhone & iPad (Safari)
            </h2>
          </div>
          <ol className="text-sm text-[#E4DFD4]/80 space-y-2.5 list-decimal list-inside leading-relaxed">
            <li>Open this site in <strong>Safari</strong> on iPhone or iPad.</li>
            <li>Tap the <strong>Share</strong> icon in the bottom toolbar.</li>
            <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
            <li>Tap <strong>Add</strong> in the upper right corner to finish.</li>
          </ol>
        </div>
      </section>

      {/* Live App Readiness Diagnostics */}
      <section className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 overflow-hidden">
        <div className="px-6 py-4 border-b border-[#F4F1EA]/10 flex items-center justify-between">
          <h2 className="font-display text-2xl font-semibold text-[#F4F1EA]">
            Device Readiness
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-[#9BA59E]">
            {isOnline ? <Wifi className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <WifiOff className="w-3.5 h-3.5 text-[#FCA5A5]" />}
            {isOnline ? 'Connected' : 'Offline'}
          </span>
        </div>
        <div className="divide-y divide-[#F4F1EA]/6">
          {checks.map((c) => (
            <div key={c.label} className="px-6 py-3.5 flex items-center justify-between gap-4 text-sm">
              <div>
                <div className="font-medium text-[#F4F1EA]">{c.label}</div>
                <div className="text-xs text-[#9BA59E]">{c.detail}</div>
              </div>
              <span
                className={`text-xs font-mono shrink-0 ${
                  c.ok ? 'text-[#6EE7B7]' : 'text-[#F5DC8E]'
                }`}
              >
                {c.ok ? 'Ready' : 'Pending'}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
