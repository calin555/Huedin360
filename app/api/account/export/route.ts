import { handle, requireUser } from '@/lib/api';

export const GET = handle(async () => {
  const { user, supabase } = await requireUser();
  const { data, error } = await supabase.rpc('export_my_data');
  if (error) throw new Error(error.message);
  return new Response(JSON.stringify({ email: user.email, ...(data as object) }, null, 2), { headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="datele-mele-huedin360.json"' } });
});
