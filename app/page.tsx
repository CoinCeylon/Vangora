'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  ExternalLink,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  EVENT_TEMPLATES,
  HERO_BANNER_IMAGE,
  NOCTIS_CONFIG,
  isCardanoContractsConfigured,
  type EventTemplate,
  type EventTierConfig,
} from '@/lib/config';
import {
  adaToLovelace,
  computeMaxResaleLovelace,
  formatAda,
  formatLkrFromLovelace,
} from '@/lib/ticket-rules';
import {
  cexplorerAddressUrl,
  cexplorerTxUrl,
  fetchMarketScriptTickets,
  type OnChainTicketRecord,
} from '@/lib/cardano/provider';
import { ZKBuyDrawer } from '@/components/ZKBuyDrawer';

type CategoryFilter = 'All' | 'Concert' | 'Cricket' | 'Festival';

export default function MarketplacePage() {
  const [filter, setFilter] = useState<CategoryFilter>('All');
  const [selectedTiers, setSelectedTiers] = useState<Record<string, string>>(
    () =>
      Object.fromEntries(
        EVENT_TEMPLATES.map((ev) => [ev.eventId, ev.tiers[0].id])
      )
  );
  const [checkoutTarget, setCheckoutTarget] = useState<{
    event: EventTemplate;
    tier: EventTierConfig;
  } | null>(null);

  const [liveMarketTickets, setLiveMarketTickets] = useState<
    OnChainTicketRecord[]
  >([]);
  const [koiosLoading, setKoiosLoading] = useState(false);
  const [koiosError, setKoiosError] = useState<string | null>(null);

  const loadLiveMarket = async () => {
    if (!NOCTIS_CONFIG.cardanoScriptAddress) return;
    setKoiosLoading(true);
    setKoiosError(null);
    try {
      const records = await fetchMarketScriptTickets(
        NOCTIS_CONFIG.cardanoScriptAddress
      );
      setLiveMarketTickets(records);
    } catch (err) {
      setKoiosError(
        err instanceof Error ? err.message : 'Koios Preprod query failed.'
      );
    } finally {
      setKoiosLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    async function init() {
      await Promise.resolve();
      if (active) {
        await loadLiveMarket();
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  const visibleEvents =
    filter === 'All'
      ? EVENT_TEMPLATES
      : EVENT_TEMPLATES.filter((e) => e.category === filter);

  const contractsReady = isCardanoContractsConfigured();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-[#111114]">
        <div className="grid items-stretch lg:grid-cols-12">
          <div className="flex flex-col justify-between p-6 sm:p-10 lg:col-span-6">
            <div>
              <p className="text-xs font-medium text-emerald-400">
                Cardano Preprod · Midnight Ledger 9
              </p>
              <h1 className="mt-3 text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">
                Fair-price live event tickets enforced on-chain.
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-base">
                Every pass pairs a Cardano CIP-68 Plutus V3 resale price cap
                with Midnight zero-knowledge eligibility proofs and 15-second
                anti-screenshot gate nullifiers.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href="#events-grid"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0"
              >
                <span>Browse Events</span>
                <ArrowRight className="h-4 w-4" />
              </a>
              <Link
                href="/organizer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-800 whitespace-nowrap shrink-0"
              >
                <span>Deploy Event on Preprod</span>
              </Link>
            </div>
          </div>

          <div className="relative min-h-[240px] lg:col-span-6 lg:min-h-[360px]">
            <Image
              src={HERO_BANNER_IMAGE}
              alt="Colombo open-air concert and stadium arena at twilight"
              fill
              priority
              sizes="(min-width: 1024px) 50vw, 100vw"
              referrerPolicy="no-referrer"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#111114] via-[#111114]/35 to-transparent lg:block hidden" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#111114] via-transparent to-transparent lg:hidden" />
          </div>
        </div>
      </section>

      {/* Live On-Chain Contract Telemetry Strip */}
      <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-[#111114] px-5 py-4 text-xs">
        <div className="space-y-1">
          <p className="font-medium text-zinc-200">
            Live Koios Preprod Ledger Sync ({NOCTIS_CONFIG.koiosUrl})
          </p>
          {contractsReady ? (
            <p className="font-mono text-zinc-400 tabular-nums">
              Market Script:{' '}
              <a
                href={cexplorerAddressUrl(NOCTIS_CONFIG.cardanoScriptAddress)}
                target="_blank"
                rel="noreferrer"
                className="text-emerald-400 hover:underline"
              >
                {NOCTIS_CONFIG.cardanoScriptAddress.slice(0, 18)}...
              </a>{' '}
              · Active On-Chain Reference Passes: {liveMarketTickets.length}
            </p>
          ) : (
            <p className="text-zinc-400">
              Set <span className="font-mono text-zinc-200">NEXT_PUBLIC_CARDANO_SCRIPT_ADDRESS</span>{' '}
              and <span className="font-mono text-zinc-200">NEXT_PUBLIC_CARDANO_POLICY_ID</span>{' '}
              in <span className="font-mono text-zinc-200">.env.local</span> after running Aiken deploy to stream live script UTXOs.
            </p>
          )}
          {koiosError && (
            <p className="text-red-400">Koios Error: {koiosError}</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => void loadLiveMarket()}
          disabled={koiosLoading || !contractsReady}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-700 px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${koiosLoading ? 'animate-spin' : ''}`}
          />
          <span>Sync Koios</span>
        </button>
      </section>

      {/* Filter Toolbar */}
      <section id="events-grid" className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-zinc-50">
              Upcoming Preprod Event Drops
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              Select a ticket tier and prove eligibility locally with Midnight ZK
              witnesses.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter events by category"
            className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#111114] p-1"
          >
            {(['All', 'Concert', 'Cricket', 'Festival'] as const).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={filter === cat}
                  onClick={() => setFilter(cat)}
                  className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    filter === cat
                      ? 'bg-zinc-800 text-zinc-50'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {cat}
                </button>
              )
            )}
          </div>
        </div>

        {/* Event Grid */}
        <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {visibleEvents.map((event) => {
            const activeTierId =
              selectedTiers[event.eventId] || event.tiers[0].id;
            const activeTier =
              event.tiers.find((t) => t.id === activeTierId) || event.tiers[0];
            const priceLovelace = adaToLovelace(activeTier.priceAda);
            const maxResaleLovelace = computeMaxResaleLovelace(
              priceLovelace,
              event.maxResaleMarkupPercent
            );
            const onChainCount = liveMarketTickets.filter(
              (t) => t.datum?.eventId === event.eventId
            ).length;

            return (
              <article
                key={event.eventId}
                className="flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#111114]"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-900">
                  <Image
                    src={event.image}
                    alt={event.title}
                    fill
                    sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
                    referrerPolicy="no-referrer"
                    className="object-cover transition-transform duration-300 hover:scale-[1.02]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#111114] via-transparent to-transparent" />
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <p className="text-xs text-zinc-400">
                      {event.category} · {event.city} · {event.dateDisplay}
                    </p>
                    <h3 className="mt-1.5 text-lg font-bold text-zinc-50">
                      {event.title}
                    </h3>
                    <p className="mt-1 text-xs text-zinc-400">{event.venue}</p>

                    {/* Tier Selector */}
                    <div className="mt-4">
                      <label
                        htmlFor={`tier-${event.eventId}`}
                        className="block text-xs font-medium text-zinc-300"
                      >
                        Ticket Tier
                      </label>
                      <select
                        id={`tier-${event.eventId}`}
                        value={activeTier.id}
                        onChange={(e) =>
                          setSelectedTiers((prev) => ({
                            ...prev,
                            [event.eventId]: e.target.value,
                          }))
                        }
                        className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-100 focus:border-emerald-500 focus:outline-none"
                      >
                        {event.tiers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label} — {t.priceAda} tADA ({t.discountNote})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="mt-5 border-t border-zinc-800/80 pt-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <p className="font-mono text-lg font-bold text-zinc-50 tabular-nums">
                          {formatAda(priceLovelace)}
                        </p>
                        <p className="font-mono text-xs text-zinc-400 tabular-nums">
                          {formatLkrFromLovelace(priceLovelace)}
                        </p>
                      </div>
                      <div className="text-right text-xs">
                        <p className="font-mono font-medium text-emerald-400 tabular-nums">
                          Max Resale +{event.maxResaleMarkupPercent}% (
                          {formatAda(maxResaleLovelace)})
                        </p>
                        <p className="text-zinc-400">
                          {event.royaltyPercent}% organizer royalty ·{' '}
                          {onChainCount > 0
                            ? `${onChainCount} minted`
                            : `${event.supply.toLocaleString('en-US')} supply`}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setCheckoutTarget({ event, tier: activeTier })
                      }
                      className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400"
                    >
                      {activeTier.requireMinAge18 || activeTier.requireStudent ? (
                        <Lock className="h-4 w-4" />
                      ) : (
                        <ShieldCheck className="h-4 w-4" />
                      )}
                      <span>Buy with ZK Privacy</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Live On-Chain Reference Passes Feed (if any exist on Preprod) */}
      {liveMarketTickets.length > 0 && (
        <section className="mt-12 rounded-2xl border border-zinc-800 bg-[#111114] p-6">
          <h2 className="text-lg font-bold text-zinc-50">
            Live CIP-68 (100) Reference Passes on Cardano Preprod
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 text-zinc-400">
                  <th className="py-2.5 pr-4 font-medium">Asset Label</th>
                  <th className="py-2.5 pr-4 font-medium">Event / Tier</th>
                  <th className="py-2.5 pr-4 font-medium text-right">
                    Face Value
                  </th>
                  <th className="py-2.5 pr-4 font-medium text-right">
                    Max Resale
                  </th>
                  <th className="py-2.5 pr-4 font-medium">Gate Status</th>
                  <th className="py-2.5 font-medium text-right">Tx</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {liveMarketTickets.slice(0, 10).map((t) => (
                  <tr key={`${t.txHash}-${t.outputIndex}`}>
                    <td className="py-3 pr-4 font-mono text-zinc-200">
                      {t.label}
                    </td>
                    <td className="py-3 pr-4 text-zinc-300">
                      {t.datum
                        ? `${t.datum.eventId} · ${t.datum.tierName}`
                        : 'Opaque Datum'}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-zinc-200">
                      {t.datum ? formatAda(t.datum.originalPriceLovelace) : '—'}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-emerald-400">
                      {t.datum
                        ? formatAda(t.datum.maxResalePriceLovelace)
                        : '—'}
                    </td>
                    <td className="py-3 pr-4 font-medium">
                      {t.datum?.isUsed ? (
                        <span className="text-amber-400">USED</span>
                      ) : (
                        <span className="text-emerald-400">VALID</span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      <a
                        href={cexplorerTxUrl(t.txHash)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-emerald-400 hover:underline"
                      >
                        {t.txHash.slice(0, 8)}...
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <ZKBuyDrawer
        event={checkoutTarget?.event ?? null}
        tier={checkoutTarget?.tier ?? null}
        onClose={() => setCheckoutTarget(null)}
      />
    </div>
  );
}
