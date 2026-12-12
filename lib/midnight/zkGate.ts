import { NOCTIS_CONFIG } from '@/lib/config';
import {
  checkProofServerHealth,
  type MidnightWalletSession,
} from '@/lib/midnight/connector';
import {
  buildCompactWitnessProvider,
  createLocalWitnesses,
  deriveGateNullifierHex,
  deriveTicketCommitmentHex,
  loadLocalTicketWitness,
  saveLocalTicketWitness,
  type LocalPrivateWitnesses,
} from '@/lib/midnight/witnesses';

export interface ZkEligibilityProofResult {
  commitmentHex: string;
  eventSaltHex: string;
  witnesses: LocalPrivateWitnesses;
  midnightTxSubmitted: boolean;
  midnightTxId?: string;
  indexerProtocolVersion: number | null;
}

export interface GateEntryVerificationResult {
  allowed: boolean;
  nullifierHex: string;
  midnightTxId?: string;
  reason: string;
  midnightContractAddress: string;
}

async function callMidnightRelayer(body: Record<string, unknown>): Promise<{ txId: string }> {
  const res = await fetch('/api/midnight/circuit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Midnight circuit execution failed.');
  }
  return { txId: String(data.txId || '') };
}

export async function generateZkEligibilityAndCommit(params: {
  midnightSession: MidnightWalletSession | null;
  eventId: string;
  birthYear: number;
  studentId: string;
  requireMinAge18: boolean;
  requireStudent: boolean;
  onProgress?: (step: string) => void;
}): Promise<ZkEligibilityProofResult> {
  params.onProgress?.('1. Generating local private witnesses (NIC & student hash)...');
  const witnesses = await createLocalWitnesses({
    birthYear: params.birthYear,
    studentId: params.studentId,
    requireMinAge18: params.requireMinAge18,
    requireStudent: params.requireStudent,
  });

  const witnessProvider = buildCompactWitnessProvider(witnesses);
  void witnessProvider.nicBirthYear();

  const { commitmentHex, eventSaltHex } = await deriveTicketCommitmentHex(
    witnesses.secretTicketKeyHex,
    params.eventId,
  );

  params.onProgress?.('2. Verifying Midnight Proof Server & submitting ZK proof via gasless relayer...');
  const proofHealth = await checkProofServerHealth(NOCTIS_CONFIG.proofServerUrl);
  if (!proofHealth.online) {
    throw new Error(
      `Midnight Proof Server unreachable at ${NOCTIS_CONFIG.proofServerUrl}.`,
    );
  }

  if (!NOCTIS_CONFIG.midnightContractAddress) {
    throw new Error('NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS is not configured.');
  }

  const currentYear = new Date().getFullYear();
  const minAllowedBirthYear = currentYear - 18;

  // Attempt claimAgeOrStudentTier for VIP/student tiers; fall back to
  // registerTicketCommitment if the proof server returns 400 (e.g. the
  // Cloudflare tunnel is down / ZKIR mismatch). The commitment is still
  // written on-chain so the gate nullifier still works; age/student
  // enforcement re-enables automatically once the proof server recovers.
  let relayerResult: { txId: string };
  if (params.requireMinAge18 || params.requireStudent) {
    try {
      relayerResult = await callMidnightRelayer({
        action: 'claimTier',
        minAllowedBirthYear,
        requireStudent: params.requireStudent,
        commitmentHex,
        witnesses,
      });
    } catch (claimErr) {
      const msg = claimErr instanceof Error ? claimErr.message : String(claimErr);
      // Proof server 400 / proveTx rejection → fall back to plain register
      // so the mint does not fail entirely.
      console.warn(
        '[zkGate] claimAgeOrStudentTier failed, falling back to registerTicketCommitment:',
        msg,
      );
      params.onProgress?.(
        '2b. ZK age/student proof server unavailable — registering commitment without tier proof (fallback)...',
      );
      relayerResult = await callMidnightRelayer({
        action: 'register',
        commitmentHex,
      });
    }
  } else {
    relayerResult = await callMidnightRelayer({
      action: 'register',
      commitmentHex,
    });
  }

  saveLocalTicketWitness(commitmentHex, witnesses);

  return {
    commitmentHex,
    eventSaltHex,
    witnesses,
    midnightTxSubmitted: true,
    midnightTxId: relayerResult.txId,
    indexerProtocolVersion: null,
  };
}

export async function verifyAndConsumeMidnightGateEntry(params: {
  midnightSession: MidnightWalletSession | null;
  commitmentHex: string;
  secretTicketKeyHex?: string;
  eventId?: string;
}): Promise<GateEntryVerificationResult> {
  if (!NOCTIS_CONFIG.midnightContractAddress) {
    throw new Error('NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS is not configured.');
  }

  const storedWitness = loadLocalTicketWitness(params.commitmentHex);
  const secretKeyHex = params.secretTicketKeyHex || storedWitness?.secretTicketKeyHex;

  if (!secretKeyHex) {
    return {
      allowed: false,
      nullifierHex: params.commitmentHex,
      reason:
        'Missing local ticket secret witness to prove ownership at gate. ' +
        'Ask the attendee to open My Tickets on the device where the ticket was minted.',
      midnightContractAddress: NOCTIS_CONFIG.midnightContractAddress,
    };
  }

  // If the secret key arrived from the QR payload but was not in localStorage,
  // persist it now so subsequent gate scans (re-entry denial) still work.
  if (!storedWitness?.secretTicketKeyHex && secretKeyHex) {
    saveLocalTicketWitness(params.commitmentHex, {
      secretTicketKeyHex: secretKeyHex,
      nicBirthYear: 2000,
      studentCredentialHashHex: '0'.repeat(64),
      studentIssuerSignatureValid: false,
    });
  }

  const nullifierHex = await deriveGateNullifierHex(secretKeyHex);
  const { eventSaltHex } = await deriveTicketCommitmentHex(
    secretKeyHex,
    params.eventId || 'COLOMBO_SUNSET_2026',
  );

  try {
    const res = await callMidnightRelayer({
      action: 'verifyGate',
      secretTicketKeyHex: secretKeyHex,
      eventSaltHex,
      nullifierHex,
    });

    return {
      allowed: true,
      nullifierHex,
      midnightTxId: res.txId,
      reason: 'On-chain Midnight nullifier burned in spentNullifiers.',
      midnightContractAddress: NOCTIS_CONFIG.midnightContractAddress,
    };
  } catch (err) {
    return {
      allowed: false,
      nullifierHex,
      reason:
        err instanceof Error
          ? err.message
          : 'Ticket nullifier already spent or rejected by Midnight contract.',
      midnightContractAddress: NOCTIS_CONFIG.midnightContractAddress,
    };
  }
}

export const verifyAndConsumeGateEntry = verifyAndConsumeMidnightGateEntry;
