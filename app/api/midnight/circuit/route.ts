import { NextResponse } from 'next/server';

const RELAYER_URL = process.env.MIDNIGHT_RELAYER_URL || 'http://127.0.0.1:8787/circuit';
const inFlightAdmissions = new Set<string>();

export async function POST(req: Request) {
  let lockKey: string | null = null;
  try {
    const payload = await req.json();

    if (payload.action === 'verifyGate' && typeof payload.nullifierHex === 'string') {
      const key = payload.nullifierHex.toLowerCase();
      if (inFlightAdmissions.has(key)) {
        return NextResponse.json(
          { ok: false, error: 'Duplicate concurrent gate scan blocked.' },
          { status: 409 },
        );
      }
      lockKey = key;
      inFlightAdmissions.add(key);
    }

    const upstream = await fetch(RELAYER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await upstream.json();
    if (!upstream.ok || !data.ok) {
      return NextResponse.json(
        { ok: false, error: data.error || 'Midnight relayer rejected transaction.' },
        { status: upstream.status || 400 },
      );
    }

    return NextResponse.json({ ok: true, txId: data.txId });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? `Midnight relayer unreachable (${err.message}). Ensure scripts/relayer.ts is running.`
            : 'Midnight relayer error.',
      },
      { status: 502 },
    );
  } finally {
    if (lockKey) inFlightAdmissions.delete(lockKey);
  }
}
