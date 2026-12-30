import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { handle, limit, requireUser } from '@/lib/api';
import { serviceClient } from '@/lib/supabase/server';

/** Decodează și re-encodează fiecare imagine: validează conținutul real și elimină EXIF/GPS. */
export const POST = handle(async (req: Request) => {
  const { user } = await requireUser();
  await limit(`upload:${user.id}`, 40, '1 hour');
  const file = (await req.formData()).get('file');
  if (!(file instanceof Blob)) throw new Error('H360:FILE_TYPE');
  if (file.size > 4_200_000) throw new Error('H360:FILE_SIZE');
  let out: Buffer;
  try {
    out = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 50_000_000 }).rotate()
      .resize(1920, 1920, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  } catch { throw new Error('H360:FILE_TYPE'); }
  const path = `${user.id}/${randomUUID()}.webp`;
  const { error } = await serviceClient().storage.from('media').upload(path, out, { contentType: 'image/webp', cacheControl: '31536000' });
  if (error) throw error;
  return Response.json({ path });
});
