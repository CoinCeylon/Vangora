import './blockfrost-preload.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as ledger from '@midnightntwrk/ledger-v9';
import { deployContract } from '@midnight-ntwrk/midnight-js-contracts';
import { CompiledContract } from '@midnight-ntwrk/midnight-js-protocol/v9/compact-js';
import { httpClientProofProvider } from '@midnight-ntwrk/midnight-js-http-client-proof-provider';
import { indexerPublicDataProvider } from '@midnight-ntwrk/midnight-js-indexer-public-data-provider';
import {
  createWalletProviderFromHandlers,
  createMidnightProviderFromHandlers,
} from '@midnight-ntwrk/midnight-js-types';
import {
  NoOpTransactionHistoryStorage,
  WalletTransaction,
} from '@midnight-ntwrk/wallet-sdk-abstractions';
import { WalletFacade } from '@midnight-ntwrk/wallet-sdk-facade';
import { ShieldedWallet } from '@midnight-ntwrk/wallet-sdk-shielded';
import {
  UnshieldedWallet,
  createKeystore,
  PublicKey,
} from '@midnight-ntwrk/wallet-sdk-unshielded-wallet';
import { DustWallet } from '@midnight-ntwrk/wallet-sdk-dust-wallet';
import { WalletSeeds } from '@midnight-ntwrk/wallet-sdk-hd';
import { mnemonicToSeedSync, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import * as GatePrivacyContract from '../src/managed/gate_privacy/contract/index.js';

const NETWORK_ID = 'preprod' as const;

const PROOF_SERVER_URL =
  process.env.MIDNIGHT_PROOF_SERVER_URL ||
  'https://procedures-ottawa-altered-cant.trycloudflare.com';

const INDEXER_HTTP_URL =
  process.env.MIDNIGHT_INDEXER_URL ||
  'https://midnight-preprod.blockfrost.io/api/v0';

const INDEXER_WS_URL =
  process.env.MIDNIGHT_INDEXER_WS_URL ||
  'wss://midnight-preprod.blockfrost.io/api/v0/ws';

const NODE_RELAY_URL =
  process.env.MIDNIGHT_NODE_WS_URL ||
  'wss://rpc.midnight-preprod.blockfrost.io';

const MANAGED_DIR = path.resolve('src/managed/gate_privacy');
const KEYS_DIR = path.join(MANAGED_DIR, 'keys');
const SYNC_CACHE_PATH = path.resolve('.wallet-sync-cache.json');

type GatePrivateState = {
  secretTicketKey: Uint8Array;
  nicBirthYear: bigint;
  studentCredentialHash: Uint8Array;
  studentIssuerSignatureValid: boolean;
};

type WalletSnapshotCache = {
  networkId: string;
  unshieldedAddress: string;
  savedAt: string;
  shielded?: string;
  unshielded?: string;
  dust?: string;
};

function loadSnapshotCache(expectedAddress: string): WalletSnapshotCache | null {
  try {
    if (!fs.existsSync(SYNC_CACHE_PATH)) return null;
    const parsed = JSON.parse(fs.readFileSync(SYNC_CACHE_PATH, 'utf8')) as WalletSnapshotCache;
    if (parsed.networkId !== NETWORK_ID || parsed.unshieldedAddress !== expectedAddress) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeSnapshotCache(cache: WalletSnapshotCache) {
  const tmp = `${SYNC_CACHE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cache));
  fs.renameSync(tmp, SYNC_CACHE_PATH);
}

function resolveMasterSeed(): Uint8Array {
  const mnemonic = process.env.MIDNIGHT_MNEMONIC?.trim();
  if (mnemonic) {
    const normalized = mnemonic.toLowerCase().replace(/\s+/g, ' ');
    if (!validateMnemonic(normalized, wordlist)) {
      throw new Error('MIDNIGHT_MNEMONIC is not a valid BIP-39 mnemonic phrase.');
    }
    return new Uint8Array(mnemonicToSeedSync(normalized));
  }

  const seedHex = (process.env.MIDNIGHT_SEED || '').trim().replace(/^0x/i, '');
  if (!/^[0-9a-fA-F]{64,128}$/.test(seedHex)) {
    throw new Error('Set MIDNIGHT_MNEMONIC or MIDNIGHT_SEED in .env before running deploy.');
  }
  return new Uint8Array(Buffer.from(seedHex, 'hex'));
}

function extractTxBytes(txOrHandle: any): Uint8Array {
  if (txOrHandle instanceof Uint8Array) return txOrHandle;
  if (typeof txOrHandle?.serialize === 'function') return txOrHandle.serialize();
  if (txOrHandle?.bytes instanceof Uint8Array) return txOrHandle.bytes;
  if (txOrHandle?.serialized instanceof Uint8Array) return txOrHandle.serialized;
  if (typeof (WalletTransaction as any)?.serialize === 'function') {
    return (WalletTransaction as any).serialize(txOrHandle);
  }
  throw new Error(
    `Unable to extract transaction bytes from object with keys: ${Object.keys(txOrHandle || {}).join(', ')}`,
  );
}

function createMemoryPrivateStateProvider<T>(initialState: T) {
  const byContract = new Map<string, Map<string, T>>();
  const signingKeys = new Map<string, any>();
  const getStore = (addr: string) => {
    const k = String(addr).toLowerCase();
    let m = byContract.get(k);
    if (!m) {
      m = new Map<string, T>();
      byContract.set(k, m);
    }
    return m;
  };
  return {
    forContract(contractAddress: string) {
      const store = getStore(contractAddress);
      return {
        async get(key: string): Promise<T | null> {
          return store.has(key) ? (store.get(key) as T) : (initialState ?? null);
        },
        async set(key: string, value: T): Promise<void> {
          store.set(key, value);
        },
        async remove(key: string): Promise<void> {
          store.delete(key);
        },
        async clear(): Promise<void> {
          store.clear();
        },
      };
    },
    async clearAll(): Promise<void> {
      byContract.clear();
    },
    async setSigningKey(address: string, signingKey: any): Promise<void> {
      signingKeys.set(String(address).toLowerCase(), signingKey);
    },
    async getSigningKey(address: string): Promise<any | null> {
      return signingKeys.get(String(address).toLowerCase()) ?? null;
    },
    async clearSigningKeys(): Promise<void> {
      signingKeys.clear();
    },
  };
}

function createFileZkConfigProvider(keysDir: string) {
  return {
    async getArtifactRuntimeVersion(): Promise<string> {
      const p = path.join(path.dirname(keysDir), 'compiler', 'contract-info.json');
      if (fs.existsSync(p)) {
        const info = JSON.parse(fs.readFileSync(p, 'utf-8'));
        if (info['runtime-version']) return info['runtime-version'];
      }
      return '0.21.0';
    },
    async getZKConfig(circuitId: string) {
      const [zkir, proverKey, verifierKey] = await Promise.all([
        this.getZKIR(circuitId),
        this.getProverKey(circuitId),
        this.getVerifierKey(circuitId),
      ]);
      return { circuitId, zkir, proverKey, verifierKey };
    },
    async getZKIR(circuitId: string): Promise<Uint8Array> {
      const p = path.join(path.dirname(keysDir), 'zkir', `${circuitId}.zkir`);
      return new Uint8Array(fs.readFileSync(p));
    },
    async getProverKey(circuitId: string): Promise<Uint8Array> {
      const p = path.join(keysDir, `${circuitId}.prover`);
      return new Uint8Array(fs.readFileSync(p));
    },
    async getVerifierKey(circuitId: string): Promise<Uint8Array> {
      const p = path.join(keysDir, `${circuitId}.verifier`);
      return new Uint8Array(fs.readFileSync(p));
    },
    async get(key: string): Promise<Uint8Array> {
      const p = path.join(keysDir, key);
      return new Uint8Array(fs.readFileSync(p));
    },
  };
}

function formatProgress(p: any): string {
  if (!p) return 'init';
  if (typeof p.isStrictlyComplete === 'function' && p.isStrictlyComplete()) return 'synced';
  if (typeof p.isCompleteWithin === 'function' && p.isCompleteWithin(0n)) return 'synced';
  const entries = Object.entries(p)
    .filter(([, v]) => typeof v === 'bigint' || typeof v === 'number' || typeof v === 'boolean')
    .map(([k, v]) => `${k}=${v}`);
  return entries.length ? entries.join(',') : 'syncing';
}

function extractCursorSignature(state: any): string {
  if (!state) return 'empty';
  const sh = state?.shielded?.state?.progress ?? state?.shielded?.progress;
  const un = state?.unshielded?.progress;
  const du = state?.dust?.state?.progress ?? state?.dust?.progress;
  return [
    String(sh?.appliedIndex ?? 's'),
    String(un?.appliedId ?? 'u'),
    String(du?.appliedIndex ?? 'd'),
  ].join(':');
}

async function initAndSyncWithRecovery(
  walletConfig: any,
  seeds: ReturnType<typeof WalletSeeds.fromMasterSeed>,
  pubKeyInfo: any,
  unshieldedAddress: string,
): Promise<{ wallet: WalletFacade; syncedState: any; saveNow: () => Promise<void> }> {
  const maxAttempts = 25;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const cached = loadSnapshotCache(unshieldedAddress);
    if (cached) {
      console.log(`   [Attempt ${attempt}] Restoring wallet state from disk checkpoint (${cached.savedAt})...`);
    } else {
      console.log(`   [Attempt ${attempt}] Starting fresh wallet sync (skipLedgerV8DustHistory=true)...`);
    }

    let shieldedRef: any = null;
    let unshieldedRef: any = null;
    let dustRef: any = null;

    const wallet = await WalletFacade.init({
      configuration: walletConfig,
      shielded: (cfg) => {
        const cls = ShieldedWallet(cfg);
        if (cached?.shielded) {
          try {
            shieldedRef = cls.restore(cached.shielded);
            return shieldedRef;
          } catch (e) {
            console.warn('   [Warn] Failed to restore shielded snapshot, starting from seed:', e);
          }
        }
        return cls.startWithSeed(seeds.shielded).then((w) => {
          shieldedRef = w;
          return w;
        });
      },
      unshielded: (cfg) => {
        const cls = UnshieldedWallet(cfg);
        if (cached?.unshielded) {
          try {
            unshieldedRef = cls.restore(cached.unshielded);
            return unshieldedRef;
          } catch (e) {
            console.warn('   [Warn] Failed to restore unshielded snapshot, starting from pubkey:', e);
          }
        }
        return cls.startWithPublicKey(pubKeyInfo).then((w) => {
          unshieldedRef = w;
          return w;
        });
      },
      dust: (cfg) => {
        const cls = DustWallet(cfg);
        if (cached?.dust) {
          try {
            dustRef = cls.restore(cached.dust);
            return dustRef;
          } catch (e) {
            console.warn('   [Warn] Failed to restore dust snapshot, starting from seed:', e);
          }
        }
        return cls.startWithSeed(seeds.dust).then((w) => {
          dustRef = w;
          return w;
        });
      },
    });

    const saveNow = async () => {
      try {
        const [shSnap, unSnap, duSnap] = await Promise.all([
          shieldedRef?.serializeState ? shieldedRef.serializeState() : Promise.resolve(undefined),
          unshieldedRef?.serializeState ? unshieldedRef.serializeState() : Promise.resolve(undefined),
          dustRef?.serializeState ? dustRef.serializeState() : Promise.resolve(undefined),
        ]);
        if (shSnap || unSnap || duSnap) {
          writeSnapshotCache({
            networkId: NETWORK_ID,
            unshieldedAddress,
            savedAt: new Date().toISOString(),
            shielded: shSnap,
            unshielded: unSnap,
            dust: duSnap,
          });
        }
      } catch (err) {
        console.warn('   [Checkpoint warning]:', err);
      }
    };

    await wallet.start(seeds);

    let latestState: any = null;
    let lastCursor = 'empty';
    let lastProgressAt = Date.now();
    let lastSavedAt = Date.now();

    const stateSub = wallet.state().subscribe({
      next: (s) => {
        latestState = s;
        const cursor = extractCursorSignature(s);
        if (cursor !== lastCursor) {
          lastCursor = cursor;
          lastProgressAt = Date.now();
        }
      },
      error: (err) => {
        console.error('   [Wallet state stream error]:', err);
      },
    });

    let stallReject!: (err: Error) => void;
    const stallPromise = new Promise<never>((_, reject) => {
      stallReject = reject;
    });

    const monitorTimer = setInterval(async () => {
      if (!latestState) {
        console.log('   [Sync] Waiting for first state emission from indexer...');
      } else {
        const sh = formatProgress(latestState?.shielded?.state?.progress ?? latestState?.shielded?.progress);
        const un = formatProgress(latestState?.unshielded?.progress);
        const du = formatProgress(latestState?.dust?.state?.progress ?? latestState?.dust?.progress);
        console.log(`   [Sync] shielded=(${sh}) | unshielded=(${un}) | dust=(${du})`);
      }

      if (Date.now() - lastSavedAt >= 15_000 && latestState) {
        lastSavedAt = Date.now();
        await saveNow();
      }

      if (Date.now() - lastProgressAt >= 28_000) {
        stallReject(new Error('SYNC_STALLED_28S'));
      }
    }, 4000);

    try {
      const syncedState = await Promise.race([wallet.waitForSyncedState(), stallPromise]);
      clearInterval(monitorTimer);
      stateSub.unsubscribe();
      await saveNow();
      return { wallet, syncedState, saveNow };
    } catch (err: any) {
      clearInterval(monitorTimer);
      stateSub.unsubscribe();
      console.warn(`   [Recovering] ${err?.message || err} — saving checkpoint and reconnecting...`);
      await saveNow();
      try {
        await wallet.stop();
      } catch {
        // Ignore cleanup errors on dropped socket
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  throw new Error(`Wallet failed to finish syncing after ${maxAttempts} recovery attempts.`);
}

async function main() {
  console.log(`1. Checking Proof Server at ${PROOF_SERVER_URL}...`);
  const healthRes = await fetch(PROOF_SERVER_URL, { signal: AbortSignal.timeout(8000) });
  console.log(`   Proof Server HTTP status: ${healthRes.status}`);

  const masterSeed = resolveMasterSeed();
  const seeds = WalletSeeds.fromMasterSeed(masterSeed);

  const shieldedSecretKeys = ledger.ZswapSecretKeys.fromSeed(seeds.shielded);
  const unshieldedKeystore = createKeystore(
    { kind: 'schnorr', secret: seeds.unshielded },
    NETWORK_ID,
  );
  const pubKeyInfo: any = PublicKey.fromKeyStore(unshieldedKeystore);
  const unshieldedAddress = String(pubKeyInfo?.address ?? '');

  console.log('2. Deployer Identity:');
  console.log(`   Network:           ${NETWORK_ID}`);
  console.log(`   Unshielded Addr:   ${unshieldedAddress}`);
  console.log(`   Coin Public Key:   ${Buffer.from(shieldedSecretKeys.coinPublicKey).toString('hex')}`);

  console.log('3. Initializing WalletFacade and syncing with Preprod RPC + Indexer...');
  const walletConfig = {
    networkId: NETWORK_ID,
    skipLedgerV8DustHistory: true,
    indexerClientConnection: {
      indexerHttpUrl: INDEXER_HTTP_URL,
      indexerWsUrl: INDEXER_WS_URL,
    },
    relayURL: new URL(NODE_RELAY_URL),
    provingServerUrl: new URL(PROOF_SERVER_URL),
    costParameters: {
      additionalFeeOverhead: 300_000_000_000_000n,
      feeBlocksMargin: 5,
    },
    txHistoryStorage: new NoOpTransactionHistoryStorage(),
  };

  const { wallet, syncedState, saveNow } = await initAndSyncWithRecovery(
    walletConfig,
    seeds,
    pubKeyInfo,
    unshieldedAddress,
  );

  try {
    const unshieldedBalances = syncedState?.unshielded?.balances ?? {};
    const shieldedBalances = syncedState?.shielded?.balances ?? {};
    const dustBalance =
      typeof syncedState?.dust?.balance === 'function'
          ? syncedState.dust.balance(new Date())
          : typeof syncedState?.dust?.walletBalance === 'function'
            ? syncedState.dust.walletBalance(new Date())
            : syncedState?.dust?.balance ?? 0n;

    console.log('4. Wallet Synced!');
    console.log('   Unshielded Balances (tNIGHT):', unshieldedBalances);
    console.log('   Shielded Balances:           ', shieldedBalances);
    console.log('   tDUST Balance:               ', dustBalance.toString());

    const availableUtxos: any[] =
      syncedState?.unshielded?.availableCoins ??
      syncedState?.unshielded?.coins ??
      syncedState?.unshielded?.utxos ??
      [];
    const unregisteredNightUtxos = availableUtxos.filter(
      (u) => u?.meta && u.meta.registeredForDustGeneration === false,
    );

    if (BigInt(dustBalance) === 0n && unregisteredNightUtxos.length > 0) {
      console.log(
        `   Found ${unregisteredNightUtxos.length} unregistered tNIGHT UTXO(s). Registering for DUST generation...`,
      );
      const verifyingKey = pubKeyInfo?.publicKey ?? pubKeyInfo?.verifyingKey;
      const signFn = (payload: Uint8Array) =>
        Promise.resolve(unshieldedKeystore.signData(payload));
      const regRecipe = await wallet.registerNightUtxosForDustGeneration(
        unregisteredNightUtxos,
        verifyingKey,
        signFn,
      );
      const regFinalized = await wallet.finalizeRecipe(regRecipe);
      const regTxId = await wallet.submitTransaction(regFinalized);
      console.log(`   DUST registration tx submitted: ${String(regTxId)}. Waiting for DUST generation...`);
      await ((wallet as any).waitForGenerateDust ?? (wallet as any).waitForGeneratedDust).call(wallet, unregisteredNightUtxos, 1_000_000_000n, {
        timeoutMs: 180_000,
      });
      await saveNow();
      console.log('   DUST generated and ready!');
    } else if (BigInt(dustBalance) === 0n) {
      console.warn(
        '   WARNING: tDUST balance is 0n and no unregistered tNIGHT UTXOs were found.',
      );
    }

    const initialPrivateState: GatePrivateState = {
      secretTicketKey: new Uint8Array(crypto.randomBytes(32)),
      nicBirthYear: 2004n,
      studentCredentialHash: new Uint8Array(crypto.randomBytes(32)),
      studentIssuerSignatureValid: true,
    };

    const witnesses: GatePrivacyContract.Witnesses<GatePrivateState> = {
      secretTicketKey(ctx) {
        return [ctx.privateState, ctx.privateState.secretTicketKey];
      },
      nicBirthYear(ctx) {
        return [ctx.privateState, ctx.privateState.nicBirthYear];
      },
      studentCredentialHash(ctx) {
        return [ctx.privateState, ctx.privateState.studentCredentialHash];
      },
      studentIssuerSignatureValid(ctx) {
        return [ctx.privateState, ctx.privateState.studentIssuerSignatureValid];
      },
    };

    const ContractClass =
      (GatePrivacyContract as any).Contract ?? (GatePrivacyContract as any).default;

    const compiledContract = CompiledContract.make('gate_privacy', ContractClass).pipe(
      CompiledContract.withWitnesses(witnesses),
      CompiledContract.withCompiledFileAssets(MANAGED_DIR),
    );

    const walletProvider = createWalletProviderFromHandlers({
      v9: async (txHandle: any, ttl?: Date) => {
        console.log('   Balancing, signing, and finalizing deployment transaction...');
        const unboundHandle = wallet.adoptTransaction(extractTxBytes(txHandle), 'Unbound');
        const recipe = await wallet.balanceUnboundTransaction(unboundHandle, {
          ttl: ttl ?? new Date(Date.now() + 30 * 60 * 1000),
        });
        const signed = await wallet.signRecipe(recipe, (payload: Uint8Array) =>
          Promise.resolve(unshieldedKeystore.signData(payload)),
        );
        const finalizedHandle = await wallet.finalizeRecipe(signed);
        const finalizedBytes = extractTxBytes(finalizedHandle);
        return ledger.Transaction.deserialize(
          'signature',
          'proof',
          'binding',
          finalizedBytes,
        ) as any;
      },
      v8: undefined,
      getCoinPublicKey: () => shieldedSecretKeys.coinPublicKey as any,
      getEncryptionPublicKey: () => shieldedSecretKeys.encryptionPublicKey as any,
    });

    const midnightProvider = createMidnightProviderFromHandlers({
      v9: async (txHandle: any) => {
        console.log('   Submitting finalized transaction to Midnight Preprod node...');
        const finalizedHandle = wallet.adoptTransaction(extractTxBytes(txHandle), 'Finalized');
        const txId = await wallet.submitTransaction(finalizedHandle);
        console.log(`   Submitted! Transaction ID: ${String(txId)}`);
        return String(txId);
      },
      v8: undefined,
    });

    let zkConfigProvider: any;
    try {
      const zkMod: any = await import('@midnight-ntwrk/midnight-js-node-zk-config-provider');
      zkConfigProvider = new zkMod.NodeZkConfigProvider(MANAGED_DIR);
    } catch {
      zkConfigProvider = createFileZkConfigProvider(KEYS_DIR);
    }

    const providers: any = {
      config: {
        networkId: NETWORK_ID,
        indexerClientConnection: {
          indexerHttpUrl: INDEXER_HTTP_URL,
          indexerWsUrl: INDEXER_WS_URL,
        },
        proofServerUrl: PROOF_SERVER_URL,
          ttlSeconds: 300,
      },
      privateStateProvider: createMemoryPrivateStateProvider<GatePrivateState>(initialPrivateState),
      publicDataProvider: indexerPublicDataProvider(INDEXER_HTTP_URL, INDEXER_WS_URL),
      proofProvider: httpClientProofProvider({ url: PROOF_SERVER_URL, zkConfigProvider }),
      zkConfigProvider,
      walletProvider,
      midnightProvider,
    };

    console.log('5. Proving & deploying gate_privacy contract to Midnight Preprod...');
    const deployed: any = await deployContract(providers, {
      compiledContract,
      initialPrivateState,
      privateStateId: 'gate_privacy_state',
    } as any);

    const contractAddress =
      deployed?.deployTxData?.public?.contractAddress ??
      deployed?.contractAddress ??
      deployed;

    console.log('\n=== DEPLOYMENT SUCCESSFUL ===');
    console.log('Contract Address:', contractAddress);

    const outPath = path.resolve('deployment.json');
    fs.writeFileSync(
      outPath,
      JSON.stringify(
        {
          network: NETWORK_ID,
          contract: 'gate_privacy',
          contractAddress,
          deployerUnshieldedAddress: unshieldedAddress || null,
          deployedAt: new Date().toISOString(),
        },
        null,
        2,
      ) + '\n',
    );
    console.log(`Saved deployment artifact to ${outPath}`);
    await saveNow();
  } finally {
    await wallet.stop();
  }
}

main().catch((err) => {
  console.error('\nDeployment failed:', err);
  process.exit(1);
});
