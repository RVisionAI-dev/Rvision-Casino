import React from 'react';
import { ShieldCheck } from 'lucide-react';

interface Props {
  title?: string;
  className?: string;
}

/** Shown wherever free/self-credit used to live when the admin-only credit mode is on. */
export const SelfCreditNotice: React.FC<Props> = ({
  title = 'Chips are added by the admin',
  className = '',
}) => (
  <div
    className={`rounded-xl border border-[#C9A25B]/35 bg-[#1B1813] px-4 py-3 flex items-start gap-3 text-xs text-[#F5DC8E] ${className}`}
  >
    <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
    <div className="leading-relaxed">
      <div className="font-semibold">{title}</div>
      <p className="text-[#E4DFD4]/80">
        Free refills, bonuses, streaks and promo codes are off. Open Cashier → Deposit to send a
        chip request, and the admin will credit your wallet after review.
      </p>
    </div>
  </div>
);
