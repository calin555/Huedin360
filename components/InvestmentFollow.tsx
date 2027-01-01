'use client';
import { useState } from 'react';
import { translator, type Locale } from '@/lib/i18n/messages';
import { browserClient } from '@/lib/supabase/browser';
import { useAction } from './client';
import { Button, Icon } from './ui';

export function InvestmentFollow({ id, userId, initial, locale }: { id: string; userId: string | null; initial: boolean; locale: Locale }) {
  const t = translator(locale), { busy, doing } = useAction(locale), [on, setOn] = useState(initial);
  return <Button variant={on ? 'on' : 'outline'} disabled={busy} aria-pressed={on} onClick={() => doing('op.save', on ? 'ok.unfollow' : 'ok.follow')(async () => { if (!userId) throw new Error('H360:AUTH'); const q = browserClient().from('investment_follows'); const { error } = on ? await q.delete().eq('investment_id', id).eq('user_id', userId) : await q.insert({ investment_id: id, user_id: userId }); if (error) throw error; setOn(!on); })}><Icon name="bell" />{t(on ? 'r.following' : 'r.follow')}</Button>;
}
