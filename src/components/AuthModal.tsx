import React from 'react';
import { ShieldCheck, X } from 'lucide-react';

interface Props {
  open: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onCredentialAuth: (params: {
    mode: 'login' | 'register';
    method: 'username' | 'mobile';
    identifier: string;
    password: string;
    displayName?: string;
  }) => Promise<boolean>;
}

export const AuthModal: React.FC<Props> = ({
  open,
  busy,
  error,
  onClose,
  onGoogleSignIn,
  onCredentialAuth: _onCredentialAuth,
}) => {
  const [localError, setLocalError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) setLocalError(null);
  }, [open]);

  if (!open) return null;

  const inFrame = typeof window !== 'undefined' && window.self !== window.top;
  const activeError = localError || error;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#131917] border border-[#C9A25B]/35 shadow-2xl overflow-hidden">
        <div className="px-6 py-5 border-b border-[#F4F1EA]/10 flex items-center justify-between">
          <div>
            <h2 id="auth-modal-title" className="font-display text-3xl font-semibold text-[#F4F1EA]">
              Sign In
            </h2>
            <p className="text-xs text-[#9BA59E] mt-0.5">
              Unlock your Cash In 500, Get 500 virtual-chip welcome offer
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9BA59E] hover:text-[#F4F1EA] hover:bg-[#1A221F] transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 flex flex-col gap-5">
          <p className="text-sm text-[#F4F1EA]/85 leading-relaxed">
            Sign in to sync your virtual-chip wallet, bets, and rewards across devices.
            Your first sign-in includes a 10,000-chip welcome bankroll.
          </p>

          {activeError && (
            <div className="rounded-lg bg-[#B92B27]/20 border border-[#B92B27]/45 px-3.5 py-2.5 text-xs text-[#FCA5A5] leading-relaxed">
              {activeError}
            </div>
          )}

          {inFrame ? (
            <div className="rounded-lg bg-[#1A221F] border border-[#C9A25B]/35 px-4 py-3.5 text-xs text-[#F4F1EA]/90 leading-relaxed">
              <span className="font-semibold text-[#F5DC8E]">Open in a new tab to sign in.</span>{' '}
              Sign-in pages can’t load inside the embedded preview. Open this site in a new
              browser tab, then tap Sign In again — or keep playing as a guest here.
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setLocalError(null);
                await onGoogleSignIn();
              }}
              className="w-full py-3 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] disabled:opacity-60 transition-colors"
            >
              {busy ? 'Redirecting to sign-in…' : 'Sign In with Manus'}
            </button>
          )}

          <div className="flex items-start gap-2.5 rounded-lg bg-[#0C100F] border border-[#F4F1EA]/10 px-4 py-3">
            <ShieldCheck className="w-4 h-4 text-[#C9A25B] shrink-0 mt-0.5" />
            <p className="text-[11px] text-[#9BA59E] leading-relaxed">
              Accounts from the previous version (username/mobile passwords) are not carried
              over — please sign in fresh. You can keep playing instantly as a guest; guest
              progress stays on this device only.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-lg bg-transparent border border-[#F4F1EA]/15 text-sm font-medium text-[#9BA59E] hover:border-[#C9A25B]/60 hover:text-[#F4F1EA] transition-colors"
          >
            Continue as Guest
          </button>
        </div>
      </div>
    </div>
  );
};
