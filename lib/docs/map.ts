import 'server-only';
import sharp from 'sharp';
import { siteUrl } from '../util';

/** Hartă statică din aceleași tile-uri ca harta publică, cu semnul exact pe coordonate. O hartă indisponibilă nu blochează documentul. */
export async function staticMap(lat: number, lng: number, w = 760, h = 420, zoom = 17): Promise<{ data: Buffer; width: number; height: number } | null> {
  try {
    const n = 2 ** zoom * 256, rad = (lat * Math.PI) / 180, cx = ((lng + 180) / 360) * n, cy = ((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * n, left = Math.round(cx - w / 2), top = Math.round(cy - h / 2);
    const tpl = process.env.NEXT_PUBLIC_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', x0 = Math.floor(left / 256), x1 = Math.floor((left + w) / 256), y0 = Math.floor(top / 256), y1 = Math.floor((top + h) / 256);
    const jobs: Promise<{ input: Buffer; left: number; top: number }>[] = [];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) jobs.push((async () => {
      const res = await fetch(tpl.replace('{z}', String(zoom)).replace('{x}', String(x)).replace('{y}', String(y)).replace('{s}', 'a').replace('{r}', ''), { headers: { 'User-Agent': `Huedin360 (${siteUrl()})`, Referer: siteUrl() }, signal: AbortSignal.timeout(7000), next: { revalidate: 604_800 } });
      if (!res.ok) throw new Error(`tile ${res.status}`);
      return { input: await sharp(Buffer.from(await res.arrayBuffer())).resize(256, 256).png().toBuffer(), left: (x - x0) * 256, top: (y - y0) * 256 };
    })());
    const canvas = await sharp({ create: { width: (x1 - x0 + 1) * 256, height: (y1 - y0 + 1) * 256, channels: 3, background: '#e8ecef' } }).composite(await Promise.all(jobs)).png().toBuffer();
    const pin = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="44" height="56"><path d="M22 54C22 54 40 34 40 20A18 18 0 1 0 4 20C4 34 22 54 22 54Z" fill="#14305c" stroke="#fff" stroke-width="3"/><circle cx="22" cy="20" r="7" fill="#fff"/></svg>');
    const { data, info } = await sharp(await sharp(canvas).extract({ left: left - x0 * 256, top: top - y0 * 256, width: w, height: h }).png().toBuffer()).composite([{ input: pin, left: Math.round(w / 2 - 22), top: Math.round(h / 2 - 54) }]).flatten({ background: '#fff' }).toColourspace('srgb').jpeg({ quality: 84 }).toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  } catch (e) { console.error('hartă', e instanceof Error ? e.message : e); return null; }
}
