'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { errorKey, translator, type Locale, type MsgKey } from '@/lib/i18n/messages';
import type { PetitionContent } from '@/lib/petitions/content';
import type { Method, Plan, PlanRecipient } from '@/lib/petitions/text';
import type { ReportDetail } from '@/lib/types';
import { browserClient } from '@/lib/supabase/browser';
import { fmtDate } from '@/lib/util';
import { call, compress, post, useAction } from './client';
import { go } from './feedback-store';
import { emptyDetails, fromSaved, fullAddress, IdentityFields, isFilled, saveDetails, type Details, type SavedDetails } from './Identity';
import { Spinner } from './Button';
import { SkeletonList } from './Skeleton';
import { Button, buttonVariants, Card, Field, Icon, Input, Notice, Textarea } from './ui';

/** Datele personale rămân în filă până la trimitere; textele se salvează ca ciornă în cont, fără nume, adresă sau telefon. */
const read = (k: string) => { try { return JSON.parse(sessionStorage.getItem(k) ?? 'null'); } catch { return null; } };
const keep = (k: string, v: unknown) => { try { if (v) sessionStorage.setItem(k, JSON.stringify(v)); else sessionStorage.removeItem(k); } catch { /* stocare indisponibilă */ } };

/** Ce a răspuns serverul. Confirmarea de trimitere apare numai dacă niciun email nu a eșuat. */
export interface Sent { number: string; sent: number; failed: number; prepared?: number }
export const sentKey = (x: Sent): MsgKey | undefined => (x.failed ? undefined : x.sent ? 'ok.petitionSent' : 'ok.petitionReady');

type Contents = Record<string, PetitionContent>;
export interface PetitionDraft { on: Record<string, boolean>; contents: Contents; details: string; how?: Record<string, Method>; firms?: Record<string, string> }
/** PDF-ul se deschide într-o filă nouă sau se descarcă. */
export async function openPdf(url: string, body: object, w: Window | null, download?: string) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) { w?.close(); throw new Error((await res.json().catch(() => null))?.error); }
  const href = URL.createObjectURL(await res.blob());
  if (download) { const a = document.createElement('a'); a.href = href; a.download = download; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(href), 60_000); } else if (w) w.location.href = href; else location.href = href;
}
/** Listă editabilă: un rând pentru fiecare punct. */
export function LinesField({ label, value, onChange, rows = 5 }: { label: string; value: string[]; onChange: (v: string[]) => void; rows?: number }) {
  const [v, setV] = useState(value.join('\n')), last = useRef(value);
  useEffect(() => { if (last.current !== value) { last.current = value; setV(value.join('\n')); } }, [value]);
  return <Field label={label}><Textarea lang="ro" rows={rows} value={v} onChange={(e) => { setV(e.target.value); const next = e.target.value.split('\n').map((x) => x.replace(/^\s*(\d+[.)]|[a-z]\)|-)\s*/, '').trim()).filter(Boolean); last.current = next; onChange(next); }} /></Field>;
}
const DANGER = ['public_safety', 'flood', 'dangerous_animals', 'manhole', 'dangerous_tree', 'pollution', 'building'];
export function PetitionWizard({ r, email, saved, google, locale, draft }: { r: ReportDetail; email: string; saved: SavedDetails | null; google: string; locale: Locale; draft: PetitionDraft | null }) {
  const t = translator(locale), router = useRouter(), { busy, error, setError, doing } = useAction(locale), key = useRef('');
  const [plan, setPlan] = useState<Plan | null>(null), [who, setWho] = useState<Details>(saved ? fromSaved(saved) : { ...emptyDetails, name: google }), [on, setOn] = useState<Record<string, boolean>>({}), [contents, setContents] = useState<Contents>(draft?.contents ?? {}), [details, setDetails] = useState(draft?.details ?? '');
  const [ok, setOk] = useState(false), [collective, setCollective] = useState(false), [how, setHow] = useState<Record<string, Method>>(draft?.how ?? {}), [firms, setFirms] = useState<Record<string, string>>(draft?.firms ?? {}), [buyer, setBuyer] = useState<Record<string, boolean | undefined>>({}), [store, setStore] = useState(!!saved);
  const whoKey = `h360-draft:${email}:who`, identity = useRef<HTMLFieldSetElement>(null), docs = useRef<HTMLElement>(null);
  useEffect(() => {
    key.current = crypto.randomUUID(); const w = read(whoKey) as Details | null;
    if (w && (!saved || isFilled({ ...emptyDetails, ...w }))) setWho({ ...emptyDetails, ...w });
    fetch(`/api/petitions/plan?report=${r.id}`).then(async (x) => { const j = await x.json(); if (!x.ok) throw new Error(j?.error); return j as Plan; }).then((p) => {
      setPlan(p); const sure = p.recipients.filter((x) => x.role === 'primary' && x.certainty !== 'low' && !x.already), first = sure.some((x) => x.email) ? sure.filter((x) => x.email) : sure.slice(0, 1);   // secundarii și cei nesiguri se aleg manual
      setOn(Object.fromEntries(p.recipients.map((x) => [x.institution_id, !x.already && (draft?.on?.[x.institution_id] ?? first.includes(x))])));
    }).catch((e) => setError(t(errorKey(e.message))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (plan) keep(whoKey, who); }, [plan, who, whoKey]);
  // Ciornă „În redactare”, salvată la o secundă după ultima modificare.
  useEffect(() => {
    if (!plan || !Object.keys(contents).length) return;
    const h = setTimeout(async () => { const db = browserClient(), { data } = await db.auth.getUser(); if (data.user) await db.from('petition_drafts').upsert({ user_id: data.user.id, report_id: r.id, content: { on, contents, details, how, firms }, updated_at: new Date().toISOString() }); }, 1000);
    return () => clearTimeout(h);
  }, [plan, on, contents, details, how, firms, r.id]);
  if (!plan) return error ? <Notice tone="error">{error}</Notice> : <div className="space-y-4"><p role="status" className="flex items-center gap-2 font-semibold"><Spinner className="text-brand-ink" />{t('pt.finding')}</p><SkeletonList n={3} /></div>;
  const danger = DANGER.includes(r.category), chosen = plan.recipients.filter((x) => on[x.institution_id]), ready = chosen.length > 0 && chosen.every((x) => contents[x.institution_id]), filled = isFilled(who), method = (x: PlanRecipient): Method => (x.methods.includes(how[x.institution_id]!) ? how[x.institution_id]! : x.methods[0]!), part = (x: PlanRecipient) => ({ institution_id: x.institution_id, content: contents[x.institution_id], method: method(x), ...(x.regime === 'consumer' ? { trader: firms[x.institution_id] ?? '' } : {}) }), person = { name: who.name, address: fullAddress(who), phone: who.phone };
  const generate = () => doing('op.petitionGen', 'ok.petitionGen')(async () => {
    if (!chosen.length) throw new Error('H360:RECIPIENTS'); const buy = chosen.filter((x) => x.regime === 'consumer'); if (buy.some((x) => !buyer[x.institution_id] || (firms[x.institution_id]?.trim().length ?? 0) < 3)) throw new Error('H360:CONSUMER');
    const made = await post<Contents>('/api/petitions/draft', { report: r.id, institutions: chosen.map((x) => x.institution_id), details, traders: Object.fromEntries(buy.map((x) => [x.institution_id, firms[x.institution_id]!.trim()])) }); setContents({ ...contents, ...made }); setOk(false); setTimeout(() => docs.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  });
  const pdf = (list: PlanRecipient[], download?: boolean) => {
    if (!filled) { setError(t('e.PETITIONER')); identity.current?.scrollIntoView({ behavior: 'smooth' }); identity.current?.querySelector('input')?.focus({ preventScroll: true }); return; }
    const w = download ? null : window.open('', '_blank');   // deschis în gestul utilizatorului, altfel telefonul îl blochează
    return doing('op.pdf', download ? 'ok.pdf' : undefined)(() => openPdf('/api/petitions/preview', { report: r.id, ...person, recipients: list.map(part) }, w, download ? `petitie-${r.public_id}.pdf` : undefined));
  };
  const send = () => doing(chosen.some((x) => method(x) === 'email') && !collective ? 'op.petitionSend' : 'op.petitionPrep', (x: Sent) => (collective ? 'ok.petitionCommon' : sentKey(x)))(async () => {
    if (store) await saveDetails(who);
    const x = await post<Sent>('/api/petitions', { report: r.id, ...person, key: key.current, collective, approved: true, recipients: chosen.map(part) });
    go(router, `/petitii/${x.number}`); return x;
  });
  return (
    <form method="post" className="space-y-8" onSubmit={(e) => { e.preventDefault(); if (!ready) return setError(t('e.RECIPIENTS')); send(); }}>
      {plan.mode === 'sandbox' && <Notice><strong>{t('pt.sandbox')}</strong></Notice>}
      {plan.road && <Card><h2>{t('pt.road')}{plan.road.ref || plan.road.name ? `: ${[plan.road.ref, plan.road.name].filter(Boolean).join(', ')}` : ''}</h2><p>{plan.road.explanation} <span className="text-muted">({t(`cert.${plan.road.certainty}` as 'cert.high')}, OpenStreetMap)</span></p></Card>}
      {danger && <Notice tone="error"><a href="tel:112" className="underline">{t('danger.112')}</a> {t('danger.note')}</Notice>}
      {plan.road_dependent && (!plan.road || ['unknown', 'private'].includes(plan.road.administrator)) ? <Notice tone="error">{t('pt.roadUnknown')}</Notice> : plan.needs_verification && <Notice tone="error">{t('pt.verify')}</Notice>}
      <fieldset className="space-y-3"><legend className="font-display text-xl font-semibold">{t(plan.needs_verification ? 'pt.to' : 'pt.identified')}</legend><p className="text-muted">{t('pt.toHelp')}</p>
        {plan.recipients.map((x) => { const off = x.already; return (
          <div key={x.institution_id} className={`rounded-lg border-2 bg-surface p-4 ${on[x.institution_id] ? 'border-brand-ink' : 'border-line'}`}>
            <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 size-6 shrink-0 accent-(--brand)" disabled={off} checked={!!on[x.institution_id]} onChange={(e) => { setOn({ ...on, [x.institution_id]: e.target.checked }); if (e.target.checked && buyer[x.institution_id] === false) setBuyer({ ...buyer, [x.institution_id]: undefined }); }} />
              <span><strong className="font-display text-lg leading-tight">{x.name}</strong>{x.department && <span className="block">{x.department}</span>}<span className="block text-muted">{t(x.role === 'primary' ? 'pt.primary' : 'pt.secondary')}, {t(`cert.${x.certainty}`)}</span></span></label>
            <p className="mt-2"><strong>{t('pt.why')}</strong> {x.reason}</p>{x.competences && <details><summary className="flex min-h-11 cursor-pointer items-center text-brand-ink">{t('pt.about')}</summary><div className="space-y-1 pb-2"><p>{x.competences}</p>{x.address && <p className="text-muted">{x.address}</p>}{x.phone && <p><a className="text-link" href={`tel:${x.phone.replace(/[^+\d]/g, '')}`}>{x.phone}</a></p>}{x.website && <p><a className="text-link" href={x.website} target="_blank" rel="noopener noreferrer">{x.website.replace(/^https?:\/\//, '')}</a></p>}</div></details>}
            {x.email ? <p className="text-muted">{x.email}. <a className="text-link" href={x.email_source ?? '#'} target="_blank" rel="noopener noreferrer">{t('pt.source')} {x.email_verified_on && fmtDate(x.email_verified_on, locale)}</a></p> : <p className="rounded-lg bg-sunken px-3 py-2">{t(x.methods.includes('form') ? 'pt.selfForm' : 'pt.selfOnly')}</p>}
            {x.already && <p className="font-semibold">{t('pt.already')}</p>}{x.others > 0 && <p>{x.others} {t('pt.others')}</p>}
            {buyer[x.institution_id] === false && <p className="mt-2 font-semibold">{t('pt.notConsumer')}</p>}
            {on[x.institution_id] && x.regime === 'consumer' && <fieldset className="mt-3 space-y-3 rounded-lg bg-sunken p-3"><legend className="sr-only">{t('pt.consumerAsk')}</legend><p className="font-semibold">{t('pt.consumerAsk')}</p>
              <div className="flex gap-2">{([true, false] as const).map((v) => <label key={String(v)} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg border-2 border-line bg-surface px-3 has-checked:border-brand-ink"><input type="radio" className="size-5 accent-(--brand)" name={`buyer-${x.institution_id}`} checked={buyer[x.institution_id] === v} onChange={() => { setBuyer({ ...buyer, [x.institution_id]: v }); if (!v) setOn({ ...on, [x.institution_id]: false }); }} />{t(v ? 'common.yes' : 'common.no')}</label>)}</div>
              {buyer[x.institution_id] && <Field label={t('pt.firm')}><Input lang="ro" maxLength={160} value={firms[x.institution_id] ?? ''} onChange={(e) => { setFirms({ ...firms, [x.institution_id]: e.target.value }); if (contents[x.institution_id]) setContents(Object.fromEntries(Object.entries(contents).filter(([k]) => k !== x.institution_id))); }} /></Field>}</fieldset>}
            {x.regime === 'operator' && <p className="mt-2">{t('pt.operator')}</p>}
            {on[x.institution_id] && x.methods.length > 1 && <fieldset className="mt-3 space-y-1"><legend className="font-semibold">{t('pt.how')}</legend>{x.methods.map((m) => <label key={m} className="flex min-h-11 items-center gap-3"><input type="radio" className="size-5 shrink-0 accent-(--brand)" name={`how-${x.institution_id}`} checked={method(x) === m} onChange={() => setHow({ ...how, [x.institution_id]: m })} />{t(`how.${m}`)}</label>)}</fieldset>}
          </div>); })}
      </fieldset>
      <section className="space-y-3"><Field label={t('pt.details')}><Textarea lang="ro" rows={3} maxLength={1500} value={details} placeholder={t('pt.detailsPh')} onChange={(e) => setDetails(e.target.value)} /></Field><p className="text-muted">{t('pt.detailsHelp')}</p>
        <Button className="min-h-14 w-full font-display text-lg" variant={ready ? 'outline' : 'default'} disabled={busy || !chosen.length} onClick={generate}><Icon name="sparkle" />{t(ready ? 'pt.regenerate' : 'pt.generate')}</Button>{ready && <p className="text-muted">{t('pt.regenHelp')}</p>}</section>
      {ready && <>
        <section ref={docs} className="scroll-mt-20 space-y-3"><h2>{t('pt.texts')}</h2><p className="text-muted">{t('pt.textsHelp')}</p>{chosen.map((x) => <ContentEditor key={x.institution_id} x={x} open={chosen.length === 1} value={contents[x.institution_id]!} onChange={(c) => setContents((all) => ({ ...all, [x.institution_id]: c }))} onPdf={() => pdf([x])} busy={busy} locale={locale} />)}</section>
        <Attachments report={r.id} locale={locale} />
        <fieldset ref={identity} className="scroll-mt-24 space-y-3"><legend className="font-display text-xl font-semibold">{t('pt.who')}</legend><p className="text-muted">{t('pt.whoHelp')}</p>
          <IdentityFields value={who} onChange={setWho} email={email} google={saved ? undefined : google} locale={locale} />
          <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 size-6 shrink-0 accent-(--brand)" checked={store} onChange={(e) => setStore(e.target.checked)} /><span><strong>{t(saved ? 'id.update' : 'id.store')}</strong><span className="block text-muted">{t('id.storeHelp')}</span></span></label></fieldset>
        <div className="grid gap-2 sm:grid-cols-2"><Button variant="outline" className="min-h-14" disabled={busy} onClick={() => pdf(chosen)}><Icon name="file-pdf" />{t('pt.preview')}{chosen.length > 1 && ` (${chosen.length})`}</Button><Button variant="outline" className="min-h-14" disabled={busy} onClick={() => pdf(chosen, true)}><Icon name="file-pdf" />{t('pt.download')}</Button></div>
        <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 size-6 shrink-0 accent-(--brand)" checked={collective} onChange={(e) => setCollective(e.target.checked)} /><span><strong>{t('pt.collective')}</strong><span className="block text-muted">{t('pt.collectiveHelp')}</span></span></label>
        <div className="space-y-3">{chosen.some((x) => method(x) === 'email') && <p>{t('pt.sends')}</p>}{chosen.some((x) => method(x) !== 'email') && <p>{t('pt.selfNext')}</p>}<label className="flex items-start gap-3"><input type="checkbox" required className="mt-1 size-6 shrink-0 accent-(--brand)" checked={ok} onChange={(e) => setOk(e.target.checked)} />{t('pt.approve')}</label></div></>}
      {error && <Notice tone="error">{error}</Notice>}
      {ready && <Button type="submit" className="min-h-16 w-full font-display text-lg" disabled={busy || !ok || !filled}><Icon name="paper-plane-tilt" />{t(collective ? 'pt.startCollect' : chosen.every((x) => method(x) !== 'email') ? 'pt.ctaSelf' : 'pt.cta')}</Button>}
    </form>
  );
}
type Attached = { id: string; name: string; size: number };
function Attachments({ report, locale }: { report: string; locale: Locale }) {
  const t = translator(locale), { busy, error, doing } = useAction(locale), [list, setList] = useState<Attached[]>([]);
  useEffect(() => { call<Attached[]>('my_attachments', { p_report: report }).then(setList, () => {}); }, [report]);
  const add = (files: FileList | null) => doing('op.file', 'ok.file')(async () => { for (const f of [...(files ?? [])]) { const d = new FormData(); d.set('report', report); d.set('file', f.type.startsWith('image/') ? new File([await compress(f, 2000)], f.name) : f); setList(await post<Attached[]>('/api/petitions/attachments', d)); } });
  return <section className="space-y-2"><h2>{t('at.title')}</h2><p className="text-muted">{t('at.help')}</p>{list.length > 0 && <ul className="divide-y divide-line">{list.map((a) => <li key={a.id} className="flex items-center justify-between gap-3 py-1"><span className="min-w-0 break-all">{a.name} <span className="text-muted">{Math.max(1, Math.round(a.size / 1024))} KB</span></span><Button size="sm" variant="ghost" disabled={busy} aria-label={`${t('common.delete')}: ${a.name}`} onClick={() => doing('op.remove', 'ok.remove')(async () => { await post('/api/petitions/attachments', { id: a.id }, 'DELETE'); setList(list.filter((x) => x.id !== a.id)); })}><Icon name="trash" /></Button></li>)}</ul>}
    {list.length < 5 && <label className={buttonVariants({ variant: 'outline', className: 'cursor-pointer' })}><Icon name="plus" />{t('at.add')}<input type="file" multiple accept="application/pdf,image/*" className="sr-only" disabled={busy} onChange={(e) => { add(e.target.files); e.target.value = ''; }} /></label>}{error && <Notice tone="error">{error}</Notice>}</section>;
}
function ContentEditor({ x, value: v, onChange, onPdf, open, busy, locale }: { x: PlanRecipient; value: PetitionContent; onChange: (c: PetitionContent) => void; onPdf: () => void; open: boolean; busy: boolean; locale: Locale }) {
  const t = translator(locale), up = (p: Partial<PetitionContent>) => onChange({ ...v, ...p });
  return <details open={open} className="rounded-lg border border-line bg-surface p-4"><summary className="min-h-11 cursor-pointer font-display font-semibold">{x.name}</summary><div className="mt-2 space-y-4">
    {v.ai && <Notice>{t('pt.aiNote')}</Notice>}
    <Field label={t('pt.object')}><Input lang="ro" minLength={5} maxLength={180} value={v.object} onChange={(e) => up({ object: e.target.value })} /></Field>
    <div><Field label={t('pt.department')}><Input lang="ro" minLength={3} maxLength={160} value={v.department} onChange={(e) => up({ department: e.target.value })} /></Field><p className="text-muted">{t('pt.departmentHelp')}</p></div>
    <Field label={t('pt.situation')}><Textarea lang="ro" rows={14} minLength={60} maxLength={6000} value={v.situation} onChange={(e) => up({ situation: e.target.value })} /></Field>
    <LinesField label={t('pt.risks')} value={v.risks} onChange={(risks) => up({ risks: risks.slice(0, 8) })} />
    <fieldset className="space-y-2"><legend className="font-semibold">{t('pt.legal')}</legend>{x.legals.length ? x.legals.map((l) => <label key={l.key} className="flex items-start gap-3"><input type="checkbox" className="mt-1 size-6 shrink-0 accent-(--brand)" checked={v.legal.includes(l.key)} onChange={(e) => up({ legal: e.target.checked ? [...v.legal, l.key] : v.legal.filter((k) => k !== l.key) })} /><span><strong>{l.citation}</strong><span className="block">{l.summary} <a className="text-link" href={l.url} target="_blank" rel="noopener noreferrer">{t('pt.official')}</a></span></span></label>) : <p>{t('pt.noLegal')}</p>}<p className="text-muted">{t('pt.legalHelp')}</p></fieldset>
    <LinesField label={t('pt.requests')} rows={9} value={v.requests} onChange={(requests) => up({ requests: requests.slice(0, 12) })} />
    <Button variant="outline" disabled={busy} onClick={onPdf}><Icon name="file-pdf" />{t('pt.preview')}</Button></div></details>;
}
