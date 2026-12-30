import { z } from 'zod';
import { handle, ipKey, limit } from '@/lib/api';
import { rpc } from '@/lib/data';
import { newPdf } from '@/lib/docs/petition';
import { toCsv, toXlsx, type Cell } from '@/lib/docs/tables';
import { translator } from '@/lib/i18n/messages';
import type { City, Report, Stats } from '@/lib/types';
import { fmtDate, reportPath, siteUrl } from '@/lib/util';

const Q = z.object({ city: z.string().regex(/^[a-z0-9-]+$/), format: z.enum(['csv', 'xlsx', 'pdf']) });

export const GET = handle(async (req: Request) => {
  const { city: slug, format } = Q.parse(Object.fromEntries(new URL(req.url).searchParams));
  await limit(`export:${ipKey(req)}`, 10, '10 minutes');
  const t = translator('ro');
  const city = await rpc<City | null>('get_city', { p_slug: slug });
  if (!city) throw new Error('H360:NOT_FOUND');
  const file = (ext: string, type: string) => ({ 'Content-Type': type, 'Content-Disposition': `attachment; filename="${slug}-${new Date().toISOString().slice(0, 10)}.${ext}"` });

  if (format === 'pdf') {
    const s = await rpc<Stats>('city_stats', { p_city: city.id });
    const doc = await newPdf(`Sesizări ${city.name}`);
    doc.text(`Situația sesizărilor în ${city.name}`, { size: 20, bold: true });
    doc.text(`Generat la ${fmtDate(new Date().toISOString(), 'ro')}, din datele publice Huedin360.`, { size: 10 });
    doc.rule();
    doc.text([`Total: ${s.total}`, `Active: ${s.active}`, `Rezolvate: ${s.resolved}`, `Respinse motivat: ${s.rejected}`, `Rata de rezolvare: ${s.resolution_rate === null ? 'nu se poate calcula încă' : `${s.resolution_rate}%`}`,
      `Timp mediu de rezolvare: ${s.avg_days === null ? 'nu se poate calcula încă' : `${s.avg_days} zile`}`, `Nerezolvate de peste 30 / 60 / 90 de zile: ${s.over30} / ${s.over60} / ${s.over90}`].join('\n'), { size: 12, gap: 14 });
    const section = (title: string, rows: string[]) => { if (rows.length) { doc.text(title, { size: 14, bold: true }); doc.text(rows.join('\n'), { gap: 14 }); } };
    section(t('s.byCat'), s.by_category.map((c) => `${c.name_ro}: ${c.total}, din care ${c.resolved} rezolvate`));
    section(t('s.byStreet'), s.by_street.map((c) => `${c.street}: ${c.total}, din care ${c.resolved} rezolvate`));
    section(t('s.byInst'), s.by_institution.map((c) => `${c.name}: ${c.total}, din care ${c.submitted} transmise oficial și ${c.resolved} rezolvate`));
    doc.text(t('s.method'), { size: 9 });
    return new Response(new Uint8Array(doc.build()), { headers: file('pdf', 'application/pdf') });
  }
  const list = await rpc<Report[]>('list_reports', { p_city: city.id, p_limit: 3000 });
  const rows: Cell[][] = [['Cod', 'Categorie', 'Status', 'Gravitate', 'Descriere', 'Strada', 'Latitudine', 'Longitudine', 'Raportată', 'Transmisă oficial', 'Rezolvată', 'Instituție', 'Nr. înregistrare', 'Confirmări', 'Afectați', 'Link'],
    ...list.map((r) => [r.public_id, r.category_ro, t(`status.${r.status}`), t(`severity.${r.severity}`), r.description, r.street, r.lat, r.lng, r.created_at.slice(0, 10), r.submitted_at?.slice(0, 10) ?? null, r.resolved_at?.slice(0, 10) ?? null, r.institution, r.registration_no, r.confirm_count, r.affected_count, siteUrl() + reportPath(slug, r)] as Cell[])];
  return format === 'csv' ? new Response(toCsv(rows), { headers: file('csv', 'text/csv; charset=utf-8') })
    : new Response(new Uint8Array(toXlsx(rows, city.name)), { headers: file('xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') });
});
