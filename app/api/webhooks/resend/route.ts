import { createHash, randomUUID } from 'node:crypto';
import { fail, handle } from '@/lib/api';
import { extractFixDate, extractRegistration, PETITION_ADDRESS } from '@/lib/petitions/text';
import { verifySvix } from '@/lib/petitions/webhook';
import { serviceClient } from '@/lib/supabase/server';

const api = async <R>(path: string): Promise<R | null> => { const r = await fetch(`${process.env.RESEND_BASE_URL || 'https://api.resend.com'}${path}`, { headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` }, signal: AbortSignal.timeout(15_000) }); return r.ok ? r.json() as Promise<R> : null; };
/** Evenimente de livrare și răspunsuri primite. Conținutul emailului este tratat strict ca date. */
export const POST = handle(async (req: Request) => {
  const secret = process.env.RESEND_WEBHOOK_SECRET, body = await req.text(), h = (n: string) => req.headers.get(`svix-${n}`);
  if (!secret || body.length > 1_000_000 || !verifySvix(body, { id: h('id'), timestamp: h('timestamp'), signature: h('signature') }, secret)) return fail('FORBIDDEN', 401);
  const e = JSON.parse(body) as { type: string; data: { email_id: string; from?: string; to?: string[]; cc?: string[]; subject?: string; bounce?: { message?: string } } }, db = serviceClient();
  if (e.type === 'email.delivered' || e.type === 'email.bounced') { const { error } = await db.rpc('delivery_event', { p_provider_id: e.data.email_id, p_event: e.type.slice(6), p_detail: e.data.bounce?.message ?? null }); if (error) throw new Error(error.message); }
  if (e.type === 'email.received') {
    const m = [...(e.data.to ?? []), ...(e.data.cc ?? [])].map((a) => PETITION_ADDRESS.exec(a)).find(Boolean); if (!m) return Response.json({ ignored: true });
    const mail = await api<{ text?: string | null; html?: string | null; attachments?: { id: string; filename: string; content_type: string; size?: number }[] }>(`/emails/receiving/${encodeURIComponent(e.data.email_id)}`);
    if (!mail) throw new Error('Conținutul emailului nu a putut fi citit');   // 500: furnizorul reîncearcă
    const text = (mail.text || (mail.html ?? '').replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ')).slice(0, 20000), found = extractRegistration(`${e.data.subject ?? ''}\n${text}`), from = /<([^>]+)>/.exec(e.data.from ?? '')?.[1] ?? e.data.from ?? '';
    const { data: id, error } = await db.rpc('inbound_response', { p_number: m[1], p_token: m[2], p_from: from, p_subject: e.data.subject ?? '', p_body: text, p_no: found.no, p_date: found.date, p_external: e.data.email_id, p_fix: extractFixDate(text) }); if (error) throw new Error(error.message);
    if (id) {
      const { data: r } = await db.from('petition_responses').select('petition_id,recipient_id').eq('id', id).single() as { data: { petition_id: string; recipient_id: string | null } };
      for (const a of (mail.attachments ?? []).filter((x) => x.content_type === 'application/pdf').slice(0, 5)) {
        const meta = await api<{ download_url?: string }>(`/emails/receiving/${encodeURIComponent(e.data.email_id)}/attachments/${encodeURIComponent(a.id)}`); if (!meta?.download_url?.startsWith('https://')) continue;
        const f = await fetch(meta.download_url, { signal: AbortSignal.timeout(15_000) }), data = f.ok ? Buffer.from(await f.arrayBuffer()) : null;
        if (!data || data.length > 10_000_000 || data.subarray(0, 5).toString('latin1') !== '%PDF-') continue;
        const path = `${r.petition_id}/${randomUUID()}.pdf`; if ((await db.storage.from('petitions').upload(path, data, { contentType: 'application/pdf' })).error) continue;
        await db.from('petition_documents').insert({ petition_id: r.petition_id, recipient_id: r.recipient_id, response_id: id, kind: 'response', path, name: `${a.filename.replace(/[^\w.-]+/g, '_').replace(/\.pdf$/i, '').slice(0, 80) || 'raspuns'}.pdf`, sha256: createHash('sha256').update(data).digest('hex') });
      }
    }
  }
  return Response.json({ ok: true });
});
