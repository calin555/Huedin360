'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { translator, type Locale } from '@/lib/i18n/messages';
import type { ReportDetail, Status } from '@/lib/types';
import { call, compress, uploadImage, useAction } from './client';
import { Button, Card, Field, Input, Notice, Select, Textarea } from './ui';

export function ManagePanel({ r, institutions, locale }: { r: ReportDetail; institutions: { id: string; name: string }[]; locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, doing } = useAction(locale), [ok, setOk] = useState(false);
  const allowed: Status[] = r.can_manage ? ['confirmed', 'submitted', 'in_review', 'in_progress', 'resolved', 'reopened', 'rejected'] : ['in_review', 'in_progress', 'resolved', 'rejected'];
  const [status, setStatus] = useState<Status>(allowed.includes(r.status) ? r.status : allowed[0]!), [note, setNote] = useState(''), [resp, setResp] = useState(r.institution_response ?? ''), [reg, setReg] = useState(r.registration_no ?? '');
  const [proof, setProof] = useState(''), [when, setWhen] = useState(''), [target, setTarget] = useState('');
  const act = (fn: () => Promise<unknown>) => { setOk(false); return doing('op.save', 'ok.save')(async () => { await fn(); setOk(true); router.refresh(); }); };
  return (
    <Card className="space-y-6 border-2 border-brand-ink">
      <h2>{t('m.title')}</h2>
      {error && <Notice tone="error">{error}</Notice>}{ok && <Notice>{t('common.saved')}</Notice>}
      <div className="space-y-2">
        <Field label={t('m.status')}><Select value={status} onChange={(e) => setStatus(e.target.value as Status)}>{allowed.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}</Select></Field>
        <Field label={t('m.note')}><Textarea value={note} maxLength={600} onChange={(e) => setNote(e.target.value)} /></Field>
        <Button disabled={busy} onClick={() => act(() => call('change_status', { p_report: r.id, p_status: status, p_note: note }))}>{t('m.status')}</Button>
      </div>
      {r.can_manage && <Field label={t('m.assign')}><Select value={r.institution_id ?? ''} onChange={(e) => act(() => call('assign_institution', { p_report: r.id, p_institution: e.target.value || null }))}><option value="">{t('r.noInstitution')}</option>{institutions.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</Select></Field>}
      <div className="space-y-2">
        <Field label={t('m.respond')}><Textarea value={resp} onChange={(e) => setResp(e.target.value)} /></Field>
        <Field label={t('r.regno')}><Input value={reg} onChange={(e) => setReg(e.target.value)} /></Field>
        <Button disabled={busy} variant="outline" onClick={() => act(() => call('respond_official', { p_report: r.id, p_response: resp, p_registration: reg }))}>{t('common.save')}</Button>
      </div>
      <Field label={t('m.after')}><input type="file" accept="image/*" className="min-h-12 w-full" onChange={(e) => { const f = e.target.files?.[0]; if (f) act(async () => call('add_report_media', { p_report: r.id, p_path: await uploadImage(await compress(f)), p_phase: 'after' })); }} /></Field>
      {r.can_manage && <>
        {!r.submitted_at && <details><summary className="min-h-11 cursor-pointer font-semibold">{t('m.manual')}</summary><div className="space-y-2 pt-2">
          <Field label={t('m.proof')}><Textarea value={proof} onChange={(e) => setProof(e.target.value)} /></Field>
          <Field label={t('r.submittedOn')}><Input type="date" value={when} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setWhen(e.target.value)} /></Field>
          <Button variant="outline" disabled={busy || !when} onClick={() => act(() => call('record_manual_submission', { p_report: r.id, p_proof: proof, p_registration: reg || null, p_sent_at: new Date(when).toISOString() }))}>{t('common.save')}</Button></div></details>}
        <div className="flex items-end gap-2"><div className="flex-1"><Field label={t('m.merge')}><Input value={target} onChange={(e) => setTarget(e.target.value.trim())} /></Field></div>
          <Button variant="outline" disabled={busy || target.length !== 8} onClick={() => act(async () => { const x = await call<{ id: string } | null>('get_report', { p_public_id: target }); if (!x) throw new Error('H360:NOT_FOUND'); await call('merge_reports', { p_duplicate: r.id, p_target: x.id }); })}>{t('m.mergeDo')}</Button></div>
        <Button variant="danger" disabled={busy} onClick={() => act(() => call('set_hidden', { p_type: 'report', p_id: r.id, p_hidden: !r.is_hidden }))}>{t(r.is_hidden ? 'm.unhide' : 'm.hide')}</Button>
      </>}
    </Card>
  );
}
