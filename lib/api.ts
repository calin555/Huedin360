import 'server-only';
import { createHmac } from 'node:crypto';
import { NextResponse } from 'next/server';
import { serverClient, serviceClient } from './supabase/server';

export const fail = (code: string, status = 400) => NextResponse.json({ error: `H360:${code}` }, { status });
/** Transformă excepțiile în coduri cunoscute; detaliile tehnice rămân în loguri. */
export function handle<A extends unknown[]>(fn: (...a: A) => Promise<Response>) {
  return async (...a: A) => {
    try { return await fn(...a); }
    catch (e) {
      const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
      const code = /H360:([A-Z_]+)/.exec(msg)?.[1];
      if (!code) console.error(e);
      return fail(code ?? 'GENERIC', code === 'AUTH' ? 401 : code === 'RATE_LIMIT' ? 429 : code === 'FORBIDDEN' ? 403 : code ? 400 : 500);
    }
  };
}
export async function requireUser() {
  const supabase = await serverClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('H360:AUTH');
  return { user, supabase };
}
export async function limit(bucket: string, max: number, window: string) {
  const { error } = await serviceClient().rpc('rate_limit', { p_bucket: bucket, p_max: max, p_window: window });
  if (error) throw new Error(error.message);
}
/** Pseudonimizează IP-ul: nu păstrăm adresa în clar. */
export const ipKey = (req: Request) =>
  createHmac('sha256', process.env.SUPABASE_SECRET_KEY ?? '').update(req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local').digest('hex').slice(0, 24);
