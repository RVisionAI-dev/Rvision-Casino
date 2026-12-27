import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className={`inline-flex items-center gap-1.5 rounded-lg bg-[#1A221F] border border-[#C9A25B]/50 text-[#F5DC8E] font-semibold hover:bg-[#C9A25B] hover:text-[#0C100F] transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-5 py-2.5 text-sm'
        }`}
      >
        <Download className="w-3.5 h-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9A25B]/40 px-3 py-1.5 text-xs font-medium text-[#F5DC8E] hover:bg-[#1A221F] whitespace-nowrap shrink-0"
        >
          <Smartphone className="w-3.5 h-3.5" />
          Add to iOS
        </button>
        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[#131917] border border-[#C9A25B]/40 p-6 shadow-2xl">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-2xl font-semibold text-[#F4F1EA]">
                  Install on iPhone / iPad
                </h3>
                <button onClick={() => setShowGuide(false)} className="text-[#9BA59E] hover:text-[#F4F1EA]">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="text-sm text-[#E4DFD4]/85 space-y-2 list-decimal list-inside">
                <li>Tap the <strong>Share</strong> button in Safari.</li>
                <li>Select <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> to launch full screen.</li>
              </ol>
              <button
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#C9A25B] py-2.5 text-sm font-semibold text-[#0C100F]"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#B45309] border border-[#FDE68A]/40 px-3.5 py-2 text-xs font-medium text-[#FFFBEB] shadow-lg">
      <WifiOff className="w-3.5 h-3.5" />
      Offline Mode — cached app shell active
    </div>
  );
};
