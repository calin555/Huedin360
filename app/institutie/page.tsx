import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Header } from '@/components/Header';
import { LeafletMap } from '@/components/LeafletMap';
import { DepartmentSelect, RecipientActions, RecipientFacts } from '@/components/PetitionDetail';
import { ReportCard } from '@/components/ReportCard';
import { Card, Notice } from '@/components/ui';
import { getRoles, getUser, rpc } from '@/lib/data';
import { serverClient } from '@/lib/supabase/server';
import type { City, PetitionRecipient, Report } from '@/lib/types';

type Row = PetitionRecipient & { number: string; who: { name: string; address: string; email: string; phone?: string | null } | null; report: Report; city_slug: string; documents: { id: string; name: string }[] };
export const metadata: Metadata = { title: 'Portal instituție', robots: { index: false } };
export default async function Portal() {
  if (!await getUser()) redirect('/autentificare?next=/institutie');
  const mine = (await getRoles()).filter((r) => r.role === 'institution_rep'); if (!mine.length) notFound();
  const db = await serverClient(), ids = mine.map((r) => r.institution_id!), [{ data: inst }, { data: deps }, petitions] = await Promise.all([db.from('institutions').select('id,name,is_verified,city_id').in('id', ids), db.from('institutions').select('id,name,parent_id').in('parent_id', ids), rpc<Row[]>('portal_petitions')]);
  const list = inst as { id: string; name: string; is_verified: boolean; city_id: string }[], first = list[0]!, { data: city } = await db.from('cities').select('*').eq('id', first.city_id).single() as { data: City };
  const reports = (await rpc<Report[]>('list_reports', { p_city: first.city_id, p_limit: 2000 })).filter((r) => r.institution_id && ids.includes(r.institution_id)), open = reports.filter((r) => !['resolved', 'rejected'].includes(r.status));
  return <><Header locale="ro" /><main id="main" className="mx-auto max-w-4xl space-y-8 px-4 py-6"><div><h1>{list.map((i) => i.name).join(', ')}</h1><p className="text-muted">Huedin360 este o platformă civică independentă, nu un serviciu oficial al instituției.</p></div>
    {!first.is_verified && <Notice tone="error">Instituția nu este încă verificată de administrator. Nu poți răspunde până atunci.</Notice>}
    <section className="space-y-3"><h2>Petiții primite ({petitions.length})</h2>{petitions.length === 0 && <p>Nicio petiție transmisă prin platformă.</p>}{petitions.map((x) => <Card key={x.id} className="space-y-3"><h3>{x.number}: {x.subject}</h3>{x.who && <p>{x.who.name}, {x.who.address}, {x.who.email}{x.who.phone && `, ${x.who.phone}`}</p>}<RecipientFacts x={x} locale="ro" />{x.documents.map((d) => <a key={d.id} className="text-link block" href={`/api/petitions/doc/${d.id}`} target="_blank" rel="noopener">{d.name}</a>)}
      <DepartmentSelect x={x} options={(deps as { id: string; name: string; parent_id: string }[]).filter((d) => d.parent_id === x.institution_id)} /><RecipientActions x={x} number={x.number} locale="ro" portal /></Card>)}</section>
    <section className="space-y-3"><h2>Sesizări în lucru ({open.length})</h2><p className="text-muted">Deschide o sesizare ca să schimbi statusul, să răspunzi public sau să adaugi fotografii după intervenție.</p>
      <div className="h-80 overflow-hidden rounded-lg border border-line"><LeafletMap label="Harta sesizărilor instituției" center={{ lat: city.center_lat, lng: city.center_lng }} zoom={city.default_zoom} boundary={null} reports={open} /></div>
      <ul className="space-y-2">{open.map((r) => <li key={r.id}><ReportCard r={r} city={city.slug} locale="ro" /></li>)}</ul><Link className="text-link" href={`/api/export?city=${city.slug}&format=xlsx`} prefetch={false}>Exportă sesizările orașului în Excel</Link></section></main></>;
}
