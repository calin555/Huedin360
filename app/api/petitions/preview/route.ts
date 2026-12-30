import { handle, limit, requireUser } from '@/lib/api';
import { parseOr, PreviewInput } from '@/lib/petitions/input';
import { loadPhotos, renderPetitions } from '@/lib/petitions/server';
import type { City, ReportDetail } from '@/lib/types';

export const POST = handle(async (req: Request) => {
  const { user, supabase } = await requireUser(); await limit(`preview:${user.id}`, 30, '1 hour');
  const v = parseOr(PreviewInput, await req.json());
  const { data: report } = await supabase.rpc('get_report', { p_public_id: v.report }) as { data: ReportDetail | null }; if (!report) throw new Error('H360:NOT_FOUND');
  const { data: city } = await supabase.from('cities').select('*').eq('id', report.city_id).single() as { data: City };
  const who = { name: v.name, address: v.address, email: user.email ?? '', phone: v.phone }, photos = await loadPhotos(report);
  const pdf = await renderPetitions(v.recipients.map((x) => ({ city, report, who, ...x, number: 'PREVIZUALIZARE', photos, test: true })));
  return new Response(new Uint8Array(pdf), { headers: { 'Content-Type': 'application/pdf' } });
});
