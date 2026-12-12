'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Flame,
  RefreshCw,
  ShieldPlus,
} from 'lucide-react';
import { useWallets } from '@/context/WalletContext';
import { NOCTIS_CONFIG } from '@/lib/config';
import {
  adaToLovelace,
  computeMaxResaleLovelace,
  formatAda,
  generateTicketLabelSlug,
} from '@/lib/ticket-rules';
import {
  cexplorerAddressUrl,
  cexplorerTxUrl,
  fetchMarketScriptTickets,
  fetchMeshUtxosForAddress,
  type OnChainTicketRecord,
} from '@/lib/cardano/provider';
import { burnExpiredTicketOnChain, mintCip68Ticket } from '@/lib/cardano/transactions';
import { generateZkEligibilityAndCommit } from '@/lib/midnight/zkGate';

export default function OrganizerStudioPage() {
  const { cardano, connectCardanoLace } = useWallets();

  const [eventName, setEventName] = useState('COLOMBO_SUNSET_2026');
  const [venue, setVenue] = useState('Nelum Pokuna Amphitheater, Colombo');
  const [eventDate, setEventDate] = useState('2026-12-14');
  const [supply, setSupply] = useState('500');
  const [basePriceAda, setBasePriceAda] = useState('25');
  const [maxMarkupPct, setMaxMarkupPct] = useState('10');
  const [royaltyPct, setRoyaltyPct] = useState('5');
  const [requireAge18, setRequireAge18] = useState(true);
  const [requireStudent, setRequireStudent] = useState(false);
  const [mintScriptCbor, setMintScriptCbor] = useState(NOCTIS_CONFIG.cardanoPolicyCbor);
  const [recipientAddress, setRecipientAddress] = useState('');

  const [minting, setMinting] = useState(false);
  const [mintResult, setMintResult] = useState<{
    ok: boolean;
    message: string;
    txHash?: string;
  } | null>(null);

  const [marketUtxos, setMarketUtxos] = useState<OnChainTicketRecord[]>([]);
  const [loadingUtxos, setLoadingUtxos] = useState(false);
  const [utxoError, setUtxoError] = useState<string | null>(null);

  const [burningUnit, setBurningUnit] = useState<string | null>(null);
  const [burnResult, setBurnResult] = useState<{
    ok: boolean;
    message: string;
    txHash?: string;
  } | null>(null);

  const loadScriptUtxos = useCallback(async () => {
    if (!NOCTIS_CONFIG.cardanoScriptAddress) return;
    setLoadingUtxos(true);
    setUtxoError(null);
    try {
      const records = await fetchMarketScriptTickets(
        NOCTIS_CONFIG.cardanoScriptAddress
      );
      setMarketUtxos(records);
    } catch (err) {
      setUtxoError(
        err instanceof Error ? err.message : 'Failed to query Koios Preprod.'
      );
    } finally {
      setLoadingUtxos(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      await Promise.resolve();
      if (active) {
        await loadScriptUtxos();
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [loadScriptUtxos]);

  const handleBurnExpired = async (record: OnChainTicketRecord) => {
    setBurningUnit(record.referenceUnit);
    setBurnResult(null);

    try {
      if (!cardano.connected || !cardano.wallet) {
        throw new Error(
          'Connect your Organizer Lace Preprod wallet before burning expired reference UTXOs.'
        );
      }
      if (!record.datum) {
        throw new Error('Ticket UTXO is missing a valid inline TicketDatum.');
      }

      const scriptUtxos = await fetchMeshUtxosForAddress(
        NOCTIS_CONFIG.cardanoScriptAddress
      );
      const matchedUtxo = scriptUtxos.find(
        (u) =>
          u.input.txHash === record.txHash &&
          u.input.outputIndex === record.outputIndex
      );

      const txHash = await burnExpiredTicketOnChain({
        wallet: cardano.wallet,
        referenceUnit: record.referenceUnit,
        datum: record.datum,
        marketScriptCborHex: NOCTIS_CONFIG.cardanoMarketCbor,
        mintScriptCborHex: mintScriptCbor.trim() || NOCTIS_CONFIG.cardanoPolicyCbor,
        scriptUtxo: matchedUtxo,
      });

      setBurnResult({
        ok: true,
        message: `Burned ${record.label} reference token and reclaimed ${formatAda(record.lovelace)} deposit.`,
        txHash,
      });
      void loadScriptUtxos();
    } catch (err) {
      setBurnResult({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'BurnExpired transaction failed.',
      });
    } finally {
      setBurningUnit(null);
    }
  };

    const baseLovelace = adaToLovelace(Number(basePriceAda) || 0);
  const maxCapLovelace = computeMaxResaleLovelace(
    baseLovelace,
    Number(maxMarkupPct) || 0
  );

  const handleMintEventPass = async (e: React.FormEvent) => {
    e.preventDefault();
    setMinting(true);
    setMintResult(null);

    try {
      if (!cardano.connected || !cardano.wallet) {
        throw new Error(
          'Connect your Organizer Lace Preprod wallet before minting CIP-68 tickets.'
        );
      }
      if (!mintScriptCbor.trim()) {
        throw new Error(
          'Paste the compiled Aiken ticket_policy Plutus V3 CBOR hex from contracts/cardano/plutus.json.'
        );
      }

      const tierName = requireStudent
        ? 'STUDENT_ZK'
        : requireAge18
          ? 'VIP_18_PLUS'
          : 'GENERAL';

      const cleanEventId = eventName
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_]/g, '_')
        .slice(0, 24);

      const labelSlug = generateTicketLabelSlug(cleanEventId);

      // Register Midnight ZK commitment & save local ticket secret witness
      const zkResult = await generateZkEligibilityAndCommit({
        midnightSession: null,
        eventId: cleanEventId,
        birthYear: 2000,
        studentId: requireStudent ? 'ORG_STUDENT_01' : '',
        requireMinAge18: requireAge18,
        requireStudent,
      });

      const txHash = await mintCip68Ticket({
        wallet: cardano.wallet,
        eventId: cleanEventId,
        tierName,
        labelSlug,
        priceLovelace: baseLovelace,
        maxResaleLovelace: maxCapLovelace,
        royaltyBps: Math.round((Number(royaltyPct) || 0) * 100),
        midnightCommitmentHex: zkResult.commitmentHex,
        mintScriptCborHex: mintScriptCbor.trim(),
        recipientAddress: recipientAddress.trim() || undefined,
      });

      setMintResult({
        ok: true,
        message: `CIP-68 (100) + (222) pair minted for ${cleanEventId} (${supply} planned supply).`,
        txHash,
      });
      void loadScriptUtxos();
    } catch (err) {
      setMintResult({
        ok: false,
        message:
          err instanceof Error ? err.message : 'CIP-68 mint transaction failed.',
      });
    } finally {
      setMinting(false);
    }
  };

  const scannedCount = marketUtxos.filter((u) => u.datum?.isUsed).length;
  const activeCount = marketUtxos.filter((u) => u.datum && !u.datum.isUsed).length;
  const totalLockedLovelace = marketUtxos.reduce(
    (sum, u) => sum + BigInt(u.lovelace || '0'),
    BigInt(0)
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800 pb-6">
        <div>
          <p className="text-xs font-medium text-emerald-400">
            Organizer Studio · Aiken Plutus V3
          </p>
          <h1 className="mt-1.5 text-3xl font-bold text-zinc-50">
            Create Event &amp; Mint CIP-68 Passes
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Deploy immutable anti-scalping resale caps and organizer royalties
            onto Cardano Preprod.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadScriptUtxos()}
          disabled={loadingUtxos || !NOCTIS_CONFIG.cardanoScriptAddress}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loadingUtxos ? 'animate-spin' : ''}`}
          />
          <span>Refresh Script UTXOs</span>
        </button>
      </div>

      {/* On-Chain Script KPIs */}
      <section className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4">
          <p className="text-xs text-zinc-400">Tickets Minted (On-Chain)</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-zinc-50 tabular-nums">
            {marketUtxos.length}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4">
          <p className="text-xs text-zinc-400">Valid Unused Passes</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
            {activeCount}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4">
          <p className="text-xs text-zinc-400">Scanned at Gate (MarkUsed)</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-violet-400 tabular-nums">
            {scannedCount}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4">
          <p className="text-xs text-zinc-400">Script Reference Lovelace</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-zinc-50 tabular-nums">
            {formatAda(totalLockedLovelace)}
          </p>
        </div>
      </section>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Left: Create Event & Mint Form */}
        <section className="rounded-2xl border border-zinc-800 bg-[#111114] p-6 lg:col-span-5">
          <h2 className="text-lg font-bold text-zinc-50">
            Mint CIP-68 Ticket Pair
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Mints (100) Reference NFT to <span className="font-mono">ticket_market</span>{' '}
            and (222) User NFT to the buyer wallet.
          </p>

          {!cardano.connected && (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 text-xs">
              <span className="text-zinc-300">
                Organizer Lace wallet required to sign mints.
              </span>
              <button
                type="button"
                onClick={() => void connectCardanoLace('lace')}
                className="rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-zinc-950 hover:bg-emerald-400 whitespace-nowrap"
              >
                Connect Lace
              </button>
            </div>
          )}

          <form onSubmit={handleMintEventPass} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="org-event-id"
                className="block text-xs font-medium text-zinc-300"
              >
                Event Identifier
              </label>
              <input
                id="org-event-id"
                type="text"
                required
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="org-venue"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Venue
                </label>
                <input
                  id="org-venue"
                  type="text"
                  required
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="org-date"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Event Date
                </label>
                <input
                  id="org-date"
                  type="date"
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 font-mono text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="org-supply"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Ticket Supply
                </label>
                <input
                  id="org-supply"
                  type="number"
                  min={1}
                  required
                  value={supply}
                  onChange={(e) => setSupply(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 font-mono text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="org-price"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Base Price (tADA)
                </label>
                <input
                  id="org-price"
                  type="number"
                  step="0.5"
                  min={2}
                  required
                  value={basePriceAda}
                  onChange={(e) => setBasePriceAda(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 font-mono text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="org-markup"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Max Resale Markup (0–25%)
                </label>
                <input
                  id="org-markup"
                  type="number"
                  min={0}
                  max={25}
                  required
                  value={maxMarkupPct}
                  onChange={(e) => setMaxMarkupPct(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 font-mono text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="org-royalty"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Organizer Royalty (%)
                </label>
                <input
                  id="org-royalty"
                  type="number"
                  step="0.5"
                  min={0}
                  max={25}
                  required
                  value={royaltyPct}
                  onChange={(e) => setRoyaltyPct(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 font-mono text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none tabular-nums"
                />
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3 text-xs text-zinc-300">
              Computed On-Chain Resale Ceiling:{' '}
              <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                {formatAda(maxCapLovelace)}
              </span>
            </div>

            {/* Midnight ZK Requirements */}
            <div className="space-y-2 pt-1">
              <label className="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-xs text-zinc-200">
                <input
                  type="checkbox"
                  checked={requireAge18}
                  onChange={(e) => setRequireAge18(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-700 bg-zinc-950 accent-violet-500"
                />
                <span>Require Midnight ZK 18+ Age Proof (nicBirthYear ≤ 2008)</span>
              </label>
              <label className="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-xs text-zinc-200">
                <input
                  type="checkbox"
                  checked={requireStudent}
                  onChange={(e) => setRequireStudent(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-700 bg-zinc-950 accent-violet-500"
                />
                <span>Require University Student ZK Attestation (-50% Tier)</span>
              </label>
            </div>

            <div>
              <label
                htmlFor="org-recipient"
                className="block text-xs font-medium text-zinc-300"
              >
                Optional Recipient Address (defaults to Organizer wallet)
              </label>
              <input
                id="org-recipient"
                type="text"
                placeholder="addr_test1..."
                value={recipientAddress}
                onChange={(e) => setRecipientAddress(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 font-mono text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3.5 py-2 text-xs text-emerald-300">
              Plutus V3 <code className="font-mono">ticket_policy</code> &amp; <code className="font-mono">ticket_market</code> scripts pre-bundled from <code className="font-mono">plutus.json</code>.
            </div>

            {mintResult && (
              <div
                className={`rounded-xl border p-3.5 text-xs ${
                  mintResult.ok
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                    : 'border-red-500/40 bg-red-500/10 text-red-200'
                }`}
              >
                <div className="flex items-start gap-2">
                  {mintResult.ok ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 text-red-400 shrink-0" />
                  )}
                  <div className="space-y-1">
                    <p>{mintResult.message}</p>
                    {mintResult.txHash && (
                      <a
                        href={cexplorerTxUrl(mintResult.txHash)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-emerald-300 hover:underline"
                      >
                        View Preprod Tx <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={minting}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
            >
              <ShieldPlus className="h-4 w-4" />
              <span>
                {minting ? 'Signing & Submitting Mint...' : 'Mint CIP-68 Ticket on Preprod'}
              </span>
            </button>
          </form>
        </section>

        {/* Right: Live On-Chain Market UTXOs */}
        <section className="rounded-2xl border border-zinc-800 bg-[#111114] p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-zinc-50">
                Live `ticket_market` Script UTXOs
              </h2>
              <p className="mt-0.5 font-mono text-xs text-zinc-400">
                {NOCTIS_CONFIG.cardanoScriptAddress ? (
                  <a
                    href={cexplorerAddressUrl(
                      NOCTIS_CONFIG.cardanoScriptAddress
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="text-emerald-400 hover:underline"
                  >
                    {NOCTIS_CONFIG.cardanoScriptAddress}
                  </a>
                ) : (
                  'NEXT_PUBLIC_CARDANO_SCRIPT_ADDRESS not configured'
                )}
              </p>
            </div>
          </div>

          {burnResult && (
            <div
              className={`mt-4 rounded-xl border p-3.5 text-xs ${
                burnResult.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-red-500/40 bg-red-500/10 text-red-200'
              }`}
            >
              <div className="flex items-start gap-2">
                {burnResult.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                )}
                <div className="space-y-1">
                  <p>{burnResult.message}</p>
                  {burnResult.txHash && (
                    <a
                      href={cexplorerTxUrl(burnResult.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-emerald-300 hover:underline"
                    >
                      View Burn Tx on Cexplorer <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

                    {utxoError && (
            <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
              {utxoError}
            </p>
          )}

          {loadingUtxos ? (
            <div className="mt-6 space-y-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-12 animate-pulse rounded-lg bg-zinc-900"
                />
              ))}
            </div>
          ) : marketUtxos.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-zinc-800 p-8 text-center">
              <p className="text-sm font-medium text-zinc-200">
                No CIP-68 Reference UTXOs found at this script address yet.
              </p>
              <p className="mt-1.5 text-xs text-zinc-400">
                Deploy `ticket_market.ak` and `ticket_policy.ak` to Cardano
                Preprod, set `NEXT_PUBLIC_CARDANO_SCRIPT_ADDRESS` in `.env.local`,
                and mint your first ticket on the left.
              </p>
            </div>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-400">
                    <th className="py-2.5 pr-3 font-medium">Ticket Label</th>
                    <th className="py-2.5 pr-3 font-medium">Event / Tier</th>
                    <th className="py-2.5 pr-3 font-medium text-right">
                      Original
                    </th>
                    <th className="py-2.5 pr-3 font-medium text-right">
                      Cap
                    </th>
                    <th className="py-2.5 pr-3 font-medium">Used</th>
                    <th className="py-2.5 pr-3 font-medium text-right">UTXO</th>
                    <th className="py-2.5 font-medium text-right">Lifecycle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {marketUtxos.map((u) => (
                    <tr key={`${u.txHash}-${u.outputIndex}`}>
                      <td className="py-3 pr-3 font-mono text-zinc-100">
                        {u.label}
                      </td>
                      <td className="py-3 pr-3 text-zinc-300">
                        {u.datum
                          ? `${u.datum.eventId} · ${u.datum.tierName}`
                          : 'Unknown Datum'}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-zinc-200">
                        {u.datum
                          ? formatAda(u.datum.originalPriceLovelace)
                          : '—'}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-emerald-400">
                        {u.datum
                          ? formatAda(u.datum.maxResalePriceLovelace)
                          : '—'}
                      </td>
                      <td className="py-3 pr-3 font-medium">
                        {u.datum?.isUsed ? (
                          <span className="text-amber-400">USED</span>
                        ) : (
                          <span className="text-emerald-400">VALID</span>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-right">
                        <a
                          href={cexplorerTxUrl(u.txHash)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-emerald-400 hover:underline"
                        >
                          {u.txHash.slice(0, 8)}#{u.outputIndex}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          disabled={!u.datum || burningUnit === u.referenceUnit}
                          onClick={() => void handleBurnExpired(u)}
                          title="Execute BurnExpired redeemer to burn (100) Reference NFT and reclaim locked 2.5 tADA"
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-50 ${
                            u.datum?.isUsed
                              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                              : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-rose-500/40 hover:text-rose-300'
                          }`}
                        >
                          <Flame className="h-3 w-3" />
                          <span>
                            {burningUnit === u.referenceUnit
                              ? 'Burning...'
                              : 'Burn & Reclaim'}
                          </span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
