'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { translator, type Locale } from '@/lib/i18n/messages';
import { followupContent } from '@/lib/petitions/content';
import type { PetitionRecipient } from '@/lib/types';
import { fmtDate } from '@/lib/util';
import { post, useAction } from './client';
import { go } from './feedback-store';
import { LinesField, openPdf, sentKey, type Sent } from './PetitionWizard';
import { Button, Card, Field, Icon, Notice, Textarea } from './ui';

/** Revenirea este deja redactată; un singur click o aprobă și o trimite. */
export function FollowupCard({ x, number, locale }: { x: PetitionRecipient; number: string; locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, doing } = useAction(locale), key = useRef(''), [edit, setEdit] = useState(false);
  const base = useMemo(() => followupContent({ number, registration_no: x.registration_no!, registered_on: fmtDate(x.registered_on!, 'ro'), due_on: fmtDate(x.due_on!, 'ro'), sent_on: null, object: x.doc?.object ?? x.subject, body: x.body }, x.doc?.department), [x, number]), [v, setV] = useState({ situation: base.situation, requests: base.requests });
  useEffect(() => { key.current = crypto.randomUUID(); }, []);
  const url = `/api/petitions/${number}/followup`, body = (approved: boolean) => ({ recipient: x.id, key: key.current, approved, ...v });
  return <Card className="space-y-4"><div><h2>{t('fu.title')}</h2><p className="text-lg font-semibold">{x.institution}</p><p>{t('fu.why')} {x.registration_no}, {fmtDate(x.registered_on!, locale)}. {t('ps.overdue')}: {fmtDate(x.due_on!, locale)}.</p></div>
    {edit ? <><Field label={t('pt.situation')}><Textarea lang="ro" rows={11} minLength={60} maxLength={6000} value={v.situation} onChange={(e) => setV({ ...v, situation: e.target.value })} /></Field><LinesField label={t('pt.requests')} rows={8} value={v.requests} onChange={(requests) => setV({ ...v, requests })} /></>
      : <div lang="ro" className="space-y-3 border-l-4 border-line pl-4"><p className="whitespace-pre-line">{v.situation}</p><ol className="list-decimal space-y-1 pl-5">{v.requests.map((q) => <li key={q}>{q}</li>)}</ol></div>}
    <p className="text-muted">{t('fu.annex')}</p>
    <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => { const w = window.open('', '_blank'); return doing('op.pdf')(() => openPdf(url, body(false), w)); }}><Icon name="file-pdf" />{t('pt.preview')}</Button><Button variant="outline" disabled={busy} onClick={() => doing('op.pdf', 'ok.pdf')(() => openPdf(url, body(false), null, `revenire-${number.toLowerCase()}.pdf`))}>{t('pt.download')}</Button>{!edit && <Button variant="ghost" onClick={() => setEdit(true)}>{t('id.edit')}</Button>}</div>
    {error && <Notice tone="error">{error}</Notice>}
    <Button className="min-h-16 w-full font-display text-lg" disabled={busy} onClick={() => doing('op.petitionSend', sentKey)(async () => { const n = await post<Sent>(url, body(true)); go(router, `/petitii/${n.number}`); return n; })}><Icon name="paper-plane-tilt" />{t('fu.send')}</Button>
    <Link className="text-link" href={`/petitii/${number}`}>{t('common.cancel')}</Link></Card>;
}
