'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { errorKey, translator, type Locale } from '@/lib/i18n/messages';
import { compose, type Plan, type PlanRecipient } from '@/lib/petitions/text';
import type { ReportDetail } from '@/lib/types';
import { fmtDate } from '@/lib/util';
import { post, useAction } from './client';
import { Button, buttonVariants, Card, Field, Icon, Input, Notice, Textarea } from './ui';

/** Datele rămân numai în browser: până la închiderea filei, sau și după, dacă utilizatorul cere asta. */
const read = (s: () => Storage, k: string) => { try { return JSON.parse(s().getItem(k) ?? 'null'); } catch { return null; } };
const keep = (s: () => Storage, k: string, v: unknown) => { try { if (v) s().setItem(k, JSON.stringify(v)); else s().removeItem(k); } catch { /* stocare indisponibilă */ } };
const local = () => localStorage, session = () => sessionStorage;

export interface Followup { recipient: string; institution_id: string; registration_no: string; registered_on: string; due_on: string }
export function PetitionWizard({ r, email, locale, followup }: { r: ReportDetail; email: string; locale: Locale; followup: Followup | null }) {
  const t = translator(locale), router = useRouter(), { busy, error, run, setError } = useAction(locale), key = useRef('');
  const [plan, setPlan] = useState<Plan | null>(null), [who, setWho] = useState({ name: '', address: '' }), [on, setOn] = useState<Record<string, boolean>>({}), [texts, setTexts] = useState<Record<string, { subject: string; body: string }>>({});
  const [ok, setOk] = useState(false), [collective, setCollective] = useState(false), [copied, setCopied] = useState(''), [remember, setRemember] = useState(false);
  const whoKey = `h360-who:${email}`, draftKey = `h360-draft:${email}:${r.id}:${followup?.recipient ?? ''}`, identity = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    key.current = crypto.randomUUID();
    const saved = read(local, whoKey), draft = read(session, draftKey) as { who: typeof who; on: typeof on; texts: typeof texts } | null;
    if (saved) setRemember(true);
    const w = draft?.who?.name ? draft.who : saved; if (w) setWho({ name: String(w.name ?? ''), address: String(w.address ?? '') });
    fetch(`/api/petitions/plan?report=${r.id}`).then(async (x) => { const j = await x.json(); if (!x.ok) throw new Error(j?.error); return j as Plan; }).then((p) => {
      const list = followup ? p.recipients.filter((x) => x.institution_id === followup.institution_id) : p.recipients;
      setPlan({ ...p, recipients: list });
      setOn(Object.fromEntries(list.map((x) => [x.institution_id, !!x.email && (!!followup || (!x.already && (draft?.on?.[x.institution_id] ?? x.role === 'primary')))])));
      setTexts(Object.fromEntries(list.map((x) => [x.institution_id, draft?.texts?.[x.institution_id] ?? compose(r, x, followup ?? undefined)])));
    }).catch((e) => setError(t(errorKey(e.message))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (plan) { keep(session, draftKey, { who, on, texts }); keep(local, whoKey, remember ? who : null); } }, [plan, who, on, texts, remember, whoKey, draftKey]);
  if (!plan) return error ? <Notice tone="error">{error}</Notice> : <p role="status">{t('pt.finding')}</p>;
  const chosen = plan.recipients.filter((x) => on[x.institution_id]), filled = who.name.trim().length >= 5 && who.address.trim().length >= 8;
  const preview = (list: PlanRecipient[]) => {
    if (!filled) { setError(t('e.PETITIONER')); identity.current?.scrollIntoView({ behavior: 'smooth' }); identity.current?.querySelector('input')?.focus({ preventScroll: true }); return; }
    const w = window.open('', '_blank');   // deschis în gestul utilizatorului, altfel telefonul îl blochează
    return run(async () => {
      const res = await fetch('/api/petitions/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ report: r.public_id, ...who, recipients: list.map((x) => ({ institution: x.name, ...texts[x.institution_id] })) }) });
      if (!res.ok) { w?.close(); throw new Error((await res.json().catch(() => null))?.error); }
      const url = URL.createObjectURL(await res.blob()); if (w) w.location.href = url; else location.href = url;
    });
  };
  const send = () => run(async () => {
    const x = await post<{ number: string }>('/api/petitions', { report: r.id, ...who, key: key.current, collective, parent: followup?.recipient ?? null, approved: true, recipients: chosen.map((c) => ({ institution_id: c.institution_id, ...texts[c.institution_id] })) });
    keep(session, draftKey, null); router.push(`/petitii/${x.number}`);
  });
  return (
    <form method="post" className="space-y-7" onSubmit={(e) => { e.preventDefault(); if (!chosen.length) return setError(t('e.RECIPIENTS')); send(); }}>
      {plan.mode === 'sandbox' && <Notice><strong>{t('pt.sandbox')}</strong></Notice>}
      {plan.road && <Card><h2>{t('pt.road')}{plan.road.ref || plan.road.name ? `: ${[plan.road.ref, plan.road.name].filter(Boolean).join(', ')}` : ''}</h2><p>{plan.road.explanation} <span className="text-muted">({t(`cert.${plan.road.certainty}` as 'cert.high')}, OpenStreetMap)</span></p></Card>}
      {plan.needs_verification && <Notice tone="error">{t('pt.verify')}</Notice>}
      <fieldset className="space-y-3"><legend className="font-display text-xl font-semibold">{t('pt.to')}</legend>
        {plan.recipients.map((x) => { const off = !x.email || (x.already && !followup); return (
          <div key={x.institution_id} className={`rounded-lg border-2 bg-surface p-4 ${on[x.institution_id] ? 'border-brand-ink' : 'border-line'}`}>
            <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 size-6 shrink-0 accent-(--brand)" disabled={off} checked={!!on[x.institution_id]} onChange={(e) => setOn({ ...on, [x.institution_id]: e.target.checked })} />
              <span><strong className="font-display">{x.name}</strong><span className="block text-muted">{t(x.role === 'primary' ? 'pt.primary' : 'pt.secondary')}, {t(`cert.${x.certainty}`)}</span></span></label>
            <p className="mt-2">{x.reason}</p>
            {x.legal && <p className="text-muted">{x.legal_url ? <a className="text-link" href={x.legal_url} target="_blank" rel="noopener noreferrer">{x.legal}</a> : x.legal}: {x.legal_summary}</p>}
            {x.email ? <p className="text-muted">{x.email}. <a className="text-link" href={x.email_source ?? '#'} target="_blank" rel="noopener noreferrer">{t('pt.source')} {x.email_verified_on && fmtDate(x.email_verified_on, locale)}</a></p> : <p className="font-semibold">{t('pt.noEmail')}</p>}
            {x.already && !followup && <p className="font-semibold">{t('pt.already')}</p>}{x.others > 0 && <p>{x.others} {t('pt.others')}</p>}
            {x.form && <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(`${texts[x.institution_id]!.subject}\n\n${texts[x.institution_id]!.body}`).then(() => setCopied(x.institution_id))}>{t(copied === x.institution_id ? 'pt.copied' : 'pt.copy')}</Button><a className={buttonVariants({ size: 'sm', variant: 'outline' })} href={x.form} target="_blank" rel="noopener noreferrer"><Icon name="link" />{t('pt.form')}</a></div>}
          </div>); })}
      </fieldset>
      <fieldset ref={identity} className="scroll-mt-24 space-y-3"><legend className="font-display text-xl font-semibold">{t('pt.who')}</legend><p className="text-muted">{t('pt.whoHelp')}</p>
        <Field label={t('sub.name')}><Input required minLength={5} maxLength={100} autoComplete="name" value={who.name} onChange={(e) => setWho({ ...who, name: e.target.value })} /></Field>
        <Field label={t('sub.address')}><Input required minLength={8} maxLength={200} autoComplete="street-address" value={who.address} onChange={(e) => setWho({ ...who, address: e.target.value })} /></Field>
        <p>{t('sub.email')}: <strong>{email}</strong></p>
        <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 size-6 shrink-0 accent-(--brand)" checked={remember} onChange={(e) => setRemember(e.target.checked)} /><span><strong>{t('pt.remember')}</strong><span className="block text-muted">{t('pt.rememberHelp')}</span></span></label></fieldset>
      {chosen.length > 0 && <section className="space-y-3"><h2>{t('pt.texts')}</h2>{chosen.map((x) => { const v = texts[x.institution_id]!, up = (p: Partial<typeof v>) => setTexts({ ...texts, [x.institution_id]: { ...v, ...p } }); return (
        <details key={x.institution_id} open={chosen.length === 1} className="rounded-lg border border-line bg-surface p-4"><summary className="min-h-11 cursor-pointer font-display font-semibold">{x.name}</summary><div className="mt-2 space-y-3">
          <Field label={t('pt.subject')}><Input lang="ro" minLength={5} maxLength={200} value={v.subject} onChange={(e) => up({ subject: e.target.value })} /></Field>
          <Field label={t('pt.text')}><Textarea lang="ro" rows={16} minLength={100} maxLength={8000} value={v.body} onChange={(e) => up({ body: e.target.value })} /></Field>
          <Button variant="outline" disabled={busy} onClick={() => preview([x])}><Icon name="file-pdf" />{t('pt.preview')}</Button></div></details>); })}
        {chosen.length > 1 && <Button variant="outline" className="min-h-14 w-full" disabled={busy} onClick={() => preview(chosen)}><Icon name="file-pdf" />{t('pt.previewAll')} ({chosen.length})</Button>}</section>}
      {!followup && <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 size-6 shrink-0 accent-(--brand)" checked={collective} onChange={(e) => setCollective(e.target.checked)} /><span><strong>{t('pt.collective')}</strong><span className="block text-muted">{t('pt.collectiveHelp')}</span></span></label>}
      <div className="space-y-3"><p>{t('pt.sends')}</p><label className="flex items-start gap-3"><input type="checkbox" required className="mt-1 size-6 shrink-0 accent-(--brand)" checked={ok} onChange={(e) => setOk(e.target.checked)} />{t('pt.approve')}</label>
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" className="min-h-16 w-full font-display text-lg" disabled={busy || !ok || !filled || !chosen.length}><Icon name="paper-plane-tilt" />{t(collective ? 'pt.startCollect' : 'pt.cta')}</Button></div>
    </form>
  );
}
