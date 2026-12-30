import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { rpc } from '@/lib/data';
import { translator } from '@/lib/i18n/messages';
import { STATUS_STYLE, type ReportDetail } from '@/lib/types';
import { daysSince, idFromSlug } from '@/lib/util';

export const size = { width: 1200, height: 630 }, contentType = 'image/png', alt = 'Sesizare Huedin360';
export default async function Og({ params }: { params: Promise<{ city: string; id: string }> }) {
  const r = await rpc<ReportDetail | null>('get_report', { p_public_id: idFromSlug((await params).id) });
  const [regular, bold] = await Promise.all(['Regular', 'SemiBold'].map((w) => readFile(path.join(process.cwd(), 'assets', `FiraSans-${w}.ttf`))));
  const s = STATUS_STYLE[r?.status ?? 'reported'], days = r ? daysSince(r.created_at, r.resolved_at) : 0, t = translator('ro');
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', gap: 70, padding: 80, background: '#eef3f3', color: '#12262b', fontFamily: 'Fira' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 300, height: 430, border: '10px solid #12262b', borderRadius: '150px 150px 14px 14px', background: '#fbfcfc', overflow: 'hidden' }}>
        <div style={{ display: 'flex', width: '100%', height: 160, background: s.bg, borderBottom: '10px solid #12262b' }} />
        <div style={{ display: 'flex', fontSize: 130, fontWeight: 600, marginTop: 14, lineHeight: 1 }}>{String(days)}</div><div style={{ display: 'flex', fontSize: 40 }}>{t(days === 1 ? 'day.one' : 'day.many')}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 22 }}>
        <div style={{ display: 'flex', fontSize: 66, fontWeight: 600, lineHeight: 1.1 }}>{r?.category_ro ?? 'Huedin360'}</div>
        <div style={{ display: 'flex', fontSize: 36 }}>{r?.street ?? ''}</div>
        <div style={{ display: 'flex', alignSelf: 'flex-start', background: s.bg, color: s.on, fontSize: 34, padding: '8px 22px', borderRadius: 10, fontWeight: 600 }}>{r ? t(`status.${r.status}`) : ''}</div>
        <div style={{ display: 'flex', fontSize: 32, color: '#4d6066' }}>Huedin360</div>
      </div>
    </div>, { ...size, fonts: [{ name: 'Fira', data: regular!, weight: 400 }, { name: 'Fira', data: bold!, weight: 600 }] });
}
