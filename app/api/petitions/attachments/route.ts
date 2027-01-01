import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { handle, limit, requireUser } from '@/lib/api';
import { readUpload } from '@/lib/petitions/upload';
import { serviceClient } from '@/lib/supabase/server';

/** Documente justificative pentru petiția în lucru. Rămân private și ajung numai la instituțiile alese. */
export const POST = handle(async (req: Request) => {
  const { user, supabase } = await requireUser(); await limit(`attach:${user.id}`, 30, '1 day');
  const form = await req.formData(), report = z.string().uuid().parse(form.get('report')), f = await readUpload(form.get('file'), 'document'); if (!f) throw new Error('H360:FILE_TYPE');
  const db = serviceClient(), path = `pending/${user.id}/${randomUUID()}.${f.name.split('.').pop()}`, up = await db.storage.from('petitions').upload(path, f.data, { contentType: f.type }); if (up.error) throw up.error;
  const { error } = await db.rpc('add_attachment', { p_user: user.id, p_report: report, p_path: path, p_name: f.name, p_size: f.data.length, p_sha: f.sha });
  if (error) { await db.storage.from('petitions').remove([path]); throw new Error(error.message); }
  return Response.json((await supabase.rpc('my_attachments', { p_report: report })).data);
});
export const DELETE = handle(async (req: Request) => {
  const { user } = await requireUser(), id = z.string().uuid().parse((await req.json() as { id?: string }).id), db = serviceClient();
  const { data } = await db.from('pending_attachments').delete().eq('id', id).eq('user_id', user.id).select('path').maybeSingle() as { data: { path: string } | null }; if (data) await db.storage.from('petitions').remove([data.path]);
  return Response.json({ ok: true });
});
