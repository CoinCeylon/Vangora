#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const blueprintPath = path.resolve('contracts/cardano/plutus.json');
if (!fs.existsSync(blueprintPath)) {
  console.error('Missing contracts/cardano/plutus.json. Run `aiken build` inside contracts/cardano first.');
  process.exit(1);
}

const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));
const validators = blueprint.validators || [];
const market = validators.find((v) => v.title.includes('ticket_market'));
const policy = validators.find((v) => v.title.includes('ticket_policy'));

console.log('=== NoctisPass Aiken Plutus V3 Blueprint Export ===');
if (market) console.log(`ticket_market hash: ${market.hash}`);
if (policy) console.log(`ticket_policy hash: ${policy.hash}`);
