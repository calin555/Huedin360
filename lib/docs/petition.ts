import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { Pdf } from './pdf';
import type { City, ReportDetail } from '../types';
import { fmtDate, mediaUrl, reportPath, siteUrl } from '../util';

const font = (n: string) => readFile(path.join(process.cwd(), 'assets', n));
export const newPdf = async (title: string) => new Pdf(await font('FiraSans-Regular.ttf'), await font('FiraSans-SemiBold.ttf'), title);

export async function petitionPdf(city: City, r: ReportDetail, who?: { name: string; address: string; email: string }) {
  const doc = await newPdf(`Petiție ${r.public_id}`);
  const blank = '______________________________';
  doc.text(`Către: ${r.institution ?? blank}`, { bold: true, size: 12 });
  doc.text(`Subiect: ${r.category_ro}${r.street ? `, ${r.street}` : ''}, ${city.name}, județul ${city.county}`, { bold: true });
  doc.rule();
  doc.text(`Subsemnatul/Subsemnata ${who?.name ?? blank}, cu domiciliul în ${who?.address ?? blank}, email ${who?.email ?? blank}, în temeiul Ordonanței Guvernului nr. 27/2002 privind reglementarea activității de soluționare a petițiilor, vă aduc la cunoștință următoarea problemă:`);
  doc.text(r.description, { size: 12, gap: 10 });
  doc.text('Localizare și date', { bold: true, gap: 2 });
  doc.text([`Coordonate GPS: ${r.lat.toFixed(6)}, ${r.lng.toFixed(6)}`, `Data raportării pe platformă: ${fmtDate(r.created_at, 'ro')}`,
    `Confirmări de la alți cetățeni: ${r.confirm_count}; persoane afectate: ${r.affected_count}`, `Pagina publică: ${siteUrl()}${reportPath(city.slug, r)}`].join('\n'), { gap: 10 });
  doc.text('Solicit verificarea situației, luarea măsurilor care se impun și comunicarea unui răspuns, împreună cu numărul de înregistrare al petiției, în termenul legal.', { gap: 12 });
  for (const m of r.media.filter((x) => x.kind === 'image' && x.phase === 'before').slice(0, 3)) {
    try {
      const res = await fetch(mediaUrl(m.path), { signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const { data, info } = await sharp(Buffer.from(await res.arrayBuffer())).flatten({ background: '#fff' }).resize(1000, 1000, { fit: 'inside', withoutEnlargement: true }).toColourspace('srgb').jpeg({ quality: 78 }).toBuffer({ resolveWithObject: true });
      doc.jpeg(data, info.width, info.height);
    } catch { /* o fotografie indisponibilă nu blochează petiția */ }
  }
  doc.text(`Data: ${fmtDate(new Date().toISOString(), 'ro')}`, { gap: 2 });
  doc.text(who ? `Petiționar: ${who.name}` : 'Semnătura: ____________________', { gap: 14 });
  doc.text('Document generat prin platforma civică Huedin360, la cererea petiționarului.', { size: 9 });
  return doc.build();
}
