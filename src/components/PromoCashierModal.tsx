import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Gift,
  HandCoins,
  QrCode,
  X,
} from 'lucide-react';
import {
  CashierChannel,
  CashierRequest,
  CashierRequestType,
  PlatformSettings,
  formatChips,
} from '../types/casino';
import { DemoQrCard } from './DemoQrCard';
import { DepositCountdown, getWaitWindowMinutes } from './DepositCountdown';

interface Props {
  open: boolean;
  balance: number;
  isCloudAccount: boolean;
  promoClaimed: boolean;
  canClaimFaucet: boolean;
  faucetCooldownMinutes: number;
  settings?: PlatformSettings;
  onClose: () => void;
  onClaimPromo500: () => Promise<void>;
  onClaimFaucet: () => Promise<void>;
  onSubmitDepositRequest?: (params: {
    type: CashierRequestType;
    channel: CashierChannel;
    amount: number;
    bonusAmount?: number;
    note?: string;
  }) => Promise<CashierRequest | null>;
  onOpenAuth: () => void;
  onNotify?: (msg: string) => void;
}

const PRESET_AMOUNTS = [100, 200, 500, 1000, 2500, 5000];

export const PromoCashierModal: React.FC<Props> = ({
  open,
  balance,
  isCloudAccount,
  promoClaimed,
  canClaimFaucet,
  faucetCooldownMinutes,
  settings,
  onClose,
  onClaimPromo500,
  onClaimFaucet,
  onSubmitDepositRequest,
  onOpenAuth,
  onNotify,
}) => {
  const [tab, setTab] = useState<'deposit' | 'bonus'>('deposit');
  const [amount, setAmount] = useState(500);
  const [channel, setChannel] = useState<CashierChannel>('virtual_wallet');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedReq, setSubmittedReq] = useState<CashierRequest | null>(null);

  if (!open) return null;

  const waitMins = getWaitWindowMinutes(channel);
  const selfCredit = settings?.selfCreditEnabled === true;
  const promoEnabled = selfCredit && settings?.promo500Enabled !== false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitDepositRequest) return;
    if (amount < 1 || amount > 100000) {
      onNotify?.('Enter an amount between 1 and 100,000 virtual chips.');
      return;
    }
    setSubmitting(true);
    const created = await onSubmitDepositRequest({
      type: 'deposit',
      channel,
      amount,
      bonusAmount: amount >= 500 && !promoClaimed && promoEnabled ? 500 : 0,
        note:
        note.trim() ||
        (channel === 'cash_handover'
          ? 'In-game personal cash handover request'
          : 'GCash QR deposit request'),
    });
    setSubmitting(false);
    if (created) {
      setSubmittedReq(created);
      onNotify?.(`Deposit ${created.referenceCode} queued for verification (${waitMins}m wait).`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="promo-modal-title"
    >
      <div className="w-full max-w-xl rounded-2xl bg-[#131917] border border-[#C9A25B]/45 shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-[#F4F1EA]/10 flex items-center justify-between">
          <div>
            <h2 id="promo-modal-title" className="font-display text-3xl font-semibold text-[#F4F1EA]">
              In-Game Deposit & Bonus
            </h2>
            <p className="text-xs text-[#9BA59E] mt-0.5 font-mono tabular-nums">
              Balance: {formatChips(balance)} virtual chips
            </p>
          </div>
          <button
            onClick={() => {
              setSubmittedReq(null);
              onClose();
            }}
            className="p-1.5 rounded-lg text-[#9BA59E] hover:text-[#F4F1EA] hover:bg-[#1A221F]"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-6 pt-4">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0C100F] border border-[#F4F1EA]/10 w-fit">
            <button
              type="button"
              onClick={() => {
                setTab('deposit');
                setSubmittedReq(null);
              }}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold ${
                tab === 'deposit' ? 'bg-[#C9A25B] text-[#0C100F]' : 'text-[#9BA59E]'
              }`}
            >
              Deposit via QR / Cash Handover
            </button>
            {selfCredit && <button
              type="button"
              onClick={() => setTab('bonus')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold ${
                tab === 'bonus' ? 'bg-[#C9A25B] text-[#0C100F]' : 'text-[#9BA59E]'
              }`}
            >
              500 + 500 Bonus & Refill
            </button>}
          </div>
        </div>

        <div className="p-6 flex flex-col gap-4 max-h-[75vh] overflow-y-auto">
          {tab === 'bonus' && !selfCredit ? (
            <div className="rounded-xl border border-[#C9A25B]/35 bg-[#1B1813] p-4 text-xs text-[#F5DC8E] leading-relaxed">
              Free refills and bonuses are disabled. Chips are added by the admin only — submit a
              deposit request and the admin will credit your wallet after review.
            </div>
          ) : tab === 'deposit' ? (
            submittedReq ? (
              <div className="rounded-xl border border-[#C9A25B]/40 bg-[#0C100F] p-5 flex flex-col items-center text-center gap-3">
                <CheckCircle2 className="w-8 h-8 text-[#6EE7B7]" />
                <h3 className="font-display text-2xl font-semibold text-[#F4F1EA]">
                  Request Queued ({submittedReq.referenceCode})
                </h3>
                <p className="text-xs text-[#E4DFD4]/80 max-w-sm">
                  {submittedReq.channel === 'cash_handover'
                    ? 'Personal cash handover selected. Please wait for the verification window below while keeping your reference code ready.'
                    : 'GCash QR deposit request submitted for admin review. Chips are credited after your payment is verified.'}
                </p>
                <div className="px-4 py-2 rounded-lg bg-[#1A221F] border border-[#C9A25B]/35">
                  <DepositCountdown
                    createdAtMs={submittedReq.createdAtMs}
                    channel={submittedReq.channel}
                  />
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => setSubmittedReq(null)}
                    className="px-4 py-2 rounded-lg bg-[#1A221F] border border-[#F4F1EA]/15 text-xs text-[#F4F1EA]"
                  >
                    New Request
                  </button>
                  <button
                    onClick={() => {
                      setSubmittedReq(null);
                      onClose();
                    }}
                    className="px-5 py-2 rounded-lg bg-[#C9A25B] text-[#0C100F] text-xs font-semibold"
                  >
                    Back to Game
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {/* Method choice */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setChannel('virtual_wallet')}
                    className={`p-3 rounded-xl border text-left transition-colors flex flex-col gap-1 ${
                      channel !== 'cash_handover'
                        ? 'bg-[#1D2723] border-[#C9A25B] text-[#F4F1EA]'
                        : 'bg-[#0C100F] border-[#F4F1EA]/10 text-[#9BA59E]'
                    }`}
                  >
                    <QrCode className="w-4 h-4 text-[#C9A25B]" />
                    <span className="text-xs font-semibold">GCash QR</span>
                    <span className="text-[11px] opacity-75">Est. wait: ~5 min</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setChannel('cash_handover')}
                    className={`p-3 rounded-xl border text-left transition-colors flex flex-col gap-1 ${
                      channel === 'cash_handover'
                        ? 'bg-[#1D2723] border-[#C9A25B] text-[#F4F1EA]'
                        : 'bg-[#0C100F] border-[#F4F1EA]/10 text-[#9BA59E]'
                    }`}
                  >
                    <HandCoins className="w-4 h-4 text-[#F5DC8E]" />
                    <span className="text-xs font-semibold">Personal Cash Handover</span>
                    <span className="text-[11px] opacity-75">Est. wait: ~15 min</span>
                  </button>
                </div>

                {/* Preset + Custom Amount */}
                <div>
                  <div className="text-xs text-[#9BA59E] mb-2">
                    Select or Enter Amount (Virtual Chips)
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mb-2.5">
                    {PRESET_AMOUNTS.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setAmount(v)}
                        className={`py-1.5 rounded text-xs font-mono tabular-nums border ${
                          amount === v
                            ? 'bg-[#C9A25B] border-[#C9A25B] text-[#0C100F] font-semibold'
                            : 'bg-[#0C100F] border-[#F4F1EA]/12 text-[#E4DFD4]'
                        }`}
                      >
                        {formatChips(v)}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={amount}
                    onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))}
                    placeholder="Enter custom amount…"
                    className="w-full rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 px-3.5 py-2 font-mono text-sm text-[#F4F1EA] focus:outline-none focus:border-[#C9A25B]"
                  />
                </div>

                {channel !== 'cash_handover' ? (
                  <DemoQrCard
                    amount={amount}
                    referenceCode="IN-GAME"
                    onCopy={() => onNotify?.('Deposit request link copied.')}
                  />
                ) : (
                  <div className="rounded-xl border border-[#C9A25B]/35 bg-[#1B1813] p-4 flex items-start gap-3 text-xs text-[#F5DC8E]">
                    <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                      <strong>Personal Cash Handover Queue (15 min wait):</strong> After submitting, a live countdown timer starts while your simulated handover request is reviewed. Do not send real money.
                    </p>
                  </div>
                )}

                <input
                  type="text"
                  maxLength={120}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional reference memo (no real account numbers)"
                  className="w-full rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 px-3.5 py-2 text-xs text-[#F4F1EA]"
                />

                <button
                  type="submit"
                  disabled={submitting || !onSubmitDepositRequest}
                  className="w-full py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] disabled:opacity-60"
                >
                  {submitting
                    ? 'Submitting…'
                    : `Submit ${formatChips(amount)} Virtual Deposit (${waitMins}m wait)`}
                </button>
              </form>
            )
          ) : (
            <>
              <div className="rounded-xl border border-[#C9A25B]/55 bg-gradient-to-br from-[#3A2110] via-[#201812] to-[#0F2F23] p-5 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#F5DC8E] mb-1 flex items-center gap-1.5">
                      <Gift className="w-3.5 h-3.5" />
                      100% Welcome Match Bonus
                    </div>
                    <h3 className="font-display text-3xl font-bold text-[#F4F1EA] leading-tight">
                      Cash In 500, Get 500
                    </h3>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-xl font-bold text-[#F5DC8E]">+1,000</div>
                    <div className="text-[11px] text-[#E4DFD4]/70">virtual chips</div>
                  </div>
                </div>

                {promoClaimed ? (
                  <div className="flex items-center gap-2 text-sm font-medium text-[#6EE7B7]">
                    <CheckCircle2 className="w-4 h-4" />
                    Welcome match already claimed on this account.
                  </div>
                ) : !isCloudAccount ? (
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      onClick={() => {
                        onClose();
                        onOpenAuth();
                      }}
                      className="flex-1 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370]"
                    >
                      Register to Claim
                    </button>
                    <button
                      onClick={onClaimPromo500}
                      className="px-4 py-2.5 rounded-lg bg-[#1A221F] border border-[#F4F1EA]/20 text-xs font-semibold text-[#F4F1EA]"
                    >
                      Try as Guest
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={onClaimPromo500}
                    className="w-full py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370]"
                  >
                    Claim 500 + 500 Virtual Chips
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-[#F4F1EA]/10 bg-[#1A221F] p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-[#F4F1EA]">
                    Complimentary Hourly Refill
                  </div>
                  <div className="text-xs text-[#9BA59E]">
                    {balance < 50
                      ? 'Low-balance reload: +5,000 chips ready'
                      : `Claim +${formatChips(settings?.hourlyFaucetChips || 2500)} free chips`}
                  </div>
                </div>
                <button
                  onClick={onClaimFaucet}
                  disabled={!canClaimFaucet}
                  className="px-4 py-2 rounded-lg bg-[#131917] border border-[#C9A25B]/45 text-xs font-semibold text-[#C9A25B] disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  {canClaimFaucet ? 'Claim' : `${faucetCooldownMinutes}m`}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
