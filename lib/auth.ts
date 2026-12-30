import 'server-only';
import type { User } from '@supabase/supabase-js';

/** Întreabă Supabase dacă Google este activat, ca butonul să nu apară înainte de configurare. */
export async function googleEnabled(): Promise<boolean> {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! }, next: { revalidate: 60 }, signal: AbortSignal.timeout(4000) });
    return res.ok && (await res.json() as { external?: { google?: boolean } }).external?.google === true;
  } catch { return false; }
}
/** Date din contul Google. Utilizatorul le poate modifica, deci sunt numai sugestii: nu dovedesc identitatea și nu acordă drepturi. */
export function accountInfo(user: User) {
  const m = (user.user_metadata ?? {}) as Record<string, unknown>, s = (k: string) => (typeof m[k] === 'string' ? (m[k] as string).trim().slice(0, 100) : '');
  const avatar = s('avatar_url') || s('picture');
  return { name: s('full_name') || s('name'), avatar: /^https:\/\/lh\d\.googleusercontent\.com\//.test(avatar) ? avatar : null, google: (user.identities ?? []).some((i) => i.provider === 'google') || user.app_metadata?.provider === 'google' };
}
