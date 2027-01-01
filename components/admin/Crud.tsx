'use client';
import { useCallback, useEffect, useState } from 'react';
import { CRUD, type FieldDef } from '@/lib/admin-config';
import { browserClient } from '@/lib/supabase/browser';
import { beginOp } from '../feedback-store';
import { SkeletonRows } from '../Skeleton';
import { Button, Card, Field, Input, Notice, Select, Textarea } from '../ui';

type Row = Record<string, unknown> & { id?: string };
const toLocal = (iso: unknown) => { if (!iso) return ''; const d = new Date(String(iso)); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
const parse = (f: FieldDef, v: unknown) => {
  if (f.type === 'checkbox') return Boolean(v);
  if (f.type === 'lines') return typeof v === 'string' ? v.split('\n').map((x) => x.trim()).filter(Boolean) : v ?? [];
  if (v === '' || v === undefined || v === null) return null;
  return f.type === 'number' ? Number(v) : f.type === 'datetime' ? new Date(String(v)).toISOString() : typeof v === 'string' ? v.trim() : v;
};
const explain = (e: { message: string; code?: string }) => /row-level security|FORBIDDEN|permission/.test(e.message) ? 'Nu ai dreptul să modifici acest rând.' : e.code === '23505' ? 'Există deja un rând cu aceeași valoare unică.' : e.code === '23503' ? 'Rândul este folosit în altă parte și nu poate fi șters. Dezactivează-l.' : e.code === '23514' ? 'O valoare nu respectă regulile câmpului. Verifică linkurile, numerele și datele.' : 'Salvarea nu a reușit. Verifică valorile și încearcă din nou.';

export function Crud({ section, cityId, isSuper, userId }: { section: string; cityId: string; isSuper: boolean; userId: string }) {
  const def = CRUD[section]!, [rows, setRows] = useState<Row[] | null>(null), [refs, setRefs] = useState<Record<string, Row[]>>({}), [edit, setEdit] = useState<Row | null>(null), [msg, setMsg] = useState<{ e: boolean; t: string } | null>(null), [busy, setBusy] = useState(false);
  const fields = def.fields.filter((f) => isSuper || !f.superOnly);
  const load = useCallback(async () => {
    const db = browserClient(); let q = db.from(def.table).select('*');
    if (!def.global) q = q.eq('city_id', cityId); else if (def.table === 'cities' && !isSuper) q = q.eq('id', cityId);
    const { data, error } = await q.order(def.order, { ascending: !/_at$/.test(def.order) }).limit(500);
    if (error) setMsg({ e: true, t: explain(error) }); else setRows(data as Row[]);
    const out: Record<string, Row[]> = {};
    for (const f of def.fields) if (f.ref) { let r = db.from(f.ref.table).select(`id,${f.ref.value ? `${f.ref.value},` : ''}${f.ref.label}`); if (f.ref.table !== 'categories' && !f.ref.all) r = r.eq('city_id', cityId); out[f.key] = ((await r.order(f.ref.label)).data ?? []) as unknown as Row[]; }
    setRefs(out);
  }, [def, cityId, isSuper]);
  useEffect(() => { load(); }, [load]);
  const name = (r: Row) => fields.filter((f) => f.ref).length && def.label.endsWith('_id') ? fields.filter((f) => f.ref && f.required).map((f) => String(refs[f.key]?.find((x) => x.id === r[f.key])?.[f.ref!.label] ?? '…')).join(': ') + (r.road ? ` (drum: ${r.road})` : '') : String(r[def.label]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); const op = beginOp('Se salvează…');
    const v: Row = Object.fromEntries(fields.map((f) => [f.key, parse(f, edit![f.key])]));
    const db = browserClient();
    if (!edit!.id) { if (!def.global) v.city_id = cityId; if (def.table === 'alerts') v.author_id = userId; }
    const { data, error } = edit!.id ? await db.from(def.table).update(v).eq('id', edit!.id).select('id') : await db.from(def.table).insert(v).select('id');
    setBusy(false);
    if (error || !data?.length) { const why = error ? explain(error) : 'Nu ai dreptul să modifici acest rând.'; op.fail(why); return setMsg({ e: true, t: why }); }
    op.ok('Salvat'); setEdit(null); setMsg({ e: false, t: 'Salvat.' }); load();
  };
  const remove = async (r: Row) => {
    if (!confirm(`Ștergi definitiv „${name(r)}”?`)) return;
    const op = beginOp('Se șterge…');
    const { data, error } = await browserClient().from(def.table).delete().eq('id', r.id!).select('id');
    const why = error ? explain(error) : !data?.length ? 'Nu ai dreptul să ștergi acest rând.' : null;
    if (why) op.fail(why); else op.ok('Șters'); setMsg(why ? { e: true, t: why } : { e: false, t: 'Șters.' }); load();
  };
  const input = (f: FieldDef) => {
    const v = edit![f.key], set = (x: unknown) => setEdit({ ...edit!, [f.key]: x });
    if (f.type === 'checkbox') return <label key={f.key} className="flex min-h-12 items-center gap-3"><input type="checkbox" className="size-6 accent-(--brand)" checked={Boolean(v)} onChange={(e) => set(e.target.checked)} />{f.label}</label>;
    const p = { required: f.required, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(e.target.value) };
    return <Field key={f.key} label={f.label}>{f.type === 'textarea' ? <Textarea {...p} value={String(v ?? '')} /> : f.type === 'lines' ? <Textarea {...p} value={Array.isArray(v) ? v.join('\n') : String(v ?? '')} />
      : f.type === 'select' ? <Select {...p} value={String(v ?? '')}>{f.options!.map((o) => <option key={o} value={o}>{o || 'Nu depinde de drum'}</option>)}</Select>
      : f.type === 'ref' ? <Select {...p} value={String(v ?? '')}><option value="" disabled={f.required}>{f.required ? 'Alege' : 'Niciunul'}</option>{refs[f.key]?.map((o) => <option key={o.id} value={String(o[f.ref!.value ?? 'id'])}>{String(o[f.ref!.label])}</option>)}</Select>
      : <Input {...p} type={f.type === 'datetime' ? 'datetime-local' : f.type} step={f.type === 'number' ? 'any' : undefined} value={f.type === 'datetime' && String(v ?? '').length > 16 ? toLocal(v) : String(v ?? '')} className={f.type === 'color' ? 'w-24 p-1' : ''} />}</Field>;
  };
  const canAdd = !(def.table === 'cities' && !isSuper);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1>{def.title}</h1>{!edit && canAdd && <Button onClick={() => { setMsg(null); setEdit({ ...def.defaults }); }}>Adaugă</Button>}</div>
      {def.intro && <p className="max-w-prose text-muted">{def.intro}</p>}{msg && <Notice tone={msg.e ? 'error' : 'info'}>{msg.t}</Notice>}
      {edit && <Card className="rise"><form onSubmit={save} className="space-y-4"><div className="grid gap-4 md:grid-cols-2">{fields.map(input)}</div><div className="flex gap-2"><Button type="submit" disabled={busy}>Salvează</Button><Button variant="ghost" onClick={() => setEdit(null)}>Renunță</Button></div></form></Card>}
      {!rows && !msg && <SkeletonRows />}{rows?.length === 0 && !edit && <p>Nu există încă înregistrări.</p>}
      <ul className="divide-y divide-line border-y border-line">{rows?.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="min-w-0 flex-1">{name(r)}{(r.is_active === false || r.is_published === false || r.is_hidden === true) && <span className="text-muted"> (nu este public)</span>}</span>
        <span className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => { setMsg(null); setEdit(r); scrollTo(0, 0); }}>Modifică</Button>{(def.table !== 'cities' || isSuper) && <Button size="sm" variant="ghost" className="text-danger" onClick={() => remove(r)}>Șterge</Button>}</span></li>)}</ul>
    </div>
  );
}
