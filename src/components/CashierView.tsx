import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  Gift,
  HandCoins,
  Link2,
  Plus,
  Smartphone,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  CashierChannel,
  CashierRequest,
  CashierRequestStatus,
  CashierRequestType,
  CashierTransaction,
  PlatformSettings,
  formatChips,
} from '../types/casino';
import { DemoQrCard } from './DemoQrCard';
import { DepositCountdown, getWaitWindowMinutes } from './DepositCountdown';

interface TurnoverInfo {
  required: number;
  done: number;
  bonus: number;
}

interface Props {
  turnover?: TurnoverInfo | null;
  balance: number;
  isCloudAccount: boolean;
  promoClaimed: boolean;
  canClaimFaucet: boolean;
  faucetCooldownMinutes: number;
  settings: PlatformSettings;
  requests: CashierRequest[];
  transactions: CashierTransaction[];
  onClaimPromo500: () => Promise<void>;
  onClaimFaucet: () => Promise<void>;
  onSubmitRequest: (params: {
    type: CashierRequestType;
    channel: CashierChannel;
    amount: number;
    bonusAmount?: number;
    note?: string;
  }) => Promise<CashierRequest | null>;
  onOpenAuth: () => void;
  onNotify: (msg: string) => void;
}

const LINKED_WALLETS_KEY = 'casino_etoile_linked_wallets_v1';

type WalletProvider = 'GCash' | 'Maya' | 'GrabPay' | 'Bank' | 'Virtual Wallet';

interface LinkedWallet {
  id: string;
  provider: WalletProvider;
  accountName: string;
  handle: string;
}

const WALLET_PROVIDERS: WalletProvider[] = [
  'GCash',
  'Maya',
  'GrabPay',
  'Bank',
  'Virtual Wallet',
];

function maskHandle(raw: string): string {
  const cleaned = raw.trim();
  if (cleaned.length <= 4) return cleaned;
  return `${cleaned.slice(0, 2)}••••${cleaned.slice(-2)}`;
}

const CHANNELS: Array<{
  id: CashierChannel;
  label: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'virtual_wallet',
    label: 'GCash QR',
    subtitle: 'Est. wait ~5 min',
    icon: Wallet,
  },
  {
    id: 'cash_handover',
    label: 'Cash Handover',
    subtitle: 'Personal · ~15 min wait',
    icon: HandCoins,
  },
  {
    id: 'demo_ewallet',
    label: 'E-Wallet',
    subtitle: 'Est. wait ~5 min',
    icon: Smartphone,
  },
  {
    id: 'demo_bank',
    label: 'Bank Transfer',
    subtitle: 'Est. wait ~10 min',
    icon: Building2,
  },
];

const QUICK_AMOUNTS = [100, 200, 500, 1000, 2500, 5000, 10000];

const CHANNEL_LABELS: Record<CashierChannel, string> = {
  virtual_wallet: 'GCash QR',
  cash_handover: 'Cash Handover',
  demo_ewallet: 'E-Wallet',
  demo_bank: 'Bank Transfer',
  promo_500: '500 + 500 Promo',
};

const GRANT_LABELS: Record<CashierTransaction['type'], string> = {
  welcome_bonus: 'Welcome Bankroll',
  daily_faucet: 'Hourly Refill',
  reload_bonus: 'Reload Grant',
  promo_match_bonus: '500 + 500 Match',
  signup_bonus: 'Registration Bonus',
  deposit: 'Deposit',
  deposit_bonus: 'Deposit Bonus',
  referral_reward: 'Referral Reward',
  mission_reward: 'Mission Reward',
  checkin_reward: 'Check-in Reward',
  admin_credit: 'Admin Credit',
  admin_debit: 'Admin Debit',
  promo_code: 'Promo Code',
};

export const CashierView: React.FC<Props> = ({
  balance,
  isCloudAccount,
  promoClaimed,
  canClaimFaucet,
  turnover,
  faucetCooldownMinutes,
  settings,
  requests,
  transactions,
  onClaimPromo500,
  onClaimFaucet,
  onSubmitRequest,
  onOpenAuth,
  onNotify,
}) => {
  const [reqType, setReqType] = useState<CashierRequestType>('deposit');
  const [channel, setChannel] = useState<CashierChannel>('virtual_wallet');
  const [amount, setAmount] = useState(500);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [ledgerTab, setLedgerTab] = useState<'requests' | 'grants'>('requests');
  const [statusFilter, setStatusFilter] = useState<'all' | CashierRequestStatus>('all');

  const [linkedWallets, setLinkedWallets] = useState<LinkedWallet[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = window.localStorage.getItem(LINKED_WALLETS_KEY);
      if (saved) return JSON.parse(saved) as LinkedWallet[];
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [selectedWalletId, setSelectedWalletId] = useState<string>('');
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [walletProvider, setWalletProvider] = useState<WalletProvider>('GCash');
  const [walletName, setWalletName] = useState('');
  const [walletHandle, setWalletHandle] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(LINKED_WALLETS_KEY, JSON.stringify(linkedWallets));
    } catch {
      // ignore storage errors
    }
    if (!selectedWalletId && linkedWallets.length > 0) {
      setSelectedWalletId(linkedWallets[0].id);
    } else if (selectedWalletId && !linkedWallets.some((w) => w.id === selectedWalletId)) {
      setSelectedWalletId(linkedWallets[0]?.id ?? '');
    }
  }, [linkedWallets, selectedWalletId]);

  const activeWallet = linkedWallets.find((w) => w.id === selectedWalletId) ?? null;

  const bonusEligible =
    reqType === 'deposit' && settings.depositBonusEnabled && settings.depositBonusChips > 0 &&
    amount >= settings.depositBonusThreshold;
  const bonusPreview = bonusEligible ? settings.depositBonusChips : 0;

  const filteredRequests =
    statusFilter === 'all' ? requests : requests.filter((r) => r.status === statusFilter);

  const handleLinkWallet = () => {
    const cleanName = walletName.trim().slice(0, 40);
    const cleanHandle = walletHandle.trim().slice(0, 24);
    if (!cleanName || !cleanHandle) {
      onNotify('Enter an account nickname and short alias/last 4 digits to link.');
      return;
    }
    const created: LinkedWallet = {
      id: `w_${Date.now()}`,
      provider: walletProvider,
      accountName: cleanName,
      handle: maskHandle(cleanHandle),
    };
    setLinkedWallets((prev) => [created, ...prev].slice(0, 6));
    setSelectedWalletId(created.id);
    setWalletName('');
    setWalletHandle('');
    setShowLinkForm(false);
    setChannel('demo_ewallet');
    onNotify(`${created.provider} alias linked for virtual cash-out requests.`);
  };

  const handleRemoveWallet = (id: string) => {
    setLinkedWallets((prev) => prev.filter((w) => w.id !== id));
    onNotify('Linked e-wallet removed.');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amount < 1 || amount > 100000) {
      onNotify('Enter an amount between 1 and 100,000 virtual chips.');
      return;
    }
    if (reqType === 'withdrawal' && turnover && turnover.done + 0.01 < turnover.required) {
      onNotify(
        `Withdrawals unlock after ${formatChips(turnover.required)} turnover. Progress: ${formatChips(turnover.done)}.`
      );
      return;
    }
    if (reqType === 'withdrawal' && amount > balance) {
      onNotify('Cash-out amount exceeds your available virtual chip balance.');
      return;
    }
    if (reqType === 'withdrawal' && !activeWallet && channel === 'demo_ewallet') {
      onNotify('Link and select an e-wallet alias before requesting a cash-out.');
      setShowLinkForm(true);
      return;
    }
    setSubmitting(true);
    const walletMemo =
      reqType === 'withdrawal' && activeWallet
        ? `${activeWallet.provider} · ${activeWallet.accountName} (${activeWallet.handle})`
        : '';
    const created = await onSubmitRequest({
      type: reqType,
      channel: bonusEligible && reqType === 'deposit' ? 'promo_500' : channel,
      amount,
      bonusAmount: bonusPreview,
      note:
        reqType === 'withdrawal'
          ? [walletMemo, note.trim()].filter(Boolean).join(' — ') ||
            `Virtual ${CHANNEL_LABELS[channel]} cash-out`
          : note.trim() || `Virtual ${CHANNEL_LABELS[channel]} deposit`,
    });
    setSubmitting(false);
    if (created) {
      setNote('');
      onNotify(
        `${reqType === 'deposit' ? 'Deposit' : 'Cash-out'} ${created.referenceCode} queued for review (virtual chips).`
      );
    }
  };

  return (
    <div className="flex flex-col gap-8">
      {turnover && turnover.required > 0 && (
        <div className="rounded-2xl border border-[#C9A25B]/45 bg-[#1B1813] p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3 text-xs">
            <div className="text-[#F5DC8E] font-semibold">
              {turnover.done + 0.01 >= turnover.required
                ? `Turnover complete — withdrawals unlocked.`
                : `Turnover required before withdrawal: ${formatChips(turnover.required)} (${formatChips(turnover.bonus)} bonus × ${Math.round(turnover.required / Math.max(1, turnover.bonus))}x)`}
            </div>
            <div className="font-mono tabular-nums text-[#F4F1EA]">
              {formatChips(turnover.done)} / {formatChips(turnover.required)}
            </div>
          </div>
          <div className="w-full h-2 rounded-full bg-[#0C100F] overflow-hidden">
            <div
              className="h-full bg-[#C9A25B]"
              style={{ width: `${Math.min(100, Math.round((turnover.done / Math.max(1, turnover.required)) * 100))}%` }}
            />
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#F4F1EA]/10 pb-5">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F4F1EA]">
            Deposit & Cash Out
          </h1>
          <p className="text-sm text-[#9BA59E] mt-1 max-w-2xl">
            Manage virtual play-chip deposits, linked e-wallet aliases, and cash-out requests. Virtual chips only — no real money or external banking credentials are processed.
          </p>
        </div>
        <div className="text-left sm:text-right font-mono tabular-nums shrink-0">
          <div className="text-xs text-[#9BA59E]">Available Balance</div>
          <div className="text-3xl font-semibold text-[#C9A25B]">
            {formatChips(balance)}
          </div>
        </div>
      </div>

      {/* Main Split: Request Form + Instant Grants */}
      <div className="grid lg:grid-cols-[1.35fr_1fr] gap-6 items-start">
        {/* Request Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 p-6 flex flex-col gap-5"
        >
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0C100F] border border-[#F4F1EA]/10 w-fit">
            <button
              type="button"
              onClick={() => {
                setReqType('deposit');
                if (channel === 'demo_ewallet') setChannel('virtual_wallet');
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold transition-colors ${
                reqType === 'deposit'
                  ? 'bg-[#C9A25B] text-[#0C100F]'
                  : 'text-[#9BA59E] hover:text-[#F4F1EA]'
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              Deposit
            </button>
            <button
              type="button"
              onClick={() => {
                setReqType('withdrawal');
                setChannel('demo_ewallet');
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold transition-colors ${
                reqType === 'withdrawal'
                  ? 'bg-[#C9A25B] text-[#0C100F]'
                  : 'text-[#9BA59E] hover:text-[#F4F1EA]'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              Cash Out
            </button>
          </div>

          {/* Linked E-Wallet Section (Cash Out) */}
          {reqType === 'withdrawal' && (
            <div className="rounded-xl border border-[#C9A25B]/30 bg-[#0C100F] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#F4F1EA] flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-[#C9A25B]" />
                  Linked E-Wallet (Virtual Cash-Out Alias)
                </div>
                <button
                  type="button"
                  onClick={() => setShowLinkForm((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1A221F] border border-[#C9A25B]/40 text-[11px] font-semibold text-[#F5DC8E] hover:bg-[#C9A25B] hover:text-[#0C100F] transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  {showLinkForm ? 'Cancel' : 'Link E-Wallet'}
                </button>
              </div>

              {showLinkForm && (
                <div className="rounded-lg border border-[#F4F1EA]/10 bg-[#131917] p-3 flex flex-col gap-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {WALLET_PROVIDERS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setWalletProvider(p)}
                        className={`px-2.5 py-1 rounded text-[11px] border ${
                          walletProvider === p
                            ? 'bg-[#C9A25B] border-[#C9A25B] text-[#0C100F] font-semibold'
                            : 'bg-[#0C100F] border-[#F4F1EA]/12 text-[#9BA59E]'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      maxLength={40}
                      placeholder="Display nickname (e.g., Alex M.)"
                      value={walletName}
                      onChange={(e) => setWalletName(e.target.value)}
                      className="rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 px-3 py-2 text-xs text-[#F4F1EA] placeholder:text-[#9BA59E]/60 focus:outline-none focus:border-[#C9A25B]"
                    />
                    <input
                      type="text"
                      maxLength={24}
                      placeholder="Short alias or masked tag (no PIN/OTP)"
                      value={walletHandle}
                      onChange={(e) => setWalletHandle(e.target.value)}
                      className="rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 px-3 py-2 text-xs text-[#F4F1EA] placeholder:text-[#9BA59E]/60 focus:outline-none focus:border-[#C9A25B]"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[#9BA59E]">
                      Virtual tracking only — do not enter real PINs, OTPs, or sensitive account details.
                    </span>
                    <button
                      type="button"
                      onClick={handleLinkWallet}
                      className="px-3.5 py-1.5 rounded bg-[#C9A25B] text-[#0C100F] text-xs font-semibold shrink-0"
                    >
                      Save Link
                    </button>
                  </div>
                </div>
              )}

              {linkedWallets.length === 0 ? (
                <p className="text-xs text-[#9BA59E]">
                  No e-wallet linked yet. Tap <span className="text-[#F5DC8E]">Link E-Wallet</span> above to save a provider alias for cash-out requests.
                </p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-2">
                  {linkedWallets.map((w) => {
                    const selected = w.id === selectedWalletId;
                    return (
                      <div
                        key={w.id}
                        className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#1D2723] border-[#C9A25B] text-[#F4F1EA]'
                            : 'bg-[#131917] border-[#F4F1EA]/10 text-[#9BA59E] hover:text-[#F4F1EA]'
                        }`}
                        onClick={() => {
                          setSelectedWalletId(w.id);
                          setChannel('demo_ewallet');
                        }}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">
                            {w.provider} · {w.accountName}
                          </div>
                          <div className="text-[11px] font-mono opacity-75 truncate">{w.handle}</div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveWallet(w.id);
                          }}
                          className="p-1 text-[#9BA59E] hover:text-[#FCA5A5] shrink-0"
                          aria-label="Remove linked e-wallet"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Channel Selection */}
          <div>
            <div className="text-xs text-[#9BA59E] mb-2">
              {reqType === 'deposit' ? 'Deposit Method' : 'Cash-Out Method'}
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {CHANNELS.map((ch) => {
                const Icon = ch.icon;
                const active = channel === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setChannel(ch.id)}
                    className={`p-3 rounded-xl border text-left transition-colors flex flex-col gap-1 ${
                      active
                        ? 'bg-[#1D2723] border-[#C9A25B] text-[#F4F1EA]'
                        : 'bg-[#0C100F]/60 border-[#F4F1EA]/10 text-[#9BA59E] hover:text-[#F4F1EA]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-[#C9A25B]' : 'text-[#9BA59E]'}`} />
                    <span className="text-xs font-semibold">{ch.label}</span>
                    <span className="text-[11px] opacity-75">{ch.subtitle}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Amount Input */}
          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="text-[#9BA59E]">Amount (Virtual Chips)</span>
              <span className="text-[#9BA59E] font-mono tabular-nums">
                Range: 1 – 100,000
              </span>
            </div>
            <input
              type="number"
              min={1}
              max={100000}
              value={amount}
              onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))}
              className="w-full rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 px-4 py-3 font-mono tabular-nums text-lg font-semibold text-[#F4F1EA] focus:outline-none focus:border-[#C9A25B]"
            />
            <div className="flex flex-wrap gap-1.5 mt-2.5">
              {QUICK_AMOUNTS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setAmount(v)}
                  className={`px-3 py-1 rounded-md text-xs font-mono tabular-nums border transition-colors ${
                    amount === v
                      ? 'bg-[#C9A25B] border-[#C9A25B] text-[#0C100F] font-semibold'
                      : 'bg-[#1A221F] border-[#F4F1EA]/10 text-[#E4DFD4] hover:border-[#C9A25B]/50'
                  }`}
                >
                  {formatChips(v)}
                </button>
              ))}
              {reqType === 'withdrawal' && balance > 0 && (
                <>
                  {[0.25, 0.5, 1].map((pct) => {
                    const target = Math.max(1, Math.min(100000, Math.floor(balance * pct)));
                    return (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setAmount(target)}
                        className="px-3 py-1 rounded-md text-xs font-mono border bg-[#0E3B2B]/50 border-[#6EE7B7]/35 text-[#6EE7B7] hover:bg-[#0E3B2B]"
                      >
                        {pct === 1 ? 'Max' : `${pct * 100}%`}
                      </button>
                    );
                  })}
                </>
              )}
            </div>
          </div>

          {/* QR / Link Preview or Cash Handover Wait Notice */}
          {reqType === 'deposit' && channel !== 'cash_handover' && (
            <DemoQrCard
              amount={amount}
              referenceCode="WEB"
              onCopy={() => onNotify('Deposit request link copied.')}
            />
          )}

          {reqType === 'deposit' && channel === 'cash_handover' && (
            <div className="rounded-xl border border-[#C9A25B]/35 bg-[#1B1813] p-4 flex items-start gap-3 text-xs text-[#F5DC8E]">
              <Clock className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Personal Cash Handover (~{getWaitWindowMinutes(channel)} min wait):</strong> Submitting starts a live countdown while your request awaits verification confirmation. Virtual play chips only—no real money processed.
              </p>
            </div>
          )}

          {/* Optional Note */}
          <div>
            <label className="text-xs text-[#9BA59E] block mb-1.5">
              Reference Memo (Optional — do not enter real account numbers)
            </label>
            <input
              type="text"
              maxLength={120}
              placeholder="e.g., Session top-up test"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 px-3.5 py-2.5 text-sm text-[#F4F1EA] placeholder:text-[#9BA59E]/50 focus:outline-none focus:border-[#C9A25B]"
            />
          </div>

          {/* Summary Row */}
          <div className="border-t border-[#F4F1EA]/10 pt-4 flex flex-col gap-2 text-sm">
            <div className="flex justify-between font-mono tabular-nums">
              <span className="text-[#9BA59E]">
                {reqType === 'deposit' ? 'Requested Deposit' : 'Requested Cash Out'}
              </span>
              <span className="text-[#F4F1EA] font-semibold">{formatChips(amount)}</span>
            </div>
            {reqType === 'withdrawal' && activeWallet && (
              <div className="flex justify-between text-xs">
                <span className="text-[#9BA59E]">Destination Alias</span>
                <span className="text-[#F5DC8E] font-mono">
                  {activeWallet.provider} · {activeWallet.handle}
                </span>
              </div>
            )}
            {reqType === 'deposit' && bonusPreview > 0 && (
              <div className="flex justify-between font-mono tabular-nums">
                <span className="text-[#6EE7B7]">Deposit bonus ({settings.depositBonusTurnoverX}× turnover)</span>
                <span className="text-[#6EE7B7] font-semibold">+{formatChips(bonusPreview)}</span>
              </div>
            )}
            {reqType === 'deposit' && bonusPreview > 0 && (
              <div className="text-[11px] text-[#9BA59E]">
                Bonus is credited once the admin confirms your deposit and must be wagered {settings.depositBonusTurnoverX}× before withdrawal.
              </div>
            )}
            <div className="flex justify-between font-mono tabular-nums text-xs text-[#9BA59E]">
              <span>Settlement</span>
              <span>
                {reqType === 'withdrawal'
                  ? 'Virtual chips debited upon approval'
                  : 'Virtual chips credited upon approval'}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] disabled:opacity-60 transition-colors"
          >
            {submitting
              ? 'Submitting…'
              : reqType === 'deposit'
              ? `Submit Deposit Request (${formatChips(amount + bonusPreview)} Total)`
              : `Request Cash Out (${formatChips(amount)})`}
          </button>
        </form>

        {/* Instant Offers Sidebar */}
        <div className="flex flex-col gap-5">
          {/* Welcome Match 500 + 500 */}
          <div className="rounded-2xl border border-[#C9A25B]/45 bg-gradient-to-br from-[#341D0E] via-[#1C1813] to-[#0E2B20] p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-[#F5DC8E] flex items-center gap-1.5 mb-1">
                  <Gift className="w-3.5 h-3.5" />
                  Welcome Offer
                </div>
                <h2 className="font-display text-3xl font-semibold text-[#F4F1EA]">
                  Cash In 500, Get 500
                </h2>
              </div>
              <span className="font-mono tabular-nums text-xl font-bold text-[#F5DC8E] shrink-0">
                +1,000
              </span>
            </div>
            <p className="text-xs text-[#E4DFD4]/80 leading-relaxed">
              Claim an instant 100% matched virtual bankroll directly to your play wallet—no waiting required.
            </p>
            {promoClaimed ? (
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6EE7B7]">
                <CheckCircle2 className="w-4 h-4" />
                Already claimed on this account
              </div>
            ) : !settings.selfCreditEnabled ? (
              <div className="text-xs text-[#9BA59E]">
                Chips are added by the admin only. Submit a deposit request below and the admin
                will credit your wallet after review.
              </div>
            ) : !settings.promo500Enabled ? (
              <div className="text-xs text-[#9BA59E]">
                This promotion is temporarily paused.
              </div>
            ) : (
              <button
                onClick={onClaimPromo500}
                className="w-full py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] transition-colors"
              >
                Claim Instant +1,000 Chips
              </button>
            )}
          </div>

          {/* Hourly Complimentary Refill (hidden in admin-only credit mode) */}
          {settings.selfCreditEnabled && <div className="rounded-2xl border border-[#F4F1EA]/10 bg-[#131917] p-6 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[#F4F1EA]">Hourly Free Refill</h3>
              <p className="text-xs text-[#9BA59E] mt-1 font-mono tabular-nums">
                {balance < 50
                  ? 'Low-balance reload: +5,000 chips'
                  : `+${formatChips(settings.hourlyFaucetChips)} chips every hour`}
              </p>
            </div>
            <button
              onClick={onClaimFaucet}
              disabled={!canClaimFaucet}
              className="px-4 py-2 rounded-lg bg-[#1A221F] border border-[#C9A25B]/45 text-xs font-semibold text-[#C9A25B] hover:bg-[#C9A25B] hover:text-[#0C100F] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              {canClaimFaucet ? 'Claim Now' : `${faucetCooldownMinutes}m`}
            </button>
          </div>}

          {!isCloudAccount && (
            <div className="rounded-2xl border border-[#F4F1EA]/10 bg-[#131917] p-5 flex items-center justify-between gap-4">
              <p className="text-xs text-[#9BA59E] leading-relaxed">
                Playing as Guest. Sign in with Google, mobile number, or username to sync your payment ledger across devices.
              </p>
              <button
                onClick={onOpenAuth}
                className="px-3.5 py-2 rounded-lg bg-[#1A221F] border border-[#F4F1EA]/20 text-xs font-semibold text-[#F4F1EA] hover:border-[#C9A25B] whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Ledger Table */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F4F1EA]/10 pb-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#131917] border border-[#F4F1EA]/10">
            <button
              onClick={() => setLedgerTab('requests')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                ledgerTab === 'requests'
                  ? 'bg-[#C9A25B] text-[#0C100F]'
                  : 'text-[#9BA59E] hover:text-[#F4F1EA]'
              }`}
            >
              Requests ({requests.length})
            </button>
            <button
              onClick={() => setLedgerTab('grants')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                ledgerTab === 'grants'
                  ? 'bg-[#C9A25B] text-[#0C100F]'
                  : 'text-[#9BA59E] hover:text-[#F4F1EA]'
              }`}
            >
              Instant Grants ({transactions.length})
            </button>
          </div>

          {ledgerTab === 'requests' && (
            <div className="flex items-center gap-1">
              {(['all', 'pending', 'approved', 'rejected'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={`px-2.5 py-1 rounded text-xs capitalize transition-colors ${
                    statusFilter === s
                      ? 'bg-[#1F2A26] text-[#F4F1EA] font-medium'
                      : 'text-[#9BA59E] hover:text-[#F4F1EA]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>

        {ledgerTab === 'requests' ? (
          filteredRequests.length === 0 ? (
            <div className="rounded-xl border border-[#F4F1EA]/8 bg-[#131917] py-12 px-6 text-center text-sm text-[#9BA59E]">
              No virtual requests yet. Submit a Deposit or Cash Out request above to populate the ledger.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#F4F1EA]/10 bg-[#131917]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#F4F1EA]/10 text-[#9BA59E]">
                    <th className="py-3 px-4 font-medium">Reference</th>
                    <th className="py-3 px-4 font-medium">Type</th>
                    <th className="py-3 px-4 font-medium">Channel</th>
                    <th className="py-3 px-4 font-medium text-right">Amount</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium">Notes</th>
                    <th className="py-3 px-4 font-medium text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F4F1EA]/6">
                  {filteredRequests.map((r) => (
                    <tr key={r.id} className="hover:bg-[#1A221F]/60">
                      <td className="py-3 px-4 font-mono tabular-nums text-[#F4F1EA]">
                        {r.referenceCode}
                      </td>
                      <td className="py-3 px-4 capitalize text-[#E4DFD4]">{r.type}</td>
                      <td className="py-3 px-4 text-[#9BA59E]">{CHANNEL_LABELS[r.channel]}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#F4F1EA]">
                        {formatChips(r.amount)}
                        {r.bonusAmount > 0 && (
                          <span className="text-[#6EE7B7] ml-1">+{formatChips(r.bonusAmount)}</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-col gap-0.5">
                          <span
                            className={`inline-flex items-center gap-1 capitalize font-medium ${
                              r.status === 'approved'
                                ? 'text-[#6EE7B7]'
                                : r.status === 'rejected'
                                ? 'text-[#FCA5A5]'
                                : 'text-[#F5DC8E]'
                            }`}
                          >
                            {r.status === 'approved' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : r.status === 'rejected' ? (
                              <XCircle className="w-3.5 h-3.5" />
                            ) : (
                              <Clock className="w-3.5 h-3.5" />
                            )}
                            {r.status}
                          </span>
                          {r.status === 'pending' && r.type === 'deposit' && (
                            <DepositCountdown createdAtMs={r.createdAtMs} channel={r.channel} />
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#9BA59E] max-w-[220px] truncate">
                        {r.adminNote || r.note}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#9BA59E] whitespace-nowrap">
                        {new Date(r.createdAtMs).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#F4F1EA]/10 bg-[#131917]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#F4F1EA]/10 text-[#9BA59E]">
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium">Description</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                  <th className="py-3 px-4 font-medium text-right">Balance After</th>
                  <th className="py-3 px-4 font-medium text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F1EA]/6">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#1A221F]/60">
                    <td className="py-3 px-4 font-medium text-[#F4F1EA]">
                      {GRANT_LABELS[tx.type]}
                    </td>
                    <td className="py-3 px-4 text-[#9BA59E]">{tx.note}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#6EE7B7]">
                      +{formatChips(tx.amount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#F4F1EA]">
                      {formatChips(tx.balanceAfter)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#9BA59E] whitespace-nowrap">
                      {new Date(tx.createdAtMs).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
