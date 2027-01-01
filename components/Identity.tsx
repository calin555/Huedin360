'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { translator, type Locale } from '@/lib/i18n/messages';
import { fmtDate } from '@/lib/util';
import { call, useAction } from './client';
import { Button, Card, Field, Input, Notice } from './ui';

export interface Details { name: string; address: string; locality: string; phone: string }
export type SavedDetails = Omit<Details, 'phone'> & { phone: string | null; confirmed_at: string };
export const emptyDetails: Details = { name: '', address: '', locality: '', phone: '' };
export const fromSaved = (s: SavedDetails): Details => ({ name: s.name, address: s.address, locality: s.locality, phone: s.phone ?? '' });
/** Adresa de corespondență completă, cum apare în petiție. */
export const fullAddress = (d: Details) => [d.address.trim(), d.locality.trim()].filter(Boolean).join(', ');
export const isFilled = (d: Details) => d.name.trim().length >= 5 && d.address.trim().length >= 3 && d.locality.trim().length >= 2 && fullAddress(d).length >= 8;
export const saveDetails = (d: Details) => call('save_details', { p_name: d.name, p_address: d.address, p_locality: d.locality, p_phone: d.phone, p_confirmed: true });

export function IdentityFields({ value: v, onChange, email, google, locale, phone = true }: { value: Details; onChange: (d: Details) => void; email: string; google?: string; locale: Locale; phone?: boolean }) {
  const t = translator(locale);
  return <>
    <Field label={t('sub.name')}><Input required minLength={5} maxLength={100} autoComplete="name" value={v.name} onChange={(e) => onChange({ ...v, name: e.target.value })} /></Field>
    {google && v.name === google && <p className="text-muted">{t('id.google')}</p>}
    <Field label={t('sub.address')}><Input required minLength={3} maxLength={120} autoComplete="street-address" value={v.address} onChange={(e) => onChange({ ...v, address: e.target.value })} /></Field>
    <Field label={t('id.locality')}><Input required minLength={2} maxLength={60} autoComplete="address-level2" value={v.locality} onChange={(e) => onChange({ ...v, locality: e.target.value })} /></Field>
    {phone && <Field label={t('id.phone')}><Input type="tel" maxLength={20} pattern="\+?[0-9 \(\).\-]{6,20}" autoComplete="tel" value={v.phone} onChange={(e) => onChange({ ...v, phone: e.target.value })} /></Field>}
    <p>{t('sub.email')}: <strong>{email}</strong></p></>;
}
export function DetailsForm({ saved, email, google, locale }: { saved: SavedDetails | null; email: string; google: string; locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, doing } = useAction(locale), [open, setOpen] = useState(false), [v, setV] = useState<Details>(saved ? fromSaved(saved) : { ...emptyDetails, name: google }), [ok, setOk] = useState(false);
  return <Card className="space-y-3"><h2>{t('id.title')}</h2><p className="text-muted">{t('id.help')}</p>
    {saved && !open && <p><strong>{saved.name}</strong>, {fullAddress(fromSaved(saved))}{saved.phone && `, ${saved.phone}`}<span className="block text-muted">{t('id.confirmed')} {fmtDate(saved.confirmed_at, locale)}</span></p>}
    {!open ? <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setOpen(true)}>{t(saved ? 'id.edit' : 'id.add')}</Button>{saved && <Button variant="ghost" disabled={busy} onClick={() => doing('op.remove', 'ok.remove')(async () => { await call('delete_details'); setV(emptyDetails); router.refresh(); })}>{t('id.delete')}</Button>}</div>
      : <form method="post" className="space-y-3" onSubmit={(e) => { e.preventDefault(); doing('op.save', 'ok.save')(async () => { await saveDetails(v); setOpen(false); setOk(false); router.refresh(); }); }}>
        <IdentityFields value={v} onChange={setV} email={email} google={google} locale={locale} />
        <label className="flex items-start gap-3"><input type="checkbox" required className="mt-1 size-6 shrink-0 accent-(--brand)" checked={ok} onChange={(e) => setOk(e.target.checked)} />{t('id.confirm')}</label>
        <div className="flex gap-2"><Button type="submit" disabled={busy || !ok || !isFilled(v)}>{t('common.save')}</Button><Button variant="ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</Button></div></form>}
    {error && <Notice tone="error">{error}</Notice>}</Card>;
}
