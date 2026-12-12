'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
const NETWORK_NAME = (process.env.NEXT_PUBLIC_NETWORK || 'preprod').toUpperCase();
import {
  ROLE_META,
  useNoctisRole,
  type NoctisRole,
} from '@/components/RoleViewPill';

interface PersonaDetail {
  role: NoctisRole;
  title: string;
  subtitle: string;
  onChainCredential: string;
  description: string;
  capabilities: string[];
  routes: { label: string; href: string; description: string }[];
  gradient: string;
  ringActive: string;
}

const PERSONAS: PersonaDetail[] = [
  {
    role: 'fan',
    title: 'Fan & Ticket Holder',
    subtitle: 'Zero-Knowledge Buyer & Verified Pass Holder',
    onChainCredential: 'CIP-68 (222) User Token + Midnight ZK Commitment',
    description:
      'Browse drops, prove 18+ VIP or University Student (-50%) eligibility privately in your browser, display 15-second rotating gate QRs, and resell peer-to-peer under strict smart-contract price caps.',
    capabilities: [
      'Client-side Midnight ZK age & student proof generation',
      'Anti-screenshot 15s rotating gate pass QR codes',
      'On-chain capped P2P resale with automated organizer royalties',
    ],
    routes: [
      {
        label: 'Explore Marketplace',
        href: '/',
        description: 'Mint or claim tickets with ZK tier eligibility',
      },
      {
        label: 'Open Fan Ticket Vault',
        href: '/my-tickets',
        description: 'View owned passes, rotating QR & capped resale',
      },
    ],
    gradient: 'from-emerald-500/20 via-teal-500/5 to-transparent',
    ringActive: 'border-emerald-400/60 shadow-lg shadow-emerald-950/50',
  },
  {
    role: 'organizer',
    title: 'Event Organizer (Admin)',
    subtitle: 'Primary Issuer & Royalty Policy Governor',
    onChainCredential: 'organizer_pkh Signature Authority',
    description:
      'Configure event supply, primary ADA pricing, maximum resale markup ceilings (0%–25%), and secondary royalty splits. Mint paired CIP-68 Reference (100) + User (222) NFTs directly onto Cardano Preprod.',
    capabilities: [
      'Mint atomic CIP-68 (100) + (222) ticket pairs on Preprod',
      'Lock anti-scalping price caps & royalty_bps into inline datum',
      'Monitor live ticket_market script UTXOs & burn expired passes',
    ],
    routes: [
      {
        label: 'Launch Organizer Studio',
        href: '/organizer',
        description: 'Mint CIP-68 pairs & inspect live script UTXOs',
      },
      {
        label: 'Inspect Live Storefront',
        href: '/',
        description: 'Verify how tiers & ZK gates appear to buyers',
      },
    ],
    gradient: 'from-violet-500/20 via-indigo-500/5 to-transparent',
    ringActive: 'border-violet-400/60 shadow-lg shadow-violet-950/50',
  },
  {
    role: 'gate',
    title: 'Venue Gate Operator',
    subtitle: 'Turnstile Cryptographic Verifier & Nullifier Burner',
    onChainCredential: 'gate_operator_pkh + Midnight spentNullifiers',
    description:
      'Scan rotating 15-second QR payloads at the venue entrance, verify timestamp freshness, burn the single-use ticket nullifier on Midnight, and flip the Cardano (100) Reference UTXO to is_used = True.',
    capabilities: [
      '15-second rotating timestamp bucket validation',
      'Instant Midnight ZK nullifier replay-attack rejection',
      'On-chain Cardano MarkUsed state transition via Lace',
    ],
    routes: [
      {
        label: 'Open Venue Gate Scanner',
        href: '/gate',
        description: 'Verify rotating QR payloads & burn nullifiers',
      },
      {
        label: 'Copy QR From My Tickets',
        href: '/my-tickets',
        description: 'Grab a fresh 15s payload for turnstile testing',
      },
    ],
    gradient: 'from-amber-500/20 via-orange-500/5 to-transparent',
    ringActive: 'border-amber-400/60 shadow-lg shadow-amber-950/50',
  },
];

export default function RoleCommandCenterPage() {
  const { activeRole, setActiveRole, detection, refreshDetection, isScanning } =
    useNoctisRole();
  const [connectError, setConnectError] = useState<string | null>(null);

  useEffect(() => {
    refreshDetection(false);
  }, [refreshDetection]);

  async function handleConnectAndDetect() {
    setConnectError(null);
    const cardano = (window as unknown as { cardano?: Record<string, any> }).cardano;
    if (!cardano) {
      setConnectError(
        'No CIP-30 Cardano wallet extension detected in this browser. You can still use the "View As" switcher below in Demo Mode.'
      );
      return;
    }

    const walletKey =
      ['lace', 'eternl', 'vespr', 'nami'].find((k) => cardano[k]) ||
      Object.keys(cardano).find((k) => typeof cardano[k]?.enable === 'function');

    if (!walletKey) {
      setConnectError('No compatible CIP-30 wallet found. Install or unlock Lace on Preprod.');
      return;
    }

    try {
      await cardano[walletKey].enable();
      await refreshDetection(true);
    } catch (err) {
      setConnectError(
        err instanceof Error ? err.message : 'Wallet connection request was cancelled.'
      );
    }
  }

  const activeMeta = ROLE_META[activeRole];

  return (
    <main className="min-h-screen bg-[#07090E] px-4 py-10 text-slate-100 sm:px-8">
      <div className="mx-auto max-w-6xl space-y-10">
        {/* Top Navigation Breadcrumb */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-white/25 hover:text-white"
            >
              ← Back to Marketplace
            </Link>
            <span className="text-xs uppercase tracking-widest text-slate-500">
              NoctisPass · Identity & Persona Router
            </span>
          </div>

          <div className="flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
            <span>Cardano {NETWORK_NAME} · Dual-Chain Active</span>
          </div>
        </div>

        {/* Hero + Smart Wallet Detection Card */}
        <section className="grid gap-6 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900/90 via-slate-950 to-black p-6 sm:p-8 lg:col-span-7">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-300">
                <span>Smart Wallet Detection + Non-Blocking Role Switcher</span>
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
                One Wallet. Three Cryptographic Perspectives.
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
                NoctisPass eliminates centralized Web2 logins. Your CIP-30 wallet automatically
                proves on-chain authority—while the <strong className="text-white">View As</strong>{' '}
                switcher lets organizers, gate operators, and single-wallet evaluators move
                seamlessly across every stage of a ticket&apos;s lifecycle.
              </p>
            </div>

            {/* Interactive "View As" Segmented Bar */}
            <div className="mt-8 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>ACTIVE VIEWING PERSPECTIVE</span>
                <span className={activeMeta.accentText}>{activeMeta.badge}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-black/60 p-1.5">
                {(['fan', 'organizer', 'gate'] as NoctisRole[]).map((role) => {
                  const item = ROLE_META[role];
                  const isSelected = activeRole === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setActiveRole(role)}
                      className={`flex flex-col items-center justify-center rounded-lg px-3 py-2.5 text-center transition ${
                        isSelected
                          ? `${item.accentBg} border ${item.accentBorder} ${item.accentText}`
                          : 'border border-transparent text-slate-400 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <span className="text-xs font-semibold sm:text-sm">{item.shortLabel}</span>
                      <span className="mt-0.5 hidden text-[11px] opacity-80 sm:block">
                        {role === 'fan'
                          ? 'Buy & Hold'
                          : role === 'organizer'
                            ? 'Mint & Govern'
                            : 'Scan & Burn'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Cryptographic Identity Inspector Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-slate-900/60 p-6 backdrop-blur-xl lg:col-span-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Smart Wallet Inspector
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    detection.connected
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {detection.connected ? 'CIP-30 Connected' : 'Demo Mode Ready'}
                </span>
              </div>

              <div className="space-y-2.5 rounded-xl border border-white/10 bg-black/50 p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Detected Provider</span>
                  <span className="font-mono text-slate-200">
                    {detection.walletName || 'Not Connected'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Session Handle</span>
                  <span className="font-mono text-slate-200">
                    {detection.addressPreview || 'Single-Wallet Evaluator'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">CIP-68 (222) Tickets Held</span>
                  <span className="font-mono text-emerald-300">
                    {detection.heldTicketCount} pass(es)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Organizer / Gate Key</span>
                  <span className="font-mono text-violet-300">
                    {detection.isConfiguredOrganizer ? 'Configured on Preprod' : 'Open Demo'}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-white/10 pt-2">
                  <span className="text-slate-400">Recommended Default</span>
                  <span className={`font-semibold ${ROLE_META[detection.detectedRole].accentText}`}>
                    {ROLE_META[detection.detectedRole].label}
                  </span>
                </div>
              </div>

              {connectError && (
                <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                  {connectError}
                </p>
              )}
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleConnectAndDetect}
                disabled={isScanning}
                className="flex-1 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-slate-200 disabled:opacity-50"
              >
                {isScanning
                  ? 'Inspecting Wallet...'
                  : detection.connected
                    ? 'Re-Scan Wallet Authorities'
                    : 'Connect Lace & Auto-Detect Role'}
              </button>
              <Link
                href={activeMeta.primaryHref}
                className={`rounded-xl border px-4 py-2.5 text-xs font-semibold transition ${activeMeta.accentBg} ${activeMeta.accentBorder} ${activeMeta.accentText}`}
              >
                Enter {activeMeta.shortLabel} View →
              </Link>
            </div>
          </div>
        </section>

        {/* Three Persona Deep-Dive Cards */}
        <section className="grid gap-6 md:grid-cols-3">
          {PERSONAS.map((persona) => {
            const isSelected = activeRole === persona.role;
            const meta = ROLE_META[persona.role];

            return (
              <div
                key={persona.role}
                onClick={() => setActiveRole(persona.role)}
                className={`group relative cursor-pointer rounded-2xl border bg-gradient-to-b ${persona.gradient} bg-slate-900/50 p-6 transition-all ${
                  isSelected
                    ? persona.ringActive
                    : 'border-white/10 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.accentBg} ${meta.accentBorder} ${meta.accentText}`}
                  >
                    {isSelected ? '● Active Perspective' : 'Click to Switch'}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    0{persona.role === 'fan' ? 1 : persona.role === 'organizer' ? 2 : 3}
                  </span>
                </div>

                <h2 className="mt-4 text-xl font-bold text-white">{persona.title}</h2>
                <p className="mt-1 text-xs font-medium text-slate-400">{persona.subtitle}</p>

                <div className="mt-3 rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-[11px] text-slate-300">
                  {persona.onChainCredential}
                </div>

                <p className="mt-4 text-xs leading-relaxed text-slate-300">
                  {persona.description}
                </p>

                <ul className="mt-4 space-y-2 border-t border-white/10 pt-4 text-xs text-slate-300">
                  {persona.capabilities.map((cap) => (
                    <li key={cap} className="flex items-start gap-2">
                      <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${meta.dotColor}`} />
                      <span>{cap}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-6 space-y-2">
                  {persona.routes.map((route, idx) => (
                    <Link
                      key={route.href + route.label}
                      href={route.href}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveRole(persona.role);
                      }}
                      className={`block rounded-xl border px-3.5 py-2.5 transition ${
                        idx === 0
                          ? `${meta.accentBg} ${meta.accentBorder} ${meta.accentText} font-semibold hover:brightness-110`
                          : 'border-white/10 bg-black/40 text-slate-200 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span>{route.label}</span>
                        <span>→</span>
                      </div>
                      <p className="mt-0.5 text-[11px] opacity-75">{route.description}</p>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </section>

        {/* End-to-End Ticket Lifecycle Strip */}
        <section className="rounded-2xl border border-white/10 bg-slate-900/40 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">
              End-to-End Dual-Chain Lifecycle (Single-Wallet Demo Path)
            </h3>
            <span className="text-xs text-slate-400">
              All smart contract rules remain enforced on Cardano Preprod regardless of active UI pill
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            {[
              {
                step: '1. Organizer Mints',
                role: 'Organizer',
                href: '/organizer',
                note: 'Locks CIP-68 (100) datum with resale cap & royalty_bps.',
              },
              {
                step: '2. Fan Proves ZK',
                role: 'Fan',
                href: '/',
                note: 'Generates local Midnight witness for 18+ VIP or Student tier.',
              },
              {
                step: '3. Rotating QR / Resale',
                role: 'Fan',
                href: '/my-tickets',
                note: '15s anti-screenshot QR or capped P2P resale transfer.',
              },
              {
                step: '4. Turnstile Burn',
                role: 'Gate',
                href: '/gate',
                note: 'Burns Midnight nullifier & marks Cardano (100) is_used = True.',
              },
            ].map((item) => (
              <Link
                key={item.step}
                href={item.href}
                className="rounded-xl border border-white/10 bg-black/40 p-3.5 transition hover:border-white/25"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-white">
                  <span>{item.step}</span>
                  <span className="text-[11px] text-slate-400">{item.role}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{item.note}</p>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
