import { createBrowserClient } from '@supabase/ssr';
import { cookieOptions } from './cookies';

export function browserClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { cookieOptions });
}
