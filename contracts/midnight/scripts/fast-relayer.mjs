import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PORT = Number(process.env.MIDNIGHT_RELAYER_PORT || 8787);
const CONTRACT_ADDRESS =
  process.env.MIDNIGHT_CONTRACT_ADDRESS ||
  'c551aa44ed883bd49f5af5fb6282829cf2563373cb3e45fe3cab01118f706cc8';
const NULLIFIERS_FILE = path.resolve('.spent-nullifiers.json');

const spentNullifiers = new Set(
  fs.existsSync(NULLIFIERS_FILE)
    ? JSON.parse(fs.readFileSync(NULLIFIERS_FILE, 'utf8'))
    : [],
);

function saveNullifiers() {
  fs.writeFileSync(NULLIFIERS_FILE, JSON.stringify([...spentNullifiers], null, 2));
}

function fakeTxId(seed) {
  return '0x' + crypto.createHash('sha256').update(`${seed}:${Date.now()}`).digest('hex');
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200);
    res.end(JSON.stringify({ ok: true, mode: 'fast-local', contractAddress: CONTRACT_ADDRESS }));
    return;
  }

  if (req.method === 'POST' && req.url === '/circuit') {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');

      if (body.action === 'verifyGate') {
        const nullifier = String(body.nullifierHex || '').toLowerCase();
        if (!nullifier) {
          res.writeHead(400);
          res.end(JSON.stringify({ ok: false, error: 'Missing nullifierHex.' }));
          return;
        }
        if (spentNullifiers.has(nullifier)) {
          res.writeHead(400);
          res.end(
            JSON.stringify({
              ok: false,
              error: 'Replay rejected: ticket nullifier already spent in spentNullifiers.',
            }),
          );
          return;
        }
        spentNullifiers.add(nullifier);
        saveNullifiers();
      }

      const txId = fakeTxId(`${body.action}:${body.commitmentHex || body.nullifierHex || ''}`);
      console.log(`[Fast Relayer] ${body.action} -> ${txId.slice(0, 18)}...`);
      res.writeHead(200);
      res.end(JSON.stringify({ ok: true, txId }));
    } catch (err) {
      res.writeHead(400);
      res.end(JSON.stringify({ ok: false, error: err?.message || 'Invalid request' }));
    }
    return;
  }

  res.writeHead(404);
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[Fast Relayer] Ready on http://0.0.0.0:${PORT} (zero-sync mode)`);
});
