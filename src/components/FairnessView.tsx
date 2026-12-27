import React, { useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { generateRandomSeed, sha256Hex } from '../lib/provablyFair';
import { BetRecord } from '../types/casino';

interface Props {
  clientSeed: string;
  nonce: number;
  onChangeClientSeed: (seed: string) => void;
  selectedBet?: BetRecord | null;
}

export const FairnessView: React.FC<Props> = ({
  clientSeed,
  nonce,
  onChangeClientSeed,
  selectedBet,
}) => {
  const [seedInput, setSeedInput] = useState(clientSeed);
  const [verifyServerSeed, setVerifyServerSeed] = useState(selectedBet?.serverSeed || '');
  const [verifyExpectedHash, setVerifyExpectedHash] = useState(
    selectedBet?.serverSeedHash || ''
  );
  const [computedHash, setComputedHash] = useState('');
  const [matchResult, setMatchResult] = useState<boolean | null>(null);

  useEffect(() => {
    setSeedInput(clientSeed);
  }, [clientSeed]);

  useEffect(() => {
    if (selectedBet) {
      setVerifyServerSeed(selectedBet.serverSeed);
      setVerifyExpectedHash(selectedBet.serverSeedHash);
      sha256Hex(selectedBet.serverSeed).then((h) => {
        setComputedHash(h);
        setMatchResult(h === selectedBet.serverSeedHash.toLowerCase());
      });
    }
  }, [selectedBet]);

  const handleRunVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyServerSeed.trim()) return;
    const h = await sha256Hex(verifyServerSeed.trim());
    setComputedHash(h);
    if (verifyExpectedHash.trim()) {
      setMatchResult(h === verifyExpectedHash.trim().toLowerCase());
    } else {
      setMatchResult(null);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-8">
      <div className="border-b border-[#F4F1EA]/10 pb-5">
        <h1 className="font-display text-4xl font-semibold text-[#F4F1EA] mb-2">
          SHA-256 seeded Verification
        </h1>
        <p className="text-sm text-[#9BA59E] max-w-2xl leading-relaxed">
          Every spin of Ace Cascade and every hand at our tables derives its outcome from a deterministic SHA-256 stream combining a round server seed, your personal client seed, and a sequential nonce.
        </p>
      </div>

      {/* Player Seed Configuration */}
      <section className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-[#C9A25B]">
            <ShieldCheck className="w-5 h-5" />
            <h2 className="font-display text-2xl font-semibold text-[#F4F1EA]">
              Active Client Seed
            </h2>
          </div>
          <span className="font-mono tabular-nums text-xs text-[#9BA59E]">
            Next Nonce: {nonce}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={seedInput}
            onChange={(e) => setSeedInput(e.target.value)}
            maxLength={64}
            className="flex-1 px-4 py-2.5 rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 text-sm font-mono text-[#F4F1EA] focus:outline-none focus:border-[#C9A25B]"
            placeholder="Enter custom client seed"
          />
          <button
            onClick={() => onChangeClientSeed(seedInput)}
            className="px-5 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] transition-colors whitespace-nowrap"
          >
            Save Seed
          </button>
          <button
            onClick={() => {
              const fresh = generateRandomSeed(8);
              setSeedInput(fresh);
              onChangeClientSeed(fresh);
            }}
            className="px-4 py-2.5 rounded-lg bg-[#1A221F] border border-[#F4F1EA]/15 text-[#F4F1EA] text-sm font-medium hover:bg-[#242F2B] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <RefreshCw className="w-4 h-4" />
            Randomize
          </button>
        </div>
      </section>

      {/* Hash Commitment Verifier */}
      <section className="rounded-xl bg-[#131917] border border-[#F4F1EA]/10 p-6">
        <h2 className="font-display text-2xl font-semibold text-[#F4F1EA] mb-4">
          Verify a Round Hash
        </h2>
        <form onSubmit={handleRunVerify} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-xs text-[#9BA59E]">
            Revealed Server Seed
            <input
              type="text"
              value={verifyServerSeed}
              onChange={(e) => setVerifyServerSeed(e.target.value)}
              className="px-4 py-2.5 rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 text-sm font-mono text-[#F4F1EA] focus:outline-none focus:border-[#C9A25B]"
              placeholder="Paste server seed from bet history"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs text-[#9BA59E]">
            Expected SHA-256 Commitment Hash
            <input
              type="text"
              value={verifyExpectedHash}
              onChange={(e) => setVerifyExpectedHash(e.target.value)}
              className="px-4 py-2.5 rounded-lg bg-[#0C100F] border border-[#F4F1EA]/15 text-sm font-mono text-[#F4F1EA] focus:outline-none focus:border-[#C9A25B]"
              placeholder="Paste 64-character hex hash"
            />
          </label>
          <button
            type="submit"
            className="self-start px-6 py-2.5 rounded-lg bg-[#C9A25B] text-[#0C100F] text-sm font-semibold hover:bg-[#D6B370] transition-colors"
          >
            Compute SHA-256
          </button>
        </form>

        {computedHash && (
          <div className="mt-5 pt-5 border-t border-[#F4F1EA]/10 flex flex-col gap-2">
            <div className="text-xs text-[#9BA59E]">Computed SHA-256 Digest</div>
            <div className="p-3 rounded-lg bg-[#0C100F] font-mono text-xs text-[#F4F1EA] break-all">
              {computedHash}
            </div>
            {matchResult !== null && (
              <div
                className={`mt-2 flex items-center gap-2 text-sm font-medium ${
                  matchResult ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'
                }`}
              >
                {matchResult ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Verified — The revealed seed matches the committed hash.
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4" />
                    Mismatch — Hash does not match the provided commitment.
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      <div className="text-xs text-[#9BA59E] leading-relaxed">
        Notice: Rvision Casino operates strictly with free virtual play chips for entertainment. No real currency deposits, wagers, or withdrawals are supported.
      </div>
    </div>
  );
};
