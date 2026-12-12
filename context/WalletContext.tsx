'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  BrowserWallet,
  deserializeAddress,
  type IWallet,
} from '@meshsdk/core';
import { fetchAddressBalanceLovelace } from '@/lib/cardano/provider';
import {
  checkProofServerHealth,
  connectMidnightLace,
  getMidnightLaceProvider,
  type MidnightWalletSession,
  type ProofServerHealth,
} from '@/lib/midnight/connector';
import { NOCTIS_CONFIG } from '@/lib/config';

export interface CardanoWalletState {
  connected: boolean;
  connecting: boolean;
  wallet: IWallet | null;
  address: string;
  paymentKeyHash: string;
  lovelaceBalance: bigint;
  networkId: number | null;
  availableWallets: string[];
  error: string | null;
}

export interface MidnightWalletState {
  connected: boolean;
  connecting: boolean;
  installed: boolean;
  session: MidnightWalletSession | null;
  error: string | null;
}

interface WalletContextValue {
  cardano: CardanoWalletState;
  midnight: MidnightWalletState;
  proofServer: ProofServerHealth;
  connectCardanoLace: (walletName?: string) => Promise<void>;
  disconnectCardano: () => void;
  connectMidnight: () => Promise<void>;
  disconnectMidnight: () => void;
  refreshBalances: () => Promise<void>;
  refreshProofServer: () => Promise<ProofServerHealth>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [cardano, setCardano] = useState<CardanoWalletState>({
    connected: false,
    connecting: false,
    wallet: null,
    address: '',
    paymentKeyHash: '',
    lovelaceBalance: BigInt(0),
    networkId: null,
    availableWallets: [],
    error: null,
  });

  const [midnight, setMidnight] = useState<MidnightWalletState>({
    connected: false,
    connecting: false,
    installed: false,
    session: null,
    error: null,
  });

  const [proofServer, setProofServer] = useState<ProofServerHealth>({
    online: false,
    url: NOCTIS_CONFIG.proofServerUrl,
    latencyMs: null,
    detail: 'Checking Midnight Proof Server...',
  });

  const refreshProofServer = useCallback(async () => {
    const status = await checkProofServerHealth(NOCTIS_CONFIG.proofServerUrl);
    setProofServer(status);
    return status;
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;

    async function initWallets() {
      await Promise.resolve();
      if (!active) return;
      try {
        const wallets = BrowserWallet.getInstalledWallets().map((w) => w.id);
        setCardano((prev) => ({ ...prev, availableWallets: wallets }));
      } catch {
        // No CIP-30 wallets injected
      }
      const mn = getMidnightLaceProvider();
      setMidnight((prev) => ({ ...prev, installed: Boolean(mn) }));
      const health = await checkProofServerHealth(NOCTIS_CONFIG.proofServerUrl);
      if (active) setProofServer(health);
    }

    void initWallets();
    return () => {
      active = false;
    };
  }, []);

  const connectCardanoLace = useCallback(async (walletName = 'lace') => {
    setCardano((prev) => ({ ...prev, connecting: true, error: null }));
    try {
      const installed = BrowserWallet.getInstalledWallets().map((w) => w.id);
      const target = installed.includes(walletName)
        ? walletName
        : installed[0];

      if (!target) {
        throw new Error(
          'No Cardano CIP-30 wallet detected. Install the Lace browser extension and switch to Preprod.'
        );
      }

      const wallet = await BrowserWallet.enable(target);
      const networkId = await wallet.getNetworkId();
      if (networkId !== 0) {
        throw new Error(
          'Connected Cardano wallet is on Mainnet. Switch Lace Settings → Network → Preprod.'
        );
      }

      const address = await wallet.getChangeAddress();
      const { pubKeyHash } = deserializeAddress(address);
      const lovelaceBalance = await fetchAddressBalanceLovelace(address).catch(
        () => BigInt(0)
      );

      setCardano({
        connected: true,
        connecting: false,
        wallet,
        address,
        paymentKeyHash: pubKeyHash,
        lovelaceBalance,
        networkId,
        availableWallets: installed,
        error: null,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to connect Cardano Lace.';
      setCardano((prev) => ({
        ...prev,
        connecting: false,
        connected: false,
        error: message,
      }));
    }
  }, []);

  const disconnectCardano = useCallback(() => {
    setCardano((prev) => ({
      ...prev,
      connected: false,
      connecting: false,
      wallet: null,
      address: '',
      paymentKeyHash: '',
      lovelaceBalance: BigInt(0),
      networkId: null,
      error: null,
    }));
  }, []);

  const connectMidnight = useCallback(async () => {
    setMidnight((prev) => ({ ...prev, connecting: true, error: null }));
    try {
      const session = await connectMidnightLace();
      setMidnight({
        connected: true,
        connecting: false,
        installed: true,
        session,
        error: null,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to connect Midnight Lace.';
      setMidnight((prev) => ({
        ...prev,
        connecting: false,
        connected: false,
        error: message,
      }));
    }
  }, []);

  const disconnectMidnight = useCallback(() => {
    setMidnight((prev) => ({
      ...prev,
      connected: false,
      connecting: false,
      session: null,
      error: null,
    }));
  }, []);

  const refreshBalances = useCallback(async () => {
    if (cardano.connected && cardano.address) {
      const lovelaceBalance = await fetchAddressBalanceLovelace(
        cardano.address
      ).catch(() => cardano.lovelaceBalance);
      setCardano((prev) => ({ ...prev, lovelaceBalance }));
    }
    if (midnight.connected && midnight.session) {
      try {
        const dust = await midnight.session.api.getDustBalance();
        setMidnight((prev) =>
          prev.session
            ? {
                ...prev,
                session: {
                  ...prev.session,
                  dustBalance: dust.balance,
                  dustCap: dust.cap,
                },
              }
            : prev
        );
      } catch {
        // Keep previous balance
      }
    }
  }, [cardano.connected, cardano.address, cardano.lovelaceBalance, midnight.connected, midnight.session]);

  return (
    <WalletContext.Provider
      value={{
        cardano,
        midnight,
        proofServer,
        connectCardanoLace,
        disconnectCardano,
        connectMidnight,
        disconnectMidnight,
        refreshBalances,
        refreshProofServer,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallets(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error('useWallets must be used within WalletProvider');
  }
  return ctx;
}
