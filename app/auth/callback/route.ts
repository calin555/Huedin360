import { NextResponse, type NextRequest } from 'next/server';
import { serverClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/util';

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code'), next = safeNext(req.nextUrl.searchParams.get('next'));
  if (code) {
    const { error } = await (await serverClient()).auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, req.nextUrl.origin));
  }
  return NextResponse.redirect(new URL(`/autentificare?error=1&next=${encodeURIComponent(next)}`, req.nextUrl.origin));
}
