import React from 'react';
import { ShieldCheck } from 'lucide-react';
import {
  BetRecord,
  CashierTransaction,
  formatChips,
  GAME_LABELS,
} from '../types/casino';

interface Props {
  bets: BetRecord[];
  transactions: CashierTransaction[];
  onVerifyBet: (bet: BetRecord) => void;
}

export const HistoryView: React.FC<Props> = ({ bets, transactions, onVerifyBet }) => {
  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col gap-8">
      <div className="border-b border-[#F4F1EA]/10 pb-5">
        <h1 className="font-display text-4xl font-semibold text-[#F4F1EA] mb-1">
          Round History & Deposits
        </h1>
        <p className="text-sm text-[#9BA59E]">
          Append-only record of your recent spins, hands, and virtual-chip reloads.
        </p>
      </div>

      {/* Bets Table */}
      <section className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 overflow-hidden">
        <div className="px-5 py-4 border-b border-[#F4F1EA]/10">
          <h2 className="font-display text-2xl font-semibold text-[#F4F1EA]">Recent Rounds</h2>
        </div>
        {bets.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#9BA59E]">
            No rounds played yet. Try Ace Cascade or Blackjack to start your ledger.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#F4F1EA]/10 text-xs text-[#9BA59E]">
                  <th className="py-3 px-5 font-medium">Game</th>
                  <th className="py-3 px-5 font-medium">Result</th>
                  <th className="py-3 px-5 font-medium text-right">Bet</th>
                  <th className="py-3 px-5 font-medium text-right">Payout</th>
                  <th className="py-3 px-5 font-medium text-right">Net</th>
                  <th className="py-3 px-5 font-medium text-right">Fairness</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F1EA]/6 text-sm">
                {bets.map((b) => (
                  <tr key={b.id} className="hover:bg-[#1A221F]/60">
                    <td className="py-3 px-5 font-medium text-[#F4F1EA] whitespace-nowrap">
                      {GAME_LABELS[b.game]}
                    </td>
                    <td className="py-3 px-5 text-[#9BA59E] max-w-xs truncate">
                      {b.summary}
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums text-[#E4DFD4]">
                      {formatChips(b.betAmount)}
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums text-[#E4DFD4]">
                      {formatChips(b.payout)}
                    </td>
                    <td
                      className={`py-3 px-5 text-right font-mono tabular-nums font-semibold ${
                        b.netChange > 0
                          ? 'text-[#6EE7B7]'
                          : b.netChange < 0
                          ? 'text-[#FCA5A5]'
                          : 'text-[#9BA59E]'
                      }`}
                    >
                      {b.netChange > 0 ? `+${formatChips(b.netChange)}` : formatChips(b.netChange)}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        onClick={() => onVerifyBet(b)}
                        className="inline-flex items-center gap-1 text-xs text-[#C9A25B] hover:underline whitespace-nowrap"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Verify
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Deposit & Bonus Grants */}
      <section className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 overflow-hidden">
        <div className="px-5 py-4 border-b border-[#F4F1EA]/10">
          <h2 className="font-display text-2xl font-semibold text-[#F4F1EA]">Deposit & Bonus Grants</h2>
        </div>
        {transactions.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#9BA59E]">No deposit grant records yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#F4F1EA]/10 text-xs text-[#9BA59E]">
                  <th className="py-3 px-5 font-medium">Description</th>
                  <th className="py-3 px-5 font-medium text-right">Amount</th>
                  <th className="py-3 px-5 font-medium text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F1EA]/6 text-sm">
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-3 px-5 text-[#E4DFD4]">{tx.note}</td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums text-[#6EE7B7]">
                      +{formatChips(tx.amount)}
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums text-[#F4F1EA]">
                      {formatChips(tx.balanceAfter)}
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
