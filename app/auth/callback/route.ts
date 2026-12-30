import { NextResponse, type NextRequest } from 'next/server';
import { serverClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/util';

/** Întoarcerea din Google sau din linkul primit pe email. Codul este schimbat pe sesiune cu verificatorul PKCE din cookie. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams, code = q.get('code'), next = safeNext(q.get('next')), google = q.get('via') === 'google';
  const go = (to: string) => { const r = NextResponse.redirect(new URL(to, req.nextUrl.origin)); r.headers.set('Cache-Control', 'no-store'); return r; };
  if (code) {
    const { error } = await (await serverClient()).auth.exchangeCodeForSession(code);
    if (!error) return go(next);
    console.error('auth callback', error.message);
  } else if (q.get('error')) console.error('auth callback', q.get('error'), (q.get('error_description') ?? '').slice(0, 200));
  return go(`/autentificare?error=${q.get('error') === 'access_denied' && google ? 'anulat' : google ? 'google' : 'link'}&next=${encodeURIComponent(next)}`);
}
