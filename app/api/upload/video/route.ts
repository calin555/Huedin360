import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { handle, limit, requireUser } from '@/lib/api';
import { scrubMp4 } from '@/lib/media/mp4';
import { serviceClient } from '@/lib/supabase/server';

/** Pas 1: URL semnat către carantina privată (ocolește limita de corp a funcțiilor serverless). */
export const POST = handle(async () => {
  const { user } = await requireUser();
  await limit(`video:${user.id}`, 6, '1 hour');
  const path = `${user.id}/${randomUUID()}`;
  const { data, error } = await serviceClient().storage.from('quarantine').createSignedUploadUrl(path);
  if (error) throw error;
  return Response.json({ path, token: data.token });
});

/** Pas 2: verifică formatul, șterge metadatele, mută în bucket-ul public. */
export const PUT = handle(async (req: Request) => {
  const { user } = await requireUser();
  const { path } = z.object({ path: z.string().max(120) }).parse(await req.json());
  if (!path.startsWith(`${user.id}/`) || path.includes('..')) throw new Error('H360:FORBIDDEN');
  const store = serviceClient().storage;
  try {
    const { data, error } = await store.from('quarantine').download(path);
    if (error) throw new Error('H360:MEDIA');
    if (data.size > 30_000_000) throw new Error('H360:FILE_SIZE');
    const clean = scrubMp4(new Uint8Array(await data.arrayBuffer()));
    const out = `${path}.mp4`;
    const up = await store.from('media').upload(out, clean, { contentType: 'video/mp4', cacheControl: '31536000' });
    if (up.error) throw up.error;
    return Response.json({ path: out });
  } finally { await store.from('quarantine').remove([path]); }
});
