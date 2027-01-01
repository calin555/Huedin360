'use client';
import { useEffect, useState } from 'react';
import { translator, type Locale } from '@/lib/i18n/messages';
import type { Comment } from '@/lib/types';
import { fmtDateTime } from '@/lib/util';
import { call, useAction } from './client';
import { FlagButton } from './FlagButton';
import { Button, Icon, Notice, Textarea } from './ui';

export function Comments({ report, proposal, initial, locale }: { report?: string; proposal?: string; initial: Comment[]; locale: Locale }) {
  const t = translator(locale), { busy, error, doing } = useAction(locale);
  const [list, setList] = useState(initial), [body, setBody] = useState(''), [parent, setParent] = useState<string | null>(null);
  const key = `h360-comment:${report ?? proposal}`;
  useEffect(() => { try { const d = JSON.parse(sessionStorage.getItem(key) ?? 'null'); if (d) { setBody(d.body); setParent(d.parent); sessionStorage.removeItem(key); } } catch { /* stocare indisponibilă */ } }, [key]);
  const form = (
    <form method="post" className="space-y-2" onSubmit={(e) => { e.preventDefault(); doing('op.comment', 'ok.comment')(async () => { try { sessionStorage.setItem(key, JSON.stringify({ body, parent })); } catch { /* idem */ } setList(await call<Comment[]>('add_comment', { p_report: report ?? null, p_proposal: proposal ?? null, p_body: body, p_parent: parent })); setBody(''); setParent(null); try { sessionStorage.removeItem(key); } catch { /* idem */ } }); }}>
      <Textarea aria-invalid={!!error || undefined} aria-label={t('c.placeholder')} placeholder={t('c.placeholder')} value={body} maxLength={1000} onChange={(e) => setBody(e.target.value)} />
      <div className="flex gap-2"><Button type="submit" disabled={busy || body.trim().length < 2}>{t('c.send')}</Button>{parent && <Button variant="ghost" onClick={() => setParent(null)}>{t('common.cancel')}</Button>}</div>
      {error && <Notice tone="error">{error}</Notice>}
    </form>);
  const item = (c: Comment) => (
    <div>
      <p className="flex flex-wrap items-center gap-x-2"><strong>{c.author ?? t('common.deletedUser')}</strong>{c.official && <span className="inline-flex items-center gap-1 text-brand-ink font-semibold"><Icon name="shield-check" />{t('c.official')}</span>}<span className="text-muted">{fmtDateTime(c.created_at, locale)}</span></p>
      <p className="whitespace-pre-line">{c.body}</p>
      <div className="flex flex-wrap">{!c.parent_id && <Button size="sm" variant="ghost" className="-ml-3" onClick={() => setParent(c.id)}>{t('c.reply')}</Button>}{!c.mine && <FlagButton type="comment" id={c.id} locale={locale} />}</div>
    </div>);
  return (
    <section aria-labelledby="comments" className="space-y-4">
      <h2 id="comments">{t('c.title')} ({list.length})</h2>
      {!parent && form}
      {list.length === 0 && <p className="text-muted">{t('c.none')}</p>}
      <ul className="space-y-4">{list.filter((c) => !c.parent_id).map((c) => (
        <li key={c.id} className="border-t border-line pt-3">{item(c)}
          <ul className="ml-3 border-l-2 border-line pl-4 space-y-3">{list.filter((x) => x.parent_id === c.id).map((x) => <li key={x.id}>{item(x)}</li>)}</ul>
          {parent === c.id && <div className="ml-3 mt-2 pl-4">{form}</div>}</li>))}</ul>
    </section>
  );
}
