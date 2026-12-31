import { handle, requireUser } from '@/lib/api';
import { accountInfo } from '@/lib/auth';

export const GET = handle(async () => {
  const { user, supabase } = await requireUser();
  const { data, error } = await supabase.rpc('export_my_data');
  if (error) throw new Error(error.message);
  const { data: petitions } = await supabase.rpc('my_petition_export');
  const { data: details } = await supabase.rpc('my_details');
  const { data: drafts } = await supabase.from('petition_drafts').select('report_id,content,updated_at');
  return new Response(JSON.stringify({ email: user.email, account: accountInfo(user), petition_details: details, ...(data as object), petitions, petition_drafts: drafts }, null, 2), { headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="datele-mele-huedin360.json"' } });
});
