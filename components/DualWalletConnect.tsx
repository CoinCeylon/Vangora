'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  ExternalLink,
  LogOut,
  RefreshCw,
  Server,
  Shield,
  Wallet,
  X,
} from 'lucide-react';
import { useWallets } from '@/context/WalletContext';
import { formatAda } from '@/lib/ticket-rules';
import { formatDust } from '@/lib/midnight/connector';
import { cexplorerAddressUrl } from '@/lib/cardano/provider';

function truncateAddr(addr: string): string {
  if (addr.length <= 18) return addr;
  return `${addr.slice(0, 10)}...${addr.slice(-6)}`;
}

export function DualWalletConnect() {
  const {
    cardano,
    midnight,
    proofServer,
    connectCardanoLace,
    disconnectCardano,
    connectMidnight,
    disconnectMidnight,
    refreshBalances,
    refreshProofServer,
  } = useWallets();

  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const bothConnected = cardano.connected && midnight.connected;
  const eitherConnected = cardano.connected || midnight.connected;

  const buttonLabel = bothConnected
    ? `${truncateAddr(cardano.address)}`
    : cardano.connected
      ? `Cardano ${truncateAddr(cardano.address)}`
      : midnight.connected
        ? `Midnight ${truncateAddr(midnight.session?.shieldedAddress || '')}`
        : 'Connect Cardano';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
          eitherConnected
            ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
            : 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
        }`}
      >
        <Wallet className="h-3.5 w-3.5 shrink-0" />
        <span className={eitherConnected ? 'font-mono tabular-nums' : ''}>
          {buttonLabel}
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dual-wallet-dialog-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.98, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 8 }}
              transition={{ duration: 0.18 }}
              className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-[#111114] p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4 border-b border-zinc-800 pb-4">
                <div>
                  <h2
                    id="dual-wallet-dialog-title"
                    className="text-lg font-semibold text-zinc-50"
                  >
                    Cardano Preprod &amp; Midnight ZK
                  </h2>
                  <p className="mt-1 text-xs text-zinc-400">
                    Cardano Lace required · Midnight ZK Relayer Active · Gasless
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close wallet dialog"
                  className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 space-y-4">
                {/* Cardano Lace */}
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-zinc-100">
                        Cardano Lace (Preprod · Required)
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        CIP-68 Ticket Minting, Resale &amp; MarkUsed
                      </p>
                    </div>
                    {cardano.connected ? (
                      <button
                        type="button"
                        onClick={disconnectCardano}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Disconnect</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={cardano.connecting}
                        onClick={() => connectCardanoLace('lace')}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                      >
                        {cardano.connecting ? 'Connecting...' : 'Connect Lace'}
                      </button>
                    )}
                  </div>

                  {cardano.connected ? (
                    <div className="mt-3 space-y-1.5 border-t border-zinc-800/80 pt-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-zinc-400">Address</span>
                        <a
                          href={cexplorerAddressUrl(cardano.address)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-emerald-400 hover:underline tabular-nums"
                        >
                          {truncateAddr(cardano.address)}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-zinc-400">Live Koios Balance</span>
                        <span className="font-mono font-medium text-zinc-100 tabular-nums">
                          {formatAda(cardano.lovelaceBalance)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2.5 text-xs text-zinc-400">
                      {cardano.availableWallets.length > 0
                        ? `Detected wallets: ${cardano.availableWallets.join(', ')}`
                        : 'No CIP-30 wallet found. Install Lace and switch to Cardano Preprod.'}
                    </p>
                  )}

                  {cardano.error && (
                    <p className="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                      {cardano.error}
                    </p>
                  )}
                </div>

                {/* Midnight Lace */}
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-zinc-100">
                        Midnight Lace (Optional)
                      </p>
                      <p className="mt-0.5 text-xs text-emerald-400">
                        ZK Relayer Active · Gasless (no Midnight wallet needed)
                      </p>
                    </div>
                    {midnight.connected ? (
                      <button
                        type="button"
                        onClick={disconnectMidnight}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Disconnect</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={midnight.connecting}
                        onClick={connectMidnight}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-violet-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-400 disabled:opacity-50"
                      >
                        {midnight.connecting
                          ? 'Connecting...'
                          : 'Connect Midnight'}
                      </button>
                    )}
                  </div>

                  {midnight.connected && midnight.session ? (
                    <div className="mt-3 space-y-1.5 border-t border-zinc-800/80 pt-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-zinc-400">Shielded Address</span>
                        <span className="font-mono text-violet-300 tabular-nums">
                          {truncateAddr(midnight.session.shieldedAddress)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-zinc-400">tDUST Balance</span>
                        <span className="font-mono font-medium text-zinc-100 tabular-nums">
                          {formatDust(midnight.session.dustBalance)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2.5 text-xs text-zinc-400">
                      {midnight.installed
                        ? 'Midnight Lace DApp connector detected. Click Connect Midnight to authorize.'
                        : 'window.midnight.mnLace not detected. Enable Midnight in Lace Preprod.'}
                    </p>
                  )}

                  {midnight.error && (
                    <p className="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                      {midnight.error}
                    </p>
                  )}
                </div>

                {/* Proof Server Health */}
                <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    {proofServer.online ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Server className="h-4 w-4 text-amber-400 shrink-0" />
                    )}
                    <div>
                      <p className="font-medium text-zinc-200">
                        Midnight Proof Server ({proofServer.url})
                      </p>
                      <p className="text-zinc-400">{proofServer.detail}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void refreshProofServer()}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-zinc-800 px-2.5 py-1 text-zinc-300 hover:bg-zinc-800"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Recheck</span>
                  </button>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-3 border-t border-zinc-800 pt-4">
                <a
                  href="https://docs.cardano.org/cardano-testnets/tools/faucet"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200"
                >
                  <Shield className="h-3.5 w-3.5" />
                  <span>Preprod Faucet</span>
                </a>
                <div className="flex items-center gap-2">
                  {eitherConnected && (
                    <button
                      type="button"
                      onClick={() => void refreshBalances()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Refresh</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="min-h-[38px] rounded-lg bg-zinc-100 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white"
                  >
                    Done
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
