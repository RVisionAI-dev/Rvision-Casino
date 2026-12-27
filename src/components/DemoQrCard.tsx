import React, { useState } from 'react';
import { Check, Copy, Link2, QrCode, ScanLine } from 'lucide-react';
import { formatChips } from '../types/casino';

interface Props {
  amount: number;
  referenceCode?: string;
  onCopy?: () => void;
}

/**
 * GCash deposit QR card.
 * Shows ONLY the cropped QR code (owner-provided GCash QR, cropped to the
 * QR itself with a white quiet zone so it still scans). No account name,
 * phone number, or user ID is displayed.
 * Deposit requests still require admin approval before chips are credited.
 */
const GCASH_QR_SRC = `${import.meta.env.BASE_URL}assets/gcash-qr.png`;

export const DemoQrCard: React.FC<Props> = ({ amount, referenceCode = 'PLAY', onCopy }) => {
  const [copied, setCopied] = useState(false);
  const [qrError, setQrError] = useState(false);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://rvision-casino.app';
  const payLink = `${origin}/?deposit=virtual&amount=${encodeURIComponent(
    String(Math.max(1, amount))
  )}&ref=${encodeURIComponent(referenceCode)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(payLink);
      setCopied(true);
      onCopy?.();
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#C9A25B]/35 bg-[#0C100F] p-4 flex flex-col sm:flex-row items-center gap-4">
      <div className="shrink-0 flex flex-col items-center gap-1.5">
        {!qrError ? (
          <img
            src={GCASH_QR_SRC}
            alt="GCash deposit QR code — scan with your GCash app to pay"
            className="w-44 h-44 sm:w-52 sm:h-52 rounded-lg bg-white object-contain"
            draggable={false}
            onError={() => setQrError(true)}
          />
        ) : (
          <div className="w-44 h-44 sm:w-52 sm:h-52 rounded-lg bg-[#F4F1EA] flex flex-col items-center justify-center gap-2 text-[#0C100F] p-4 text-center">
            <QrCode className="w-10 h-10" />
            <span className="text-[11px] font-semibold leading-snug">
              GCash QR unavailable right now. Please use Cash Handover or ask support.
            </span>
          </div>
        )}
        <span className="text-[10px] font-mono font-semibold text-[#F5DC8E] flex items-center gap-1">
          <QrCode className="w-3 h-3" />
          GCASH QR — {formatChips(amount)} CHIPS
        </span>
      </div>

      <div className="flex-1 min-w-0 flex flex-col gap-2 w-full">
        <div className="text-xs font-semibold text-[#F4F1EA] flex items-center gap-1.5">
          <ScanLine className="w-3.5 h-3.5 text-[#C9A25B]" />
          Scan to deposit {formatChips(amount)} chips via GCash
        </div>
        <ol className="text-[11px] text-[#9BA59E] leading-relaxed list-decimal list-inside flex flex-col gap-0.5">
          <li>Open your GCash app and scan this QR code.</li>
          <li>Enter exactly {formatChips(amount)} and confirm the payment.</li>
          <li>Submit your deposit request below with your reference / memo.</li>
          <li>An admin verifies your payment, then your chips (plus any promo bonus) are credited.</li>
        </ol>
        <p className="text-[11px] text-[#9BA59E] leading-relaxed">
          Only the QR code is shown — no account details. Transfer fees may apply on GCash&apos;s side.
        </p>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono text-[#9BA59E] flex items-center gap-1 shrink-0">
            <Link2 className="w-3 h-3" />
            Request link
          </span>
          <input
            type="text"
            readOnly
            value={payLink}
            className="flex-1 min-w-0 rounded bg-[#131917] border border-[#F4F1EA]/12 px-2.5 py-1.5 font-mono text-[11px] text-[#E4DFD4] truncate"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="px-3 py-1.5 rounded bg-[#1A221F] border border-[#C9A25B]/45 text-[11px] font-semibold text-[#F5DC8E] hover:bg-[#C9A25B] hover:text-[#0C100F] inline-flex items-center gap-1 shrink-0"
          >
            {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
    </div>
  );
};
