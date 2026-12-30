import { createHash, randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { z } from 'zod';
import { handle, limit, requireUser } from '@/lib/api';
import { serviceClient } from '@/lib/supabase/server';

/** Răspuns primit direct de cetățean sau introdus de instituție. Fișierul rămâne privat. */
export const POST = handle(async (req: Request) => {
  const { user, supabase } = await requireUser(); await limit(`response:${user.id}`, 20, '1 day');
  const form = await req.formData(), recipient = z.string().uuid().parse(form.get('recipient')), text = String(form.get('text') ?? '').slice(0, 20000), file = form.get('file');
  let doc: { data: Buffer; type: string; ext: string } | null = null;
  if (file instanceof Blob && file.size) {
    if (file.size > 4_200_000) throw new Error('H360:FILE_SIZE');
    const raw = Buffer.from(await file.arrayBuffer());
    if (raw.subarray(0, 5).toString('latin1') === '%PDF-') doc = { data: raw, type: 'application/pdf', ext: 'pdf' };
    else doc = { data: await sharp(raw, { limitInputPixels: 50_000_000 }).rotate().resize(2200, 2200, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer().catch(() => { throw new Error('H360:FILE_TYPE'); }), type: 'image/webp', ext: 'webp' };
  }
  if (!doc && text.trim().length < 5) throw new Error('H360:DESCRIPTION');
  const { data: id, error } = await supabase.rpc('add_response', { p_recipient: recipient, p_body: text }); if (error) throw new Error(error.message);
  if (doc) {
    const db = serviceClient(), { data: r } = await db.from('petition_responses').select('petition_id').eq('id', id).single() as { data: { petition_id: string } };
    const path = `${r.petition_id}/${randomUUID()}.${doc.ext}`, up = await db.storage.from('petitions').upload(path, doc.data, { contentType: doc.type }); if (up.error) throw up.error;
    const ins = await db.from('petition_documents').insert({ petition_id: r.petition_id, recipient_id: recipient, response_id: id, kind: 'response', path, name: `raspuns.${doc.ext}`, sha256: createHash('sha256').update(doc.data).digest('hex') }); if (ins.error) throw new Error(ins.error.message);
  }
  return Response.json({ ok: true });
});
