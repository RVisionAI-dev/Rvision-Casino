import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { CashierChannel } from '../types/casino';

interface Props {
  createdAtMs: number;
  channel: CashierChannel;
}

export function getWaitWindowMinutes(channel: CashierChannel): number {
  if (channel === 'cash_handover') return 15;
  if (channel === 'demo_bank') return 10;
  return 5;
}

export const DepositCountdown: React.FC<Props> = ({ createdAtMs, channel }) => {
  const windowMs = getWaitWindowMinutes(channel) * 60 * 1000;
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const remainingMs = Math.max(0, createdAtMs + windowMs - now);
  const mins = Math.floor(remainingMs / 60000);
  const secs = Math.floor((remainingMs % 60000) / 1000);
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] text-[#F5DC8E]">
      <Clock className="w-3 h-3" />
      {remainingMs > 0 ? `Wait ${formatted}` : 'Due for review'}
    </span>
  );
};
