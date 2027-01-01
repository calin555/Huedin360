import 'server-only';
import { createHash } from 'node:crypto';
import { emailConfigured, sendEmail } from '../email';
import { serviceClient } from '../supabase/server';
import type { City, ReportDetail } from '../types';
import { fmtDate } from '../util';
import { isComplaint, placeOf, serviceOf, type PetitionContent, type StoredDoc } from './content';
import { loadAssets, renderPetition, type Who } from './render';
import type { PlanRecipient } from './text';

/** Reconstruiește documentul din registru: instituția, adresa și temeiurile nu se iau niciodată din cererea clientului. */
export function resolveDoc(c: PetitionContent, x: PlanRecipient, trader?: string): StoredDoc {
  if (x.regime === 'consumer' && (trader?.trim().length ?? 0) < 3) throw new Error('H360:CONSUMER');
  return { ...c, legal: x.legals.filter((l) => c.legal.includes(l.key)), regime: x.regime, ...(x.regime === 'operator' ? { service: serviceOf(x.kind) } : {}), ...(x.regime === 'consumer' ? { trader: trader!.trim() } : {}) };
}
/** Nume de fișier fără diacritice: unele formulare oficiale le refuză. */
export const slug = (s: string, n = 32) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, n).replace(/^-+|-+$/g, '') || 'document';
/** Două blocaje independente pentru transmiterea reală: setarea din administrare și variabila de mediu. */
export function sendingProblem(mode: 'sandbox' | 'live'): string | null {
  if (!emailConfigured()) return 'EMAIL_UNCONFIGURED';
  if (mode === 'live' && process.env.PETITIONS_LIVE_ALLOWED !== 'true') return 'LIVE_LOCKED';
  return null;
}
export async function dispatch(petitionId: string) {
  const db = serviceClient();
  const { data: mode } = await db.rpc('petition_mode'); const { count } = await db.from('petition_recipients').select('id', { count: 'exact', head: true }).eq('petition_id', petitionId).eq('channel', 'email');
  const bad = count ? sendingProblem(mode as 'sandbox' | 'live') : null; if (bad) throw new Error(`H360:${bad}`);   // documentele depuse de petiționar nu au nevoie de email
  const { data, error } = await db.rpc('claim_petition', { p_petition: petitionId }); if (error) throw new Error(error.message);
  const p = data as { id: string; number: string; mode: 'sandbox' | 'live'; token: string; citizen_id: string; report_id: string; who: Who; kind: string; signatories: Who[]; recipients: { id: string; to: string | null; subject: string; body: string; institution: string; channel: 'email' | 'self' }[] };
  // Modul fixat la creare are prioritate: o petiție de test nu devine niciodată reală.
  const locked = count ? sendingProblem(p.mode) : null; if (locked) throw new Error(`H360:${locked}`);
  if (!p.recipients.length) return { sent: 0, failed: 0 };
  const { data: row } = await db.from('reports').select('public_id,city_id').eq('id', p.report_id).single() as { data: { public_id: string; city_id: string } };
  const { data: report } = await db.rpc('get_report', { p_public_id: row.public_id }) as { data: ReportDetail };
  const { data: city } = await db.from('cities').select('*').eq('id', row.city_id).single() as { data: City };
  const { data: rows } = await db.from('petition_recipients').select('id,doc,institutions!petition_recipients_institution_id_fkey(address)').in('id', p.recipients.map((x) => x.id)) as unknown as { data: { id: string; doc: StoredDoc | null; institutions: { address: string | null } | null }[] };
  const assets = await loadAssets(report), date = fmtDate(new Date().toISOString(), 'ro'), test = p.mode === 'sandbox', inbound = process.env.INBOUND_DOMAIN;
  const { data: extra } = await db.from('petition_documents').select('path,name').eq('petition_id', p.id).eq('kind', 'attachment').order('created_at') as { data: { path: string; name: string }[] | null };
  const files = await Promise.all((extra ?? []).map(async (d) => { const f = await db.storage.from('petitions').download(d.path); if (f.error) throw f.error; return { filename: d.name, content: Buffer.from(await f.data.arrayBuffer()) }; })), attachments = files.map((f) => f.filename);
  let sent = 0, failed = 0, prepared = 0;
  for (const x of p.recipients) {
    const own = x.channel === 'self' || !x.to, to = test || own ? p.who.email : x.to!, name = `${p.number.toLowerCase()}-${slug(x.institution)}${test ? '-test' : ''}.pdf`, path = `${p.id}/${x.id}.pdf`;
    const row2 = rows?.find((q) => q.id === x.id), doc: StoredDoc = row2?.doc ?? { object: x.subject.replace(/^Petiți[ea]:?\s*/, ''), department: 'Registratură', situation: x.body, risks: [], legal: [], requests: ['comunicarea unui răspuns scris și a numărului de înregistrare'] };
    let messageId: string | null = null, problem: string | null = null, sha = '';
    try {
      const pdf = await renderPetition({ city, report, who: p.who, institution: x.institution, address: row2?.institutions?.address, email: x.to, self: own, doc, number: p.number, date, assets, attachments, signatories: p.signatories, test, followup: p.kind === 'followup' });
      sha = createHash('sha256').update(pdf).digest('hex');
      const up = await db.storage.from('petitions').upload(path, pdf, { contentType: 'application/pdf', upsert: true }); if (up.error) throw up.error;
      // Fără adresă confirmată nu pleacă niciun email: documentul așteaptă în contul petiționarului, care îl depune.
      if (own) { const { error: e } = await db.rpc('record_document', { p_recipient: x.id, p_path: path, p_name: name, p_sha: sha }); if (e) throw new Error(e.message); prepared++; continue; }
      messageId = await sendEmail({
        to, cc: test ? undefined : p.who.email, replyTo: [...(inbound ? [`petitii+${p.number.toLowerCase()}-${p.token}@${inbound}`] : []), p.who.email],
        fromName: `${p.who.name} prin Huedin360`, idempotencyKey: x.id, subject: `${test ? '[TEST] ' : ''}${x.subject} [${p.number}]`,
        text: `${test ? `ACESTA ESTE UN TEST. În modul real, mesajul ar fi ajuns la ${x.institution} (${x.to}).\n\n` : ''}Stimată doamnă, stimate domn,\n\nVă transmit atașat ${p.kind === 'followup' ? 'o revenire' : isComplaint(doc) ? 'o reclamație' : 'o petiție'}${doc.regime === 'operator' ? ` privind ${doc.service}` : ' adresată instituției dumneavoastră'}, în atenția: ${doc.department}.\n\nObiect: ${doc.object}\nLoc: ${placeOf(report, city)} (GPS ${report.lat.toFixed(6)}, ${report.lng.toFixed(6)})\nReferință: ${p.number}\n\nSolicitări:\n${doc.requests.map((q, i) => `${i + 1}. ${q.replace(/[.;\s]+$/, '')}`).join('\n')}\n\nVă rog să îmi comunicați numărul și data de înregistrare la această adresă de email. Situația de fapt, ${doc.regime === 'operator' ? '' : 'temeiul legal, '}harta și fotografiile sunt cuprinse în documentul PDF.${attachments.length ? ` Documentele justificative sunt atașate separat (${attachments.length}).` : ''}\n\nCu stimă,\n${p.who.name}\n${p.who.address}\n${p.who.email}${p.who.phone ? `\n${p.who.phone}` : ''}\n\nTransmis prin Huedin360, platformă civică independentă, la cererea petiționarului.`,
        attachments: [{ filename: name, content: pdf }, ...files],
      });
    } catch (e) { problem = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e); console.error(p.number, problem); if (own) { failed++; continue; } }
    const rec = await db.rpc('record_delivery', { p_recipient: x.id, p_actual_to: to, p_provider_id: messageId, p_error: problem, p_path: path, p_name: name, p_sha: sha });
    if (rec.error) console.error(p.number, rec.error.message);
    if (problem) failed++; else sent++;
  }
  return { sent, failed, prepared };
}
