'use client';

import { useEffect, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  ExternalLink,
  Flame,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useWallets } from '@/context/WalletContext';
import {
  adaToLovelace,
  formatAda,
  lovelaceToAda,
  validateResaleOffer,
} from '@/lib/ticket-rules';
import {
  cexplorerTxUrl,
  fetchMeshUtxosForAddress,
  type OnChainTicketRecord,
} from '@/lib/cardano/provider';
import { resellTicketOnChain } from '@/lib/cardano/transactions';
import { NOCTIS_CONFIG } from '@/lib/config';

interface ScalperTestModalProps {
  ticket: OnChainTicketRecord;
  onClose: () => void;
}

export function ScalperTestModal({ ticket, onClose }: ScalperTestModalProps) {
  const { cardano } = useWallets();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const datum = ticket.datum;
  const originalAda = datum ? lovelaceToAda(datum.originalPriceLovelace) : 25;
  const maxCapAda = datum ? lovelaceToAda(datum.maxResalePriceLovelace) : 27.5;
  const royaltyBps = datum?.royaltyBps ?? 500;

  const [resaleAda, setResaleAda] = useState<string>(String(maxCapAda));
  const [buyerAddress, setBuyerAddress] = useState<string>(
    cardano.address || ''
  );
  const [marketScriptCbor, setMarketScriptCbor] = useState<string>(
    NOCTIS_CONFIG.cardanoMarketCbor
  );
  const [submitting, setSubmitting] = useState(false);
  const [onChainResult, setOnChainResult] = useState<{
    ok: boolean;
    message: string;
    txHash?: string;
  } | null>(null);

  const requestedLovelace = adaToLovelace(Number(resaleAda) || 0);
  const localCheck = datum
    ? validateResaleOffer({
        resalePriceLovelace: requestedLovelace,
        maxResalePriceLovelace: datum.maxResalePriceLovelace,
        royaltyBps,
        isUsed: datum.isUsed,
      })
    : {
        valid: false,
        reason: 'CIP-68 (100) Reference Datum not found on ticket_market script.',
        royaltyLovelace: 0,
        sellerNetLovelace: 0,
      };

  const handleSetScalper2x = () => {
    const scalperAda = Number((originalAda * 2).toFixed(2));
    setResaleAda(String(scalperAda));
    setOnChainResult(null);
  };

  const handleSetValidCap = () => {
    setResaleAda(String(maxCapAda));
    setOnChainResult(null);
  };

  const handleSubmitResale = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setOnChainResult(null);

    try {
      if (!cardano.connected || !cardano.wallet) {
        throw new Error('Connect Cardano Lace (Preprod) first.');
      }
      if (!datum) {
        throw new Error('Ticket Reference Datum missing on Preprod.');
      }
      if (!buyerAddress.startsWith('addr_test1')) {
        throw new Error('Enter a valid Cardano Preprod buyer address (addr_test1...).');
      }
      if (!marketScriptCbor.trim()) {
        throw new Error(
          'Paste compiled Aiken ticket_market Plutus V3 CBOR hex to submit the live resale transaction.'
        );
      }

      const scriptUtxos = await fetchMeshUtxosForAddress(
        NOCTIS_CONFIG.cardanoScriptAddress
      );
      const matchedUtxo = scriptUtxos.find(
        (u) =>
          u.input.txHash === ticket.txHash ||
          u.output.amount.some((a) => a.unit === ticket.referenceUnit)
      );

      if (!matchedUtxo) {
        throw new Error(
          'Reference NFT UTXO not found at NEXT_PUBLIC_CARDANO_SCRIPT_ADDRESS on Preprod.'
        );
      }

      const txHash = await resellTicketOnChain({
        wallet: cardano.wallet,
        userUnit: ticket.userUnit,
        referenceUnit: ticket.referenceUnit,
        resalePriceLovelace: requestedLovelace,
        buyerAddress: buyerAddress.trim(),
        sellerAddress: cardano.address,
        organizerAddress:
          NOCTIS_CONFIG.organizerAddress || cardano.address,
        datum,
        marketScriptCborHex: marketScriptCbor.trim(),
        scriptUtxo: matchedUtxo,
      });

      setOnChainResult({
        ok: true,
        message: 'Capped resale accepted and settled on Cardano Preprod.',
        txHash,
      });
    } catch (err) {
      setOnChainResult({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'Cardano Aiken validator rejected transaction.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scalper-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-800 bg-[#111114] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-800 pb-4">
          <div>
            <p className="text-xs font-medium text-emerald-400">
              Cardano Plutus V3 Anti-Scalping Enforcer
            </p>
            <h2
              id="scalper-modal-title"
              className="mt-1 text-lg font-bold text-zinc-50"
            >
              P2P Resale &amp; Price-Cap Tester
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Asset: {ticket.label}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close resale modal"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmitResale} className="mt-5 space-y-4">
          {/* Quick Price Presets */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleSetValidCap}
              className="min-h-[44px] rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
            >
              Valid Max Cap ({maxCapAda} tADA)
            </button>
            <button
              type="button"
              onClick={handleSetScalper2x}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20"
            >
              <Flame className="h-3.5 w-3.5" />
              <span>Test Scalper Price (2x Markup)</span>
            </button>
          </div>

          <div>
            <label
              htmlFor="resale-price-ada"
              className="block text-xs font-medium text-zinc-300"
            >
              Resale Price (tADA) · On-Chain Max: {maxCapAda} tADA
            </label>
            <input
              id="resale-price-ada"
              type="number"
              step="0.1"
              min="1"
              value={resaleAda}
              onChange={(e) => setResaleAda(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none tabular-nums"
            />
          </div>

          {/* Live Aiken Rule Pre-Flight Evaluation */}
          <div
            className={`rounded-xl border p-3.5 text-xs ${
              localCheck.valid
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-red-500/40 bg-red-500/10 text-red-200'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {localCheck.valid ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-400 shrink-0" />
              ) : (
                <ShieldAlert className="mt-0.5 h-4 w-4 text-red-400 shrink-0" />
              )}
              <div className="space-y-1">
                <p className="font-semibold">
                  {localCheck.valid
                    ? 'Passes ticket_market.ak Price-Cap Invariant'
                    : 'Blocked by ticket_market.ak Anti-Scalping Rule'}
                </p>
                {localCheck.valid ? (
                  <p className="font-mono text-[11px] tabular-nums">
                    Seller receives {formatAda(localCheck.sellerNetLovelace)} ·
                    Organizer royalty ({royaltyBps / 100}%):{' '}
                    {formatAda(localCheck.royaltyLovelace)}
                  </p>
                ) : (
                  <p className="font-mono text-[11px]">{localCheck.reason}</p>
                )}
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="resale-buyer-addr"
              className="block text-xs font-medium text-zinc-300"
            >
              Buyer Cardano Preprod Address (addr_test1...)
            </label>
            <input
              id="resale-buyer-addr"
              type="text"
              placeholder="addr_test1..."
              value={buyerAddress}
              onChange={(e) => setBuyerAddress(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 font-mono text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <details className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3">
            <summary className="cursor-pointer text-xs font-medium text-zinc-300">
              Compiled Aiken `ticket_market` Plutus V3 CBOR{' '}
              <span className="text-emerald-400">
                {marketScriptCbor.trim() ? '(Pre-bundled)' : '(Paste Override)'}
              </span>
            </summary>
            <textarea
              id="market-cbor-hex"
              rows={2}
              placeholder="Paste compiledCode CBOR hex from contracts/cardano/plutus.json"
              value={marketScriptCbor}
              onChange={(e) => setMarketScriptCbor(e.target.value)}
              className="mt-2 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 font-mono text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none"
            />
          </details>

          {onChainResult && (
            <div
              className={`rounded-xl border p-3.5 text-xs ${
                onChainResult.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-red-500/40 bg-red-500/10 text-red-200'
              }`}
            >
              <div className="flex items-start gap-2">
                {onChainResult.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-400 shrink-0" />
                ) : (
                  <AlertOctagon className="mt-0.5 h-4 w-4 text-red-400 shrink-0" />
                )}
                <div className="space-y-1">
                  <p className="font-semibold">{onChainResult.message}</p>
                  {onChainResult.txHash && (
                    <a
                      href={cexplorerTxUrl(onChainResult.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-emerald-300 hover:underline"
                    >
                      View on Cexplorer <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`min-h-[44px] rounded-lg px-5 py-2 text-sm font-semibold transition-colors disabled:opacity-50 ${
                localCheck.valid
                  ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                  : 'bg-red-500 text-white hover:bg-red-400'
              }`}
            >
              {submitting
                ? 'Submitting to Preprod...'
                : localCheck.valid
                  ? 'Submit Capped Resale Tx'
                  : 'Submit Overpriced Tx (Watch Validator Reject)'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
