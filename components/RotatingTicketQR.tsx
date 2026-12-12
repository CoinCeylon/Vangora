'use client';

import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Check, RefreshCw, Shield, X } from 'lucide-react';
import {
  QR_ROTATION_SECONDS,
  buildRotatingQrPayload,
  getSecondsRemainingInBucket,
  getTimestampBucket,
} from '@/lib/ticket-rules';
import { useWallets } from '@/context/WalletContext';
import { loadLocalTicketWitness } from '@/lib/midnight/witnesses';
import type { OnChainTicketRecord } from '@/lib/cardano/provider';

interface RotatingTicketQRProps {
  ticket: OnChainTicketRecord;
  onClose: () => void;
}

export function RotatingTicketQR({ ticket, onClose }: RotatingTicketQRProps) {
  const { cardano } = useWallets();
  const [bucket, setBucket] = useState<number>(() => getTimestampBucket());
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    getSecondsRemainingInBucket()
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [qrReady, setQrReady] = useState(false);
  const [payloadText, setPayloadText] = useState<string>('');
  const [hasWitness, setHasWitness] = useState<boolean>(true);
  const [walletSig, setWalletSig] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Tick every second to rotate every 15 seconds
  useEffect(() => {
    const id = setInterval(() => {
      const nextBucket = getTimestampBucket();
      setSecondsLeft(getSecondsRemainingInBucket());
      setBucket((prev) => (prev !== nextBucket ? nextBucket : prev));
    }, 500);
    return () => clearInterval(id);
  }, []);

  // Derive deterministic bucket signature & render high-contrast QR
  useEffect(() => {
    let active = true;

    async function renderQr() {
      const commitment =
        ticket.datum?.midnightCommitment || '0'.repeat(64);
      const challenge = `${ticket.userUnit}:${commitment}:${bucket}`;

      // Use SHA-256 HMAC-like challenge tag or wallet CIP-8 signature if user requested
      const encoded = new TextEncoder().encode(
        `${challenge}:${cardano.address || 'preprod'}`
      );
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      const sigHex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 32);

      const finalSig = walletSig || `preprod_${sigHex}`;
      const localWitness = loadLocalTicketWitness(commitment);
      if (active) setHasWitness(Boolean(localWitness?.secretTicketKeyHex));
      const jsonPayload = buildRotatingQrPayload({
        assetUnit: ticket.userUnit,
        commitment,
        timestampBucket: bucket,
        signature: finalSig,
        secretTicketKeyHex: localWitness?.secretTicketKeyHex,
      });

      if (active && canvasRef.current) {
        await QRCode.toCanvas(canvasRef.current, jsonPayload, {
          width: 240,
          margin: 2,
          color: {
            dark: '#09090B',
            light: '#FAFAFA',
          },
          errorCorrectionLevel: 'M',
        });
      }

      if (active) {
        setPayloadText(jsonPayload);
        setQrReady(true);
      }
    }

    void renderQr();
    return () => {
      active = false;
    };
  }, [ticket, bucket, cardano.address, walletSig]);

  const handleCip8Sign = async () => {
    if (!cardano.wallet || !cardano.address) return;
    try {
      const commitment =
        ticket.datum?.midnightCommitment || '0'.repeat(64);
      const msgHex = Array.from(
        new TextEncoder().encode(`${ticket.userUnit}:${commitment}:${bucket}`)
      )
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      const signed = await cardano.wallet.signData(msgHex, cardano.address);
      setWalletSig(signed.signature.slice(0, 48));
    } catch {
      // User rejected CIP-8 sign prompt; keep challenge tag
    }
  };

  const progressPct = Math.max(
    0,
    Math.min(100, (secondsLeft / QR_ROTATION_SECONDS) * 100)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rotating-qr-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#111114] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-emerald-400">
              Anti-Screenshot Gate Pass · 15s Rotation
            </p>
            <h2
              id="rotating-qr-title"
              className="mt-1 text-lg font-bold text-zinc-50"
            >
              {ticket.datum?.eventId || ticket.label}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Tier: {ticket.datum?.tierName || 'CIP-68'} · Status:{' '}
              {ticket.datum?.isUsed ? 'USED' : 'VALID'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rotating QR modal"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* High-Contrast QR Surface */}
        <div className="mt-5 flex flex-col items-center rounded-xl border border-zinc-800 bg-zinc-950 p-5">
          <div className="relative flex h-60 w-60 items-center justify-center rounded-lg bg-white p-2">
            <canvas
              ref={canvasRef}
              aria-label={`Rotating gate QR pass for ${ticket.label}`}
              className="h-full w-full"
            />
            {!qrReady && (
              <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-zinc-900 text-xs text-zinc-400">
                Generating QR...
              </span>
            )}
          </div>

          {/* Visual 15s Countdown Bar */}
          <div className="mt-4 w-full">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-zinc-400">
                <RefreshCw className="h-3 w-3 text-emerald-400" />
                <span>Bucket #{bucket}</span>
              </span>
              <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                Rotates in {secondsLeft}s
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full bg-emerald-500 transition-all duration-500 ease-linear"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {!hasWitness && (
          <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            Local ZK secret witness not found in this browser. Tickets minted before this session or from another wallet cannot prove gate ownership here.
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => void handleCip8Sign()}
            disabled={!cardano.connected}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
          >
            <Shield className="h-3.5 w-3.5 text-violet-400" />
            <span>Sign Bucket with Lace (CIP-8)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(payloadText);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copied ? 'Copied Payload' : 'Copy QR Payload'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
