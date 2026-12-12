'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useWallets } from '@/context/WalletContext';
import {
  NOCTIS_CONFIG,
  type EventTemplate,
  type EventTierConfig,
} from '@/lib/config';
import {
  adaToLovelace,
  computeMaxResaleLovelace,
  formatAda,
  formatLkrFromLovelace,
  generateTicketLabelSlug,
} from '@/lib/ticket-rules';
import { generateZkEligibilityAndCommit } from '@/lib/midnight/zkGate';
import { mintCip68Ticket } from '@/lib/cardano/transactions';
import { cexplorerTxUrl } from '@/lib/cardano/provider';

interface ZKBuyDrawerProps {
  event: EventTemplate | null;
  tier: EventTierConfig | null;
  onClose: () => void;
}

type CheckoutStep = 'idle' | 'witness' | 'proving' | 'minting' | 'done' | 'error';

export function ZKBuyDrawer({ event, tier, onClose }: ZKBuyDrawerProps) {
  const { cardano, midnight, connectCardanoLace } = useWallets();

  const [birthYear, setBirthYear] = useState('2004');
  const [studentId, setStudentId] = useState('');
  const [mintScriptCbor, setMintScriptCbor] = useState(NOCTIS_CONFIG.cardanoPolicyCbor);
  const [step, setStep] = useState<CheckoutStep>('idle');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [commitmentHex, setCommitmentHex] = useState<string | null>(null);

  useEffect(() => {
    if (!event || !tier) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [event, tier, onClose]);

  if (!event || !tier) return null;

  const priceLovelace = adaToLovelace(tier.priceAda);
  const maxResaleLovelace = computeMaxResaleLovelace(
    priceLovelace,
    event.maxResaleMarkupPercent
  );

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setTxHash(null);

    try {
      setStep('witness');
      setStatusMessage(
        '1. Generating local private witnesses (NIC birth year & secret ticket key)...'
      );

      const zkResult = await generateZkEligibilityAndCommit({
        midnightSession: midnight.session,
        eventId: event.eventId,
        birthYear: Number(birthYear),
        studentId,
        requireMinAge18: tier.requireMinAge18,
        requireStudent: tier.requireStudent,
        onProgress: (msg) => {
          if (msg.startsWith('2.')) setStep('proving');
          setStatusMessage(msg);
        },
      });

      setCommitmentHex(zkResult.commitmentHex);

      if (!cardano.connected || !cardano.wallet) {
        throw new Error(
          'Cardano Lace wallet is not connected. Connect Cardano Lace (Preprod) to mint your CIP-68 ticket.'
        );
      }

      if (!mintScriptCbor.trim()) {
        throw new Error(
          'Paste your compiled Aiken ticket_policy Plutus V3 CBOR hex (from plutus.json) to sign and submit the live CIP-68 mint transaction on Cardano Preprod.'
        );
      }

      setStep('minting');
      setStatusMessage(
        '3. Minting CIP-68 (100) + (222) NFT pair on Cardano Preprod...'
      );

      const labelSlug = generateTicketLabelSlug(event.eventId);
      const submittedHash = await mintCip68Ticket({
        wallet: cardano.wallet,
        eventId: event.eventId,
        tierName: tier.id,
        labelSlug,
        priceLovelace,
        maxResaleLovelace,
        royaltyBps: Math.round(event.royaltyPercent * 100),
        midnightCommitmentHex: zkResult.commitmentHex,
        mintScriptCborHex: mintScriptCbor.trim(),
      });

      setTxHash(submittedHash);
      setStep('done');
      setStatusMessage('CIP-68 Ticket minted live on Cardano Preprod.');
    } catch (err) {
      setStep('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'ZK checkout failed.'
      );
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="zk-checkout-title"
      >
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.2 }}
          className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-zinc-800 bg-[#111114] p-6 shadow-2xl sm:rounded-2xl"
        >
          <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-zinc-700 sm:hidden" />

          <div className="flex items-start justify-between gap-4 border-b border-zinc-800 pb-4">
            <div>
              <p className="text-xs font-medium text-violet-400">
                Midnight ZK Checkout · Cardano CIP-68
              </p>
              <h2
                id="zk-checkout-title"
                className="mt-1 text-xl font-bold text-zinc-50"
              >
                {event.title}
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                {tier.label} · {event.venue}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ZK checkout drawer"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleCheckout} className="mt-5 space-y-5">
            {/* Price & Cap Summary */}
            <div className="grid grid-cols-2 gap-4 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 text-xs">
              <div>
                <p className="text-zinc-400">Primary Mint Price</p>
                <p className="mt-1 font-mono text-base font-semibold text-zinc-50 tabular-nums">
                  {formatAda(priceLovelace)}
                </p>
                <p className="font-mono text-zinc-400 tabular-nums">
                  {formatLkrFromLovelace(priceLovelace)}
                </p>
              </div>
              <div>
                <p className="text-zinc-400">On-Chain Resale Cap</p>
                <p className="mt-1 font-mono text-base font-semibold text-emerald-400 tabular-nums">
                  {formatAda(maxResaleLovelace)}
                </p>
                <p className="text-zinc-400">
                  Max +{event.maxResaleMarkupPercent}% · {event.royaltyPercent}%
                  royalty
                </p>
              </div>
            </div>

            {/* Wallet Readiness */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 text-xs">
              {cardano.connected ? (
                <span className="text-emerald-400 font-medium">
                  Cardano Lace connected · ZK Relayer Active · Gasless
                </span>
              ) : (
                <>
                  <span className="text-zinc-300">
                    Connect Cardano Lace (Preprod) to mint · ZK Relayer Active (Gasless):
                  </span>
                  <button
                    type="button"
                    onClick={() => void connectCardanoLace('lace')}
                    className="rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-zinc-950 hover:bg-emerald-400"
                  >
                    Connect Cardano
                  </button>
                </>
              )}
            </div>

            {/* Local Private Witnesses */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-medium text-zinc-300">
                <Lock className="h-3.5 w-3.5 text-violet-400" />
                <span>
                  Local Device Witnesses (never transmitted to any server)
                </span>
              </div>

              <div>
                <label
                  htmlFor="zk-birth-year"
                  className="block text-xs font-medium text-zinc-300"
                >
                  NIC Birth Year {tier.requireMinAge18 ? '(18+ Required: ≤ 2008)' : '(Optional / Standard Witness)'}
                </label>
                <input
                  id="zk-birth-year"
                  type="number"
                  min={1920}
                  max={2026}
                  required
                  value={birthYear}
                  onChange={(e) => setBirthYear(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:border-violet-500 focus:outline-none tabular-nums"
                />
              </div>

              {tier.requireStudent && (
                <div>
                  <label
                    htmlFor="zk-student-id"
                    className="block text-xs font-medium text-zinc-300"
                  >
                    University Student Credential ID (Hashed Locally)
                  </label>
                  <input
                    id="zk-student-id"
                    type="text"
                    required
                    placeholder="e.g. UOM-2026-CS-4812"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:border-violet-500 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="mint-cbor-hex"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Compiled Aiken `ticket_policy` Plutus V3 CBOR Hex
                </label>
                <textarea
                  id="mint-cbor-hex"
                  rows={2}
                  placeholder="Paste compiledCode CBOR hex from contracts/cardano/plutus.json"
                  value={mintScriptCbor}
                  onChange={(e) => setMintScriptCbor(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 font-mono text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  Target Policy ID:{' '}
                  <span className="font-mono">
                    {NOCTIS_CONFIG.cardanoPolicyId || 'Not configured in .env.local'}
                  </span>
                </p>
              </div>
            </div>

            {/* Step-by-Step Cryptographic Progress */}
            {step !== 'idle' && (
              <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-xs">
                <div className="flex items-center gap-2 font-medium text-zinc-200">
                  {step === 'done' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  ) : step === 'error' ? (
                    <AlertTriangle className="h-4 w-4 text-red-400 shrink-0" />
                  ) : (
                    <ShieldCheck className="h-4 w-4 text-violet-400 shrink-0" />
                  )}
                  <span>{statusMessage || 'Cryptographic pipeline status'}</span>
                </div>

                {commitmentHex && (
                  <p className="font-mono text-[11px] text-zinc-400 break-all">
                    Midnight Commitment: {commitmentHex}
                  </p>
                )}

                {errorMessage && (
                  <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-red-300">
                    {errorMessage}
                  </p>
                )}

                {txHash && (
                  <a
                    href={cexplorerTxUrl(txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 font-mono text-emerald-400 hover:underline"
                  >
                    <span>View Live Preprod Tx on Cexplorer: {txHash.slice(0, 16)}...</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-zinc-800 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  step === 'witness' || step === 'proving' || step === 'minting'
                }
                className="min-h-[44px] rounded-lg bg-emerald-500 px-5 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
              >
                {step === 'witness' || step === 'proving' || step === 'minting'
                  ? 'Processing Proof & Mint...'
                  : 'Prove Eligibility & Mint Ticket'}
              </button>
            </div>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
