import { serverClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export async function GET() {
  const { error } = await (await serverClient()).from('categories').select('id').limit(1);
  return Response.json({ database: error ? 'error' : 'ok' }, { status: error ? 503 : 200 });
}
