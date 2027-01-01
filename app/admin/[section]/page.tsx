import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Crud } from '@/components/admin/Crud';
import { AdminIdeas, AdminReports, Audit, Boundaries, Moderation, PetitionMode, Users } from '@/components/admin/Panels';
import { Toggles } from '@/components/Chrome';
import { CRUD, SECTIONS } from '@/lib/admin-config';
import { getRoles, getUser } from '@/lib/data';
import { serverClient } from '@/lib/supabase/server';
import { cn } from '@/lib/util';

export const metadata: Metadata = { title: 'Administrare', robots: { index: false } };
type C = { id: string; slug: string; name: string; boundary_source: string | null };
export default async function AdminSection({ params, searchParams }: { params: Promise<{ section: string }>; searchParams: Promise<{ oras?: string }> }) {
  const { section } = await params, { oras } = await searchParams, user = await getUser();
  if (!user) redirect(`/autentificare?next=/admin/${section}`);
  const roles = await getRoles(), isSuper = roles.some((r) => r.role === 'super_admin'), db = await serverClient();
  const all = ((await db.from('cities').select('id,slug,name,boundary_source').order('name')).data ?? []) as C[];
  const cities = all.filter((c) => isSuper || roles.some((r) => r.city_id === c.id && r.role !== 'institution_rep'));
  const city = cities.find((c) => c.slug === oras) ?? cities[0];
  if (!city) notFound();
  const isAdmin = isSuper || roles.some((r) => r.city_id === city.id && r.role === 'city_admin');
  const menu = SECTIONS.filter((s) => s.role === 'staff' || (s.role === 'admin' && isAdmin) || isSuper);
  if (!menu.some((s) => s.key === section)) notFound();
  const institutions = section === 'utilizatori' ? ((await db.from('institutions').select('id,name').eq('city_id', city.id).order('name')).data ?? []) as { id: string; name: string }[] : [];
  const p = { cityId: city.id };
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <aside className="border-b border-line bg-surface p-4 md:border-b-0 md:border-r"><div className="flex items-center justify-between"><Link href={`/${city.slug}`} className="font-display text-xl font-extrabold">Huedin360</Link><Toggles locale="ro" /></div>
        <nav aria-label="Orașe" className="mt-2 flex gap-2 overflow-x-auto md:flex-col md:gap-0">{cities.length > 1 && cities.map((c) => <Link key={c.id} href={`/admin/${section}?oras=${c.slug}`} aria-current={c.id === city.id || undefined} className={cn('flex min-h-11 items-center whitespace-nowrap', c.id === city.id ? 'font-semibold' : 'text-muted')}>{c.name}</Link>)}</nav>
        <nav aria-label="Administrare" className="mt-3 flex gap-1 overflow-x-auto border-t border-line pt-3 md:flex-col">{menu.map((s) => <Link key={s.key} href={`/admin/${s.key}?oras=${city.slug}`} aria-current={s.key === section ? 'page' : undefined} className={cn('flex min-h-11 items-center whitespace-nowrap rounded px-3', s.key === section ? 'bg-sunken font-semibold text-brand-ink' : 'hover:bg-sunken')}>{s.title}</Link>)}</nav></aside>
      <main id="main" className="min-w-0 max-w-4xl p-4 pb-24 md:p-8">{section === 'moderare' ? <Moderation {...p} slug={city.slug} /> : section === 'sesizari' ? <AdminReports {...p} slug={city.slug} isAdmin={isAdmin} /> : section === 'idei' ? <AdminIdeas {...p} /> : section === 'utilizatori' ? <Users {...p} isSuper={isSuper} institutions={institutions} /> : section === 'limite' ? <Boundaries {...p} has={city.boundary_source} /> : section === 'petitii' ? <PetitionMode /> : section === 'audit' ? <Audit {...p} /> : CRUD[section] ? <Crud key={section + city.id} section={section} {...p} isSuper={isSuper} userId={user.id} /> : null}</main>
    </div>
  );
}
