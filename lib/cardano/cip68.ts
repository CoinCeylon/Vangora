import {
  mConStr0,
  mConStr1,
  mConStr2,
  mConStr3,
  stringToHex,
  type Data,
} from '@meshsdk/core';
import {
  CIP68_REFERENCE_PREFIX,
  CIP68_USER_PREFIX,
  hexToUtf8,
} from '@/lib/ticket-rules';

export interface TicketDatumDecoded {
  eventId: string;
  tierName: string;
  originalPriceLovelace: number;
  maxResalePriceLovelace: number;
  royaltyBps: number;
  organizerPkh: string;
  gateOperatorPkh: string;
  isUsed: boolean;
  midnightCommitment: string;
}

export interface TicketDatumInput {
  eventId: string;
  tierName: string;
  originalPriceLovelace: number;
  maxResalePriceLovelace: number;
  royaltyBps: number;
  organizerPkh: string;
  gateOperatorPkh: string;
  isUsed: boolean;
  midnightCommitmentHex: string;
}

export function buildCip68AssetUnit(
  policyId: string,
  prefix: typeof CIP68_REFERENCE_PREFIX | typeof CIP68_USER_PREFIX,
  labelSlug: string
): { unit: string; assetNameHex: string } {
  const assetNameHex = `${prefix}${stringToHex(labelSlug)}`;
  return {
    unit: `${policyId}${assetNameHex}`,
    assetNameHex,
  };
}

export function encodeTicketDatum(input: TicketDatumInput): Data {
  const cleanCommitment = input.midnightCommitmentHex.replace(/^0x/, '').padEnd(64, '0').slice(0, 64);
  return mConStr0([
    stringToHex(input.eventId),
    stringToHex(input.tierName),
    input.originalPriceLovelace,
    input.maxResalePriceLovelace,
    input.royaltyBps,
    input.organizerPkh,
    input.gateOperatorPkh,
    input.isUsed ? mConStr1([]) : mConStr0([]),
    cleanCommitment,
  ]);
}

export function encodeBuyPrimaryRedeemer(): Data {
  return mConStr0([]);
}

export function encodeResellTicketRedeemer(resalePriceLovelace: number): Data {
  return mConStr1([resalePriceLovelace]);
}

export function encodeMarkUsedRedeemer(): Data {
  return mConStr2([]);
}

export function encodeBurnExpiredRedeemer(): Data {
  return mConStr3([]);
}

interface PlutusJsonField {
  bytes?: string;
  int?: number | string;
  constructor?: number;
  fields?: PlutusJsonField[];
}

export function decodeTicketDatumFromPlutusJson(
  plutusJson: unknown
): TicketDatumDecoded | null {
  if (!plutusJson || typeof plutusJson !== 'object') return null;
  const root = plutusJson as PlutusJsonField;
  const fields = root.fields;
  if (!Array.isArray(fields) || fields.length < 9) return null;

  const eventIdHex = fields[0]?.bytes ?? '';
  const tierNameHex = fields[1]?.bytes ?? '';
  const originalPriceLovelace = Number(fields[2]?.int ?? 0);
  const maxResalePriceLovelace = Number(fields[3]?.int ?? 0);
  const royaltyBps = Number(fields[4]?.int ?? 0);
  const organizerPkh = fields[5]?.bytes ?? '';
  const gateOperatorPkh = fields[6]?.bytes ?? '';
  const isUsedCtor = fields[7]?.constructor ?? 0;
  const midnightCommitment = fields[8]?.bytes ?? '';

  return {
    eventId: hexToUtf8(eventIdHex) || eventIdHex,
    tierName: hexToUtf8(tierNameHex) || tierNameHex,
    originalPriceLovelace,
    maxResalePriceLovelace,
    royaltyBps,
    organizerPkh,
    gateOperatorPkh,
    isUsed: isUsedCtor === 1,
    midnightCommitment,
  };
}
