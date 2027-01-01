'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { pick, translator, type Locale } from '@/lib/i18n/messages';
import { PROPOSAL_KINDS, type City, type Poll, type Proposal } from '@/lib/types';
import { cn, fmtDate } from '@/lib/util';
import { call, compress, uploadImage, useAction } from './client';
import { go } from './feedback-store';
import type { LatLng } from './LeafletMap';
import { LocationPicker } from './LocationPicker';
import { Button, Card, Field, Icon, Input, Notice, Select, Textarea } from './ui';

export function ProposalVote({ p, locale }: { p: Pick<Proposal, 'id' | 'voted' | 'vote_count' | 'status'>; locale: Locale }) {
  const t = translator(locale), { busy, error, doing } = useAction(locale), [v, setV] = useState({ voted: p.voted, vote_count: p.vote_count });
  const open = p.status === 'open' || p.status === 'under_review';
  return <div className="text-center"><p className="font-display font-extrabold text-2xl num leading-none">{v.vote_count}</p><p className="text-muted">{t('com.votes')}</p>
    {open && <Button size="sm" className="mt-1" disabled={busy} variant={v.voted ? 'on' : 'default'} aria-pressed={v.voted} onClick={() => doing('op.vote', v.voted ? 'ok.voteOff' : 'ok.vote')(async () => setV(await call('toggle_proposal_vote', { p_proposal: p.id })))}><Icon name="thumbs-up" />{t(v.voted ? 'com.voted' : 'com.vote')}</Button>}{error && <p role="alert" className="text-danger">{error}</p>}</div>;
}
export function PollCard({ poll, locale }: { poll: Poll; locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, doing } = useAction(locale), [opt, setOpt] = useState('');
  const total = poll.options.reduce((a, o) => a + o.votes, 0), done = !poll.open || poll.my_option;
  return (
    <Card><fieldset><legend className="font-display font-semibold text-lg">{pick(locale, poll.question_ro, poll.question_hu)}</legend>
      {poll.description && <p className="mt-1">{poll.description}</p>}
      <div className="mt-3 space-y-2">{poll.options.map((o) => done ? (
        <div key={o.id}><p className="flex justify-between gap-3"><span className={cn(poll.my_option === o.id && 'font-semibold')}>{pick(locale, o.label_ro, o.label_hu)}{poll.my_option === o.id && <Icon name="check" className="ml-1 inline size-4" />}</span><span className="num">{o.votes}{total > 0 && ` (${Math.round((o.votes / total) * 100)}%)`}</span></p>
          <div className="h-2 rounded bg-sunken"><div className="h-2 rounded bg-(--series-1)" style={{ width: `${total ? (o.votes / total) * 100 : 0}%` }} /></div></div>
      ) : <label key={o.id} className={cn('flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-2 px-3', opt === o.id ? 'border-brand-ink' : 'border-line')}><input type="radio" name={poll.id} className="size-5 accent-(--brand)" onChange={() => setOpt(o.id)} />{pick(locale, o.label_ro, o.label_hu)}</label>)}</div></fieldset>
      {!done && <Button className="mt-3" disabled={busy || !opt} onClick={() => doing('op.vote', 'ok.vote')(async () => { await call('vote_poll', { p_poll: poll.id, p_option: opt }); router.refresh(); })}>{t('com.vote')}</Button>}
      {error && <Notice tone="error">{error}</Notice>}
      <p className="mt-2 text-muted">{poll.open ? `${t('com.ends')} ${fmtDate(poll.ends_at, locale)}` : t('com.closed')}</p></Card>
  );
}
export function ProposalForm({ city, locale }: { city: City; locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, doing } = useAction(locale), [open, setOpen] = useState(false), [place, setPlace] = useState(false);
  const [f, setF] = useState({ kind: 'park', title: '', description: '', cost: '' }), [pos, setPos] = useState<LatLng | null>(null), [photos, setPhotos] = useState<Blob[]>([]);
  if (!open) return <Button onClick={() => setOpen(true)} className="w-full sm:w-auto"><Icon name="lightbulb" />{t('com.newIdea')}</Button>;
  return (
    <Card className="rise"><form method="post" className="space-y-4" onSubmit={(e) => { e.preventDefault(); doing('op.idea', 'ok.idea')(async () => {
      const images = await Promise.all(photos.map(uploadImage));
      const id = await call<string>('create_proposal', { p_city: city.id, p_kind: f.kind, p_title: f.title, p_description: f.description, p_lat: pos?.lat ?? null, p_lng: pos?.lng ?? null, p_cost: f.cost ? Number(f.cost) : null, p_images: images });
      go(router, `/${city.slug}/idei/${id}`); }); }}>
      <Field label={t('idea.kind')}><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{PROPOSAL_KINDS.map((k) => <option key={k} value={k}>{t(`kind.${k}`)}</option>)}</Select></Field>
      <Field label={t('idea.title')}><Input required minLength={5} maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
      <Field label={t('idea.desc')}><Textarea required minLength={20} maxLength={4000} rows={5} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      <Field label={t('idea.cost')} hint={t('common.optional')}><Input type="number" min={0} inputMode="numeric" value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} /></Field>
      <Field label={t('f.gallery')} hint={t('common.optional')}><input type="file" accept="image/*" multiple className="min-h-12 w-full" onChange={(e) => { const l = [...(e.target.files ?? [])].slice(0, 6); doing('op.photoPrep')(async () => setPhotos(await Promise.all(l.map((x) => compress(x))))); }} /></Field>
      {place ? <LocationPicker city={city} value={pos} onChange={setPos} locale={locale} /> : <Button variant="outline" onClick={() => setPlace(true)}><Icon name="map-pin" />{t('idea.place')}</Button>}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex gap-2"><Button type="submit" disabled={busy}>{t('idea.publish')}</Button><Button variant="ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</Button></div>
    </form></Card>
  );
}
