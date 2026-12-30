import 'server-only';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import type { Pdf } from '../docs/pdf';
import { newPdf } from '../docs/petition';
import { emailConfigured, sendEmail } from '../email';
import { serviceClient } from '../supabase/server';
import type { City, ReportDetail } from '../types';
import { fmtDate, mediaUrl, reportPath, siteUrl } from '../util';

export interface Who { name: string; address: string; email: string; phone?: string | null }
interface Photo { data: Buffer; width: number; height: number }
export async function loadPhotos(r: ReportDetail): Promise<Photo[]> {
  const list = await Promise.all(r.media.filter((m) => m.kind === 'image').slice(0, 4).map(async (m) => {
    try {
      const res = await fetch(mediaUrl(m.path), { signal: AbortSignal.timeout(8000) }); if (!res.ok) return null;
      const { data, info } = await sharp(Buffer.from(await res.arrayBuffer())).flatten({ background: '#fff' }).resize(1000, 1000, { fit: 'inside', withoutEnlargement: true }).toColourspace('srgb').jpeg({ quality: 78 }).toBuffer({ resolveWithObject: true });
      return { data, width: info.width, height: info.height };
    } catch { return null; }
  }));
  return list.filter((x) => x !== null);
}
export interface PetitionDoc { city: City; report: ReportDetail; who: Who; institution: string; address?: string | null; subject: string; body: string; number: string; photos: Photo[]; signatories?: Who[]; test: boolean }
/** Mai multe petiții într-un singur fișier: fiecare începe pe pagină nouă, cu destinatarul și textul ei. */
export async function renderPetitions(list: PetitionDoc[]) {
  const doc = await newPdf(`${list[0]!.number} ${list[0]!.subject}`);
  list.forEach((p, i) => { if (i) doc.addPage(); drawPetition(doc, p); });
  return doc.build();
}
export const renderPetition = (p: PetitionDoc) => renderPetitions([p]);
function drawPetition(doc: Pdf, p: PetitionDoc) {
  const r = p.report;
  if (p.test) doc.text('DOCUMENT DE TEST. Nu a fost transmis instituției.', { bold: true, size: 12 });
  doc.text(`Către: ${p.institution}`, { bold: true, size: 13, gap: 2 });
  if (p.address) doc.text(p.address, { gap: 8 });
  doc.text(`Subiect: ${p.subject}`, { bold: true }); doc.rule();
  doc.text(`Petiționar: ${p.who.name}\nAdresa de corespondență: ${p.who.address}\nEmail: ${p.who.email}${p.who.phone ? `\nTelefon: ${p.who.phone}` : ''}`, { gap: 12 });
  doc.text(p.body, { gap: 12 });
  doc.text('Locul și data constatării', { bold: true, size: 12, gap: 3 });
  doc.text([`Adresa: ${r.street ? `${r.street}, ` : ''}${p.city.name}, județul ${p.city.county}`, `Coordonate GPS: ${r.lat.toFixed(6)}, ${r.lng.toFixed(6)}`, `Hartă: https://www.openstreetmap.org/?mlat=${r.lat.toFixed(6)}&mlon=${r.lng.toFixed(6)}`,
    `Data constatării: ${fmtDate(r.created_at, 'ro')}`, `Sesizarea publică: ${siteUrl()}${reportPath(p.city.slug, r)}`].join('\n'), { gap: 12 });
  if (p.photos.length) { doc.text('Fotografii', { bold: true, size: 12, gap: 4 }); for (const f of p.photos) doc.jpeg(f.data, f.width, f.height, 300, 240); }
  doc.text(`Data întocmirii: ${fmtDate(new Date().toISOString(), 'ro')}\nNume: ${p.who.name}`, { gap: 12 });
  if (p.signatories && p.signatories.length > 1) {
    doc.addPage(); doc.text(`Anexă: semnatarii petiției ${p.number}`, { bold: true, size: 14 });
    doc.text('Fiecare persoană și-a confirmat adresa de email și a fost de acord ca datele de mai jos să fie transmise instituției.', { gap: 10 });
    p.signatories.forEach((s, i) => doc.text(`${i + 1}. ${s.name}, ${s.address}, ${s.email}`, { gap: 3 }));
  }
  doc.text(`Referință internă ${p.number}. Generat la cererea petiționarului prin Huedin360, platformă civică independentă.`, { size: 9 });
}

/** Două blocaje independente pentru transmiterea reală: setarea din administrare și variabila de mediu. */
export function sendingProblem(mode: 'sandbox' | 'live'): string | null {
  if (!emailConfigured()) return 'EMAIL_UNCONFIGURED';
  if (mode === 'live' && process.env.PETITIONS_LIVE_ALLOWED !== 'true') return 'LIVE_LOCKED';
  return null;
}
export async function dispatch(petitionId: string) {
  const db = serviceClient();
  const { data: mode } = await db.rpc('petition_mode'); const bad = sendingProblem(mode as 'sandbox' | 'live'); if (bad) throw new Error(`H360:${bad}`);
  const { data, error } = await db.rpc('claim_petition', { p_petition: petitionId }); if (error) throw new Error(error.message);
  const p = data as { id: string; number: string; mode: 'sandbox' | 'live'; token: string; citizen_id: string; report_id: string; who: Who; kind: string; signatories: Who[]; recipients: { id: string; to: string; subject: string; body: string; institution: string }[] };
  // Modul fixat la creare are prioritate: o petiție de test nu devine niciodată reală.
  const locked = sendingProblem(p.mode); if (locked) throw new Error(`H360:${locked}`);
  if (!p.recipients.length) return { sent: 0, failed: 0 };
  const { data: row } = await db.from('reports').select('public_id,city_id').eq('id', p.report_id).single() as { data: { public_id: string; city_id: string } };
  const { data: report } = await db.rpc('get_report', { p_public_id: row.public_id }) as { data: ReportDetail };
  const { data: city } = await db.from('cities').select('*').eq('id', row.city_id).single() as { data: City };
  const photos = await loadPhotos(report), test = p.mode === 'sandbox', inbound = process.env.INBOUND_DOMAIN;
  let sent = 0, failed = 0;
  for (const x of p.recipients) {
    const to = test ? p.who.email : x.to, name = `${p.number.toLowerCase()}${test ? '-test' : ''}.pdf`, path = `${p.id}/${x.id}.pdf`;
    let messageId: string | null = null, problem: string | null = null, sha = '';
    try {
      const pdf = await renderPetition({ city, report, who: p.who, institution: x.institution, subject: x.subject, body: x.body, number: p.number, photos, signatories: p.signatories, test });
      sha = createHash('sha256').update(pdf).digest('hex');
      const up = await db.storage.from('petitions').upload(path, pdf, { contentType: 'application/pdf', upsert: true }); if (up.error) throw up.error;
      messageId = await sendEmail({
        to, cc: test ? undefined : p.who.email, replyTo: [...(inbound ? [`petitii+${p.number.toLowerCase()}-${p.token}@${inbound}`] : []), p.who.email],
        fromName: `${p.who.name} prin Huedin360`, idempotencyKey: x.id, subject: `${test ? '[TEST] ' : ''}${x.subject} [${p.number}]`,
        text: `${test ? `ACESTA ESTE UN TEST. În modul real, mesajul ar fi ajuns la ${x.institution} (${x.to}).\n\n` : ''}Bună ziua,\n\n${x.body}\n\nPetiția completă, cu datele de identificare, locul și fotografiile, este atașată în format PDF.\n\nCu respect,\n${p.who.name}\n${p.who.address}\n${p.who.email}${p.who.phone ? `\n${p.who.phone}` : ''}\n\nReferință: ${p.number}`,
        attachments: [{ filename: name, content: pdf }],
      });
    } catch (e) { problem = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e); console.error(p.number, problem); }
    const rec = await db.rpc('record_delivery', { p_recipient: x.id, p_actual_to: to, p_provider_id: messageId, p_error: problem, p_path: path, p_name: name, p_sha: sha });
    if (rec.error) console.error(p.number, rec.error.message);
    if (problem) failed++; else sent++;
  }
  return { sent, failed };
}
