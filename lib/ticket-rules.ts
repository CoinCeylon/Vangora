export const CIP68_REFERENCE_PREFIX = '000643b0'; // (100)
export const CIP68_USER_PREFIX = '000de140'; // (222)
export const QR_ROTATION_SECONDS = 15;
export const LKR_PER_TADA = 185;

export interface ResaleValidationResult {
  valid: boolean;
  reason?: string;
  royaltyLovelace: number;
  sellerNetLovelace: number;
}

export interface RotatingQrPayload {
  v: 1;
  assetUnit: string;
  commitment: string;
  timestampBucket: number;
  signature: string;
  secretTicketKeyHex?: string;
}

export function utf8ToHex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function hexToUtf8(hex: string): string {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
    return '';
  }
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < clean.length; i += 2) {
    bytes[i / 2] = parseInt(clean.slice(i, i + 2), 16);
  }
  return new TextDecoder().decode(bytes);
}

export function buildCip68AssetNames(labelSlug: string): {
  referenceAssetNameHex: string;
  userAssetNameHex: string;
  suffixHex: string;
} {
  const cleanSlug = labelSlug.trim().slice(0, 28);
  const suffixHex = utf8ToHex(cleanSlug);
  return {
    referenceAssetNameHex: `${CIP68_REFERENCE_PREFIX}${suffixHex}`,
    userAssetNameHex: `${CIP68_USER_PREFIX}${suffixHex}`,
    suffixHex,
  };
}

export function isCip68UserUnit(unit: string): boolean {
  if (unit.length <= 56 + 8) return false;
  const assetNameHex = unit.slice(56);
  return assetNameHex.toLowerCase().startsWith(CIP68_USER_PREFIX);
}

export function isCip68ReferenceUnit(unit: string): boolean {
  if (unit.length <= 56 + 8) return false;
  const assetNameHex = unit.slice(56);
  return assetNameHex.toLowerCase().startsWith(CIP68_REFERENCE_PREFIX);
}

export function userUnitToReferenceUnit(userUnit: string): string | null {
  if (!isCip68UserUnit(userUnit)) return null;
  const policyId = userUnit.slice(0, 56);
  const suffixHex = userUnit.slice(56 + 8);
  return `${policyId}${CIP68_REFERENCE_PREFIX}${suffixHex}`;
}

export function referenceUnitToUserUnit(refUnit: string): string | null {
  if (!isCip68ReferenceUnit(refUnit)) return null;
  const policyId = refUnit.slice(0, 56);
  const suffixHex = refUnit.slice(56 + 8);
  return `${policyId}${CIP68_USER_PREFIX}${suffixHex}`;
}

export function extractLabelFromUnit(unit: string): string {
  if (unit.length <= 56 + 8) return unit;
  const suffixHex = unit.slice(56 + 8);
  const decoded = hexToUtf8(suffixHex);
  return decoded || suffixHex;
}

export function adaToLovelace(ada: number): number {
  if (!Number.isFinite(ada) || ada < 0) return 0;
  return Math.round(ada * 1_000_000);
}

export function lovelaceToAda(lovelace: number | bigint): number {
  const num = typeof lovelace === 'bigint' ? Number(lovelace) : lovelace;
  return num / 1_000_000;
}

export function formatAda(lovelace: number | bigint): string {
  const ada = lovelaceToAda(lovelace);
  return `${ada.toLocaleString('en-US', {
    minimumFractionDigits: ada % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })} tADA`;
}

export function formatLkrFromLovelace(lovelace: number | bigint, rate = LKR_PER_TADA): string {
  const lkr = Math.round(lovelaceToAda(lovelace) * rate);
  return `LKR ${lkr.toLocaleString('en-US')}`;
}

export function computeMaxResaleLovelace(
  originalPriceLovelace: number,
  maxMarkupPercent: number
): number {
  if (originalPriceLovelace <= 0 || maxMarkupPercent < 0) return 0;
  return Math.floor((originalPriceLovelace * (100 + maxMarkupPercent)) / 100);
}

export function computeRoyaltySplit(
  resalePriceLovelace: number,
  royaltyBps: number
): { royaltyLovelace: number; sellerNetLovelace: number } {
  const royaltyLovelace = Math.floor((resalePriceLovelace * royaltyBps) / 10000);
  const sellerNetLovelace = resalePriceLovelace - royaltyLovelace;
  return { royaltyLovelace, sellerNetLovelace };
}

export function validateResaleOffer(params: {
  resalePriceLovelace: number;
  maxResalePriceLovelace: number;
  royaltyBps: number;
  isUsed: boolean;
}): ResaleValidationResult {
  if (params.isUsed) {
    return {
      valid: false,
      reason: 'Ticket is already marked as USED on Cardano Preprod (MarkUsed).',
      royaltyLovelace: 0,
      sellerNetLovelace: 0,
    };
  }

  if (!Number.isFinite(params.resalePriceLovelace) || params.resalePriceLovelace <= 0) {
    return {
      valid: false,
      reason: 'Resale price must be greater than 0 Lovelace.',
      royaltyLovelace: 0,
      sellerNetLovelace: 0,
    };
  }

  if (params.resalePriceLovelace > params.maxResalePriceLovelace) {
    return {
      valid: false,
      reason: `Aiken validator rejection: resale_price_lovelace (${params.resalePriceLovelace}) exceeds max_resale_price_lovelace (${params.maxResalePriceLovelace}).`,
      royaltyLovelace: 0,
      sellerNetLovelace: 0,
    };
  }

  const { royaltyLovelace, sellerNetLovelace } = computeRoyaltySplit(
    params.resalePriceLovelace,
    params.royaltyBps
  );

  return {
    valid: true,
    royaltyLovelace,
    sellerNetLovelace,
  };
}

export function getTimestampBucket(nowMs = Date.now()): number {
  return Math.floor(nowMs / (QR_ROTATION_SECONDS * 1000));
}

export function getSecondsRemainingInBucket(nowMs = Date.now()): number {
  const windowMs = QR_ROTATION_SECONDS * 1000;
  const elapsed = nowMs % windowMs;
  return Math.max(1, Math.ceil((windowMs - elapsed) / 1000));
}

export function isBucketFresh(bucket: number, nowMs = Date.now()): boolean {
  const currentBucket = getTimestampBucket(nowMs);
  return bucket === currentBucket || bucket === currentBucket - 1;
}

export function buildRotatingQrPayload(params: {
  assetUnit: string;
  commitment: string;
  timestampBucket: number;
  signature: string;
  secretTicketKeyHex?: string;
}): string {
  const payload: RotatingQrPayload = {
    v: 1,
    assetUnit: params.assetUnit,
    commitment: params.commitment,
    timestampBucket: params.timestampBucket,
    signature: params.signature,
    ...(params.secretTicketKeyHex
      ? { secretTicketKeyHex: params.secretTicketKeyHex }
      : {}),
  };
  return JSON.stringify(payload);
}

export function parseRotatingQrPayload(raw: string): RotatingQrPayload | null {
  try {
    const parsed = JSON.parse(raw) as Partial<RotatingQrPayload>;
    if (
      parsed.v !== 1 ||
      typeof parsed.assetUnit !== 'string' ||
      parsed.assetUnit.length < 56 ||
      typeof parsed.commitment !== 'string' ||
      parsed.commitment.length < 32 ||
      typeof parsed.timestampBucket !== 'number' ||
      !Number.isInteger(parsed.timestampBucket) ||
      typeof parsed.signature !== 'string' ||
      parsed.signature.length < 16 ||
      (parsed.secretTicketKeyHex !== undefined &&
        typeof parsed.secretTicketKeyHex !== 'string')
    ) {
      return null;
    }
    return parsed as RotatingQrPayload;
  } catch {
    return null;
  }
}

export function validateZkEligibilityInputs(params: {
  requireMinAge18: boolean;
  requireStudent: boolean;
  birthYear: number;
  studentId: string;
  referenceYear?: number;
}): { valid: boolean; reason?: string } {
  const currentYear = params.referenceYear ?? 2026;
  const minAllowedBirthYear = currentYear - 18;

  if (!Number.isInteger(params.birthYear) || params.birthYear < 1920 || params.birthYear > currentYear) {
    return { valid: false, reason: 'Enter a valid 4-digit NIC birth year.' };
  }

  if (params.requireMinAge18 && params.birthYear > minAllowedBirthYear) {
    return {
      valid: false,
      reason: `ZK circuit assertion failed: nicBirthYear (${params.birthYear}) > minAllowedBirthYear (${minAllowedBirthYear}).`,
    };
  }

  if (params.requireStudent && params.studentId.trim().length < 5) {
    return {
      valid: false,
      reason: 'A valid university student ID (5+ characters) is required for Student ZK Discount.',
    };
  }

  return { valid: true };
}

export function generateTicketLabelSlug(eventId: string): string {
  const bytes = new Uint8Array(4);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  }
  const suffix = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `${eventId.slice(0, 12)}_${suffix}`;
}
