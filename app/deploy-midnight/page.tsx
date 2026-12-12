'use client';

import React, { useState } from 'react';
import { CompiledContract } from '@midnight-ntwrk/compact-js';
import { deployContract } from '@midnight-ntwrk/midnight-js-contracts';
import { httpClientProofProvider } from '@midnight-ntwrk/midnight-js-http-client-proof-provider';
import { indexerPublicDataProvider } from '@midnight-ntwrk/midnight-js-indexer-public-data-provider';
import {
  ZKConfigProvider,
  createLedger9MidnightProvider,
  createLedger9WalletProvider,
  createProverKey,
  createVerifierKey,
  createZKIR,
  type ContractPrivateStates,
  type PrivateStateProvider,
  type ZKConfig,
} from '@midnight-ntwrk/midnight-js-types';
import {
  connectMidnightLace,
  checkProofServerHealth,
  formatDust,
  type MidnightWalletSession,
} from '@/lib/midnight/connector';
import { NOCTIS_CONFIG } from '@/lib/config';
import { Contract as GatePrivacyContract } from '../../public/midnight/gate_privacy/contract/index.js';

type GateCircuitId =
  | 'registerTicketCommitment'
  | 'claimAgeOrStudentTier'
  | 'verifyAndConsumeGateEntry';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().replace(/^0x/i, '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

class BrowserZKConfigProvider extends ZKConfigProvider<GateCircuitId> {
  private async fetchBytes(url: string): Promise<Uint8Array> {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to load ZK artifact (${res.status}): ${url}`);
    }
    return new Uint8Array(await res.arrayBuffer());
  }

  async getZKIR(circuitId: GateCircuitId) {
    return createZKIR(
      await this.fetchBytes(`/midnight/gate_privacy/zkir/${circuitId}.bzkir`)
    );
  }

  async getProverKey(circuitId: GateCircuitId) {
    return createProverKey(
      await this.fetchBytes(`/midnight/gate_privacy/keys/${circuitId}.prover`)
    );
  }

  async getVerifierKey(circuitId: GateCircuitId) {
    return createVerifierKey(
      await this.fetchBytes(`/midnight/gate_privacy/keys/${circuitId}.verifier`)
    );
  }

  override async getArtifactRuntimeVersion(): Promise<string> {
    return '0.21.0';
  }

  async getVerifierKeys(circuitIds: GateCircuitId[]) {
    return Promise.all(
      circuitIds.map(
        async (id) =>
          [id, await this.getVerifierKey(id)] as [
            GateCircuitId,
            ReturnType<typeof createVerifierKey>,
          ]
      )
    );
  }

  async get(circuitId: GateCircuitId): Promise<ZKConfig<GateCircuitId>> {
    const [proverKey, verifierKey, zkir] = await Promise.all([
      this.getProverKey(circuitId),
      this.getVerifierKey(circuitId),
      this.getZKIR(circuitId),
    ]);
    return { circuitId, proverKey, verifierKey, zkir };
  }

  asKeyMaterialProvider() {
    return {
      getZKIR: (id: string) => this.getZKIR(id as GateCircuitId),
      getProverKey: (id: string) => this.getProverKey(id as GateCircuitId),
      getVerifierKey: (id: string) => this.getVerifierKey(id as GateCircuitId),
    };
  }
}

function createBrowserPrivateStateProvider(): PrivateStateProvider<string, any> {
  const stateStore = new Map<string, any>();
  const signingKeyStore = new Map<string, any>();

  return {
    forContract(contractAddress: string): ContractPrivateStates<string, any> {
      const prefix = `${contractAddress.toLowerCase()}:`;
      return {
        contractAddress: contractAddress.toLowerCase() as any,
        async set(id: string, state: any) {
          stateStore.set(prefix + id, state);
        },
        async get(id: string) {
          return stateStore.get(prefix + id) ?? null;
        },
        async remove(id: string) {
          stateStore.delete(prefix + id);
        },
        async clear() {
          for (const k of Array.from(stateStore.keys())) {
            if (k.startsWith(prefix)) stateStore.delete(k);
          }
        },
        async exportPrivateStates() {
          throw new Error('Not supported');
        },
        async importPrivateStates() {
          throw new Error('Not supported');
        },
      };
    },
    async clearAll() {
      stateStore.clear();
    },
    async setSigningKey(address: string, signingKey: any) {
      signingKeyStore.set(address.toLowerCase(), signingKey);
    },
    async getSigningKey(address: string) {
      return signingKeyStore.get(address.toLowerCase()) ?? null;
    },
    async removeSigningKey(address: string) {
      signingKeyStore.delete(address.toLowerCase());
    },
    async clearSigningKeys() {
      signingKeyStore.clear();
    },
    async exportSigningKeys() {
      throw new Error('Not supported');
    },
    async importSigningKeys() {
      throw new Error('Not supported');
    },
  };
}

export default function DeployMidnightPage() {
  const [session, setSession] = useState<MidnightWalletSession | null>(null);
  const [status, setStatus] = useState<string>('Ready to connect Midnight Lace (Preprod).');
  const [deployedAddress, setDeployedAddress] = useState<string>('');
  const [busy, setBusy] = useState(false);

  async function handleDeploy() {
    setBusy(true);
    try {
      setStatus('1. Checking Proof Server health...');
      const health = await checkProofServerHealth(NOCTIS_CONFIG.proofServerUrl);
      if (!health.online) {
        throw new Error(
          `Proof Server unreachable at ${NOCTIS_CONFIG.proofServerUrl}. Update NEXT_PUBLIC_PROOF_SERVER_URL in .env.local.`
        );
      }

      setStatus('2. Connecting Midnight Lace Wallet (Preprod)...');
      const wallet = session ?? (await connectMidnightLace());
      setSession(wallet);

      setStatus('3. Building ZK proofs for gate_privacy circuits (may take 15-45s)...');
      const zkConfigProvider = new BrowserZKConfigProvider();
      const proofProvider = httpClientProofProvider({
        url: NOCTIS_CONFIG.proofServerUrl,
        zkConfigProvider,
      });

      const publicDataProvider = indexerPublicDataProvider({
        queryURL: wallet.config.indexerUri || NOCTIS_CONFIG.midnightIndexerUrl,
        subscriptionURL: wallet.config.indexerWsUri || NOCTIS_CONFIG.midnightIndexerWsUrl,
      });

      const walletProvider = createLedger9WalletProvider({
        balanceTx: async (tx) => {
          setStatus('4. Approve transaction & tDUST fee in Lace Wallet...');
          const res = await wallet.api.balanceUnsealedTransaction(
            bytesToHex(tx.serialize())
          );
          return hexToBytes(res.tx);
        },
        getCoinPublicKey: () => wallet.coinPublicKey as any,
        getEncryptionPublicKey: () => wallet.encryptionPublicKey as any,
      });

      const midnightProvider = createLedger9MidnightProvider(async (tx) => {
        setStatus('5. Submitting deployment transaction to Midnight Preprod...');
        const hex = bytesToHex(tx.serialize());
        await wallet.api.submitTransaction(hex);
        return (((tx as any).identifiers?.()[0]) ?? hex.slice(0, 64)) as any;
      });

      const dummyWitnesses = {
        secretTicketKey: (ctx: any) => [ctx.privateState, new Uint8Array(32)],
        nicBirthYear: (ctx: any) => [ctx.privateState, BigInt(2000)],
        studentCredentialHash: (ctx: any) => [ctx.privateState, new Uint8Array(32)],
        studentIssuerSignatureValid: (ctx: any) => [ctx.privateState, false],
      };

      const compiledContract = (CompiledContract.withCompiledFileAssets as any)(
        (CompiledContract.withWitnesses as any)(
          CompiledContract.make('gate_privacy', GatePrivacyContract as any),
          dummyWitnesses
        ),
        '/midnight/gate_privacy'
      );

      const deployed = await deployContract(
        {
          privateStateProvider: createBrowserPrivateStateProvider(),
          publicDataProvider,
          zkConfigProvider,
          proofProvider,
          walletProvider,
          midnightProvider,
          config: {
            networkId: wallet.config.networkId || 'preprod',
            ttlSeconds: 600,
          },
        } as any,
        {
          compiledContract: compiledContract as any,
        } as any
      );

      const addr = String(deployed.contractAddress);
      setDeployedAddress(addr);
      setStatus('Deployed! Copy the contract address below into .env.local.');
    } catch (err: any) {
      setStatus(`Error: ${err?.message || String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl p-8 space-y-6 text-white">
      <h1 className="text-2xl font-bold">Deploy gate_privacy to Midnight Preprod</h1>
      <p className="text-sm text-zinc-400">
        Proof Server: <code>{NOCTIS_CONFIG.proofServerUrl}</code>
      </p>
      {session && (
        <p className="text-sm text-emerald-400">
          Connected: {session.shieldedAddress.slice(0, 18)}... ({formatDust(session.dustBalance)})
        </p>
      )}
      <button
        onClick={handleDeploy}
        disabled={busy}
        className="rounded-lg bg-violet-600 px-5 py-3 font-medium hover:bg-violet-500 disabled:opacity-50"
      >
        {busy ? 'Deploying...' : 'Deploy gate_privacy Contract'}
      </button>
      <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4 text-sm">
        {status}
      </div>
      {deployedAddress && (
        <div className="rounded-lg border border-emerald-700 bg-emerald-950/40 p-4 space-y-2">
          <div className="text-xs uppercase text-emerald-400">
            Add to .env.local:
          </div>
          <pre className="overflow-x-auto text-sm select-all">
            NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS={deployedAddress}
          </pre>
        </div>
      )}
    </main>
  );
}
