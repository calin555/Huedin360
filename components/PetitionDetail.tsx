'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { translator, type Locale } from '@/lib/i18n/messages';
import type { Petition, PetitionRecipient } from '@/lib/types';
import { fmtDate, fmtDateTime } from '@/lib/util';
import { call, post, useAction } from './client';
import { emptyDetails, fromSaved, fullAddress, IdentityFields, isFilled, type Details, type SavedDetails } from './Identity';
import { Button, buttonVariants, Card, Field, Icon, Input, Notice, Textarea } from './ui';

const today = () => new Date().toISOString().slice(0, 10);
/** Acțiunile comune cetățeanului și instituției pentru un destinatar. */
export function RecipientActions({ x, number, locale, portal }: { x: PetitionRecipient; number: string; locale: Locale; portal?: boolean }) {
  const t = translator(locale), router = useRouter(), { busy, error, run } = useAction(locale), [reg, setReg] = useState({ no: '', date: '' }), [days, setDays] = useState('15'), [text, setText] = useState(''), [file, setFile] = useState<File | null>(null);
  const act = (f: () => Promise<unknown>) => run(async () => { await f(); router.refresh(); });
  if (['collecting', 'generated', 'approved', 'sending', 'failed'].includes(x.status)) return null;
  const canReg = ['sent', 'delivered', 'redirected'].includes(x.status);
  return (
    <div className="space-y-2">
      {canReg && <details><summary className="min-h-11 cursor-pointer font-semibold text-brand-ink">{t('pd.setReg')}</summary><form method="post" className="space-y-3 pb-2" onSubmit={(e) => { e.preventDefault(); act(() => call('set_registration', { p_recipient: x.id, p_no: reg.no, p_date: reg.date })); }}>
        <Field label={t('r.regno')}><Input required value={reg.no} onChange={(e) => setReg({ ...reg, no: e.target.value })} /></Field><Field label={t('pd.regDate')}><Input required type="date" max={today()} value={reg.date} onChange={(e) => setReg({ ...reg, date: e.target.value })} /></Field><Button type="submit" disabled={busy}>{t('common.save')}</Button></form></details>}
      {!x.answered_on && <details><summary className="min-h-11 cursor-pointer font-semibold text-brand-ink">{t('pd.addResp')}</summary><form method="post" className="space-y-3 pb-2" onSubmit={(e) => { e.preventDefault(); act(async () => { const f = new FormData(); f.set('recipient', x.id); f.set('text', text); if (file) f.set('file', file); await post(`/api/petitions/${number}/response`, f); }); }}>
        <Field label={t('pd.respText')}><Textarea value={text} onChange={(e) => setText(e.target.value)} /></Field><Field label={t('pd.file')}><input type="file" accept="application/pdf,image/*" className="min-h-12 w-full" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field><p className="text-muted">{t('pd.private')}</p><Button type="submit" disabled={busy}>{t('common.add')}</Button></form></details>}
      {x.due_on && !x.extended && !x.answered_on && <form method="post" className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); act(() => call('extend_deadline', { p_recipient: x.id, p_days: +days })); }}><div className="flex-1"><Field label={t('pd.extend')}><Input type="number" min={1} max={30} value={days} onChange={(e) => setDays(e.target.value)} /></Field></div><Button type="submit" variant="outline" disabled={busy}>{t('common.save')}</Button></form>}
      <div className="flex flex-wrap gap-2">
        {x.status !== 'in_review' && !x.answered_on && !['resolved', 'unresolved'].includes(x.status) && <Button size="sm" variant="outline" disabled={busy} onClick={() => act(() => call('set_recipient_status', { p_recipient: x.id, p_status: 'in_review' }))}>{t('pd.review')}</Button>}
        {x.status !== 'redirected' && !x.answered_on && x.status !== 'resolved' && <Button size="sm" variant="outline" disabled={busy} onClick={() => act(() => call('set_recipient_status', { p_recipient: x.id, p_status: 'redirected' }))}>{t('pd.redirected')}</Button>}
        {x.status !== 'resolved' && <Button size="sm" variant="outline" disabled={busy} onClick={() => act(() => call('set_recipient_status', { p_recipient: x.id, p_status: 'resolved' }))}><Icon name="check" />{t('pd.solved')}</Button>}
        {!portal && x.overdue && !x.has_followup && <Link href={`/petitii/${number}?revenire=${x.id}`} className={buttonVariants({ size: 'sm' })}>{t('pd.followup')}</Link>}
        {!portal && x.status !== 'resolved' && x.status !== 'unresolved' && (x.answered_on || x.overdue) && <Button size="sm" variant="outline" disabled={busy} onClick={() => act(() => call('set_recipient_status', { p_recipient: x.id, p_status: 'unresolved' }))}>{t('pd.unsolved')}</Button>}
      </div>{error && <Notice tone="error">{error}</Notice>}
    </div>);
}
export function RecipientFacts({ x, locale }: { x: PetitionRecipient; locale: Locale }) {
  const t = translator(locale), rows: [string, string][] = [
    [t('pd.sentTo'), x.actual_to ?? x.to_email], [t('pd.sentOn'), x.sent_at ? fmtDateTime(x.sent_at, locale) : '–'], [t('pd.delivery'), x.delivered_at ? fmtDateTime(x.delivered_at, locale) : t('pd.notYet')],
    [t('r.regno'), x.registration_no ?? t('r.none')], [t('pd.regDate'), x.registered_on ? fmtDate(x.registered_on, locale) : '–'],
    [t('pd.due'), x.due_on ? `${fmtDate(x.due_on, locale)}${!x.answered_on && x.days_left !== null && x.days_left >= 0 ? ` (${x.days_left} ${t('pd.left')})` : ''}` : t('pd.noDue')], ...(x.extended ? [[t('pd.extended'), `${x.extension_days ?? ''} ${t('pd.days')}`] as [string, string]] : [])];
  return <dl className="divide-y divide-line">{rows.map(([k, v]) => <div key={k} className="grid gap-x-4 py-1.5 sm:grid-cols-[14rem_1fr]"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}</dl>;
}
export function PetitionDetail({ p, locale }: { p: Petition; locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, run } = useAction(locale), retry = p.recipients.some((x) => x.status === 'failed' || x.status === 'sending' || x.status === 'approved');
  const send = () => run(async () => { await post(`/api/petitions/${p.number}/send`, {}); router.refresh(); });
  return (
    <div className="space-y-6">
      {p.collecting && <Card className="space-y-3"><p className="font-display text-lg"><strong className="text-3xl font-extrabold">{p.signatures}</strong> {t(p.signatures === 1 ? 'pt.signature1' : 'pt.signatures')}</p><div className="flex flex-wrap gap-2"><Link className={buttonVariants({ variant: 'outline' })} href={`/petitii/colectiva/${p.number}`}><Icon name="share-network" />{t('pt.public')}</Link><Button disabled={busy} onClick={send}><Icon name="paper-plane-tilt" />{t('pt.collectSend')}</Button></div></Card>}
      {!p.collecting && retry && <Button disabled={busy} onClick={send}>{t('pd.retry')}</Button>}{error && <Notice tone="error">{error}</Notice>}
      {p.recipients.map((x) => (
        <Card key={x.id} className="space-y-3"><div><h2>{x.institution}</h2><p className={x.overdue || x.status === 'failed' ? 'font-semibold text-danger' : 'font-semibold text-brand-ink'}>{t(x.overdue ? 'ps.overdue' : `ps.${x.status}`)}</p></div>
          <RecipientFacts x={x} locale={locale} />
          <details><summary className="min-h-11 cursor-pointer">{t('pt.text')}</summary><p className="font-semibold">{x.subject}</p><p className="whitespace-pre-line">{x.body}</p></details>
          <ul>{p.documents?.filter((d) => d.recipient_id === x.id).map((d) => <li key={d.id}><a className="text-link inline-flex min-h-11 items-center gap-2" href={`/api/petitions/doc/${d.id}`} target="_blank" rel="noopener"><Icon name="file-pdf" />{d.name}</a></li>)}</ul>
          <RecipientActions x={x} number={p.number} locale={locale} /></Card>))}
      {!!p.responses?.length && <section className="space-y-3"><h2>{t('pd.responses')}</h2>{p.responses.map((s) => <Card key={s.id} className="space-y-2"><p className="text-muted">{fmtDateTime(s.received_at, locale)}{s.from_email && `, ${s.from_email}`}</p>{s.subject && <p className="font-semibold">{s.subject}</p>}{s.body && <p className="max-h-72 overflow-y-auto whitespace-pre-line">{s.body}</p>}
        {!s.confirmed && <ConfirmResponse s={s} p={p} locale={locale} />}</Card>)}</section>}
      <section><h2 className="mb-3">{t('r.history')}</h2><ol className="ml-2 space-y-3 border-l-2 border-line pl-5">{p.history?.map((h, i) => <li key={i}><p className="font-semibold">{t(`ps.${h.status}`)}{h.recipient_id && p.recipients.length > 1 && <span className="font-normal"> {p.recipients.find((x) => x.id === h.recipient_id)?.institution}</span>}</p><p className="text-muted">{fmtDateTime(h.at, locale)}, {t(`actor.${h.actor}`)}</p>{h.note && <p>{h.note}</p>}</li>)}</ol></section>
    </div>);
}
function ConfirmResponse({ s, p, locale }: { s: NonNullable<Petition['responses']>[number]; p: Petition; locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, run } = useAction(locale), [to, setTo] = useState(s.recipient_id ?? p.recipients[0]!.id), [no, setNo] = useState(s.suggested_no ?? ''), [date, setDate] = useState(s.suggested_date ?? ''), [answer, setAnswer] = useState(false);
  return <form method="post" className="space-y-2 border-t border-line pt-3" onSubmit={(e) => { e.preventDefault(); run(async () => {
    const x = p.recipients.find((r) => r.id === to)!; if (no && date && ['sent', 'delivered', 'redirected'].includes(x.status)) await call('set_registration', { p_recipient: to, p_no: no, p_date: date });
    if (answer) await call('set_recipient_status', { p_recipient: to, p_status: 'answered' }); await call('confirm_response', { p_response: s.id, p_recipient: to }); router.refresh(); }); }}>
    {(s.suggested_no || s.suggested_date) && <p>{t('pd.found')}</p>}
    {p.recipients.length > 1 && <select aria-label={t('pt.to')} className="min-h-12 w-full rounded-lg border-2 border-line bg-surface px-3" value={to} onChange={(e) => setTo(e.target.value)}>{p.recipients.map((x) => <option key={x.id} value={x.id}>{x.institution}</option>)}</select>}
    <div className="grid grid-cols-2 gap-2"><Field label={t('r.regno')}><Input value={no} onChange={(e) => setNo(e.target.value)} /></Field><Field label={t('pd.regDate')}><Input type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} /></Field></div>
    <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-6 accent-(--brand)" checked={answer} onChange={(e) => setAnswer(e.target.checked)} />{t('ps.answered')}</label>{error && <Notice tone="error">{error}</Notice>}<Button type="submit" disabled={busy}>{t('pd.confirmResp')}</Button></form>;
}
export function SignForm({ email, saved, google, number, signed, mine, count, locale }: { email: string; saved: SavedDetails | null; google: string; number: string; signed: boolean; mine: boolean; count: number; locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, run } = useAction(locale), [who, setWho] = useState<Details>(saved ? fromSaved(saved) : { ...emptyDetails, name: google }), [ok, setOk] = useState(false), [n, setN] = useState(count);
  if (signed) return <div className="space-y-2"><Notice>{t('pt.signed')} ({n})</Notice>{!mine && <Button variant="ghost" disabled={busy} onClick={() => run(async () => { await call('unsign_petition', { p_number: number }); router.refresh(); })}>{t('pt.unsign')}</Button>}</div>;
  return <form method="post" className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(async () => { setN(await call<number>('sign_petition', { p_number: number, p_name: who.name, p_address: fullAddress(who) })); router.refresh(); }); }}>
    <IdentityFields value={who} onChange={setWho} email={email} google={saved ? undefined : google} locale={locale} phone={false} />
    <label className="flex items-start gap-3"><input type="checkbox" required className="mt-1 size-6 shrink-0 accent-(--brand)" checked={ok} onChange={(e) => setOk(e.target.checked)} />{t('pt.signConsent')}</label>{error && <Notice tone="error">{error}</Notice>}<Button type="submit" className="w-full" disabled={busy || !ok || !isFilled(who)}>{t('pt.sign')}</Button></form>;
}
export function DepartmentSelect({ x, options }: { x: PetitionRecipient; options: { id: string; name: string }[] }) {
  const { run, error } = useAction('ro'), [v, setV] = useState(x.department_id ?? '');
  return options.length > 0 && <Field label="Compartiment responsabil"><select className="min-h-12 w-full rounded-lg border-2 border-line bg-surface px-3" value={v} onChange={(e) => { const d = e.target.value; run(async () => { await call('assign_department', { p_recipient: x.id, p_department: d || null }); setV(d); }); }}><option value="">Nealocat</option>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>{error && <Notice tone="error">{error}</Notice>}</Field>;
}
