'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ExternalLink,
  Flame,
  QrCode,
  RefreshCw,
  Ticket,
  Wallet,
} from 'lucide-react';
import { useWallets } from '@/context/WalletContext';
import { NOCTIS_CONFIG } from '@/lib/config';
import {
  cexplorerTxUrl,
  fetchWalletCip68Tickets,
  type OnChainTicketRecord,
} from '@/lib/cardano/provider';
import { formatAda } from '@/lib/ticket-rules';
import { RotatingTicketQR } from '@/components/RotatingTicketQR';
import { ScalperTestModal } from '@/components/ScalperTestModal';

export default function MyTicketsPage() {
  const { cardano, connectCardanoLace } = useWallets();

  const [tickets, setTickets] = useState<OnChainTicketRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [qrTicket, setQrTicket] = useState<OnChainTicketRecord | null>(null);
  const [resaleTicket, setResaleTicket] =
    useState<OnChainTicketRecord | null>(null);

  const loadWalletTickets = useCallback(async () => {
    if (!cardano.connected || !cardano.address) return;
    setLoading(true);
    setError(null);
    try {
      const items = await fetchWalletCip68Tickets(
        cardano.address,
        NOCTIS_CONFIG.cardanoScriptAddress
      );
      setTickets(items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load CIP-68 tickets from Koios Preprod.'
      );
    } finally {
      setLoading(false);
    }
  }, [cardano.connected, cardano.address]);

  useEffect(() => {
    let active = true;
    async function init() {
      await Promise.resolve();
      if (active) {
        await loadWalletTickets();
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [loadWalletTickets]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800 pb-6">
        <div>
          <p className="text-xs font-medium text-emerald-400">
            Fan Ticket Vault · CIP-68 (222) Wallet Assets
          </p>
          <h1 className="mt-1.5 text-3xl font-bold text-zinc-50">
            My Preprod Tickets &amp; P2P Resale
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Present your 15-second rotating gate QR or test Cardano Aiken
            on-chain anti-scalping resale caps.
          </p>
        </div>

        {cardano.connected && (
          <button
            type="button"
            onClick={() => void loadWalletTickets()}
            disabled={loading}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            />
            <span>Sync Lace Vault</span>
          </button>
        )}
      </div>

      {!cardano.connected ? (
        <div className="mt-10 rounded-2xl border border-zinc-800 bg-[#111114] p-8 text-center sm:p-12">
          <Wallet className="mx-auto h-10 w-10 text-emerald-400" />
          <h2 className="mt-4 text-xl font-bold text-zinc-50">
            Connect Cardano Lace (Preprod)
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
            Connect your Lace wallet on Cardano Preprod to query your live
            CIP-68 (222) User NFTs and their on-chain (100) Reference Datums via
            Koios.
          </p>
          <button
            type="button"
            onClick={() => void connectCardanoLace('lace')}
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
          >
            <Wallet className="h-4 w-4" />
            <span>Connect Lace Wallet</span>
          </button>
        </div>
      ) : loading ? (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-60 animate-pulse rounded-2xl border border-zinc-800 bg-[#111114]"
            />
          ))}
        </div>
      ) : error ? (
        <div className="mt-8 rounded-xl border border-red-500/40 bg-red-500/10 p-5 text-sm text-red-200">
          {error}
        </div>
      ) : tickets.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed border-zinc-800 bg-[#111114] p-10 text-center">
          <Ticket className="mx-auto h-10 w-10 text-zinc-500" />
          <h2 className="mt-4 text-lg font-bold text-zinc-100">
            No CIP-68 Tickets Found in Connected Wallet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
            Queried <span className="font-mono text-zinc-300">{cardano.address.slice(0, 16)}...</span>{' '}
            on Cardano Preprod via Koios. Mint or buy a pass on the Marketplace
            to unlock your rotating QR pass.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex min-h-[44px] items-center rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
          >
            Explore Events
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {tickets.map((t) => {
            const isUsed = t.datum?.isUsed ?? false;
            return (
              <article
                key={t.userUnit}
                className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-[#111114] p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-zinc-400">
                      CIP-68 (222) · {t.label}
                    </span>
                    <span
                      className={`font-semibold ${
                        isUsed ? 'text-amber-400' : 'text-emerald-400'
                      }`}
                    >
                      {isUsed ? 'USED AT GATE' : 'VALID PASS'}
                    </span>
                  </div>

                  <h2 className="mt-2 text-xl font-bold text-zinc-50">
                    {t.datum?.eventId || t.label}
                  </h2>
                  <p className="mt-1 text-xs text-zinc-400">
                    Tier: {t.datum?.tierName || 'Standard'} · Royalty:{' '}
                    {t.datum ? `${t.datum.royaltyBps / 100}%` : '—'}
                  </p>

                  <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5 text-xs">
                    <div>
                      <p className="text-zinc-400">Original Price</p>
                      <p className="mt-1 font-mono font-semibold text-zinc-100 tabular-nums">
                        {t.datum
                          ? formatAda(t.datum.originalPriceLovelace)
                          : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-400">Max Resale Cap</p>
                      <p className="mt-1 font-mono font-semibold text-emerald-400 tabular-nums">
                        {t.datum
                          ? formatAda(t.datum.maxResalePriceLovelace)
                          : '—'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setQrTicket(t)}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400"
                  >
                    <QrCode className="h-4 w-4" />
                    <span>Show 15s Rotating Gate QR</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setResaleTicket(t)}
                      className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                    >
                      <Flame className="h-3.5 w-3.5 text-red-400" />
                      <span>Resale / Scalper Test</span>
                    </button>
                    <a
                      href={cexplorerTxUrl(t.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-zinc-800 px-3 py-2 text-xs font-medium text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                    >
                      <span>Cexplorer</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {qrTicket && (
        <RotatingTicketQR
          ticket={qrTicket}
          onClose={() => setQrTicket(null)}
        />
      )}

      {resaleTicket && (
        <ScalperTestModal
          ticket={resaleTicket}
          onClose={() => setResaleTicket(null)}
        />
      )}
    </div>
  );
}
