import { KoiosProvider, type UTxO } from '@meshsdk/core';
import { NOCTIS_CONFIG } from '@/lib/config';
import {
  decodeTicketDatumFromPlutusJson,
  type TicketDatumDecoded,
} from '@/lib/cardano/cip68';
import {
  extractLabelFromUnit,
  isCip68ReferenceUnit,
  isCip68UserUnit,
  userUnitToReferenceUnit,
} from '@/lib/ticket-rules';

let koiosInstance: KoiosProvider | null = null;

export function getKoiosProvider(): KoiosProvider {
  const baseUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/koios`
      : NOCTIS_CONFIG.koiosUrl;
  if (typeof window !== "undefined") {
    if (!koiosInstance) {
      koiosInstance = new KoiosProvider(baseUrl);
      const axiosInst = (koiosInstance as unknown as {
        _axiosInstance?: { defaults?: { headers?: Record<string, unknown> } };
      })._axiosInstance;
      if (axiosInst?.defaults?.headers) {
        delete axiosInst.defaults.headers.Authorization;
      }
    }
    return koiosInstance;
  }
  return new KoiosProvider(baseUrl);
}

export function cexplorerTxUrl(txHash: string): string {
  return `${NOCTIS_CONFIG.cexplorerBaseUrl}/tx/${txHash}`;
}

export function cexplorerAddressUrl(address: string): string {
  return `${NOCTIS_CONFIG.cexplorerBaseUrl}/address/${address}`;
}

export interface OnChainTicketRecord {
  txHash: string;
  outputIndex: number;
  referenceUnit: string;
  userUnit: string;
  label: string;
  datum: TicketDatumDecoded | null;
  lovelace: string;
}

interface KoiosAssetEntry {
  policy_id: string;
  asset_name: string;
  quantity: string;
}

interface KoiosUtxoRaw {
  tx_hash: string;
  tx_index: number;
  address: string;
  value: string;
  inline_datum?: {
    bytes?: string;
    value?: unknown;
  } | null;
  asset_list?: KoiosAssetEntry[];
}

export async function fetchKoiosAddressUtxosRaw(
  address: string
): Promise<KoiosUtxoRaw[]> {
  if (!address) return [];
  const res = await fetch(`${typeof window !== "undefined" ? "/api/koios" : NOCTIS_CONFIG.koiosUrl}/address_utxos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ _addresses: [address], _extended: true }),
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Koios Preprod returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as unknown;
  return Array.isArray(data) ? (data as KoiosUtxoRaw[]) : [];
}

export async function fetchAddressBalanceLovelace(
  address: string
): Promise<bigint> {
  if (!address) return BigInt(0);
  const utxos = await fetchKoiosAddressUtxosRaw(address);
  return utxos.reduce((sum, u) => sum + BigInt(u.value || '0'), BigInt(0));
}

export async function fetchMarketScriptTickets(
  scriptAddress: string
): Promise<OnChainTicketRecord[]> {
  if (!scriptAddress) return [];
  const rawUtxos = await fetchKoiosAddressUtxosRaw(scriptAddress);
  const tickets: OnChainTicketRecord[] = [];

  for (const utxo of rawUtxos) {
    const assets = utxo.asset_list || [];
    for (const asset of assets) {
      const unit = `${asset.policy_id}${asset.asset_name}`;
      if (!isCip68ReferenceUnit(unit)) continue;
      const decoded = utxo.inline_datum?.value
        ? decodeTicketDatumFromPlutusJson(utxo.inline_datum.value)
        : null;
      const userUnit = `${asset.policy_id}000de140${asset.asset_name.slice(8)}`;
      tickets.push({
        txHash: utxo.tx_hash,
        outputIndex: utxo.tx_index,
        referenceUnit: unit,
        userUnit,
        label: extractLabelFromUnit(unit),
        datum: decoded,
        lovelace: utxo.value,
      });
    }
  }

  return tickets;
}

export async function fetchWalletCip68Tickets(
  walletAddress: string,
  scriptAddress: string
): Promise<OnChainTicketRecord[]> {
  if (!walletAddress) return [];
  const walletUtxos = await fetchKoiosAddressUtxosRaw(walletAddress);
  const userUnits = new Map<string, { txHash: string; outputIndex: number; lovelace: string }>();

  for (const utxo of walletUtxos) {
    for (const asset of utxo.asset_list || []) {
      const unit = `${asset.policy_id}${asset.asset_name}`;
      if (isCip68UserUnit(unit) && BigInt(asset.quantity || '0') > BigInt(0)) {
        userUnits.set(unit, {
          txHash: utxo.tx_hash,
          outputIndex: utxo.tx_index,
          lovelace: utxo.value,
        });
      }
    }
  }

  if (userUnits.size === 0) return [];

  const marketTickets = scriptAddress
    ? await fetchMarketScriptTickets(scriptAddress)
    : [];
  const marketByRefUnit = new Map(
    marketTickets.map((t) => [t.referenceUnit.toLowerCase(), t])
  );

  const results: OnChainTicketRecord[] = [];
  for (const [userUnit, holderInfo] of userUnits.entries()) {
    const refUnit = userUnitToReferenceUnit(userUnit);
    const matched = refUnit
      ? marketByRefUnit.get(refUnit.toLowerCase())
      : undefined;

    results.push({
      txHash: holderInfo.txHash,
      outputIndex: holderInfo.outputIndex,
      referenceUnit: refUnit || '',
      userUnit,
      label: extractLabelFromUnit(userUnit),
      datum: matched?.datum ?? null,
      lovelace: holderInfo.lovelace,
    });
  }

  return results;
}

export async function fetchTicketDatumByUnit(
  userOrRefUnit: string,
  scriptAddress: string
): Promise<OnChainTicketRecord | null> {
  if (!scriptAddress) return null;
  const targetRefUnit = isCip68UserUnit(userOrRefUnit)
    ? userUnitToReferenceUnit(userOrRefUnit)
    : userOrRefUnit;
  if (!targetRefUnit) return null;

  const allMarket = await fetchMarketScriptTickets(scriptAddress);
  return (
    allMarket.find(
      (t) => t.referenceUnit.toLowerCase() === targetRefUnit.toLowerCase()
    ) ?? null
  );
}

export async function fetchProxyProtocolParameters() {
  const koiosBase =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/koios`
      : NOCTIS_CONFIG.koiosUrl.replace(/\/+$/, "");

  const tipRes = await fetch(`${koiosBase}/tip`, { cache: "no-store" });
  if (!tipRes.ok) {
    throw new Error(`Failed to fetch Koios tip: HTTP ${tipRes.status}`);
  }
  const tipData = (await tipRes.json()) as Array<{ epoch_no?: number }>;
  const epochNo = tipData?.[0]?.epoch_no;
  if (typeof epochNo !== "number") {
    throw new Error("Koios tip response missing epoch_no");
  }

  const paramsRes = await fetch(
    `${koiosBase}/epoch_params?_epoch_no=${epochNo}`,
    { cache: "no-store" }
  );
  if (!paramsRes.ok) {
    throw new Error(`Failed to fetch Koios epoch_params: HTTP ${paramsRes.status}`);
  }
  const paramsArr = (await paramsRes.json()) as Array<Record<string, unknown>>;
  const ep = paramsArr?.[0];
  if (!ep) {
    throw new Error(`No Koios epoch_params returned for epoch ${epochNo}`);
  }

  const rawCostModels = (ep.cost_models ?? {}) as Record<string, number[]>;
  const costModelsList: number[][] | undefined =
    Array.isArray(rawCostModels.PlutusV1) &&
    Array.isArray(rawCostModels.PlutusV2) &&
    Array.isArray(rawCostModels.PlutusV3)
      ? [rawCostModels.PlutusV1, rawCostModels.PlutusV2, rawCostModels.PlutusV3]
      : undefined;

  return {
    costModelsList,
    coinsPerUtxoSize: String(ep.coins_per_utxo_size ?? "4310"),
    collateralPercent: Number(ep.collateral_percent ?? 150),
    decentralisation: Number(ep.decentralisation ?? 0),
    epoch: Number(ep.epoch_no ?? epochNo),
    keyDeposit: String(ep.key_deposit ?? "2000000"),
    maxBlockExMem: String(ep.max_block_ex_mem ?? "62000000"),
    maxBlockExSteps: String(ep.max_block_ex_steps ?? "20000000000"),
    maxBlockHeaderSize: Number(ep.max_block_header_size ?? 1100),
    maxBlockSize: Number(ep.max_block_size ?? 90112),
    maxCollateralInputs: Number(ep.max_collateral_inputs ?? 3),
    maxTxExMem: String(ep.max_tx_ex_mem ?? "14000000"),
    maxTxExSteps: String(ep.max_tx_ex_steps ?? "10000000000"),
    maxTxSize: Number(ep.max_tx_size ?? 16384),
    maxValSize: String(ep.max_val_size ?? "5000"),
    minFeeA: Number(ep.min_fee_a ?? 44),
    minFeeB: Number(ep.min_fee_b ?? 155381),
    minPoolCost: String(ep.min_pool_cost ?? "170000000"),
    poolDeposit: String(ep.pool_deposit ?? "500000000"),
    priceMem: Number(ep.price_mem ?? 0.0577),
    priceStep: Number(ep.price_step ?? 0.0000721),
  };
}

export async function fetchMeshUtxosForAddress(address: string): Promise<UTxO[]> {
  const provider = getKoiosProvider();
  return provider.fetchAddressUTxOs(address);
}
