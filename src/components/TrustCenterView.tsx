import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  Clock,
  FileText,
  HelpCircle,
  Lock,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { submitSupportTicket } from '../lib/communityCloud';
import { TOTAL_CATALOG_COUNT } from '../lib/extendedCatalog';
import { Lang, TRANSLATIONS } from '../lib/i18n';
import { trackEvent } from '../lib/telemetry';
import { formatChips } from '../types/casino';

export type TrustTab = 'faq' | 'responsible' | 'terms';

interface Props {
  uid?: string | null;
  initialTab?: TrustTab;
  targetRtp: number;
  sessionMinutes: number;
  totalWageredToday: number;
  displayName?: string;
  lang?: Lang;
  onNotify: (msg: string) => void;
}

const RP_STORAGE_KEY = 'rvision_responsible_play_v1';

interface ResponsiblePrefs {
  sessionLimitMin: number; // 0 = off
  dailyBetLimit: number;   // 0 = off
}

const FAQS = [
  {
    q: 'Does Rvision Casino use real money?',
    a: 'No. Rvision Casino operates strictly with free virtual play chips for entertainment. Real-money deposits, cards, and real-currency payouts are disabled.',
  },
  {
    q: 'How can I verify that game outcomes are fair?',
    a: 'Every round uses a SHA-256 seeded seed commitment (server seed + your client seed + nonce). Visit Fairness or click Verify on any round in your History to check the math directly in your browser.',
  },
  {
    q: 'How do hourly refills and the 500 + 500 welcome offer work?',
    a: 'Claim complimentary virtual chips every hour from the Lobby or Deposit page. When your balance drops below 50 chips, a reload grant is ready immediately. New accounts can claim the Cash In 500, Get 500 virtual match bonus once.',
  },
  {
    q: 'What is the active Target RTP?',
    a: 'The global Target RTP is publicly displayed across the Lobby and games so you always know the configured payout balance before placing a virtual bet.',
  },
  {
    q: 'Why do linked e-wallet cash-out entries stay masked?',
    a: 'To protect your privacy, only a nickname and masked display alias are stored locally for virtual cash-out tracking. Never enter real PINs, OTPs, or sensitive financial account numbers.',
  },
  {
    q: 'How do I install Rvision Casino on my phone?',
    a: 'Open the App page from the menu and tap Install Android App (Chrome) or Share → Add to Home Screen (iOS Safari) for full-screen launch and offline shell caching.',
  },
];

export const TrustCenterView: React.FC<Props> = ({
  uid,
  initialTab = 'faq',
  targetRtp,
  sessionMinutes,
  totalWageredToday,
  displayName,
  lang = 'en',
  onNotify,
}) => {
  const t = TRANSLATIONS[lang];
  const [tab, setTab] = useState<TrustTab>(initialTab);
  const [openFaq, setOpenFaq] = useState<number>(0);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketSent, setTicketSent] = useState(false);
  const [ticketBusy, setTicketBusy] = useState(false);
  const [prefs, setPrefs] = useState<ResponsiblePrefs>(() => {
    if (typeof window === 'undefined') return { sessionLimitMin: 30, dailyBetLimit: 0 };
    try {
      const saved = window.localStorage.getItem(RP_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as ResponsiblePrefs;
    } catch {
      // ignore storage errors
    }
    return { sessionLimitMin: 30, dailyBetLimit: 0 };
  });

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const subject = ticketSubject.trim();
    const message = ticketMessage.trim();
    if (!message || ticketBusy) {
      if (!message) onNotify('Please enter a message before submitting.');
      return;
    }
    setTicketBusy(true);
    try {
      await submitSupportTicket(uid, displayName || 'Guest', subject || 'General Inquiry', message);
      setTicketSubject('');
      setTicketMessage('');
      setTicketSent(true);
      trackEvent('support_ticket_submitted');
      onNotify('Support message submitted. Thank you for your feedback.');
      window.setTimeout(() => setTicketSent(false), 4000);
    } catch {
      onNotify('Could not send support message. Please try again.');
    } finally {
      setTicketBusy(false);
    }
  };

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const updatePrefs = (next: ResponsiblePrefs) => {
    setPrefs(next);
    try {
      window.localStorage.setItem(RP_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    onNotify('Responsible play preferences saved.');
  };

  const sessionPct =
    prefs.sessionLimitMin > 0
      ? Math.min(100, Math.round((sessionMinutes / prefs.sessionLimitMin) * 100))
      : 0;
  const wagerPct =
    prefs.dailyBetLimit > 0
      ? Math.min(100, Math.round((totalWageredToday / prefs.dailyBetLimit) * 100))
      : 0;

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-8">
      {/* Header */}
      <div className="border-b border-[#F4F1EA]/10 pb-5">
        <div className="inline-flex items-center gap-1.5 text-xs text-[#C9A25B] mb-1.5">
          <ShieldCheck className="w-4 h-4" />
          Trust & Player Safety
        </div>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F4F1EA]">
          {t.supportTitle}
        </h1>
        <p className="text-sm text-[#9BA59E] mt-1">
          Transparent rules, responsible play reminders, privacy commitments, and quick answers for Rvision Casino.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#131917] border border-[#F4F1EA]/10 w-fit">
        {(
          [
            { id: 'faq', label: 'Support & FAQ', icon: HelpCircle },
            { id: 'responsible', label: 'Responsible Play', icon: Clock },
            { id: 'terms', label: 'Terms & Privacy', icon: FileText },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`px-4 py-2 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                active ? 'bg-[#C9A25B] text-[#0C100F]' : 'text-[#9BA59E] hover:text-[#F4F1EA]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Support & FAQ */}
      {tab === 'faq' && (
        <div className="flex flex-col gap-3">
          {FAQS.map((item, idx) => {
            const expanded = openFaq === idx;
            return (
              <div
                key={item.q}
                className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 overflow-hidden"
              >
                <button
                  onClick={() => setOpenFaq(expanded ? -1 : idx)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#1A221F]/60 transition-colors"
                >
                  <span className="text-sm font-semibold text-[#F4F1EA]">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#C9A25B] shrink-0 transition-transform ${
                      expanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {expanded && (
                  <div className="px-5 pb-4 text-sm text-[#E4DFD4]/80 leading-relaxed border-t border-[#F4F1EA]/6 pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}

          <div className="rounded-xl border border-[#C9A25B]/30 bg-[#0E241C]/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-2">
            <div>
              <div className="text-sm font-semibold text-[#F4F1EA]">
                Active Game Transparency
              </div>
              <div className="text-xs text-[#9BA59E] mt-0.5">
                Current global Target RTP: <span className="font-mono text-[#F5DC8E]">{targetRtp.toFixed(1)}%</span> · SHA-256 seeded verification enabled on all {TOTAL_CATALOG_COUNT} games.
              </div>
            </div>
            <span className="text-xs font-mono text-[#6EE7B7] shrink-0">Virtual Play Only</span>
          </div>

          {/* In-App Support Ticket / Feedback Form */}
          <form
            onSubmit={handleSubmitTicket}
            className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 p-5 sm:p-6 flex flex-col gap-4 mt-2"
          >
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#F4F1EA]">
                {t.supportTicketTitle}
              </h2>
              <p className="text-xs text-[#9BA59E] mt-0.5">
                Questions about a game, promo code, or virtual refill? Send a note directly to the Rvision Support team.
              </p>
            </div>
            <div className="flex flex-col gap-3">
              <input
                type="text"
                maxLength={60}
                placeholder="Subject (e.g., Game suggestion, Promo code help)"
                value={ticketSubject}
                onChange={(e) => setTicketSubject(e.target.value)}
                className="w-full rounded-lg bg-[#0C100F] border border-[#F4F1EA]/12 px-3.5 py-2 text-xs text-[#F4F1EA] placeholder:text-[#9BA59E]/60 focus:outline-none focus:border-[#C9A25B]"
              />
              <textarea
                rows={3}
                maxLength={300}
                required
                placeholder="Write your message (do not share passwords, PINs, or OTPs)…"
                value={ticketMessage}
                onChange={(e) => setTicketMessage(e.target.value)}
                className="w-full rounded-lg bg-[#0C100F] border border-[#F4F1EA]/12 px-3.5 py-2.5 text-xs text-[#F4F1EA] placeholder:text-[#9BA59E]/60 focus:outline-none focus:border-[#C9A25B] resize-none"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] font-mono text-[#9BA59E]">
                {ticketMessage.length}/300 characters{ticketSent ? ' · Sent!' : ''}
              </span>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#C9A25B] text-[#0C100F] text-xs font-semibold hover:bg-[#D6B370] transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                {t.sendTicket}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Responsible Play */}
      {tab === 'responsible' && (
        <div className="flex flex-col gap-5">
          <div className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#F4F1EA]">
                  Session Time Reminder
                </h2>
                <p className="text-xs text-[#9BA59E] mt-1">
                  Get a gentle reminder notification once your continuous play session reaches your chosen limit.
                </p>
              </div>
              <div className="text-right font-mono tabular-nums shrink-0">
                <div className="text-xl font-semibold text-[#F5DC8E]">{sessionMinutes}m</div>
                <div className="text-[11px] text-[#9BA59E]">this session</div>
              </div>
            </div>

            {prefs.sessionLimitMin > 0 && (
              <div className="w-full h-2 rounded-full bg-[#0C100F] overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    sessionPct >= 100 ? 'bg-[#B92B27]' : 'bg-[#C9A25B]'
                  }`}
                  style={{ width: `${sessionPct}%` }}
                />
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {[0, 15, 30, 60].map((m) => (
                <button
                  key={m}
                  onClick={() => updatePrefs({ ...prefs, sessionLimitMin: m })}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                    prefs.sessionLimitMin === m
                      ? 'bg-[#C9A25B] border-[#C9A25B] text-[#0C100F]'
                      : 'bg-[#0C100F] border-[#F4F1EA]/12 text-[#E4DFD4] hover:border-[#C9A25B]/50'
                  }`}
                >
                  {m === 0 ? 'Off' : `${m} minutes`}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#F4F1EA]">
                  Daily Virtual Bet Limit Reminder
                </h2>
                <p className="text-xs text-[#9BA59E] mt-1">
                  Track your cumulative virtual wagered chips and receive a reminder when reaching your self-set ceiling.
                </p>
              </div>
              <div className="text-right font-mono tabular-nums shrink-0">
                <div className="text-xl font-semibold text-[#F4F1EA]">
                  {formatChips(totalWageredToday)}
                </div>
                <div className="text-[11px] text-[#9BA59E]">total wagered</div>
              </div>
            </div>

            {prefs.dailyBetLimit > 0 && (
              <div className="w-full h-2 rounded-full bg-[#0C100F] overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    wagerPct >= 100 ? 'bg-[#B92B27]' : 'bg-[#6EE7B7]'
                  }`}
                  style={{ width: `${wagerPct}%` }}
                />
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {[0, 5000, 25000, 100000].map((v) => (
                <button
                  key={v}
                  onClick={() => updatePrefs({ ...prefs, dailyBetLimit: v })}
                  className={`px-4 py-2 rounded-lg text-xs font-mono border transition-colors ${
                    prefs.dailyBetLimit === v
                      ? 'bg-[#C9A25B] border-[#C9A25B] text-[#0C100F] font-semibold'
                      : 'bg-[#0C100F] border-[#F4F1EA]/12 text-[#E4DFD4] hover:border-[#C9A25B]/50'
                  }`}
                >
                  {v === 0 ? 'Off' : `${formatChips(v)} chips`}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#F4F1EA]/10 bg-[#0C100F] p-5 text-xs text-[#9BA59E] leading-relaxed">
            Playing should always remain fun and stress-free. Take regular breaks, never chase virtual losses, and keep entertainment balanced with everyday life. Rvision Casino is intended strictly for virtual play entertainment.
          </div>
        </div>
      )}

      {/* Terms & Privacy */}
      {tab === 'terms' && (
        <div className="rounded-2xl bg-[#131917] border border-[#F4F1EA]/10 p-6 sm:p-8 flex flex-col gap-6 text-sm text-[#E4DFD4]/85 leading-relaxed">
          <section className="flex flex-col gap-2">
            <h2 className="font-display text-2xl font-semibold text-[#F4F1EA] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#C9A25B]" />
              Virtual Play-Money Terms
            </h2>
            <p className="text-xs text-[#9BA59E]">
              Rvision Casino is a strictly virtual entertainment platform. All chip balances, bonuses, deposit requests, and cash-out logs carry zero real-world monetary value and cannot be exchanged, redeemed, or transferred for legal tender.
            </p>
          </section>

          <section className="flex flex-col gap-2 border-t border-[#F4F1EA]/8 pt-5">
            <h2 className="font-display text-2xl font-semibold text-[#F4F1EA] flex items-center gap-2">
              <Lock className="w-5 h-5 text-[#C9A25B]" />
              Privacy & Data Handling
            </h2>
            <ul className="list-disc list-inside text-xs text-[#9BA59E] space-y-1.5">
              <li>Sign-in uses Google authentication or local/player aliases to sync your virtual balance and game history.</li>
              <li>Linked e-wallet entries are stored solely as masked display aliases on your device—do not enter real bank numbers, PINs, or OTP codes.</li>
              <li>Your public leaderboard entry displays only your chosen display name, virtual chip balance, biggest win, and round count (never your email).</li>
              <li>Round history, bonus ledgers, and client seeds remain verifiable directly through your browser via Web Crypto SHA-256.</li>
            </ul>
          </section>

          <section className="flex flex-col gap-2 border-t border-[#F4F1EA]/8 pt-5">
            <h2 className="font-display text-2xl font-semibold text-[#F4F1EA]">
              Fair Play & Integrity
            </h2>
            <p className="text-xs text-[#9BA59E]">
              All players receive the same configured Target RTP displayed publicly inside the Lobby and games. Automated tampering, abusive scripts, or attempts to circumvent account protections may result in resetting virtual balances or suspending account sync.
            </p>
          </section>
        </div>
      )}
    </div>
  );
};
