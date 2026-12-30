import { timingSafeEqual } from 'node:crypto';

export function cronAllowed(req: Request) {
  const want = Buffer.from(`Bearer ${process.env.CRON_SECRET ?? ''}`), got = Buffer.from(req.headers.get('authorization') ?? '');
  return Boolean(process.env.CRON_SECRET) && want.length === got.length && timingSafeEqual(want, got);
}
