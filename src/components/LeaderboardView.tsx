import React from 'react';
import { RefreshCw } from 'lucide-react';
import { formatChips, LeaderboardEntry } from '../types/casino';

interface Props {
  entries: LeaderboardEntry[];
  loading: boolean;
  currentUid?: string | null;
  onRefresh: () => void;
  onSignIn: () => void;
  isCloudAccount: boolean;
}

export const LeaderboardView: React.FC<Props> = ({
  entries,
  loading,
  currentUid,
  onRefresh,
  onSignIn,
  isCloudAccount,
}) => {
  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#F4F1EA]/10 pb-5">
        <div>
          <h1 className="font-display text-4xl font-semibold text-[#F4F1EA] mb-1">
            Leaderboard
          </h1>
          <p className="text-sm text-[#9BA59E]">
            Highest virtual-chip bankrolls across signed-in players (no email addresses displayed).
          </p>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-[#1A221F] border border-[#F4F1EA]/15 text-xs font-semibold text-[#F4F1EA] hover:bg-[#242F2B] inline-flex items-center gap-2 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {!isCloudAccount && (
        <div className="rounded-xl bg-[#131917] border border-[#C9A25B]/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-[#E4DFD4]">
            Sign in with Google to save your virtual chip wallet to the cloud and appear on the public standings.
          </p>
          <button
            onClick={onSignIn}
            className="px-5 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] transition-colors whitespace-nowrap shrink-0"
          >
            Sign In
          </button>
        </div>
      )}

      <div className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 overflow-hidden">
        {loading && entries.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#9BA59E]">Loading standings…</div>
        ) : entries.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#9BA59E]">
            No public standings recorded yet. Sign in and play a round of Ace Cascade to take first place.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#F4F1EA]/10 text-xs text-[#9BA59E]">
                  <th className="py-3.5 px-5 font-medium">Rank</th>
                  <th className="py-3.5 px-5 font-medium">Player</th>
                  <th className="py-3.5 px-5 font-medium text-right">Chips</th>
                  <th className="py-3.5 px-5 font-medium text-right">Biggest Win</th>
                  <th className="py-3.5 px-5 font-medium text-right">Rounds</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F1EA]/6 text-sm">
                {entries.map((entry, idx) => {
                  const isMe = currentUid && entry.userId === currentUid;
                  return (
                    <tr
                      key={entry.userId}
                      className={isMe ? 'bg-[#C9A25B]/10' : 'hover:bg-[#1A221F]/60'}
                    >
                      <td className="py-3.5 px-5 font-mono tabular-nums text-[#C9A25B] font-semibold">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-5 font-medium text-[#F4F1EA]">
                        {entry.displayName}
                        {isMe && (
                          <span className="ml-2 text-xs text-[#C9A25B]">(You)</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono tabular-nums font-semibold text-[#F4F1EA]">
                        {formatChips(entry.balance)}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#9BA59E]">
                        {formatChips(entry.biggestWin)}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#9BA59E]">
                        {entry.gamesPlayed}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
