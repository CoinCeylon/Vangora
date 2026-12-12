import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

dns.setDefaultResultOrder('ipv4first');

function loadDotEnv(envPath = path.resolve('.env')) {
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

loadDotEnv();

export const BF_PROJECT_ID =
  process.env.BLOCKFROST_PROJECT_ID ||
  'nightpreprodIiS9OYmn4s8mkrr5B5YNQQ85DxK4qrAl';

const require = createRequire(import.meta.url);
const nativeFetch = globalThis.fetch.bind(globalThis);

globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const urlStr =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;
  if (urlStr.includes('blockfrost.io')) {
    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    if (init?.headers) {
      new Headers(init.headers).forEach((v, k) => headers.set(k, v));
    }
    if (!headers.has('project_id')) headers.set('project_id', BF_PROJECT_ID);
    return nativeFetch(input, { ...init, headers });
  }
  return nativeFetch(input, init);
};

const RPC_BRIDGE_PORT = 19944;
process.env.MIDNIGHT_NODE_WS_URL = `ws://127.0.0.1:${RPC_BRIDGE_PORT}`;
process.env.MIDNIGHT_NODE_URL = `ws://127.0.0.1:${RPC_BRIDGE_PORT}`;
process.env.NODE_RELAY_URL = `ws://127.0.0.1:${RPC_BRIDGE_PORT}`;

async function forwardSingleRpc(reqObj: any, ws: any): Promise<any> {
  const method: string = reqObj?.method || '';
  const id = reqObj?.id ?? null;

  if (method.includes('_subscribe')) {
    const subId = `sub_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    return { jsonrpc: '2.0', id, result: subId };
  }
  if (method.includes('_unsubscribe')) {
    return { jsonrpc: '2.0', id, result: true };
  }

  const isWatch = method === 'author_submitAndWatchExtrinsic';
  const outbound = isWatch
    ? { ...reqObj, method: 'author_submitExtrinsic' }
    : reqObj;

  const res = await nativeFetch(
    `https://rpc.midnight-preprod.blockfrost.io?project_id=${BF_PROJECT_ID}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        project_id: BF_PROJECT_ID,
      },
      body: JSON.stringify(outbound),
    },
  );
  const text = await res.text();
  let rpcRes: any;
  try {
    rpcRes = JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON RPC response (${res.status}): ${text.slice(0, 120)}`);
  }

  if (isWatch) {
    if (rpcRes.error) return { jsonrpc: '2.0', id, error: rpcRes.error };
    const subId = `sub_${Date.now()}`;
    if (rpcRes.result) {
      setTimeout(() => {
        if (ws.readyState === 1) {
          ws.send(
            JSON.stringify({
              jsonrpc: '2.0',
              method: 'author_extrinsicUpdate',
              params: { subscription: subId, result: { inBlock: rpcRes.result } },
            }),
          );
          ws.send(
            JSON.stringify({
              jsonrpc: '2.0',
              method: 'author_extrinsicUpdate',
              params: { subscription: subId, result: { finalized: rpcRes.result } },
            }),
          );
        }
      }, 150);
    }
    return { jsonrpc: '2.0', id, result: subId };
  }

  return rpcRes;
}

try {
  const { WebSocketServer } = require('ws');
  const wss = new WebSocketServer({ host: '127.0.0.1', port: RPC_BRIDGE_PORT });
  wss.on('error', () => {});

  wss.on('connection', (ws: any) => {
    ws.on('message', async (raw: any) => {
      const msg = raw.toString('utf8');
      let parsed: any;
      try {
        parsed = JSON.parse(msg);
      } catch {
        return;
      }

      try {
        if (Array.isArray(parsed)) {
          const results = await Promise.all(parsed.map((item) => forwardSingleRpc(item, ws)));
          ws.send(JSON.stringify(results));
        } else {
          const result = await forwardSingleRpc(parsed, ws);
          ws.send(JSON.stringify(result));
        }
      } catch (err: any) {
        console.error('[RPC Bridge Error]', err?.message || err);
        ws.send(
          JSON.stringify({
            jsonrpc: '2.0',
            id: Array.isArray(parsed) ? null : (parsed?.id ?? null),
            error: { code: -32000, message: err?.message || 'Blockfrost HTTPS RPC error' },
          }),
        );
      }
    });
  });
} catch {}
