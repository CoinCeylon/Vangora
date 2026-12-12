import {
  MeshTxBuilder,
  applyCborEncoding,
  applyParamsToScript,
  builtinByteString,
  deserializeAddress,
  resolveScriptHash,
  type IWallet,
  type UTxO,
} from '@meshsdk/core';
import { NOCTIS_CONFIG } from '@/lib/config';
import {
  buildCip68AssetUnit,
  encodeBurnExpiredRedeemer,
  encodeMarkUsedRedeemer,
  encodeResellTicketRedeemer,
  encodeTicketDatum,
  type TicketDatumDecoded,
} from '@/lib/cardano/cip68';
import { fetchMeshUtxosForAddress, fetchProxyProtocolParameters, getKoiosProvider } from '@/lib/cardano/provider';
import {
  CIP68_REFERENCE_PREFIX,
  CIP68_USER_PREFIX,
  computeRoyaltySplit,
} from '@/lib/ticket-rules';

export interface MintTicketParams {
  wallet: IWallet;
  eventId: string;
  tierName: string;
  labelSlug: string;
  priceLovelace: number;
  maxResaleLovelace: number;
  royaltyBps: number;
  midnightCommitmentHex: string;
  mintScriptCborHex: string;
  organizerAddress?: string;
  recipientAddress?: string;
}

export interface ResellTicketParams {
  wallet: IWallet;
  userUnit: string;
  referenceUnit: string;
  resalePriceLovelace: number;
  buyerAddress: string;
  sellerAddress: string;
  organizerAddress: string;
  datum: TicketDatumDecoded;
  marketScriptCborHex: string;
  scriptUtxo: UTxO;
}

export interface MarkUsedParams {
  wallet: IWallet;
  referenceUnit: string;
  datum: TicketDatumDecoded;
  marketScriptCborHex: string;
  scriptUtxo: UTxO;
}

function assertPreprodAddresses(): {
  scriptAddress: string;
  policyId: string;
} {
  if (!NOCTIS_CONFIG.cardanoScriptAddress || !NOCTIS_CONFIG.cardanoPolicyId) {
    throw new Error(
      'Cardano Preprod contracts are not configured in environment variables (NEXT_PUBLIC_CARDANO_SCRIPT_ADDRESS & NEXT_PUBLIC_CARDANO_POLICY_ID). Deploy Aiken contracts first.'
    );
  }
  return {
    scriptAddress: NOCTIS_CONFIG.cardanoScriptAddress,
    policyId: NOCTIS_CONFIG.cardanoPolicyId,
  };
}

export async function mintCip68Ticket(
  params: MintTicketParams
): Promise<string> {
  const { scriptAddress, policyId } = assertPreprodAddresses();
  const koios = getKoiosProvider();
  const protocolParams = await fetchProxyProtocolParameters();
  const changeAddress = await params.wallet.getChangeAddress();
  const utxos = await params.wallet.getUtxos();
  const collateral = await params.wallet.getCollateral();

  if (utxos.length === 0) {
    throw new Error(
      'Connected Lace Preprod wallet has no UTXOs. Claim free tADA from the Cardano Preprod Faucet.'
    );
  }
  if (collateral.length === 0) {
    throw new Error(
      'Lace wallet has no collateral UTXO configured. Enable collateral in Lace Settings.'
    );
  }
  if (!params.mintScriptCborHex) {
    throw new Error(
      'Aiken ticket_policy Plutus V3 CBOR script is required to execute minting. Run `aiken build` and export plutus.json.'
    );
  }

  const buyerAddr = params.recipientAddress || changeAddress;
  const organizerAddr = params.organizerAddress || changeAddress;
  const { pubKeyHash: organizerPkh } = deserializeAddress(organizerAddr);
  const { scriptHash: marketScriptHash } = deserializeAddress(scriptAddress);

  const rawMintScript = applyCborEncoding(params.mintScriptCborHex.trim());
  const normalizedMintScript =
    policyId && resolveScriptHash(rawMintScript, 'V3') === policyId
      ? rawMintScript
      : applyParamsToScript(
          rawMintScript,
          [
            builtinByteString(organizerPkh),
            builtinByteString(marketScriptHash),
          ],
          'JSON'
        );

  const computedPolicyId =
    resolveScriptHash(normalizedMintScript, 'V3') || policyId;

  const ref = buildCip68AssetUnit(
    computedPolicyId,
    CIP68_REFERENCE_PREFIX,
    params.labelSlug
  );
  const user = buildCip68AssetUnit(
    computedPolicyId,
    CIP68_USER_PREFIX,
    params.labelSlug
  );

  const inlineDatum = encodeTicketDatum({
    eventId: params.eventId,
    tierName: params.tierName,
    originalPriceLovelace: params.priceLovelace,
    maxResalePriceLovelace: params.maxResaleLovelace,
    royaltyBps: params.royaltyBps,
    organizerPkh,
    gateOperatorPkh: organizerPkh,
    isUsed: false,
    midnightCommitmentHex: params.midnightCommitmentHex,
  });

  const txBuilder = new MeshTxBuilder({
    fetcher: koios,
    submitter: koios,
    params: protocolParams as any,
  });
  if (protocolParams.costModelsList) {
    txBuilder.setCostModels(protocolParams.costModelsList);
  }

  txBuilder
    .mintPlutusScriptV3()
    .mint('1', computedPolicyId, ref.assetNameHex)
    .mintingScript(normalizedMintScript)
    .mintRedeemerValue({ alternative: 0, fields: [] })
    .mintPlutusScriptV3()
    .mint('1', computedPolicyId, user.assetNameHex)
    .mintingScript(normalizedMintScript)
    .mintRedeemerValue({ alternative: 0, fields: [] })
    .txOut(scriptAddress, [
      { unit: 'lovelace', quantity: '2500000' },
      { unit: ref.unit, quantity: '1' },
    ])
    .txOutInlineDatumValue(inlineDatum)
    .txOut(buyerAddr, [
      { unit: 'lovelace', quantity: '2000000' },
      { unit: user.unit, quantity: '1' },
    ])
    .txOut(organizerAddr, [
      { unit: 'lovelace', quantity: String(params.priceLovelace) },
    ])
    .requiredSignerHash(organizerPkh)
    .txInCollateral(
      collateral[0].input.txHash,
      collateral[0].input.outputIndex,
      collateral[0].output.amount,
      collateral[0].output.address
    )
    .changeAddress(changeAddress)
    .selectUtxosFrom(utxos);

  const unsignedTx = await txBuilder.complete();
  const signedTx = await params.wallet.signTx(unsignedTx, true);
  return params.wallet.submitTx(signedTx);
}

export async function resellTicketOnChain(
  params: ResellTicketParams
): Promise<string> {
  const { scriptAddress } = assertPreprodAddresses();
  const koios = getKoiosProvider();
  const protocolParams = await fetchProxyProtocolParameters();
  const changeAddress = await params.wallet.getChangeAddress();
  const utxos = await params.wallet.getUtxos();
  const collateral = await params.wallet.getCollateral();

  if (collateral.length === 0) {
    throw new Error('Enable collateral UTXO in Lace Preprod settings first.');
  }
  if (!params.marketScriptCborHex) {
    throw new Error(
      'Compiled Aiken ticket_market Plutus V3 CBOR script is missing.'
    );
  }

  const normalizedMarketScript = applyCborEncoding(
    params.marketScriptCborHex.trim()
  );
  const { royaltyLovelace, sellerNetLovelace } = computeRoyaltySplit(
    params.resalePriceLovelace,
    params.datum.royaltyBps
  );

  const unchangedDatum = encodeTicketDatum({
    eventId: params.datum.eventId,
    tierName: params.datum.tierName,
    originalPriceLovelace: params.datum.originalPriceLovelace,
    maxResalePriceLovelace: params.datum.maxResalePriceLovelace,
    royaltyBps: params.datum.royaltyBps,
    organizerPkh: params.datum.organizerPkh,
    gateOperatorPkh: params.datum.gateOperatorPkh,
    isUsed: params.datum.isUsed,
    midnightCommitmentHex: params.datum.midnightCommitment,
  });

  const txBuilder = new MeshTxBuilder({
    fetcher: koios,
    submitter: koios,
    params: protocolParams as any,
  });
  if (protocolParams.costModelsList) {
    txBuilder.setCostModels(protocolParams.costModelsList);
  }

  txBuilder
    .spendingPlutusScriptV3()
    .txIn(
      params.scriptUtxo.input.txHash,
      params.scriptUtxo.input.outputIndex,
      params.scriptUtxo.output.amount,
      params.scriptUtxo.output.address
    )
    .txInInlineDatumPresent()
    .txInRedeemerValue(encodeResellTicketRedeemer(params.resalePriceLovelace))
    .txInScript(normalizedMarketScript)
    .txOut(scriptAddress, [
      { unit: 'lovelace', quantity: '2500000' },
      { unit: params.referenceUnit, quantity: '1' },
    ])
    .txOutInlineDatumValue(unchangedDatum)
    .txOut(params.buyerAddress, [
      { unit: 'lovelace', quantity: '2000000' },
      { unit: params.userUnit, quantity: '1' },
    ])
    .txOut(params.organizerAddress, [
      { unit: 'lovelace', quantity: String(Math.max(1_000_000, royaltyLovelace)) },
    ])
    .txOut(params.sellerAddress, [
      { unit: 'lovelace', quantity: String(Math.max(1_000_000, sellerNetLovelace)) },
    ])
    .txInCollateral(
      collateral[0].input.txHash,
      collateral[0].input.outputIndex,
      collateral[0].output.amount,
      collateral[0].output.address
    )
    .changeAddress(changeAddress)
    .selectUtxosFrom(utxos);

  const unsignedTx = await txBuilder.complete();
  const signedTx = await params.wallet.signTx(unsignedTx, true);
  return params.wallet.submitTx(signedTx);
}

export async function markTicketUsedOnChain(
  params: MarkUsedParams
): Promise<string> {
  const { scriptAddress } = assertPreprodAddresses();
  const koios = getKoiosProvider();
  const protocolParams = await fetchProxyProtocolParameters();
  const changeAddress = await params.wallet.getChangeAddress();
  const utxos = await params.wallet.getUtxos();
  const collateral = await params.wallet.getCollateral();

  if (collateral.length === 0) {
    throw new Error('Enable collateral UTXO in Gate Lace Preprod wallet.');
  }
  if (!params.marketScriptCborHex) {
    throw new Error(
      'Compiled Aiken ticket_market Plutus V3 CBOR script is missing.'
    );
  }

  const normalizedMarketScript = applyCborEncoding(
    params.marketScriptCborHex.trim()
  );
  const usedDatum = encodeTicketDatum({
    eventId: params.datum.eventId,
    tierName: params.datum.tierName,
    originalPriceLovelace: params.datum.originalPriceLovelace,
    maxResalePriceLovelace: params.datum.maxResalePriceLovelace,
    royaltyBps: params.datum.royaltyBps,
    organizerPkh: params.datum.organizerPkh,
    gateOperatorPkh: params.datum.gateOperatorPkh,
    isUsed: true,
    midnightCommitmentHex: params.datum.midnightCommitment,
  });

  const txBuilder = new MeshTxBuilder({
    fetcher: koios,
    submitter: koios,
    params: protocolParams as any,
  });
  if (protocolParams.costModelsList) {
    txBuilder.setCostModels(protocolParams.costModelsList);
  }

  txBuilder
    .spendingPlutusScriptV3()
    .txIn(
      params.scriptUtxo.input.txHash,
      params.scriptUtxo.input.outputIndex,
      params.scriptUtxo.output.amount,
      params.scriptUtxo.output.address
    )
    .txInInlineDatumPresent()
    .txInRedeemerValue(encodeMarkUsedRedeemer())
    .txInScript(normalizedMarketScript)
    .txOut(scriptAddress, [
      { unit: 'lovelace', quantity: '2500000' },
      { unit: params.referenceUnit, quantity: '1' },
    ])
    .txOutInlineDatumValue(usedDatum)
    .requiredSignerHash(params.datum.gateOperatorPkh)
    .txInCollateral(
      collateral[0].input.txHash,
      collateral[0].input.outputIndex,
      collateral[0].output.amount,
      collateral[0].output.address
    )
    .changeAddress(changeAddress)
    .selectUtxosFrom(utxos);

  const unsignedTx = await txBuilder.complete();
  const signedTx = await params.wallet.signTx(unsignedTx, true);
  return params.wallet.submitTx(signedTx);
}

export interface BurnExpiredParams {
  wallet: IWallet;
  referenceUnit: string;
  datum: TicketDatumDecoded;
  marketScriptCborHex: string;
  mintScriptCborHex: string;
  scriptUtxo?: UTxO;
}

export async function burnExpiredTicketOnChain(
  params: BurnExpiredParams
): Promise<string> {
  const { scriptAddress } = assertPreprodAddresses();
  const koios = getKoiosProvider();
  const protocolParams = await fetchProxyProtocolParameters();
  const changeAddress = await params.wallet.getChangeAddress();
  const utxos = await params.wallet.getUtxos();
  const collateral = await params.wallet.getCollateral();

  if (collateral.length === 0) {
    throw new Error('Enable collateral UTXO in Organizer Lace Preprod wallet.');
  }
  if (!params.marketScriptCborHex || !params.mintScriptCborHex) {
    throw new Error(
      'Compiled Aiken ticket_market and ticket_policy Plutus V3 CBOR scripts are required.'
    );
  }

  const { pubKeyHash: signerPkh } = deserializeAddress(changeAddress);
  if (signerPkh !== params.datum.organizerPkh) {
    throw new Error(
      'Connected wallet does not match organizer_pkh in this ticket datum. Switch to the Event Organizer wallet in Lace.'
    );
  }

  let targetScriptUtxo = params.scriptUtxo;
  if (!targetScriptUtxo) {
    const scriptUtxos = await fetchMeshUtxosForAddress(scriptAddress);
    targetScriptUtxo = scriptUtxos.find((u) =>
      u.output.amount.some(
        (amt) =>
          amt.unit.toLowerCase() === params.referenceUnit.toLowerCase() &&
          BigInt(amt.quantity || '0') > BigInt(0)
      )
    );
  }
  if (!targetScriptUtxo) {
    throw new Error(
      'Reference UTXO was not found at ticket_market script address (it may already be burned).'
    );
  }

  const { scriptHash: marketScriptHash } = deserializeAddress(scriptAddress);
  const unitPolicyId = params.referenceUnit.slice(0, 56);
  const refAssetNameHex = params.referenceUnit.slice(56);

  const normalizedMarketScript = applyCborEncoding(
    params.marketScriptCborHex.trim()
  );

  const rawMintScript = applyCborEncoding(params.mintScriptCborHex.trim());
  const normalizedMintScript =
    unitPolicyId && resolveScriptHash(rawMintScript, 'V3') === unitPolicyId
      ? rawMintScript
      : applyParamsToScript(
          rawMintScript,
          [
            builtinByteString(params.datum.organizerPkh),
            builtinByteString(marketScriptHash),
          ],
          'JSON'
        );

  const txBuilder = new MeshTxBuilder({
    fetcher: koios,
    submitter: koios,
    params: protocolParams as any,
  });
  if (protocolParams.costModelsList) {
    txBuilder.setCostModels(protocolParams.costModelsList);
  }

  txBuilder
    .spendingPlutusScriptV3()
    .txIn(
      targetScriptUtxo.input.txHash,
      targetScriptUtxo.input.outputIndex,
      targetScriptUtxo.output.amount,
      targetScriptUtxo.output.address
    )
    .txInInlineDatumPresent()
    .txInRedeemerValue(encodeBurnExpiredRedeemer())
    .txInScript(normalizedMarketScript)
    .mintPlutusScriptV3()
    .mint('-1', unitPolicyId, refAssetNameHex)
    .mintingScript(normalizedMintScript)
    .mintRedeemerValue({ alternative: 1, fields: [] })
    .requiredSignerHash(params.datum.organizerPkh)
    .txInCollateral(
      collateral[0].input.txHash,
      collateral[0].input.outputIndex,
      collateral[0].output.amount,
      collateral[0].output.address
    )
    .changeAddress(changeAddress)
    .selectUtxosFrom(utxos);

  const unsignedTx = await txBuilder.complete();
  const signedTx = await params.wallet.signTx(unsignedTx, true);
  return params.wallet.submitTx(signedTx);
}
