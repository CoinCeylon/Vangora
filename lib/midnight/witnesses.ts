import { validateZkEligibilityInputs } from '@/lib/ticket-rules';

export interface LocalPrivateWitnesses {
  secretTicketKeyHex: string;
  nicBirthYear: number;
  studentCredentialHashHex: string;
  studentIssuerSignatureValid: boolean;
}

export interface CompactWitnessContext {
  secretTicketKey: () => Uint8Array;
  nicBirthYear: () => bigint;
  studentCredentialHash: () => Uint8Array;
  studentIssuerSignatureValid: () => boolean;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function hexToBytes32(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/, '').padEnd(64, '0').slice(0, 64);
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return bytes;
}

export async function sha256Bytes32(data: Uint8Array): Promise<Uint8Array> {
  const copy = new Uint8Array(data.length);
  copy.set(data);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return new Uint8Array(digest);
}

export async function deriveTicketCommitmentHex(
  secretTicketKeyHex: string,
  eventId: string
): Promise<{ commitmentHex: string; eventSaltHex: string }> {
  const secretBytes = hexToBytes32(secretTicketKeyHex);
  const eventBytes = new TextEncoder().encode(eventId);
  const eventSalt = await sha256Bytes32(eventBytes);

  const preimage = new Uint8Array(64);
  preimage.set(secretBytes, 0);
  preimage.set(eventSalt, 32);

  const commitment = await sha256Bytes32(preimage);
  return {
    commitmentHex: bytesToHex(commitment),
    eventSaltHex: bytesToHex(eventSalt),
  };
}

export async function deriveGateNullifierHex(
  secretTicketKeyHex: string
): Promise<string> {
  const secretBytes = hexToBytes32(secretTicketKeyHex);
  const domain = new Uint8Array(32);
  const labelBytes = new TextEncoder().encode('NOCTIS_GATE_V1');
  domain.set(labelBytes.slice(0, 32), 0);

  const preimage = new Uint8Array(64);
  preimage.set(secretBytes, 0);
  preimage.set(domain, 32);

  const nullifier = await sha256Bytes32(preimage);
  return bytesToHex(nullifier);
}

export async function createLocalWitnesses(params: {
  birthYear: number;
  studentId: string;
  requireMinAge18: boolean;
  requireStudent: boolean;
}): Promise<LocalPrivateWitnesses> {
  const check = validateZkEligibilityInputs({
    requireMinAge18: params.requireMinAge18,
    requireStudent: params.requireStudent,
    birthYear: params.birthYear,
    studentId: params.studentId,
  });

  if (!check.valid) {
    throw new Error(check.reason || 'Invalid ZK eligibility witness input.');
  }

  const randomSecret = new Uint8Array(32);
  crypto.getRandomValues(randomSecret);
  const secretTicketKeyHex = bytesToHex(randomSecret);

  const studentBytes = new TextEncoder().encode(
    params.studentId.trim() || 'NON_STUDENT'
  );
  const studentCredHash = await sha256Bytes32(studentBytes);

  return {
    secretTicketKeyHex,
    nicBirthYear: params.birthYear,
    studentCredentialHashHex: bytesToHex(studentCredHash),
    studentIssuerSignatureValid: params.requireStudent
      ? params.studentId.trim().length >= 5
      : false,
  };
}

export function buildCompactWitnessProvider(
  witnesses: LocalPrivateWitnesses
): CompactWitnessContext {
  return {
    secretTicketKey: () => hexToBytes32(witnesses.secretTicketKeyHex),
    nicBirthYear: () => BigInt(witnesses.nicBirthYear),
    studentCredentialHash: () => hexToBytes32(witnesses.studentCredentialHashHex),
    studentIssuerSignatureValid: () => witnesses.studentIssuerSignatureValid,
  };
}

const WITNESS_STORAGE_KEY = 'noctispass_local_witnesses_v1';

export function saveLocalTicketWitness(
  commitmentHex: string,
  witness: LocalPrivateWitnesses
): void {
  if (typeof window === 'undefined') return;
  try {
    const existingRaw = window.localStorage.getItem(WITNESS_STORAGE_KEY);
    const existing = existingRaw
      ? (JSON.parse(existingRaw) as Record<string, LocalPrivateWitnesses>)
      : {};
    existing[commitmentHex] = witness;
    window.localStorage.setItem(WITNESS_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadLocalTicketWitness(
  commitmentHex: string
): LocalPrivateWitnesses | null {
  if (typeof window === 'undefined') return null;
  try {
    const existingRaw = window.localStorage.getItem(WITNESS_STORAGE_KEY);
    if (!existingRaw) return null;
    const map = JSON.parse(existingRaw) as Record<string, LocalPrivateWitnesses>;
    return map[commitmentHex] ?? map[commitmentHex.toLowerCase()] ?? null;
  } catch {
    return null;
  }
}
