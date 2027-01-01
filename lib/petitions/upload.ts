import 'server-only';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { slug } from './server';

/** PDF sau imagine, verificat după conținut. Imaginile sunt rescrise ca JPEG, fără metadate (inclusiv fără coordonate GPS). */
export async function readUpload(file: FormDataEntryValue | null, fallback: string): Promise<{ data: Buffer; type: string; name: string; sha: string } | null> {
  if (!(file instanceof Blob) || !file.size) return null; if (file.size > 4_200_000) throw new Error('H360:FILE_SIZE');
  const raw = Buffer.from(await file.arrayBuffer()), pdf = raw.subarray(0, 5).toString('latin1') === '%PDF-', base = slug((('name' in file && String(file.name)) || fallback).replace(/\.[^.]+$/, ''), 60);
  const data = pdf ? raw : await sharp(raw, { limitInputPixels: 50_000_000 }).rotate().flatten({ background: '#fff' }).resize(2000, 2000, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer().catch(() => { throw new Error('H360:FILE_TYPE'); });
  return { data, type: pdf ? 'application/pdf' : 'image/jpeg', name: `${base}.${pdf ? 'pdf' : 'jpg'}`, sha: createHash('sha256').update(data).digest('hex') };
}
