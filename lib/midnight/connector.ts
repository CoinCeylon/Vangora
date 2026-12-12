import type {
  ConnectedAPI,
  Configuration,
  InitialAPI,
} from '@midnight-ntwrk/dapp-connector-api';
import { NOCTIS_CONFIG } from '@/lib/config';

export interface MidnightWalletSession {
  api: ConnectedAPI;
  shieldedAddress: string;
  unshieldedAddress: string;
  dustAddress: string;
  dustBalance: bigint;
  dustCap: bigint;
  coinPublicKey: string;
  encryptionPublicKey: string;
  config: Configuration;
}

export interface ProofServerHealth {
  online: boolean;
  url: string;
  latencyMs: number | null;
  detail: string;
}

declare global {
  interface Window {
    midnight?: {
      mnLace?: InitialAPI;
      [key: string]: InitialAPI | undefined;
    };
  }
}

export function getMidnightLaceProvider(): InitialAPI | null {
  if (typeof window === 'undefined' || !window.midnight) return null;
  if (window.midnight.mnLace) return window.midnight.mnLace;

  const entries = Object.values(window.midnight).filter(
    (entry): entry is InitialAPI =>
      Boolean(entry && typeof entry.connect === 'function')
  );
  return entries[0] ?? null;
}

export async function connectMidnightLace(): Promise<MidnightWalletSession> {
  const provider = getMidnightLaceProvider();
  if (!provider) {
    throw new Error(
      'Midnight Lace extension not detected. Install Lace with Midnight Preprod support and refresh.'
    );
  }

  const api = await provider.connect('preprod');
  const [shielded, unshielded, dustAddr, dustBal, config] = await Promise.all([
    api.getShieldedAddresses(),
    api.getUnshieldedAddress(),
    api.getDustAddress(),
    api.getDustBalance(),
    api.getConfiguration(),
  ]);

  return {
    api,
    shieldedAddress: shielded.shieldedAddress,
    unshieldedAddress: unshielded.unshieldedAddress,
    dustAddress: dustAddr.dustAddress,
    dustBalance: dustBal.balance,
    dustCap: dustBal.cap,
    coinPublicKey: shielded.shieldedCoinPublicKey,
    encryptionPublicKey: shielded.shieldedEncryptionPublicKey,
    config,
  };
}

export async function checkProofServerHealth(
  url = NOCTIS_CONFIG.proofServerUrl
): Promise<ProofServerHealth> {
  const started = performance.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${url.replace(/\/$/, '')}/health`, {
      method: 'GET',
      signal: controller.signal,
    }).catch(async () => {
      return fetch(url, { method: 'GET', signal: controller.signal });
    });
    clearTimeout(timer);

    const latencyMs = Math.round(performance.now() - started);
    if (res && (res.ok || res.status === 404 || res.status === 405)) {
      return {
        online: true,
        url,
        latencyMs,
        detail: `Proof Server reachable (${latencyMs}ms)`,
      };
    }

    return {
      online: false,
      url,
      latencyMs: null,
      detail: `Proof Server returned HTTP ${res?.status ?? 'error'}`,
    };
  } catch {
    return {
      online: false,
      url,
      latencyMs: null,
      detail: `Proof Server offline at ${url}`,
    };
  }
}

export function formatDust(speck: bigint): string {
  const divisor = BigInt('1000000000000');
  const whole = speck / divisor;
  if (whole > BigInt(0)) {
    return `${whole.toLocaleString('en-US')} tDUST`;
  }
  return `${speck.toString()} SPECK`;
}
