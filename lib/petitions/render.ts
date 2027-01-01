import 'server-only';
import QRCode from 'qrcode';
import sharp from 'sharp';
import { staticMap } from '../docs/map';
import { M, W, type Pdf, type Rgb } from '../docs/pdf';
import { newPdf } from '../docs/petition';
import type { City, ReportDetail } from '../types';
import { fmtDate, mediaUrl, siteUrl } from '../util';
import { deadlineOf, isComplaint, placeOf, type StoredDoc } from './content';

export interface Who { name: string; address: string; email: string; phone?: string | null }
export interface Photo { data: Buffer; width: number; height: number; at: string }
export interface Assets { photos: Photo[]; map: { data: Buffer; width: number; height: number } | null }
export interface PetitionDoc { city: City; report: ReportDetail; who: Who; institution: string; address?: string | null; email?: string | null; doc: StoredDoc; number: string; date: string; assets: Assets; signatories?: Who[]; test: boolean; preview?: boolean; followup?: boolean; self?: boolean; attachments?: string[] }

const NAVY: Rgb = [20, 48, 92], INK: Rgb = [22, 28, 38], GREY: Rgb = [92, 102, 118], RULE: Rgb = [198, 207, 220], RED: Rgb = [170, 32, 32];
const CW = W - 2 * M;

/** Fotografiile sesizării, pentru anexele separate: cel mult 2 MB fiecare, cât acceptă formularele instituțiilor. */
export async function loadPhotos(r: ReportDetail): Promise<Buffer[]> {
  const list = await Promise.all(r.media.filter((m) => m.kind === 'image' && m.phase !== 'after').slice(0, 6).map(async (m) => {
    try { const res = await fetch(mediaUrl(m.path), { signal: AbortSignal.timeout(8000) }); return res.ok ? await sharp(Buffer.from(await res.arrayBuffer())).flatten({ background: '#fff' }).resize(1800, 1800, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer() : null; } catch { return null; }
  }));
  return list.filter((x) => x !== null);
}
export async function loadAssets(r: ReportDetail): Promise<Assets> {
  const list = await Promise.all(r.media.filter((m) => m.kind === 'image' && m.phase !== 'after').slice(0, 6).map(async (m) => {
    try {
      const res = await fetch(mediaUrl(m.path), { signal: AbortSignal.timeout(8000) }); if (!res.ok) return null;
      const { data, info } = await sharp(Buffer.from(await res.arrayBuffer())).flatten({ background: '#fff' }).resize(1100, 1100, { fit: 'inside', withoutEnlargement: true }).toColourspace('srgb').jpeg({ quality: 78, mozjpeg: true }).toBuffer({ resolveWithObject: true });
      return { data, width: info.width, height: info.height, at: m.created_at };
    } catch { return null; }
  }));
  return { photos: list.filter((x) => x !== null), map: await staticMap(r.lat, r.lng) };
}
/** Formularul poliției acceptă un singur fișier de cel mult 2 MB, așa că fiecare petiție trebuie să încapă, cu tot cu fotografii. */
export const PDF_LIMIT = 1_900_000;
export async function renderSmall(p: PetitionDoc): Promise<Buffer> {
  let pdf = await renderPetition(p);
  for (const [px, quality] of [[900, 65], [700, 55], [500, 45]] as const) {
    if (pdf.length <= PDF_LIMIT) break;
    const photos = await Promise.all(p.assets.photos.map(async (f) => { const { data, info } = await sharp(f.data).resize(px, px, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality, mozjpeg: true }).toBuffer({ resolveWithObject: true }); return { ...f, data, width: info.width, height: info.height }; }));
    pdf = await renderPetition({ ...p, assets: { ...p.assets, photos } });
  }
  return pdf;
}
/** Mai multe petiții într-un singur fișier: fiecare are destinatarul, textul și numerotarea ei. */
export async function renderPetitions(list: PetitionDoc[]) {
  const doc = await newPdf(`${list[0]!.number} ${list[0]!.doc.object}`);
  list.forEach((p, i) => { if (i) doc.addPage(); draw(doc, p); });
  return doc.build();
}
export const renderPetition = (p: PetitionDoc) => renderPetitions([p]);

function draw(doc: Pdf, p: PetitionDoc) {
  const r = p.report, first = doc.pageCount - 1, url = `${siteUrl()}/${p.city.slug}/sesizari/${r.public_id}`; let n = 0;
  const head = (t: string, keep = 60) => { doc.need(keep); doc.y -= 4; doc.text(`${++n}. ${t}`, { bold: true, size: 12, color: NAVY, gap: 5 }); doc.line(M, doc.y, W - M, doc.y, RULE); doc.y -= 5; };
  const body = (s: string) => s.split(/\n{2,}/).forEach((x) => doc.text(x, { size: 10.5, gap: 5 }));
  const row = (k: string, v: string, width = CW) => { doc.need(16); const y = doc.y; doc.text(k, { size: 10, color: GREY, gap: 0, width: 128 }); const a = doc.y; doc.y = y; doc.text(v, { size: 10.5, x: 134, width: width - 134, gap: 0 }); doc.y = Math.min(a, doc.y) - 2; };
  const items = (a: string[], mark: (i: number) => string) => a.forEach((s, i) => { doc.need(18); const y = doc.y; doc.text(mark(i), { size: 10.5, bold: true, color: NAVY, gap: 0, x: 8, width: 24 }); doc.y = y; doc.text(`${s.replace(/[.;\s]+$/, '')}${i === a.length - 1 ? '.' : ';'}`, { size: 10.5, x: 30, width: CW - 30, gap: 3 }); });

  // Antet: semnul Huedin360 (borna), fără elemente de identitate ale vreunei autorități
  const top = doc.y + 14, bx = M, by = top - 30;
  doc.path(`${bx} ${by} m ${bx} ${by + 19} l ${bx} ${by + 34} ${bx + 24} ${by + 34} ${bx + 24} ${by + 19} c ${bx + 24} ${by} l h`, NAVY); doc.fill(bx + 2.5, by + 2.5, 19, 13, [255, 255, 255]); doc.fill(bx + 6, by + 10.5, 12, 1.6, NAVY); doc.fill(bx + 6, by + 6, 8, 1.6, NAVY);
  doc.at('Huedin360', M + 33, by + 16, { size: 15, bold: true, color: NAVY }); doc.at('Platformă civică independentă', M + 33, by + 3, { size: 9, color: GREY });
  doc.at(`Referință ${p.number}`, W - M, by + 16, { size: 11, bold: true, color: NAVY, right: true }); doc.at(`Redactată la ${p.date}`, W - M, by + 3, { size: 9, color: GREY, right: true });
  doc.y = by - 9; doc.fill(M, doc.y, CW, 2, NAVY); doc.y -= 10;
  // Previzualizarea nu trebuie confundată cu documentul transmis; „test” apare numai în modul de test.
  const band = p.test ? 'DOCUMENT DE TEST. Nu a fost transmis instituției.' : p.preview ? 'PREVIZUALIZARE. Documentul nu a fost încă transmis.' : null;
  if (band) { doc.fill(M, doc.y - 19, CW, 19, p.test ? [252, 238, 238] : [234, 239, 247]); doc.at(band, M + 8, doc.y - 13, { size: 10, bold: true, color: p.test ? RED : NAVY }); doc.y -= 27; }

  doc.text('Către', { size: 9.5, color: GREY, gap: 0 }); doc.text(p.institution, { bold: true, size: 13, gap: 1 });
  doc.text(`În atenția: ${p.doc.department}`, { size: 10.5, gap: 1 }); if (p.address) doc.text(p.address, { size: 10, color: GREY, gap: 0 }); if (p.email) doc.text(p.email, { size: 10, color: GREY, gap: 0 });
  doc.y -= 12; doc.text(p.followup ? (isComplaint(p.doc) ? 'REVENIRE LA RECLAMAȚIE' : 'REVENIRE LA PETIȚIE') : isComplaint(p.doc) ? 'RECLAMAȚIE' : 'PETIȚIE', { bold: true, size: 18, align: 'center', color: NAVY, gap: 1 });
  doc.text(p.doc.regime === 'operator' ? `privind ${p.doc.service ?? 'serviciul prestat'}` : 'formulată în temeiul Ordonanței Guvernului nr. 27/2002 privind reglementarea activității de soluționare a petițiilor', { size: 9.5, align: 'center', color: GREY, gap: 8 });

  head(isComplaint(p.doc) ? 'Datele reclamantului' : 'Datele petiționarului'); row('Nume și prenume', p.who.name); row('Adresa', p.who.address); row('Email', p.who.email); if (p.who.phone) row('Telefon', p.who.phone); doc.y -= 6;
  if (p.doc.trader) { head('Operatorul economic reclamat'); doc.text(p.doc.trader, { size: 11, bold: true, gap: 6 }); }
  head(isComplaint(p.doc) ? 'Obiectul reclamației' : 'Obiectul petiției'); doc.text(`${p.doc.object.replace(/\.$/, '')}.`, { size: 11, bold: true, gap: 6 });
  const o = p.doc.original;
  if (o) { head('Petiția inițială'); row('Referința', o.number); row('Număr de înregistrare', `${o.registration_no} din ${o.registered_on}`); if (o.sent_on) row('Data transmiterii', o.sent_on); row('Termen depășit la', o.due_on); doc.y -= 6; }
  head('Situația de fapt'); body(p.doc.situation); doc.y -= 2;

  head('Localizarea', 146); const y0 = doc.y, qr = QRCode.create(url, { errorCorrectionLevel: 'M' }).modules, side = 76;
  row('Adresa', placeOf(r, p.city), CW - side - 20); row('Coordonate GPS', `${r.lat.toFixed(6)}, ${r.lng.toFixed(6)}`, CW - side - 20); row('Harta', `openstreetmap.org/?mlat=${r.lat.toFixed(5)}&mlon=${r.lng.toFixed(5)}`, CW - side - 20); row('Sesizarea publică', url, CW - side - 20); row('Data semnalării', fmtDate(r.created_at, 'ro'), CW - side - 20);
  doc.qr(qr, W - M - side, y0 - side - 2, side, NAVY); doc.at('Consultă sesizarea', W - M, y0 - side - 13, { size: 8, color: GREY, right: true }); doc.y = Math.min(doc.y, y0 - side - 18) - 4;
  const m = p.assets.map;
  if (m) { const h = (CW * m.height) / m.width * 0.72, w = (h * m.width) / m.height; doc.need(h + 16); doc.y -= h; doc.image(m.data, m.width, m.height, M + (CW - w) / 2, doc.y, w, h); doc.frame(M + (CW - w) / 2, doc.y, w, h, RULE); doc.at('Amplasamentul sesizării. © contribuitorii OpenStreetMap', M + (CW - w) / 2, doc.y - 10, { size: 8, color: GREY }); doc.y -= 20; }

  if (p.doc.risks.length) { head('Riscuri potențiale'); doc.text('În lipsa unei intervenții, situația descrisă poate conduce la:', { size: 10.5, gap: 3 }); items(p.doc.risks, (i) => `${String.fromCharCode(97 + i)})`); doc.y -= 4; }
  if (p.doc.legal.length) { head('Temeiul legal'); p.doc.legal.forEach((l) => { doc.need(34); doc.text(l.citation, { size: 10.5, bold: true, gap: 0 }); doc.text(l.summary, { size: 10.5, gap: 5 }); }); }
  head('Solicitări'); doc.text('Față de cele arătate, vă solicit:', { size: 10.5, gap: 3 }); items(p.doc.requests, (i) => `${i + 1}.`); doc.y -= 4;
  head(deadlineOf(p.doc).title, p.doc.regime === 'operator' ? 80 : 136); body(deadlineOf(p.doc).text.join('\n\n'));
  const annexes = [...(p.assets.photos.length ? [`fotografii ale situației semnalate (${p.assets.photos.length})`] : []), ...(p.attachments ?? []).map((a) => `document justificativ: ${a}`), ...(o ? ['textul petiției inițiale'] : []), ...(p.signatories && p.signatories.length > 1 ? [`lista semnatarilor (${p.signatories.length})`] : [])];
  doc.need((annexes.length ? 30 + annexes.length * 18 : 0) + 74);
  if (annexes.length) { head('Anexe'); items(annexes, (i) => `${i + 1}.`); }
  doc.need(70); doc.y -= 10; const s = doc.y; doc.text(`Data redactării\n${p.date}`, { size: 10.5, width: 200, gap: 0 }); doc.y = s; doc.text(`${isComplaint(p.doc) ? 'Reclamant' : 'Petiționar'}\n${p.who.name}`, { size: 10.5, x: CW - 220, width: 220, gap: 6 }); doc.text(p.self || p.who.name.startsWith('_') ? 'Semnătura: ____________________________' : 'Document transmis electronic, la cererea persoanei identificate mai sus.', { size: 9, color: GREY, gap: 0 });

  if (p.assets.photos.length) {
    doc.addPage(); doc.text('Anexă: fotografii', { bold: true, size: 14, color: NAVY, gap: 8 });
    p.assets.photos.forEach((f, i) => { const k = Math.min(CW / f.width, 290 / f.height), w = f.width * k, h = f.height * k; doc.need(h + 40); doc.y -= h; doc.image(f.data, f.width, f.height, M, doc.y, w, h); doc.frame(M, doc.y, w, h, RULE); doc.y -= 2;
      doc.text(`Fotografia ${i + 1}. ${r.category_ro}, ${placeOf(r, p.city)}. Încărcată pe platformă la ${fmtDate(f.at, 'ro')}.`, { size: 9.5, color: GREY, gap: 14 }); });
  }
  if (o) { doc.addPage(); doc.text(`Anexă: petiția inițială ${o.number}`, { bold: true, size: 14, color: NAVY, gap: 2 }); doc.text(`Înregistrată cu nr. ${o.registration_no} din ${o.registered_on}`, { size: 10, color: GREY, gap: 8 }); doc.text(o.body, { size: 9.5, gap: 4 }); }
  if (p.signatories && p.signatories.length > 1) {
    doc.addPage(); doc.text('Anexă: lista semnatarilor', { bold: true, size: 14, color: NAVY, gap: 4 }); doc.text('Fiecare persoană și-a confirmat adresa de email și a fost de acord ca datele de mai jos să fie transmise instituției.', { size: 10, gap: 10 });
    p.signatories.forEach((x, i) => doc.text(`${i + 1}. ${x.name}, ${x.address}, ${x.email}`, { size: 10, gap: 3 }));
  }
  const last = doc.pageCount - 1;
  for (let i = first; i <= last; i++) {
    doc.lineOn(i, M, W - M, 58, RULE); doc.at(`Referință ${p.number}`, M, 46, { size: 8.5, bold: true, color: NAVY, page: i }); doc.at(`Pagina ${i - first + 1} din ${last - first + 1}`, W - M, 46, { size: 8.5, color: GREY, right: true, page: i });
    doc.at('Redactat prin Huedin360, platformă civică independentă, la cererea petiționarului.', M, 35, { size: 8, color: GREY, page: i }); doc.at('Nu este un document emis de Primărie sau de o altă autoritate publică.', M, 25, { size: 8, color: GREY, page: i });
  }
}
