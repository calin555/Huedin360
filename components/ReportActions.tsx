'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { translator, type Locale } from '@/lib/i18n/messages';
import { OPEN_STATUSES, type ReportDetail, type VoteKind } from '@/lib/types';
import { browserClient } from '@/lib/supabase/browser';
import { call, compress, post, uploadImage, useAction } from './client';
import { FlagButton } from './FlagButton';
import { Button, buttonVariants, Card, Field, Icon, Input, Notice, Textarea } from './ui';

export function ReportActions({ r, url, locale }: { r: ReportDetail; url: string; locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, run } = useAction(locale);
  const [v, setV] = useState({ confirm_count: r.confirm_count, affected_count: r.affected_count, verified_fixed_count: r.verified_fixed_count, my_votes: r.my_votes });
  const [following, setFollowing] = useState(r.following), [panel, setPanel] = useState<'' | 'share' | 'contest' | 'submit'>(''), [msg, setMsg] = useState('');
  const [reason, setReason] = useState(''), [who, setWho] = useState({ name: '', address: '', email: '', consent: false });

  // Actualizare în timp real: orice schimbare de status reîncarcă datele paginii.
  useEffect(() => {
    const db = browserClient();
    const ch = db.channel(`report:${r.id}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'report_history', filter: `report_id=eq.${r.id}` }, () => router.refresh()).subscribe();
    return () => { db.removeChannel(ch); };
  }, [r.id, router]);

  const vote = (kind: VoteKind) => run(async () => { const x = await call<typeof v & { status: string }>('toggle_vote', { p_report: r.id, p_kind: kind }); setV(x); if (x.status !== r.status) router.refresh(); });
  const has = (k: VoteKind) => v.my_votes.includes(k);
  const open = OPEN_STATUSES.includes(r.status), closed = r.status === 'resolved' || r.status === 'rejected';
  const share = async () => { if (navigator.share) { try { await navigator.share({ url, title: r.category_ro }); } catch { /* anulat */ } } else setPanel(panel === 'share' ? '' : 'share'); };
  const canSubmit = open && !r.submitted_at && (r.mine || r.can_manage);

  return (
    <div className="space-y-3">
      {open && (
        <div className="grid sm:grid-cols-2 gap-2">
          {!r.mine && <Button disabled={busy} variant={has('confirm') ? 'on' : 'default'} aria-pressed={has('confirm')} onClick={() => vote('confirm')} className="min-h-14"><Icon name="check-circle" />{t(has('confirm') ? 'r.confirmed' : 'r.confirm')}</Button>}
          <Button disabled={busy} variant={has('affected') ? 'on' : 'outline'} aria-pressed={has('affected')} onClick={() => vote('affected')} className="min-h-14"><Icon name="users-three" />{t(has('affected') ? 'r.affectedOn' : 'r.affected')}</Button>
        </div>
      )}
      {r.status === 'resolved' && !r.mine && <Button disabled={busy} variant={has('verified_fixed') ? 'on' : 'default'} aria-pressed={has('verified_fixed')} onClick={() => vote('verified_fixed')} className="w-full"><Icon name="check-circle" />{t('r.verified')} ({v.verified_fixed_count})</Button>}
      <p className="num" aria-live="polite"><strong className="font-display text-lg">{v.confirm_count}</strong> {t(v.confirm_count === 1 ? 'r.confirms1' : 'r.confirms')}, <strong className="font-display text-lg">{v.affected_count}</strong> {t(v.affected_count === 1 ? 'r.affecteds1' : 'r.affecteds')}</p>
      {error && <Notice tone="error">{error}</Notice>}{msg && <Notice>{msg}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={following ? 'on' : 'outline'} aria-pressed={following} onClick={() => run(async () => setFollowing(await call<boolean>('toggle_follow', { p_report: r.id })))}><Icon name="bell" />{t(following ? 'r.following' : 'r.follow')}</Button>
        <Button size="sm" variant="outline" onClick={share}><Icon name="share-network" />{t('r.share')}</Button>
        <a className={buttonVariants({ size: 'sm', variant: 'outline' })} href={`https://wa.me/?text=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp-logo" />WhatsApp</a>
        <a className={buttonVariants({ size: 'sm', variant: 'outline' })} href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer"><Icon name="facebook-logo" />Facebook</a>
        <a className={buttonVariants({ size: 'sm', variant: 'outline' })} href={`/api/qr/${r.public_id}`} target="_blank" rel="noopener"><Icon name="qr-code" />{t('r.qr')}</a>
        <label className={`${buttonVariants({ size: 'sm', variant: 'outline' })} cursor-pointer has-focus-visible:outline-3`}><Icon name="camera" />{t('r.addPhoto')}
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(async () => { await call('add_report_media', { p_report: r.id, p_path: await uploadImage(await compress(f)), p_phase: 'extra' }); router.refresh(); }); }} /></label>
        <FlagButton type="report" id={r.id} locale={locale} />
      </div>
      {panel === 'share' && <Button variant="outline" className="rise w-full" onClick={async () => { await navigator.clipboard.writeText(url); setMsg(t('r.copied')); setPanel(''); }}><Icon name="link" />{t('r.copy')}</Button>}

      {closed && !r.contested && (panel === 'contest' ? (
        <Card className="rise space-y-3"><Field label={t('r.contestHelp')}><Textarea value={reason} maxLength={600} onChange={(e) => setReason(e.target.value)} /></Field>
          <Button disabled={busy || reason.trim().length < 10} onClick={() => run(async () => { await call('contest_resolution', { p_report: r.id, p_reason: reason }); setPanel(''); setMsg(t('r.contestSent')); router.refresh(); })}>{t('r.contest')}</Button></Card>
      ) : <Button variant="outline" onClick={() => setPanel('contest')}><Icon name="arrow-bend-up-left" />{t('r.contest')}</Button>)}

      {canSubmit && (
        <Card className="space-y-3"><h2>{t('sub.title')}</h2>
          {!r.institution_has_email ? <p>{t('sub.noEmail')}</p> : panel !== 'submit' ? <Button onClick={() => setPanel('submit')}><Icon name="paper-plane-tilt" />{t('sub.title')}</Button> : (
            <form method="post" className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(async () => { await post(`/api/reports/${r.public_id}/submit`, who); setPanel(''); setMsg(t('sub.sent')); router.refresh(); }); }}>
              <p className="text-muted">{t('sub.help')}</p>
              <Field label={t('sub.name')}><Input required minLength={5} autoComplete="name" value={who.name} onChange={(e) => setWho({ ...who, name: e.target.value })} /></Field>
              <Field label={t('sub.address')}><Input required minLength={8} autoComplete="street-address" value={who.address} onChange={(e) => setWho({ ...who, address: e.target.value })} /></Field>
              <Field label={t('sub.email')}><Input required type="email" autoComplete="email" value={who.email} onChange={(e) => setWho({ ...who, email: e.target.value })} /></Field>
              <label className="flex items-start gap-3"><input required type="checkbox" className="mt-1 size-6 shrink-0 accent-(--brand)" checked={who.consent} onChange={(e) => setWho({ ...who, consent: e.target.checked })} />{t('sub.consent')}</label>
              <Button type="submit" disabled={busy} className="w-full"><Icon name="paper-plane-tilt" />{t('sub.send')}</Button>
            </form>)}
          <a href={`/api/reports/${r.public_id}/petition`} className={buttonVariants({ variant: 'ghost', size: 'sm' })}><Icon name="file-pdf" />{t('r.pdf')}</a>
        </Card>
      )}
    </div>
  );
}
