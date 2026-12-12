import './blockfrost-preload';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import * as ledger from '@midnightntwrk/ledger-v9';
import { findDeployedContract } from '@midnight-ntwrk/midnight-js-contracts';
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

const PORT = Number(process.env.MIDNIGHT_RELAYER_PORT || 8787);
const NETWORK_ID = 'preprod' as const;
const CONTRACT_ADDRESS =
  process.env.MIDNIGHT_CONTRACT_ADDRESS ||
  'c551aa44ed883bd49f5af5fb6282829cf2563373cb3e45fe3cab01118f706cc8';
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

function loadDotEnv() {
  const envPath = path.resolve('.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

function resolveMasterSeed(): Uint8Array {
  const mnemonic = process.env.MIDNIGHT_MNEMONIC?.trim();
  if (mnemonic) {
    const normalized = mnemonic.toLowerCase().replace(/\s+/g, ' ');
    if (!validateMnemonic(normalized, wordlist)) {
      throw new Error('MIDNIGHT_MNEMONIC is not a valid BIP-39 mnemonic.');
    }
    return new Uint8Array(mnemonicToSeedSync(normalized));
  }
  const seedHex = (process.env.MIDNIGHT_SEED || '').trim().replace(/^0x/i, '');
  if (!/^[0-9a-fA-F]{64,128}$/.test(seedHex)) {
    throw new Error('Set MIDNIGHT_MNEMONIC or MIDNIGHT_SEED in contracts/midnight/.env');
  }
  return new Uint8Array(Buffer.from(seedHex, 'hex'));
}

function hexToBytes32(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/i, '').padEnd(64, '0').slice(0, 64);
  return new Uint8Array(Buffer.from(clean, 'hex'));
}

function extractTxBytes(txOrHandle: any): Uint8Array {
  if (txOrHandle instanceof Uint8Array) return txOrHandle;
  if (typeof txOrHandle?.serialize === 'function') return txOrHandle.serialize();
  if (txOrHandle?.bytes instanceof Uint8Array) return txOrHandle.bytes;
  if (txOrHandle?.serialized instanceof Uint8Array) return txOrHandle.serialized;
  if (typeof (WalletTransaction as any)?.serialize === 'function') {
    return (WalletTransaction as any).serialize(txOrHandle);
  }
  throw new Error('Unable to serialize transaction handle.');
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
      const bzkirPath = path.join(path.dirname(keysDir), 'zkir', `${circuitId}.bzkir`);
      if (fs.existsSync(bzkirPath)) {
        return new Uint8Array(fs.readFileSync(bzkirPath));
      }
      return new Uint8Array(fs.readFileSync(path.join(path.dirname(keysDir), 'zkir', `${circuitId}.zkir`)));
    },
    async getProverKey(circuitId: string): Promise<Uint8Array> {
      return new Uint8Array(fs.readFileSync(path.join(keysDir, `${circuitId}.prover`)));
    },
    async getVerifierKey(circuitId: string): Promise<Uint8Array> {
      return new Uint8Array(fs.readFileSync(path.join(keysDir, `${circuitId}.verifier`)));
    },
    async getVerifierKeys(circuitIds: string[]) {
      return Promise.all(
        circuitIds.map(async (id) => [id, await this.getVerifierKey(id)] as [string, Uint8Array]),
      );
    },
    async get(key: string): Promise<Uint8Array> {
      return new Uint8Array(fs.readFileSync(path.join(keysDir, key)));
    },
  };
}

function createMemoryPrivateStateProvider(initialState: GatePrivateState) {
  const store = new Map<string, GatePrivateState>();
  const signingKeys = new Map<string, any>();
  return {
    forContract() {
      return {
        async get(key: string) {
          return store.get(key) ?? initialState;
        },
        async set(key: string, value: GatePrivateState) {
          store.set(key, value);
        },
        async remove(key: string) {
          store.delete(key);
        },
        async clear() {
          store.clear();
        },
      };
    },
    async clearAll() {
      store.clear();
    },
    async setSigningKey(address: string, signingKey: any) {
      signingKeys.set(String(address).toLowerCase(), signingKey);
    },
    async getSigningKey(address: string) {
      return signingKeys.get(String(address).toLowerCase()) ?? null;
    },
    async clearSigningKeys() {
      signingKeys.clear();
    },
  };
}

async function bootstrapRelayer() {
  loadDotEnv();
  const masterSeed = resolveMasterSeed();
  const seeds = WalletSeeds.fromMasterSeed(masterSeed);
  const shieldedSecretKeys = ledger.ZswapSecretKeys.fromSeed(seeds.shielded);
  const unshieldedKeystore = createKeystore({ kind: 'schnorr', secret: seeds.unshielded }, NETWORK_ID);
  const pubKeyInfo: any = PublicKey.fromKeyStore(unshieldedKeystore);
  const unshieldedAddress = String(pubKeyInfo?.address ?? '');

  let cached: any = null;
  if (fs.existsSync(SYNC_CACHE_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(SYNC_CACHE_PATH, 'utf8'));
      if (parsed.networkId === NETWORK_ID && parsed.unshieldedAddress === unshieldedAddress) {
        cached = parsed;
      }
    } catch {}
  }

  let shieldedRef: any = null;
  let unshieldedRef: any = null;
  let dustRef: any = null;

  const wallet = await WalletFacade.init({
    configuration: {
      networkId: NETWORK_ID,
      skipLedgerV8DustHistory: true,
      indexerClientConnection: { indexerHttpUrl: INDEXER_HTTP_URL, indexerWsUrl: INDEXER_WS_URL },
      relayURL: new URL(NODE_RELAY_URL),
      provingServerUrl: new URL(PROOF_SERVER_URL),
      costParameters: { additionalFeeOverhead: 300_000_000_000_000n, feeBlocksMargin: 5 },
      txHistoryStorage: new NoOpTransactionHistoryStorage(),
    },
    shielded: (cfg) => {
      const cls = ShieldedWallet(cfg);
      if (cached?.shielded) return (shieldedRef = cls.restore(cached.shielded));
      return cls.startWithSeed(seeds.shielded).then((w) => ((shieldedRef = w), w));
    },
    unshielded: (cfg) => {
      const cls = UnshieldedWallet(cfg);
      if (cached?.unshielded) return (unshieldedRef = cls.restore(cached.unshielded));
      return cls.startWithPublicKey(pubKeyInfo).then((w) => ((unshieldedRef = w), w));
    },
    dust: (cfg) => {
      const cls = DustWallet(cfg);
      if (cached?.dust) return (dustRef = cls.restore(cached.dust));
      return cls.startWithSeed(seeds.dust).then((w) => ((dustRef = w), w));
    },
  });

  await wallet.start(seeds);
  console.log('[Relayer] Syncing Midnight Preprod wallet...');
  const syncedState = await wallet.waitForSyncedState();
  const dustBal =
    typeof syncedState?.dust?.balance === 'function'
      ? syncedState.dust.balance(new Date())
      : syncedState?.dust?.balance ?? 0n;
  console.log(`[Relayer] Wallet synced! tDUST balance: ${dustBal.toString()}`);

  const saveCheckpoint = async () => {
    try {
      const [sh, un, du] = await Promise.all([
        shieldedRef?.serializeState?.(),
        unshieldedRef?.serializeState?.(),
        dustRef?.serializeState?.(),
      ]);
      fs.writeFileSync(
        SYNC_CACHE_PATH,
        JSON.stringify({
          networkId: NETWORK_ID,
          unshieldedAddress,
          savedAt: new Date().toISOString(),
          shielded: sh,
          unshielded: un,
          dust: du,
        }),
      );
    } catch {}
  };
  await saveCheckpoint();

  let activeWitness: GatePrivateState = {
    secretTicketKey: new Uint8Array(32),
    nicBirthYear: 2000n,
    studentCredentialHash: new Uint8Array(32),
    studentIssuerSignatureValid: false,
  };

  const witnesses: GatePrivacyContract.Witnesses<GatePrivateState> = {
    secretTicketKey: (ctx) => [ctx.privateState, activeWitness.secretTicketKey],
    nicBirthYear: (ctx) => [ctx.privateState, activeWitness.nicBirthYear],
    studentCredentialHash: (ctx) => [ctx.privateState, activeWitness.studentCredentialHash],
    studentIssuerSignatureValid: (ctx) => [ctx.privateState, activeWitness.studentIssuerSignatureValid],
  };

  const ContractClass = (GatePrivacyContract as any).Contract ?? (GatePrivacyContract as any).default;
  const compiledContract = CompiledContract.make('gate_privacy', ContractClass).pipe(
    CompiledContract.withWitnesses(witnesses),
    CompiledContract.withCompiledFileAssets(MANAGED_DIR),
  );

  let zkConfigProvider: any;
  try {
    const zkMod: any = await import('@midnight-ntwrk/midnight-js-node-zk-config-provider');
    zkConfigProvider = new zkMod.NodeZkConfigProvider(MANAGED_DIR);
  } catch {
    zkConfigProvider = createFileZkConfigProvider(KEYS_DIR);
  }
  const publicDataProvider = indexerPublicDataProvider(INDEXER_HTTP_URL, INDEXER_WS_URL);

  const walletProvider = createWalletProviderFromHandlers({
    v8: undefined,
    v9: async (txHandle: any, ttl?: Date) => {
      const unboundHandle = wallet.adoptTransaction(extractTxBytes(txHandle), 'Unbound');
      const recipe = await wallet.balanceUnboundTransaction(unboundHandle, {
        ttl: ttl ?? new Date(Date.now() + 30 * 60 * 1000),
      });
      const signed = await wallet.signRecipe(recipe, (payload: Uint8Array) =>
        Promise.resolve(unshieldedKeystore.signData(payload)),
      );
      const finalized = await wallet.finalizeRecipe(signed);
      return ledger.Transaction.deserialize(
        'signature',
        'proof',
        'binding',
        extractTxBytes(finalized),
      );
    },
    getCoinPublicKey: () => shieldedSecretKeys.coinPublicKey as any,
    getEncryptionPublicKey: () => shieldedSecretKeys.encryptionPublicKey as any,
  });

  const midnightProvider = createMidnightProviderFromHandlers({
    v8: undefined,
    v9: async (tx: any) => {
      const handle = wallet.adoptTransaction(extractTxBytes(tx), 'Finalized');
      const txId = await wallet.submitTransaction(handle);
      await saveCheckpoint();
      return String(txId);
    },
  });

  const deployed = await findDeployedContract(
    {
      config: {
        networkId: NETWORK_ID,
        indexerClientConnection: {
          indexerHttpUrl: INDEXER_HTTP_URL,
          indexerWsUrl: INDEXER_WS_URL,
        },
        proofServerUrl: PROOF_SERVER_URL,
        ttlSeconds: 300,
      },
      privateStateProvider: createMemoryPrivateStateProvider(activeWitness),
      publicDataProvider,
      zkConfigProvider,
      proofProvider: httpClientProofProvider({ url: PROOF_SERVER_URL, zkConfigProvider } as any),
      walletProvider,
      midnightProvider,
    } as any,
    {
      compiledContract,
      contractAddress: CONTRACT_ADDRESS,
      privateStateId: 'noctispass-relayer-v1',
      initialPrivateState: activeWitness,
    } as any,
  );

  let queue = Promise.resolve();
  const enqueue = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = queue.then(fn, fn);
    queue = next.then(() => undefined, () => undefined);
    return next;
  };

  const server = http.createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200);
      res.end(JSON.stringify({ ok: true, contractAddress: CONTRACT_ADDRESS }));
      return;
    }

    if (req.method !== 'POST' || req.url !== '/circuit') {
      res.writeHead(404);
      res.end(JSON.stringify({ error: 'Not found' }));
      return;
    }

    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));

      const result = await enqueue(async () => {
        if (body.action === 'register') {
          const commitment = hexToBytes32(body.commitmentHex);
          const txData = await (deployed as any).callTx.registerTicketCommitment(commitment);
          return { txId: String(txData?.public?.txId ?? txData?.txId ?? 'submitted') };
        }

        if (body.action === 'claimTier') {
          activeWitness = {
            secretTicketKey: hexToBytes32(body.witnesses.secretTicketKeyHex),
            nicBirthYear: BigInt(body.witnesses.nicBirthYear),
            studentCredentialHash: hexToBytes32(body.witnesses.studentCredentialHashHex),
            studentIssuerSignatureValid: Boolean(body.witnesses.studentIssuerSignatureValid),
          };
          const minBirthYear = BigInt(body.minAllowedBirthYear ?? 2008);
          const requireStudent = Boolean(body.requireStudent);
          const commitment = hexToBytes32(body.commitmentHex);
          const txData = await (deployed as any).callTx.claimAgeOrStudentTier(
            minBirthYear,
            requireStudent,
            commitment,
          );
          return { txId: String(txData?.public?.txId ?? txData?.txId ?? 'submitted') };
        }

        if (body.action === 'verifyGate') {
          activeWitness = {
            ...activeWitness,
            secretTicketKey: hexToBytes32(body.secretTicketKeyHex),
          };
          const eventSalt = hexToBytes32(body.eventSaltHex);
          const txData = await (deployed as any).callTx.verifyAndConsumeGateEntry(eventSalt);
          return { txId: String(txData?.public?.txId ?? txData?.txId ?? 'submitted') };
        }

        throw new Error(`Unsupported circuit action: ${String(body.action)}`);
      });

      res.writeHead(200);
      res.end(JSON.stringify({ ok: true, ...result }));
    } catch (err: any) {
      console.error('[Relayer Error]:', err);
      res.writeHead(400);
      res.end(JSON.stringify({ ok: false, error: err?.message || String(err) }));
    }
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[Relayer] Ready on http://127.0.0.1:${PORT}/circuit -> contract ${CONTRACT_ADDRESS}`);
  });
}

bootstrapRelayer().catch((err) => {
  console.error('[Relayer Fatal]:', err);
  process.exit(1);
});
