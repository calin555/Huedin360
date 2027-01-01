'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { translator, type MsgKey } from '@/lib/i18n/messages';
import { browserClient } from '@/lib/supabase/browser';
import type { Proposal, Report } from '@/lib/types';
import { fmtDateTime } from '@/lib/util';
import { call, useAction } from '../client';
import { ReportCard } from '../ReportCard';
import { SkeletonList, SkeletonRows } from '../Skeleton';
import { Button, Card, Field, Input, Notice, Select, Textarea } from '../ui';

const t = translator('ro');
function useLoad<D>(fn: () => Promise<D>, deps: unknown[]) {
  const [data, setData] = useState<D | null>(null), a = useAction('ro'), { run } = a;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(() => { run(async () => setData(await fn())); }, [...deps, run]);
  useEffect(() => { load(); }, [load]);
  const act = (f: () => Promise<unknown>) => a.doing('op.save', 'ok.save')(async () => { await f(); setData(await fn()); });
  return { data, ...a, act, load };
}
interface Queue { flags: { type: string; id: string; count: number; reasons: string[]; text: string | null; public_id: string | null; hidden: boolean }[]; reopen: { id: string; reason: string; report_id: string; public_id: string; description: string; created_at: string }[] }

export function Moderation({ cityId, slug }: { cityId: string; slug: string }) {
  const { data, error, act, busy } = useLoad(() => call<Queue>('moderation_queue', { p_city: cityId }), [cityId]);
  const link = (id: string | null) => id && <Link className="text-link" href={`/${slug}/sesizari/${id}`}>Deschide sesizarea</Link>;
  return <div className="space-y-8"><h1>Moderare</h1>{error && <Notice tone="error">{error}</Notice>}
    <section><h2 className="mb-3">Conținut raportat</h2>{data?.flags.length ? <ul className="space-y-3">{data.flags.map((f) => <li key={f.type + f.id}><Card className="space-y-2"><p>{f.text}</p><p className="text-muted">Raportat de {f.count} {f.count === 1 ? 'persoană' : 'persoane'}: {f.reasons.map((r) => t(`flag.${r}` as MsgKey)).join(', ')}. {link(f.public_id)}</p>
      <div className="flex gap-2"><Button size="sm" variant="danger" disabled={busy} onClick={() => act(() => call('set_hidden', { p_type: f.type, p_id: f.id, p_hidden: true }))}>Ascunde</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => act(() => call('set_hidden', { p_type: f.type, p_id: f.id, p_hidden: false }))}>Păstrează</Button></div></Card></li>)}</ul> : data ? <p className="text-muted">Nimic de verificat.</p> : <SkeletonRows n={3} />}</section>
    <section><h2 className="mb-3">Rezolvări contestate</h2>{data?.reopen.length ? <ul className="space-y-3">{data.reopen.map((q) => <li key={q.id}><Card className="space-y-2"><p><strong>{q.description}</strong></p><p>{q.reason}</p><p className="text-muted">{fmtDateTime(q.created_at, 'ro')}. {link(q.public_id)}</p>
      <div className="flex gap-2"><Button size="sm" disabled={busy} onClick={() => act(() => call('change_status', { p_report: q.report_id, p_status: 'reopened', p_note: q.reason }))}>Redeschide</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => act(() => call('decline_reopen', { p_id: q.id }))}>Respinge contestația</Button></div></Card></li>)}</ul> : data ? <p className="text-muted">Nicio contestație deschisă.</p> : <SkeletonRows n={2} />}</section></div>;
}
interface Author { name: string | null; email: string | null; hidden: boolean }
/** Autorul se vede numai aici, de către administratori. Pe site rămâne regula aleasă de cetățean. */
function AuthorLine({ a }: { a?: Author }) {
  return a ? <p className="px-1 pt-1 break-words"><span className="text-muted">Raportată de:</span> {a.name ? <><strong>{a.name}</strong>{a.email && <>, <a className="text-link break-all" href={`mailto:${a.email}`}>{a.email}</a></>}{a.hidden && <span className="text-muted"> (nume ascuns pe site)</span>}</> : 'cont șters'}</p> : null;
}
export function AdminReports({ cityId, slug, isAdmin }: { cityId: string; slug: string; isAdmin: boolean }) {
  const [q, setQ] = useState(''), [term, setTerm] = useState(''), [status, setStatus] = useState(''), [hidden, setHidden] = useState(false);
  const { data, error } = useLoad(async () => {
    const list = await call<Report[]>('list_reports', { p_city: cityId, p_search: term || null, p_statuses: status ? [status] : null, p_hidden: hidden, p_limit: 100 });
    return { list, authors: isAdmin && list.length ? await call<Record<string, Author>>('report_authors', { p_city: cityId, p_reports: list.map((r) => r.id) }) : {} };
  }, [cityId, term, status, hidden, isAdmin]);
  return <div className="space-y-4"><h1>Sesizări</h1><p className="text-muted">Deschide o sesizare pentru status, instituție, răspuns, comasare sau ascundere.</p>
    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); setTerm(q.trim()); }}><Input className="min-w-48 flex-1" aria-label="Caută" placeholder="Text, stradă sau cod" value={q} onChange={(e) => setQ(e.target.value)} /><Select className="w-auto" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Toate, fără duplicate</option>{['reported', 'confirmed', 'submitted', 'in_review', 'in_progress', 'resolved', 'reopened', 'duplicate', 'rejected'].map((s) => <option key={s} value={s}>{t(`status.${s}` as MsgKey)}</option>)}</Select><Button type="submit">Caută</Button><label className="flex min-h-12 items-center gap-2"><input type="checkbox" className="size-5" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />Doar cele ascunse</label></form>
    {error && <Notice tone="error">{error}</Notice>}<ul className="space-y-4">{data?.list.map((r) => <li key={r.id}><ReportCard r={r} city={slug} locale="ro" /><AuthorLine a={data.authors[r.id]} /></li>)}</ul>{!data && !error && <SkeletonList />}{data?.list.length === 0 && <p>Nicio sesizare.</p>}</div>;
}
export function AdminIdeas({ cityId }: { cityId: string }) {
  const { data, error, act } = useLoad(() => call<Proposal[]>('list_proposals', { p_city: cityId }), [cityId]), [note, setNote] = useState<Record<string, string>>({});
  return <div className="space-y-4"><h1>Idei</h1>{error && <Notice tone="error">{error}</Notice>}{!data && !error && <SkeletonRows />}{data?.length === 0 && <p>Nicio idee.</p>}<ul className="space-y-3">{data?.map((p) => <li key={p.id}><Card className="space-y-2"><p><strong>{p.title}</strong>, {p.vote_count} voturi</p><Input aria-label="Notă publică" placeholder="Notă publică, scrisă înainte de schimbarea statusului" value={note[p.id] ?? p.status_note ?? ''} onChange={(e) => setNote({ ...note, [p.id]: e.target.value })} />
    <Select aria-label="Status" value={p.status} onChange={(e) => act(() => call('set_proposal_status', { p_proposal: p.id, p_status: e.target.value, p_note: note[p.id] ?? p.status_note ?? '' }))}>{(['open', 'under_review', 'planned', 'done', 'declined'] as const).map((s) => <option key={s} value={s}>{t(`pstatus.${s}`)}</option>)}</Select></Card></li>)}</ul></div>;
}
interface U { id: string; display_name: string; email: string | null; is_banned: boolean; roles: { id: string; role: string; city_id: string | null; institution_id: string | null }[] }
const ROLE: Record<string, string> = { moderator: 'Moderator', institution_rep: 'Reprezentant instituție', city_admin: 'Administrator local', super_admin: 'Superadministrator național' };
export function Users({ cityId, isSuper, institutions }: { cityId: string; isSuper: boolean; institutions: { id: string; name: string }[] }) {
  const [q, setQ] = useState(''), [term, setTerm] = useState<string | null>(null), [role, setRole] = useState('moderator'), [inst, setInst] = useState('');
  const { data, error, act, busy } = useLoad(() => call<U[]>('admin_users', { p_city: cityId, p_search: term }), [cityId, term]);
  return <div className="space-y-4"><h1>Utilizatori</h1><p className="max-w-prose text-muted">Persoana trebuie să intre o dată în cont. Apoi caut-o după adresa exactă de email și acordă-i rolul ales.</p>
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setTerm(q.trim() || null); }}><Input aria-label="Caută" placeholder="Nume sau email exact" value={q} onChange={(e) => setQ(e.target.value)} /><Button type="submit">Caută</Button></form>
    <div className="grid gap-3 sm:grid-cols-2"><Field label="Rolul de acordat"><Select value={role} onChange={(e) => setRole(e.target.value)}>{Object.entries(ROLE).filter(([k]) => isSuper || !k.endsWith('admin')).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>{role === 'institution_rep' && <Field label="Instituția"><Select value={inst} onChange={(e) => setInst(e.target.value)}><option value="" disabled>Alege</option>{institutions.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</Select></Field>}</div>
    {error && <Notice tone="error">{error}</Notice>}
    {!data && !error && <SkeletonRows />}<ul className="divide-y divide-line border-y border-line">{data?.map((u) => <li key={u.id} className="space-y-1 py-3"><p><strong>{u.display_name}</strong> {u.email && <span className="text-muted">{u.email}</span>}{u.is_banned && <span className="text-danger"> suspendat</span>}</p>
      <ul className="flex flex-wrap gap-2">{u.roles.map((r) => <li key={r.id} className="flex items-center gap-1 rounded bg-sunken pl-2">{ROLE[r.role]}<button type="button" disabled={busy} className="min-h-11 px-2 text-danger underline" onClick={() => confirm(`Retragi rolul ${ROLE[r.role]}?`) && act(() => call('revoke_role', { p_id: r.id }))}>Retrage</button></li>)}</ul>
      <div className="flex gap-2"><Button size="sm" variant="outline" disabled={busy || (role === 'institution_rep' && !inst)} onClick={() => act(() => call('grant_role', { p_user: u.id, p_role: role, p_city: cityId, p_institution: inst || null }))}>Acordă: {ROLE[role]}</Button>
        {isSuper && <Button size="sm" variant="danger" disabled={busy} onClick={() => { const why = u.is_banned ? 'ridicare suspendare' : prompt('Motivul suspendării (rămâne în audit):'); if (why) act(() => call('set_banned', { p_user: u.id, p_banned: !u.is_banned, p_reason: why })); }}>{u.is_banned ? 'Ridică suspendarea' : 'Suspendă'}</Button>}</div></li>)}</ul></div>;
}
export function Boundaries({ cityId, has }: { cityId: string; has: string | null }) {
  const a = useAction('ro'), [json, setJson] = useState(''), [src, setSrc] = useState(''), [ok, setOk] = useState(false), [rules, setRules] = useState<{ id: string; categories: { name_ro: string }; institutions: { name: string } }[]>([]), [rule, setRule] = useState('');
  useEffect(() => { browserClient().from('category_routing').select('id,categories(name_ro),institutions(name)').eq('city_id', cityId).then(({ data }) => setRules((data ?? []) as never)); }, [cityId]);
  const save = () => a.doing('op.save', 'ok.save')(async () => { setOk(false); let g: { type: string; geometry?: unknown; features?: { geometry: unknown }[] }; try { g = JSON.parse(json); } catch { throw new Error('H360:GEOJSON'); }
    const geom = g.type === 'FeatureCollection' ? g.features?.[0]?.geometry : g.type === 'Feature' ? g.geometry : g;
    if (rule) await call('set_routing_zone', { p_id: rule, p_geojson: geom }); else await call('set_city_boundary', { p_city: cityId, p_geojson: geom, p_source: src }); setOk(true); });
  return <div className="space-y-4"><h1>Limite și zone</h1><p className="max-w-prose">{has ? `Limita administrativă este setată. Sursa: ${has}.` : 'Limita administrativă nu este setată. Până atunci, sesizările sunt acceptate într-o rază în jurul centrului.'}</p>
    <Field label="Ce definești"><Select value={rule} onChange={(e) => setRule(e.target.value)}><option value="">Limita administrativă a orașului</option>{rules.map((r) => <option key={r.id} value={r.id}>Zona pentru {r.categories.name_ro}: {r.institutions.name}</option>)}</Select></Field>
    <Field label="GeoJSON (Polygon sau MultiPolygon, WGS84)"><Textarea rows={10} className="font-mono text-sm" value={json} onChange={(e) => setJson(e.target.value)} /></Field>{!rule && <Field label="Sursa datelor"><Input value={src} onChange={(e) => setSrc(e.target.value)} placeholder="OpenStreetMap, relația …" /></Field>}
    {a.error && <Notice tone="error">{a.error}</Notice>}{ok && <Notice>Salvat.</Notice>}<Button disabled={a.busy || !json} onClick={save}>Salvează</Button></div>;
}
interface A { id: number; action: string; table_name: string; row_id: string | null; before: object | null; after: object | null; created_at: string; actor_id: string | null }
export function Audit({ cityId }: { cityId: string }) {
  const [page, setPage] = useState(0);
  const { data, error } = useLoad(async () => { const { data: d, error: e } = await browserClient().from('audit_log').select('*').eq('city_id', cityId).order('id', { ascending: false }).range(page * 50, page * 50 + 49); if (e) throw e; return d as A[]; }, [cityId, page]);
  return <div className="space-y-4"><h1>Jurnal de audit</h1>{error && <Notice tone="error">{error}</Notice>}{!data && !error && <SkeletonRows n={8} />}<ul className="divide-y divide-line border-y border-line">{data?.map((a) => <li key={a.id}><details><summary className="min-h-11 cursor-pointer py-2">{fmtDateTime(a.created_at, 'ro')}: {a.action} în {a.table_name} <span className="text-muted">de {a.actor_id ?? 'sistem'}</span></summary><pre className="overflow-x-auto whitespace-pre-wrap pb-3 text-sm">{JSON.stringify({ înainte: a.before, după: a.after }, null, 2)}</pre></details></li>)}</ul>
    <div className="flex gap-2"><Button variant="outline" disabled={!page} onClick={() => setPage(page - 1)}>Mai noi</Button><Button variant="outline" disabled={(data?.length ?? 0) < 50} onClick={() => setPage(page + 1)}>Mai vechi</Button></div></div>;
}
export function PetitionMode() {
  const { data, error, act, busy } = useLoad(async () => { const { data: d, error: e } = await browserClient().from('platform_settings').select('key,value,description').order('key'); if (e) throw e; return d as { key: string; value: string; description: string }[]; }, []);
  const mode = data?.find((x) => x.key === 'petitions_mode')?.value;
  const set = (v: string) => act(async () => { const { data: d, error: e } = await browserClient().from('platform_settings').update({ value: v }).eq('key', 'petitions_mode').select('key'); if (e || !d?.length) throw e ?? new Error('H360:FORBIDDEN'); });
  return <div className="max-w-prose space-y-4"><h1>Mod petiții</h1>{error && <Notice tone="error">{error}</Notice>}{mode === 'live' ? <><Notice tone="error">Petițiile noi pleacă la instituții reale, dacă și serverul permite (PETITIONS_LIVE_ALLOWED).</Notice><Button disabled={busy} onClick={() => set('sandbox')}>Revino la modul de test</Button></> : <><Notice>Mod de test. Fiecare petiție ajunge numai pe emailul celui care o trimite.</Notice><p>Înainte de activare: testează fluxul complet, verifică domeniul de email (SPF, DKIM, DMARC), completează datele operatorului și cere părerea unui jurist despre șabloane.</p><Button variant="danger" disabled={busy || !mode} onClick={() => confirm('Activezi transmiterea reală către instituții?') && set('live')}>Activează transmiterea reală</Button></>}</div>;
}
