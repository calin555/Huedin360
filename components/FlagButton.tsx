'use client';
import { useState } from 'react';
import { translator, type Locale } from '@/lib/i18n/messages';
import { call, useAction } from './client';
import { Button, Icon, Select } from './ui';

export function FlagButton({ type, id, locale }: { type: 'report' | 'comment' | 'proposal' | 'alert'; id: string; locale: Locale }) {
  const t = translator(locale), { error, doing } = useAction(locale), [state, setState] = useState<'idle' | 'open' | 'sent'>('idle');
  if (state === 'sent') return <span role="status" className="self-center text-muted">{t('flag.sent')}</span>;
  if (state === 'open') return (
    <Select autoFocus defaultValue="" aria-label={t('r.flag')} className="w-auto" onChange={(e) => doing('op.send', 'ok.flag')(async () => { await call('flag_content', { p_type: type, p_id: id, p_reason: e.target.value }); setState('sent'); })}>
      <option value="" disabled>{error || t('r.flag')}</option>{(['false', 'abusive', 'personal_data', 'spam', 'other'] as const).map((k) => <option key={k} value={k}>{t(`flag.${k}`)}</option>)}
    </Select>);
  return <Button size="sm" variant="ghost" onClick={() => setState('open')}><Icon name="flag" />{t('r.flag')}</Button>;
}
