import { NextRequest, NextResponse } from 'next/server';

const KOIOS_UPSTREAM =
  process.env.NEXT_PUBLIC_KOIOS_URL || 'https://preprod.koios.rest/api/v1';

async function proxyKoios(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  const search = req.nextUrl.search || '';
  const targetUrl = `${KOIOS_UPSTREAM.replace(/\/$/, '')}/${path.join('/')}${search}`;

  const headers: Record<string, string> = {
    Accept: req.headers.get('accept') || 'application/json',
  };
  const contentType = req.headers.get('content-type');
  if (contentType) {
    headers['Content-Type'] = contentType;
  }

  const init: RequestInit = {
    method: req.method,
    headers,
    cache: 'no-store',
  };

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    init.body = await req.arrayBuffer();
  }

  try {
    const upstreamRes = await fetch(targetUrl, init);
    const body = await upstreamRes.arrayBuffer();
    return new NextResponse(body, {
      status: upstreamRes.status,
      headers: {
        'Content-Type':
          upstreamRes.headers.get('content-type') || 'application/json',
      },
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Koios upstream fetch failed';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyKoios(req, context);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyKoios(req, context);
}
