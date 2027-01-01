import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { handle, limit, requireUser } from '@/lib/api';
import { readUpload } from '@/lib/petitions/upload';
import { serviceClient } from '@/lib/supabase/server';
import type { Petition } from '@/lib/types';

const day = z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]);
/** Petiționarul confirmă că a depus documentul. Deschiderea formularului instituției nu ajunge niciodată aici. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ number: string }> }) => {
  const { user, supabase } = await requireUser(); await limit(`filed:${user.id}`, 30, '1 day');
  const form = await req.formData(), id = z.string().uuid().parse(form.get('recipient')), date = day.parse(form.get('date') ?? ''), no = String(form.get('no') ?? '').trim().slice(0, 60), on = day.parse(form.get('registered') ?? '');
  const { data } = await supabase.rpc('get_petition', { p_number: (await ctx.params).number }), p = data as Petition | null, x = p?.recipients.find((q) => q.id === id); if (!p || !x) throw new Error('H360:NOT_FOUND');
  if (no && !on) throw new Error('H360:REGISTRATION');
  const file = await readUpload(form.get('file'), 'dovada-depunerii'), call = async (fn: string, args: object) => { const { error } = await supabase.rpc(fn, args); if (error) throw new Error(error.message); };
  if (x.status === 'failed' || (x.channel === 'self' && x.status === 'approved')) await call('mark_filed', { p_recipient: id, p_date: date || null });
  if (no) await call('set_registration', { p_recipient: id, p_no: no, p_date: on });
  if (file) {
    const db = serviceClient(), path = `${p.id}/${randomUUID()}.${file.name.split('.').pop()}`, up = await db.storage.from('petitions').upload(path, file.data, { contentType: file.type }); if (up.error) throw up.error;
    const { error } = await db.rpc('add_proof', { p_recipient: id, p_path: path, p_name: `dovada-${file.name}`.replace('dovada-dovada', 'dovada'), p_sha: file.sha }); if (error) { await db.storage.from('petitions').remove([path]); throw new Error(error.message); }
  }
  return Response.json({ ok: true });
});
