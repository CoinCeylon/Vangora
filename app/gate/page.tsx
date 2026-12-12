'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ExternalLink,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useWallets } from '@/context/WalletContext';
import { NOCTIS_CONFIG } from '@/lib/config';
import { deserializeAddress } from '@meshsdk/core';
import {
  cexplorerTxUrl,
  fetchMeshUtxosForAddress,
  fetchTicketDatumByUnit,
} from '@/lib/cardano/provider';
import { markTicketUsedOnChain } from '@/lib/cardano/transactions';
import { verifyAndConsumeGateEntry } from '@/lib/midnight/zkGate';
import { isBucketFresh, parseRotatingQrPayload } from '@/lib/ticket-rules';

interface GateVerdict {
  granted: boolean;
  headline: string;
  detail: string;
  assetUnit?: string;
  nullifierHex?: string;
  markUsedTxHash?: string;
}

function playFeedbackTone(granted: boolean) {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(granted ? [120] : [120, 80, 120, 80, 200]);
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = granted ? 'sine' : 'sawtooth';
    osc.frequency.value = granted ? 880 : 220;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (granted ? 0.18 : 0.35));
  } catch {
    // Ignore audio context restrictions
  }
}

export default function GateScannerPage() {
  const { cardano, midnight } = useWallets();

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualPayload, setManualPayload] = useState('');
  const [marketScriptCbor, setMarketScriptCbor] = useState(
    NOCTIS_CONFIG.cardanoMarketCbor
  );
  const [verifying, setVerifying] = useState(false);
  const [verdict, setVerdict] = useState<GateVerdict | null>(null);

  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(
    null
  );

  const verifyQrPayload = useCallback(
    async (rawText: string) => {
      setVerifying(true);
      setVerdict(null);

      try {
        const parsed = parseRotatingQrPayload(rawText.trim());
        if (!parsed) {
          throw new Error(
            'Malformed QR payload. Expected NoctisPass v1 rotating JSON structure.'
          );
        }

        // 1. Check 15-second freshness window
        if (!isBucketFresh(parsed.timestampBucket)) {
          throw new Error(
            `Expired QR screenshot (bucket #${parsed.timestampBucket}). Ask attendee to refresh their live 15s rotating pass.`
          );
        }

        // 2. Check Cardano Preprod CIP-68 (100) Reference Datum via Koios
        if (!NOCTIS_CONFIG.cardanoScriptAddress) {
          throw new Error(
            'NEXT_PUBLIC_CARDANO_SCRIPT_ADDRESS is not configured. Deploy Cardano Aiken contracts first.'
          );
        }

        const record = await fetchTicketDatumByUnit(
          parsed.assetUnit,
          NOCTIS_CONFIG.cardanoScriptAddress
        );

        if (!record || !record.datum) {
          throw new Error(
            `CIP-68 Reference pass not found on Cardano Preprod for unit ${parsed.assetUnit.slice(0, 18)}...`
          );
        }

        if (record.datum.isUsed) {
          throw new Error(
            'Ticket already marked as USED (is_used == True) on Cardano Preprod!'
          );
        }

        // 3. Verify & Consume Midnight ZK Gate Nullifier
        const zkCheck = await verifyAndConsumeGateEntry({
          midnightSession: midnight.session,
          commitmentHex: parsed.commitment,
          secretTicketKeyHex: parsed.secretTicketKeyHex,
          eventId: record.datum.eventId,
        });

        if (!zkCheck.allowed) {
          throw new Error(zkCheck.reason);
        }

        // 4. Trigger Cardano MarkUsed if connected wallet is the ticket's Gate Operator
        let markUsedTxHash: string | undefined;
        let cardanoNote = '';
        if (cardano.connected && cardano.wallet && cardano.address && marketScriptCbor.trim()) {
          const { pubKeyHash } = deserializeAddress(cardano.address);
          if (pubKeyHash.toLowerCase() === record.datum.gateOperatorPkh.toLowerCase()) {
            const scriptUtxos = await fetchMeshUtxosForAddress(
              NOCTIS_CONFIG.cardanoScriptAddress
            );
            const matchedUtxo = scriptUtxos.find(
              (u) => u.input.txHash === record.txHash
            );
            if (matchedUtxo) {
              markUsedTxHash = await markTicketUsedOnChain({
                wallet: cardano.wallet,
                referenceUnit: record.referenceUnit,
                datum: record.datum,
                marketScriptCborHex: marketScriptCbor.trim(),
                scriptUtxo: matchedUtxo,
              });
            }
          } else {
            cardanoNote = ' · Midnight nullifier burned (connect event Gate Operator wallet to also flip Cardano is_used)';
          }
        }

        playFeedbackTone(true);
        setVerdict({
          granted: true,
          headline: 'ACCESS GRANTED — ZK VERIFIED',
          detail: `${record.datum.eventId} · ${record.datum.tierName} · Fresh bucket #${parsed.timestampBucket}`,
          assetUnit: parsed.assetUnit,
          nullifierHex: zkCheck.nullifierHex,
          markUsedTxHash,
        });
      } catch (err) {
        playFeedbackTone(false);
        setVerdict({
          granted: false,
          headline: 'ENTRY DENIED — ALREADY SCANNED / INVALID',
          detail:
            err instanceof Error
              ? err.message
              : 'Ticket verification failed.',
        });
      } finally {
        setVerifying(false);
      }
    },
    [cardano.connected, cardano.wallet, midnight.session, marketScriptCbor]
  );

  const fallbackVideoRef = useRef<MediaStream | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);

  const stopCamera = useCallback(async () => {
    if (fallbackTimerRef.current !== null) {
      window.clearInterval(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    if (fallbackVideoRef.current) {
      fallbackVideoRef.current.getTracks().forEach((t) => t.stop());
      fallbackVideoRef.current = null;
    }
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // Ignore stop errors if already stopped
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    setVerdict(null);
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const instance = new Html5Qrcode('noctis-gate-reader');
      scannerRef.current = instance;
      setCameraActive(true);

      await instance.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          void stopCamera();
          setManualPayload(decodedText);
          void verifyQrPayload(decodedText);
        },
        () => undefined
      );
    } catch (primaryErr) {
      // Browser BarcodeDetector fallback if supported
      type BarcodeDetectorCtor = new (opts: { formats: string[] }) => {
        detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
      };
      const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor })
        .BarcodeDetector;

      if (Detector && navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' },
          });
          fallbackVideoRef.current = stream;
          const container = document.getElementById('noctis-gate-reader');
          if (container) {
            container.innerHTML = '';
            const video = document.createElement('video');
            video.srcObject = stream;
            video.playsInline = true;
            video.muted = true;
            video.className = 'h-full w-full object-cover';
            container.appendChild(video);
            await video.play();
            const detector = new Detector({ formats: ['qr_code'] });
            setCameraActive(true);

            fallbackTimerRef.current = window.setInterval(async () => {
              try {
                const codes = await detector.detect(video);
                const hit = codes.find((c) => Boolean(c.rawValue));
                if (hit?.rawValue) {
                  void stopCamera();
                  setManualPayload(hit.rawValue);
                  void verifyQrPayload(hit.rawValue);
                }
              } catch {
                // Continue polling frames
              }
            }, 350);
            return;
          }
        } catch {
          // Fall through to honest camera permission error below
        }
      }

      setCameraActive(false);
      setCameraError(
        primaryErr instanceof Error
          ? primaryErr.message
          : 'Camera permission denied or unavailable on this device.'
      );
    }
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="border-b border-zinc-800 pb-6">
        <p className="text-xs font-medium text-emerald-400">
          Venue Turnstile · Mobile Camera &amp; Nullifier Verifier
        </p>
        <h1 className="mt-1.5 text-3xl font-bold text-zinc-50">
          Venue Gate Scanner
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Validates 15s rotating QR freshness, Cardano Preprod CIP-68{' '}
          <span className="font-mono">is_used</span> state, and Midnight ZK
          gate nullifiers.
        </p>
      </div>

      {/* Full-Screen High-Contrast Verdict Overlay */}
      {verdict && (
        <div
          role="alert"
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center p-6 text-center ${
            verdict.granted
              ? 'bg-emerald-950 text-emerald-50'
              : 'bg-red-950 text-red-50'
          }`}
        >
          {verdict.granted ? (
            <CheckCircle2 className="h-20 w-20 text-emerald-400" />
          ) : (
            <ShieldAlert className="h-20 w-20 text-red-400" />
          )}

          <h2 className="mt-6 text-3xl font-bold tracking-tight sm:text-4xl">
            {verdict.headline}
          </h2>
          <p className="mt-3 max-w-lg text-base opacity-90">{verdict.detail}</p>

          {verdict.nullifierHex && (
            <p className="mt-4 max-w-md break-all rounded-lg bg-black/40 px-4 py-2 font-mono text-xs">
              Nullifier: {verdict.nullifierHex}
            </p>
          )}

          {verdict.markUsedTxHash && (
            <a
              href={cexplorerTxUrl(verdict.markUsedTxHash)}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 font-mono text-sm underline"
            >
              Cardano MarkUsed Tx: {verdict.markUsedTxHash.slice(0, 14)}...
              <ExternalLink className="h-4 w-4" />
            </a>
          )}

          <button
            type="button"
            onClick={() => setVerdict(null)}
            className="mt-8 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-zinc-950 shadow-lg hover:bg-zinc-200"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Scan Next Fan</span>
          </button>
        </div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        {/* Camera Viewport */}
        <section className="rounded-2xl border border-zinc-800 bg-[#111114] p-5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-zinc-50">
              Rear / Front Camera QR Reader
            </h2>
            {cameraActive ? (
              <button
                type="button"
                onClick={() => void stopCamera()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20"
              >
                <CameraOff className="h-4 w-4" />
                <span>Stop Camera</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startCamera()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
              >
                <Camera className="h-4 w-4" />
                <span>Start Camera</span>
              </button>
            )}
          </div>

          <div
            id="noctis-gate-reader"
            className="mt-4 min-h-[260px] overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950"
          />

          {cameraError && (
            <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              {cameraError}
            </p>
          )}

          <p className="mt-3 text-xs text-zinc-400">
            Mobile browsers require HTTPS (`cloudflared tunnel` or PWA install)
            to unlock the rear camera.
          </p>
        </section>

        {/* Payload Verification & MarkUsed Config */}
        <section className="rounded-2xl border border-zinc-800 bg-[#111114] p-5 lg:col-span-6">
          <h2 className="text-base font-bold text-zinc-50">
            Verify QR Payload &amp; Burn Nullifier
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Camera scans auto-populate this verifier, or paste a copied QR
            payload from My Tickets.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void verifyQrPayload(manualPayload);
            }}
            className="mt-4 space-y-4"
          >
            <div>
              <label
                htmlFor="gate-qr-payload"
                className="block text-xs font-medium text-zinc-300"
              >
                Rotating QR JSON Payload
              </label>
              <textarea
                id="gate-qr-payload"
                rows={4}
                required
                placeholder='{"v":1,"assetUnit":"...","commitment":"...","timestampBucket":12345,"signature":"..."}'
                value={manualPayload}
                onChange={(e) => setManualPayload(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 font-mono text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <details className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3">
              <summary className="cursor-pointer text-xs font-medium text-zinc-300">
                Cardano `ticket_market` Plutus V3 CBOR{' '}
                <span className="text-emerald-400">
                  {marketScriptCbor.trim()
                    ? '(Pre-bundled · MarkUsed Ready)'
                    : '(Optional Override)'}
                </span>
              </summary>
              <textarea
                id="gate-market-cbor"
                rows={2}
                placeholder="Paste compiledCode CBOR hex if gate operator Lace wallet is connected"
                value={marketScriptCbor}
                onChange={(e) => setMarketScriptCbor(e.target.value)}
                className="mt-2 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 font-mono text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
              />
            </details>

            <button
              type="submit"
              disabled={verifying || !manualPayload.trim()}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>
                {verifying ? 'Verifying On-Chain...' : 'Verify Ticket & Burn Gate Nullifier'}
              </span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
