import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adaToLovelace,
  buildCip68AssetNames,
  buildRotatingQrPayload,
  computeMaxResaleLovelace,
  extractLabelFromUnit,
  generateTicketLabelSlug,
  getTimestampBucket,
  isBucketFresh,
  isCip68ReferenceUnit,
  isCip68UserUnit,
  parseRotatingQrPayload,
  referenceUnitToUserUnit,
  userUnitToReferenceUnit,
  validateResaleOffer,
  validateZkEligibilityInputs,
} from './ticket-rules';

test('CIP-68 (100) and (222) asset unit mapping round-trips cleanly', () => {
  const policyId = 'a'.repeat(56);
  const { referenceAssetNameHex, userAssetNameHex } = buildCip68AssetNames('NOCTIS_001');
  const refUnit = `${policyId}${referenceAssetNameHex}`;
  const userUnit = `${policyId}${userAssetNameHex}`;

  assert.equal(isCip68ReferenceUnit(refUnit), true);
  assert.equal(isCip68UserUnit(userUnit), true);
  assert.equal(userUnitToReferenceUnit(userUnit), refUnit);
  assert.equal(referenceUnitToUserUnit(refUnit), userUnit);
  assert.equal(extractLabelFromUnit(userUnit), 'NOCTIS_001');
  assert.ok(generateTicketLabelSlug('COLOMBO').startsWith('COLOMBO_'));
});

test('Anti-scalping validator accepts capped resale with royalty and rejects 2x scalper markup', () => {
  const original = adaToLovelace(20);
  const maxCap = computeMaxResaleLovelace(original, 10);
  assert.equal(maxCap, 22_000_000);

  const valid = validateResaleOffer({
    resalePriceLovelace: 22_000_000,
    maxResalePriceLovelace: maxCap,
    royaltyBps: 500,
    isUsed: false,
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.royaltyLovelace, 1_100_000);
  assert.equal(valid.sellerNetLovelace, 20_900_000);

  const scalper = validateResaleOffer({
    resalePriceLovelace: 40_000_000,
    maxResalePriceLovelace: maxCap,
    royaltyBps: 500,
    isUsed: false,
  });
  assert.equal(scalper.valid, false);
  assert.match(scalper.reason || '', /exceeds max_resale_price_lovelace/);
});

test('15-second rotating QR bucket rejects stale screenshots and accepts current/previous window', () => {
  const now = 1_795_455_000_000;
  const currentBucket = getTimestampBucket(now);

  assert.equal(isBucketFresh(currentBucket, now), true);
  assert.equal(isBucketFresh(currentBucket - 1, now), true);
  assert.equal(isBucketFresh(currentBucket - 2, now), false);

  const raw = buildRotatingQrPayload({
    assetUnit: `${'b'.repeat(56)}000de1404e4f43544953`,
    commitment: 'c'.repeat(64),
    timestampBucket: currentBucket,
    signature: 'sig_preprod_9876543210abcdef',
  });
  const parsed = parseRotatingQrPayload(raw);
  assert.ok(parsed);
  assert.equal(parsed.timestampBucket, currentBucket);
});

test('Local ZK eligibility inputs enforce 18+ age and student ID checks', () => {
  const adultOk = validateZkEligibilityInputs({
    requireMinAge18: true,
    requireStudent: false,
    birthYear: 2004,
    studentId: '',
    referenceYear: 2026,
  });
  assert.equal(adultOk.valid, true);

  const underage = validateZkEligibilityInputs({
    requireMinAge18: true,
    requireStudent: false,
    birthYear: 2012,
    studentId: '',
    referenceYear: 2026,
  });
  assert.equal(underage.valid, false);
});
