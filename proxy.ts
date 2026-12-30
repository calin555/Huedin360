import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { cookieOptions } from './lib/supabase/cookies';

/** Reîmprospătează sesiunea, aplică CSP cu nonce și respinge scrierile cross-site (CSRF). */
export async function proxy(request: NextRequest) {
  // Webhook-urile vin de la alt server și sunt autentificate prin semnătură.
  const isCron = /^\/api\/(cron|webhooks)\//.test(request.nextUrl.pathname);
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && !isCron) {
    const origin = request.headers.get('origin');
    if (!origin || new URL(origin).host !== request.headers.get('host')) {
      return NextResponse.json({ error: 'CSRF' }, { status: 403 });
    }
  }

  const nonce = btoa(crypto.randomUUID());
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const tileUrl = (process.env.NEXT_PUBLIC_TILE_URL || 'https://tile.openstreetmap.org')
    .replace('{s}', 'a');
  const dev = process.env.NODE_ENV === 'development';
  const csp = [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' blob: data: https: ${new URL(tileUrl).origin.replace('//a.', '//*.')} ${supabaseUrl}`,
    `media-src 'self' blob: ${supabaseUrl}`,
    `connect-src 'self' ${supabaseUrl} ${supabaseUrl.replace(/^http/, 'ws')}`,
    `font-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`,
  ].join('; ');

  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', csp);

  let response = NextResponse.next({ request: { headers } });
  const supabase = createServerClient(supabaseUrl, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        headers.set('cookie', request.cookies.toString());
        response = NextResponse.next({ request: { headers } });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  await supabase.auth.getUser();
  response.headers.set('content-security-policy', csp);
  return response;
}

export const config = { matcher: ['/((?!_next/static|_next/image|fonts|icons|sw.js|favicon.ico|manifest.webmanifest).*)'] };
