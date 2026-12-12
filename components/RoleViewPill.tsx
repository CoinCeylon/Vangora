'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export type NoctisRole = 'fan' | 'organizer' | 'gate';

export interface WalletDetectionState {
  walletName: string | null;
  connected: boolean;
  addressPreview: string | null;
  isConfiguredOrganizer: boolean;
  heldTicketCount: number;
  detectedRole: NoctisRole;
  lastCheckedAt: string | null;
}

const ROLE_STORAGE_KEY = 'noctispass_view_as_role';
const ROLE_EVENT_NAME = 'noctispass:role-change';

const POLICY_ID = (process.env.NEXT_PUBLIC_CARDANO_POLICY_ID || '').toLowerCase();
const ORGANIZER_ADDR = (process.env.NEXT_PUBLIC_ORGANIZER_ADDRESS || '').trim();

export const ROLE_META: Record<
  NoctisRole,
  {
    label: string;
    shortLabel: string;
    badge: string;
    accentText: string;
    accentBg: string;
    accentBorder: string;
    dotColor: string;
    primaryHref: string;
    primaryCta: string;
    secondaryHref: string;
    secondaryCta: string;
  }
> = {
  fan: {
    label: 'Fan & Ticket Holder',
    shortLabel: 'Fan',
    badge: 'CIP-68 (222) · ZK Attendee',
    accentText: 'text-emerald-300',
    accentBg: 'bg-emerald-500/15',
    accentBorder: 'border-emerald-500/40',
    dotColor: 'bg-emerald-400',
    primaryHref: '/',
    primaryCta: 'Browse Marketplace',
    secondaryHref: '/my-tickets',
    secondaryCta: 'Open Ticket Vault',
  },
  organizer: {
    label: 'Event Organizer (Admin)',
    shortLabel: 'Organizer',
    badge: 'organizer_pkh · Mint & Royalties',
    accentText: 'text-violet-300',
    accentBg: 'bg-violet-500/15',
    accentBorder: 'border-violet-500/40',
    dotColor: 'bg-violet-400',
    primaryHref: '/organizer',
    primaryCta: 'Organizer Studio',
    secondaryHref: '/',
    secondaryCta: 'Preview Storefront',
  },
  gate: {
    label: 'Venue Gate Operator',
    shortLabel: 'Gate',
    badge: 'gate_operator_pkh · Turnstile',
    accentText: 'text-amber-300',
    accentBg: 'bg-amber-500/15',
    accentBorder: 'border-amber-500/40',
    dotColor: 'bg-amber-400',
    primaryHref: '/gate',
    primaryCta: 'Launch Gate Scanner',
    secondaryHref: '/my-tickets',
    secondaryCta: 'Get Test QR',
  },
};

export async function inspectConnectedWalletRole(
  requestEnable = false
): Promise<WalletDetectionState> {
  const timestamp = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const defaultState: WalletDetectionState = {
    walletName: null,
    connected: false,
    addressPreview: null,
    isConfiguredOrganizer: Boolean(ORGANIZER_ADDR),
    heldTicketCount: 0,
    detectedRole: 'fan',
    lastCheckedAt: timestamp,
  };

  if (typeof window === 'undefined') return defaultState;
  const cardano = (window as unknown as { cardano?: Record<string, any> }).cardano;
  if (!cardano || typeof cardano !== 'object') return defaultState;

  const preferred = ['lace', 'eternl', 'vespr', 'nami', 'flint'];
  const availableKey =
    preferred.find((k) => cardano[k] && typeof cardano[k].enable === 'function') ||
    Object.keys(cardano).find((k) => typeof cardano[k]?.enable === 'function');

  if (!availableKey) return defaultState;

  try {
    const provider = cardano[availableKey];
    const walletName = String(provider.name || availableKey);
    const alreadyEnabled =
      typeof provider.isEnabled === 'function' ? await provider.isEnabled() : false;

    if (!alreadyEnabled && !requestEnable) {
      return {
        ...defaultState,
        walletName,
      };
    }

    const api = await provider.enable();
    const usedAddrs: string[] =
      typeof api.getUsedAddresses === 'function' ? await api.getUsedAddresses() : [];
    const changeAddrHex: string =
      typeof api.getChangeAddress === 'function'
        ? await api.getChangeAddress()
        : usedAddrs[0] || '';
    const balanceHex: string =
      typeof api.getBalance === 'function' ? await api.getBalance() : '';

    const userPrefixHex = '000de140';
    let heldTicketCount = 0;

    if (POLICY_ID && balanceHex.toLowerCase().includes(POLICY_ID)) {
      const matches = balanceHex.toLowerCase().match(new RegExp(userPrefixHex, 'g'));
      heldTicketCount = matches ? matches.length : 1;
    }

    const isConfiguredOrganizer = Boolean(ORGANIZER_ADDR);
    const preview = changeAddrHex
      ? `${changeAddrHex.slice(0, 10)}...${changeAddrHex.slice(-6)}`
      : 'Connected';

    const detectedRole: NoctisRole =
      heldTicketCount > 0 ? 'fan' : isConfiguredOrganizer ? 'organizer' : 'fan';

    return {
      walletName,
      connected: true,
      addressPreview: preview,
      isConfiguredOrganizer,
      heldTicketCount,
      detectedRole,
      lastCheckedAt: timestamp,
    };
  } catch {
    return defaultState;
  }
}

export function useNoctisRole() {
  const [activeRole, setActiveRoleState] = useState<NoctisRole>('fan');
  const [detection, setDetection] = useState<WalletDetectionState>({
    walletName: null,
    connected: false,
    addressPreview: null,
    isConfiguredOrganizer: false,
    heldTicketCount: 0,
    detectedRole: 'fan',
    lastCheckedAt: null,
  });
  const [isScanning, setIsScanning] = useState(false);

  const setActiveRole = useCallback((role: NoctisRole) => {
    setActiveRoleState(role);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ROLE_STORAGE_KEY, role);
      window.dispatchEvent(new CustomEvent(ROLE_EVENT_NAME, { detail: role }));
    }
  }, []);

  const refreshDetection = useCallback(
    async (autoApplyRole = false, requestEnable = false) => {
      setIsScanning(true);
      try {
        const result = await inspectConnectedWalletRole(requestEnable);
        setDetection(result);
        if (autoApplyRole && result.connected) {
          setActiveRole(result.detectedRole);
        }
        return result;
      } finally {
        setIsScanning(false);
      }
    },
    [setActiveRole]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = window.localStorage.getItem(ROLE_STORAGE_KEY) as NoctisRole | null;
    if (saved === 'fan' || saved === 'organizer' || saved === 'gate') {
      setActiveRoleState(saved);
    }

    const timer = window.setTimeout(() => {
      refreshDetection(!saved, false);
    }, 600);

    const onRoleChange = (e: Event) => {
      const next = (e as CustomEvent<NoctisRole>).detail;
      if (next) setActiveRoleState(next);
    };
    window.addEventListener(ROLE_EVENT_NAME, onRoleChange);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(ROLE_EVENT_NAME, onRoleChange);
    };
  }, [refreshDetection]);

  return { activeRole, setActiveRole, detection, refreshDetection, isScanning };
}

export function RoleViewPill() {
  const pathname = usePathname();
  const { activeRole, setActiveRole, detection } = useNoctisRole();
  const meta = ROLE_META[activeRole];

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-wrap items-center gap-2 rounded-full border border-white/15 bg-slate-950/90 px-3 py-1.5 shadow-2xl shadow-black/70 backdrop-blur-xl">
      <Link
        href="/portal"
        title="Open Role Command Center"
        className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
          pathname === '/portal'
            ? `${meta.accentBg} ${meta.accentBorder} ${meta.accentText}`
            : 'border-white/10 bg-white/5 text-slate-200 hover:border-white/25'
        }`}
      >
        <span className={`h-2 w-2 rounded-full ${meta.dotColor} animate-pulse`} />
        <span>{detection.connected ? detection.walletName || 'Wallet' : 'Role Hub'}</span>
      </Link>

      <div className="flex items-center rounded-full bg-white/5 p-0.5 text-xs">
        {(['fan', 'organizer', 'gate'] as NoctisRole[]).map((role) => {
          const item = ROLE_META[role];
          const selected = activeRole === role;
          return (
            <button
              key={role}
              type="button"
              onClick={() => setActiveRole(role)}
              className={`rounded-full px-2.5 py-1 font-medium transition ${
                selected
                  ? `${item.accentBg} ${item.accentText} shadow-sm`
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {item.shortLabel}
            </button>
          );
        })}
      </div>

      <Link
        href={meta.primaryHref}
        className={`rounded-full border px-3 py-1 text-xs font-semibold transition hover:brightness-110 ${meta.accentBg} ${meta.accentBorder} ${meta.accentText}`}
      >
        {meta.primaryCta} →
      </Link>
    </div>
  );
}
