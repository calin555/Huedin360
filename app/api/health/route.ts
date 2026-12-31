import { emailConfigured } from '@/lib/email';
import { serverClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export async function GET() {
  const { error } = await (await serverClient()).from('categories').select('id').limit(1);
  return Response.json({ database: error ? 'error' : 'ok', email: emailConfigured() ? 'configured' : 'missing', cron: process.env.CRON_SECRET ? 'configured' : 'missing', webhook: process.env.RESEND_WEBHOOK_SECRET?.startsWith('whsec_') ? 'configured' : 'missing', petitions: process.env.PETITIONS_LIVE_ALLOWED === 'true' ? 'live_allowed' : 'locked' }, { status: error ? 503 : 200 });
}
