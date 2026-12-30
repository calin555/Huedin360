import sharp from 'sharp';
import { aiEnabled, suggestFromImage } from '@/lib/ai';
import { handle, limit, requireUser } from '@/lib/api';
import { getCategories } from '@/lib/data';

export const POST = handle(async (req: Request) => {
  const { user } = await requireUser();
  if (!aiEnabled()) return Response.json(null);
  await limit(`ai:${user.id}`, 20, '1 hour');
  const form = await req.formData(), file = form.get('file');
  if (!(file instanceof Blob) || file.size > 4_200_000) throw new Error('H360:FILE_SIZE');
  const jpeg = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 50_000_000 }).rotate().resize(1024, 1024, { fit: 'inside' }).jpeg({ quality: 75 }).toBuffer().catch(() => { throw new Error('H360:FILE_TYPE'); });
  return Response.json(await suggestFromImage(jpeg, (await getCategories()).filter((c) => !c.is_proposal), String(form.get('locale'))));
});
