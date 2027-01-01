'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { pick, translator, type Locale } from '@/lib/i18n/messages';
import type { Petition, PetitionRecipient } from '@/lib/types';
import { redact } from '@/lib/petitions/text';
import { cn, fmtDate, fmtDateTime } from '@/lib/util';
import { call, compress, post, useAction } from './client';
import { sentKey, type Sent } from './PetitionWizard';
import { emptyDetails, fromSaved, fullAddress, IdentityFields, isFilled, type Details, type SavedDetails } from './Identity';
import { Button, buttonVariants, Card, Field, Icon, Input, Notice, Textarea } from './ui';

const today = () => new Date().toISOString().slice(0, 10);
/** Acțiunile comune cetățeanului și instituției pentru un destinatar. */
export function RecipientActions({ x, number, locale, portal }: { x: PetitionRecipient; number: string; locale: Locale; portal?: boolean }) {
  const t = translator(locale), router = useRouter(), { busy, error, doing } = useAction(locale), [reg, setReg] = useState({ no: '', date: '' }), [days, setDays] = useState('15'), [text, setText] = useState(''), [file, setFile] = useState<File | null>(null);
  const act = (f: () => Promise<unknown>) => doing('op.save', 'ok.save')(async () => { await f(); router.refresh(); });
  if (['collecting', 'generated', 'approved', 'sending', 'failed'].includes(x.status)) return null;
  const set = (s: string) => act(() => call('set_recipient_status', { p_recipient: x.id, p_status: s })), closed = ['resolved', 'fix_confirmed'].includes(x.status);
  const canReg = ['sent', 'delivered', 'redirected'].includes(x.status);
  return (
    <div className="space-y-2">
      {canReg && <details><summary className="min-h-11 cursor-pointer font-semibold text-brand-ink">{t('pd.setReg')}</summary><form method="post" className="space-y-3 pb-2" onSubmit={(e) => { e.preventDefault(); act(() => call('set_registration', { p_recipient: x.id, p_no: reg.no, p_date: reg.date })); }}>
        <Field label={t('r.regno')}><Input required value={reg.no} onChange={(e) => setReg({ ...reg, no: e.target.value })} /></Field><Field label={t('pd.regDate')}><Input required type="date" max={today()} value={reg.date} onChange={(e) => setReg({ ...reg, date: e.target.value })} /></Field><Button type="submit" disabled={busy}>{t('common.save')}</Button></form></details>}
      {!x.answered_on && <details><summary className="min-h-11 cursor-pointer font-semibold text-brand-ink">{t('pd.addResp')}</summary><form method="post" className="space-y-3 pb-2" onSubmit={(e) => { e.preventDefault(); act(async () => { const f = new FormData(); f.set('recipient', x.id); f.set('text', text); if (file) f.set('file', file); await post(`/api/petitions/${number}/response`, f); }); }}>
        <Field label={t('pd.respText')}><Textarea value={text} onChange={(e) => setText(e.target.value)} /></Field><Field label={t('pd.file')}><input type="file" accept="application/pdf,image/*" className="min-h-12 w-full" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field><p className="text-muted">{t('pd.private')}</p><Button type="submit" disabled={busy}>{t('common.add')}</Button></form></details>}
      {x.due_on && !x.extended && !x.answered_on && <form method="post" className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); act(() => call('extend_deadline', { p_recipient: x.id, p_days: +days })); }}><div className="flex-1"><Field label={t('pd.extend')}><Input type="number" min={1} max={30} value={days} onChange={(e) => setDays(e.target.value)} /></Field></div><Button type="submit" variant="outline" disabled={busy}>{t('common.save')}</Button></form>}
      <div className="flex flex-wrap gap-2">
        {x.status !== 'in_review' && !x.answered_on && !closed && x.status !== 'unresolved' && <Button size="sm" variant="outline" disabled={busy} onClick={() => act(() => call('set_recipient_status', { p_recipient: x.id, p_status: 'in_review' }))}>{t('pd.review')}</Button>}
        {x.status !== 'redirected' && !x.answered_on && !closed && <Button size="sm" variant="outline" disabled={busy} onClick={() => act(() => call('set_recipient_status', { p_recipient: x.id, p_status: 'redirected' }))}>{t('pd.redirected')}</Button>}
        {x.status !== 'in_repair' && !closed && <Button size="sm" variant="outline" disabled={busy} onClick={() => set('in_repair')}>{t('pd.repair')}</Button>}
        {!portal && x.status === 'resolved' && <Button size="sm" disabled={busy} onClick={() => set('fix_confirmed')}><Icon name="check" />{t('pd.confirmFix')}</Button>}
        {!portal && (closed || x.status === 'unresolved') && <Button size="sm" variant="outline" disabled={busy} onClick={() => set('reopened')}>{t('pd.reopen')}</Button>}
        {!closed && <Button size="sm" variant="outline" disabled={busy} onClick={() => set('resolved')}><Icon name="check" />{t('pd.solved')}</Button>}
        {!portal && x.overdue && !x.has_followup && <Link href={`/petitii/${number}?revenire=${x.id}`} className={buttonVariants({ size: 'sm' })}>{t('pd.followup')}</Link>}
        {!portal && !closed && x.status !== 'unresolved' && (x.answered_on || x.overdue) && <Button size="sm" variant="outline" disabled={busy} onClick={() => act(() => call('set_recipient_status', { p_recipient: x.id, p_status: 'unresolved' }))}>{t('pd.unsolved')}</Button>}
      </div>{error && <Notice tone="error">{error}</Notice>}
    </div>);
}
export function RecipientFacts({ x, locale }: { x: PetitionRecipient; locale: Locale }) {
  const t = translator(locale), self = x.channel === 'self', rows: [string, string][] = [
    ...(self ? [[t('pd.how'), t('pd.selfFiled')], [t('pd.filedOn'), x.sent_at ? fmtDate(x.sent_at, locale) : t('pd.notFiled')]] as [string, string][] : [[t('pd.sentTo'), x.actual_to ?? x.to_email ?? '–'], [t('pd.sentOn'), x.sent_at ? fmtDateTime(x.sent_at, locale) : '–'], [t('pd.delivery'), x.delivered_at ? fmtDateTime(x.delivered_at, locale) : t('pd.notYet')]] as [string, string][]),
    [t('r.regno'), x.registration_no ?? t('r.none')], [t('pd.regDate'), x.registered_on ? fmtDate(x.registered_on, locale) : '–'],
    [t('pd.due'), x.due_on ? `${fmtDate(x.due_on, locale)}${!x.answered_on && x.days_left !== null && x.days_left >= 0 ? ` (${x.days_left} ${t('pd.left')})` : ''}` : t(x.regime === 'operator' ? 'pd.dueOperator' : 'pd.noDue')], ...(x.extended ? [[t('pd.extended'), `${x.extension_days ?? ''} ${t('pd.days')}`] as [string, string]] : []), ...(x.fix_due_on ? [[t('pd.fixDue'), fmtDate(x.fix_due_on, locale)] as [string, string]] : [])];
  return <dl className="divide-y divide-line">{rows.map(([k, v]) => <div key={k} className="grid gap-x-4 py-1.5 sm:grid-cols-[14rem_1fr]"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}</dl>;
}
/** Cât a trecut din termenul legal. Culoarea este dublată de text. */
function DeadlineBar({ x, locale }: { x: PetitionRecipient; locale: Locale }) {
  const t = translator(locale); if (!x.due_on || !x.registered_on || x.answered_on || x.days_left === null || ['resolved', 'fix_confirmed', 'unresolved'].includes(x.status)) return null;
  const total = Math.max(1, (Date.parse(x.due_on) - Date.parse(x.registered_on)) / 86_400_000), pct = Math.min(100, Math.max(0, 100 * (1 - x.days_left / total))), late = x.days_left < 0, near = !late && x.days_left <= 5;
  return <div><p className={cn('font-semibold', late && 'text-danger')}>{late ? `${t('ps.overdue')}: ${-x.days_left} ${t('pd.days')}` : `${x.days_left} ${t('pd.left')}`}</p><div className="mt-1 h-3 overflow-hidden rounded-full bg-sunken" role="img" aria-label={`${Math.round(pct)}%`}><div className={cn('h-full', late ? 'bg-danger' : near ? 'bg-[#c77700]' : 'bg-brand')} style={{ width: `${pct}%` }} /></div></div>;
}
type Step = { key: 'reported' | 'generated' | 'sent' | 'redirected' | 'registered' | 'in_review' | 'overdue' | 'answered' | 'reopened' | 'in_repair' | 'resolved' | 'fix_confirmed'; at: string | null; done: boolean; bad?: boolean };
/** Etapele unei petiții la o instituție. Redirecționarea, depășirea termenului și redeschiderea apar numai dacă s-au întâmplat. */
export function stepsOf(x: PetitionRecipient, p: Petition): Step[] {
  const h = (p.history ?? []).filter((e) => e.recipient_id === x.id), last = (s: string) => h.filter((e) => e.status === s).map((e) => e.at).sort().at(-1) ?? null, again = last('reopened');
  const after = (s: string) => { const at = last(s); return at && (!again || at > again) ? at : null; }, solved = x.resolved_on ? after('resolved') ?? x.resolved_on : null, sure = x.status === 'fix_confirmed';
  return [{ key: 'reported', at: p.report.created_at, done: true }, { key: 'generated', at: p.created_at, done: true }, { key: 'sent', at: x.sent_at, done: !!x.sent_at }, ...(last('redirected') ? [{ key: 'redirected' as const, at: last('redirected'), done: true }] : []),
    { key: 'registered', at: x.registered_on, done: !!x.registration_no && !!x.registered_on }, { key: 'in_review', at: last('in_review'), done: !!last('in_review') || !!x.answered_on }, ...(x.overdue ? [{ key: 'overdue' as const, at: x.due_on, done: true, bad: true }] : []),
    { key: 'answered', at: x.answered_on, done: !!x.answered_on }, ...(again ? [{ key: 'reopened' as const, at: again, done: true, bad: true }] : []), { key: 'in_repair', at: after('in_repair'), done: !!after('in_repair') || !!solved }, { key: 'resolved', at: solved, done: !!solved }, { key: 'fix_confirmed', at: sure ? last('fix_confirmed') : null, done: sure }];
}
function Steps({ x, p, locale }: { x: PetitionRecipient; p: Petition; locale: Locale }) {
  const t = translator(locale);
  return <ol aria-label={t('pd.steps')} className="ml-3 border-l-2 border-line">{stepsOf(x, p).map((s) => <li key={s.key} className="relative flex min-h-9 flex-wrap items-center gap-x-3 pl-6"><span aria-hidden className={cn('absolute -left-[0.8rem] grid size-6 place-items-center rounded-full border-2', s.bad ? 'border-danger bg-danger text-surface' : s.done ? 'border-brand bg-brand text-surface' : 'border-line bg-surface')}>{s.done && <Icon name={s.bad ? 'clock' : 'check'} className="size-3.5" />}</span>
    <span className={s.bad ? 'font-semibold text-danger' : s.done ? 'font-semibold' : 'text-muted'}>{t(`st.${s.key}`)}<span className="sr-only">{s.done ? '' : ` (${t('pd.notYetStep')})`}</span></span>{s.done && s.at && <span className="num text-muted">{fmtDate(s.at, locale)}</span>}</li>)}</ol>;
}
/** Depunerea de către petiționar. Linkul către formular nu schimbă nimic: petiția devine „depusă” numai după confirmare. */
function SelfFiling({ x, p, locale }: { x: PetitionRecipient; p: Petition; locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, doing } = useAction(locale), [copied, setCopied] = useState(''), [v, setV] = useState({ date: today(), no: '', on: '' }), [file, setFile] = useState<File | null>(null);
  const open = (x.channel === 'self' && x.status === 'approved') || x.status === 'failed', docs = p.documents?.filter((d) => d.recipient_id === x.id) ?? [], pdf = docs.find((d) => d.kind === 'petition'), late = x.channel === 'self' && !!x.sent_at && !docs.some((d) => d.kind === 'proof');
  const extra = p.documents?.filter((d) => d.kind === 'attachment') ?? [], annexes = !!p.report.cover_path || extra.length > 0, note = pick(locale, x.filing_note ?? '', x.filing_note_hu ?? ''), line = buttonVariants({ variant: 'outline', className: 'w-full' });
  const save = () => doing(open ? 'op.filed' : 'op.file', open ? 'ok.filed' : 'ok.file')(async () => { const f = new FormData(); f.set('recipient', x.id); if (open) { f.set('date', v.date); f.set('no', v.no); f.set('registered', v.no ? v.on : ''); } if (file) f.set('file', file.type.startsWith('image/') ? new File([await compress(file, 2000)], file.name) : file); await post(`/api/petitions/${p.number}/filed`, f); router.refresh(); });
  const copy = (k: string, text: string) => navigator.clipboard.writeText(text).then(() => setCopied(k), () => {});
  const proof = <Field label={t('pd.proof')}><input type="file" accept="application/pdf,image/*" className="min-h-12 w-full" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>;
  if (!open) return late ? <details><summary className="min-h-11 cursor-pointer font-semibold text-brand-ink">{t('pd.addProof')}</summary><form method="post" className="space-y-3 pb-2" onSubmit={(e) => { e.preventDefault(); save(); }}>{proof}<p className="text-muted">{t('pd.private')}</p>{error && <Notice tone="error">{error}</Notice>}<Button type="submit" disabled={busy || !file}>{t('common.add')}</Button></form></details> : null;
  return <div className="space-y-4 rounded-lg bg-sunken p-4"><p className="font-semibold">{t(x.status === 'failed' ? 'pd.failedHelp' : x.method === 'pdf' || !x.form ? 'pd.pdfHelp' : 'pd.formHelp')}</p>{note && x.form && x.method !== 'pdf' && <p>{note}</p>}{x.address && <p>{t('pd.desk')}: {x.address}</p>}
    <div className="grid gap-2 sm:grid-cols-2"><Button variant="outline" className="w-full" onClick={() => copy('s', x.subject)}>{t(copied === 's' ? 'pt.copied' : 'pd.copySubject')}</Button><Button variant="outline" className="w-full" onClick={() => copy('b', `Către ${x.institution}\n\n${x.body}`)}>{t(copied === 'b' ? 'pt.copied' : 'pd.copyText')}</Button>
      {pdf && <a className={line} href={`/api/petitions/doc/${pdf.id}`} download={pdf.name}><Icon name="file-pdf" />{t('pd.getPdf')}</a>}{annexes ? <a className={line} href={`/api/petitions/${p.number}/annexes`} download><Icon name="download-simple" />{t('pd.getAnnexes')}</a> : <p className="flex min-h-12 items-center justify-center text-muted">{t('pd.noAnnexes')}</p>}
      {x.form && <a className={cn(line, 'sm:col-span-2')} href={x.form} target="_blank" rel="noopener noreferrer"><Icon name="link" />{t('pt.form')}</a>}</div>
    {pdf && x.form && x.method !== 'pdf' && <section className="space-y-2 rounded-lg border border-line bg-surface p-3"><h3 className="font-display font-semibold">{t('pd.attachTitle')}</h3><ol className="list-decimal space-y-1 pl-5"><li>{t('pd.attach1')}</li><li>{t('pd.attach2')} <strong className="break-all">{pdf.name}</strong></li></ol><p className="text-muted">{t('pd.attachNote')}</p>
      {extra.length > 0 && <><p>{t('pd.attachExtra')}</p><ul>{extra.map((d) => <li key={d.id}><a className="text-link inline-flex min-h-11 items-center break-all" href={`/api/petitions/doc/${d.id}`} download={d.name}>{d.name}</a></li>)}</ul></>}</section>}
    <form method="post" className="space-y-3 border-t border-line pt-4" onSubmit={(e) => { e.preventDefault(); save(); }}><p>{t('pd.notSent')}</p><Field label={t('pd.filedOn')}><Input type="date" required min={p.created_at.slice(0, 10)} max={today()} value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></Field>
      <Field label={t('pd.regOptional')}><Input maxLength={60} value={v.no} onChange={(e) => setV({ ...v, no: e.target.value, on: v.on || v.date })} /></Field>{v.no && <Field label={t('pd.regDate')}><Input type="date" required min={p.created_at.slice(0, 10)} max={today()} value={v.on} onChange={(e) => setV({ ...v, on: e.target.value })} /></Field>}{proof}
      {error && <Notice tone="error">{error}</Notice>}<Button type="submit" className="w-full" disabled={busy}><Icon name="check" />{t('pd.filed')}</Button></form></div>;
}
function PublishResponse({ s, p, locale }: { s: NonNullable<Petition['responses']>[number]; p: Petition; locale: Locale }) {
  const t = translator(locale), { busy, error, doing } = useAction(locale), [text, setText] = useState(() => redact(s.body ?? '', p.who ?? {})), [ok, setOk] = useState(false), [done, setDone] = useState(false);
  if (done) return <Notice>{t('pd.pubDone')}</Notice>;
  return <details><summary className="min-h-11 cursor-pointer font-semibold text-brand-ink">{t('pd.publish')}</summary><form method="post" className="space-y-3 pb-2" onSubmit={(e) => { e.preventDefault(); doing('op.send', 'ok.review')(async () => { await call('submit_public_response', { p_response: s.id, p_text: text }); setDone(true); }); }}><p className="text-muted">{t('pd.pubHelp')}</p><Field label={t('pd.pubText')}><Textarea rows={8} required minLength={20} value={text} onChange={(e) => setText(e.target.value)} /></Field>
    <label className="flex items-start gap-3"><input type="checkbox" required className="mt-1 size-6 shrink-0 accent-(--brand)" checked={ok} onChange={(e) => setOk(e.target.checked)} />{t('pd.pubCheck')}</label>{error && <Notice tone="error">{error}</Notice>}<Button type="submit" disabled={busy || !ok}>{t('pd.pubSend')}</Button></form></details>;
}
export function PetitionDetail({ p, locale }: { p: Petition; locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, doing } = useAction(locale), retry = p.recipients.some((x) => x.channel !== 'self' && (x.status === 'failed' || x.status === 'sending' || x.status === 'approved')) || p.recipients.some((x) => x.channel === 'self' && x.status === 'approved' && !p.documents?.some((d) => d.kind === 'petition' && d.recipient_id === x.id));
  const send = () => doing('op.petitionSend', sentKey)(async () => { const x = await post<Sent>(`/api/petitions/${p.number}/send`, {}); router.refresh(); return x; });
  return (
    <div className="space-y-6">
      {p.collecting && <Card className="space-y-3"><p className="font-display text-lg"><strong className="text-3xl font-extrabold">{p.signatures}</strong> {t(p.signatures === 1 ? 'pt.signature1' : 'pt.signatures')}</p><div className="flex flex-wrap gap-2"><Link className={buttonVariants({ variant: 'outline' })} href={`/petitii/colectiva/${p.number}`}><Icon name="share-network" />{t('pt.public')}</Link><Button disabled={busy} onClick={send}><Icon name="paper-plane-tilt" />{t('pt.collectSend')}</Button></div></Card>}
      {!p.collecting && retry && <Button disabled={busy} onClick={send}>{t('pd.retry')}</Button>}{error && <Notice tone="error">{error}</Notice>}
      {p.recipients.map((x) => (
        <Card key={x.id} className="space-y-3"><div><h2>{x.institution}</h2><p className={x.overdue || x.status === 'failed' ? 'font-semibold text-danger' : 'font-semibold text-brand-ink'}>{t(x.overdue ? 'ps.overdue' : x.channel === 'self' && x.status === 'approved' ? 'ps.toFile' : `ps.${x.status}`)}</p></div>
          <ul>{p.documents?.filter((d) => d.recipient_id === x.id).map((d) => <li key={d.id}><a className="text-link inline-flex min-h-11 items-center gap-2" href={`/api/petitions/doc/${d.id}`} target="_blank" rel="noopener"><Icon name="file-pdf" />{d.name}</a></li>)}</ul>
          {!p.collecting && <><DeadlineBar x={x} locale={locale} /><SelfFiling x={x} p={p} locale={locale} /><Steps x={x} p={p} locale={locale} /></>}{x.trader && <p>{t('pt.firm')}: <strong>{x.trader}</strong></p>}<RecipientFacts x={x} locale={locale} />
          <details><summary className="min-h-11 cursor-pointer">{t('pt.text')}</summary><p className="font-semibold">{x.subject}</p><p className="whitespace-pre-line">{x.body}</p></details>
          <RecipientActions x={x} number={p.number} locale={locale} /></Card>))}
      {!!p.responses?.length && <section className="space-y-3"><h2>{t('pd.responses')}</h2>{p.responses.map((s) => <Card key={s.id} className="space-y-2"><p className="text-muted">{fmtDateTime(s.received_at, locale)}{s.from_email && `, ${s.from_email}`}</p>{s.subject && <p className="font-semibold">{s.subject}</p>}{s.body && <p className="max-h-72 overflow-y-auto whitespace-pre-line">{s.body}</p>}
        {s.confirmed ? p.mode === 'live' && s.recipient_id && s.body && <PublishResponse s={s} p={p} locale={locale} /> : <ConfirmResponse s={s} p={p} locale={locale} />}</Card>)}</section>}
      {p.documents?.some((d) => d.kind === 'attachment') && <section><h2>{t('at.title')}</h2><ul>{p.documents.filter((d) => d.kind === 'attachment').map((d) => <li key={d.id}><a className="text-link inline-flex min-h-11 items-center gap-2 break-all" href={`/api/petitions/doc/${d.id}`} target="_blank" rel="noopener">{d.name}</a></li>)}</ul></section>}
      <section><h2 className="mb-3">{t('r.history')}</h2><ol className="ml-2 space-y-3 border-l-2 border-line pl-5">{p.history?.map((h, i) => <li key={i}><p className="font-semibold">{t(`ps.${h.status}`)}{h.recipient_id && p.recipients.length > 1 && <span className="font-normal"> {p.recipients.find((x) => x.id === h.recipient_id)?.institution}</span>}</p><p className="text-muted">{fmtDateTime(h.at, locale)}, {t(`actor.${h.actor}`)}</p>{h.note && <p>{h.note}</p>}</li>)}</ol></section>
    </div>);
}
function ConfirmResponse({ s, p, locale }: { s: NonNullable<Petition['responses']>[number]; p: Petition; locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, doing } = useAction(locale), [to, setTo] = useState(s.recipient_id ?? p.recipients[0]!.id), [no, setNo] = useState(s.suggested_no ?? ''), [date, setDate] = useState(s.suggested_date ?? ''), [fix, setFix] = useState(s.suggested_fix_on ?? ''), [answer, setAnswer] = useState(false);
  return <form method="post" className="space-y-2 border-t border-line pt-3" onSubmit={(e) => { e.preventDefault(); doing('op.save', 'ok.save')(async () => {
    const x = p.recipients.find((r) => r.id === to)!; if (no && date && ['sent', 'delivered', 'redirected'].includes(x.status)) await call('set_registration', { p_recipient: to, p_no: no, p_date: date });
    if (answer) await call('set_recipient_status', { p_recipient: to, p_status: 'answered' }); await call('confirm_response', { p_response: s.id, p_recipient: to, p_fix: fix || null }); router.refresh(); }); }}>
    {(s.suggested_no || s.suggested_date) && <p>{t('pd.found')}</p>}
    {p.recipients.length > 1 && <select aria-label={t('pt.to')} className="min-h-12 w-full rounded-lg border-2 border-line bg-surface px-3" value={to} onChange={(e) => setTo(e.target.value)}>{p.recipients.map((x) => <option key={x.id} value={x.id}>{x.institution}</option>)}</select>}
    <div className="grid grid-cols-2 gap-2"><Field label={t('r.regno')}><Input value={no} onChange={(e) => setNo(e.target.value)} /></Field><Field label={t('pd.regDate')}><Input type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} /></Field></div>
    <Field label={t('pd.fixDue')}><Input type="date" value={fix} onChange={(e) => setFix(e.target.value)} /></Field>
    <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-6 accent-(--brand)" checked={answer} onChange={(e) => setAnswer(e.target.checked)} />{t('ps.answered')}</label>{error && <Notice tone="error">{error}</Notice>}<Button type="submit" disabled={busy}>{t('pd.confirmResp')}</Button></form>;
}
export function SignForm({ email, saved, google, number, signed, mine, count, locale }: { email: string; saved: SavedDetails | null; google: string; number: string; signed: boolean; mine: boolean; count: number; locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, doing } = useAction(locale), [who, setWho] = useState<Details>(saved ? fromSaved(saved) : { ...emptyDetails, name: google }), [ok, setOk] = useState(false), [n, setN] = useState(count);
  if (signed) return <div className="space-y-2"><Notice>{t('pt.signed')} ({n})</Notice>{!mine && <Button variant="ghost" disabled={busy} onClick={() => doing('op.save', 'ok.unsign')(async () => { await call('unsign_petition', { p_number: number }); router.refresh(); })}>{t('pt.unsign')}</Button>}</div>;
  return <form method="post" className="space-y-3" onSubmit={(e) => { e.preventDefault(); doing('op.sign', 'ok.sign')(async () => { setN(await call<number>('sign_petition', { p_number: number, p_name: who.name, p_address: fullAddress(who) })); router.refresh(); }); }}>
    <IdentityFields value={who} onChange={setWho} email={email} google={saved ? undefined : google} locale={locale} phone={false} />
    <label className="flex items-start gap-3"><input type="checkbox" required className="mt-1 size-6 shrink-0 accent-(--brand)" checked={ok} onChange={(e) => setOk(e.target.checked)} />{t('pt.signConsent')}</label>{error && <Notice tone="error">{error}</Notice>}<Button type="submit" className="w-full" disabled={busy || !ok || !isFilled(who)}>{t('pt.sign')}</Button></form>;
}
export function DepartmentSelect({ x, options }: { x: PetitionRecipient; options: { id: string; name: string }[] }) {
  const { error, doing } = useAction('ro'), [v, setV] = useState(x.department_id ?? '');
  return options.length > 0 && <Field label="Compartiment responsabil"><select className="min-h-12 w-full rounded-lg border-2 border-line bg-surface px-3" value={v} onChange={(e) => { const d = e.target.value; doing('op.save', 'ok.save')(async () => { await call('assign_department', { p_recipient: x.id, p_department: d || null }); setV(d); }); }}><option value="">Nealocat</option>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>{error && <Notice tone="error">{error}</Notice>}</Field>;
}
