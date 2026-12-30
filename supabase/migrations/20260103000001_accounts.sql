-- Cont: datele pentru petiții (criptate), preferințe de notificare, rezumat zilnic pe email.
set search_path = public, extensions;
alter table profiles add column notify_status boolean not null default true, add column notify_petitions boolean not null default true, add column notify_email boolean not null default true;
grant update (notify_status, notify_petitions, notify_email) on profiles to authenticated;
alter table profiles add constraint profiles_locale_check check (locale in ('ro','hu')) not valid;

-- Separat de profil: administratorii văd profilurile, dar nu și aceste date. Nu provin niciodată automat din contul Google.
create table citizen_details (
  user_id uuid primary key references profiles(id) on delete cascade, pii bytea not null, confirmed_at timestamptz not null default now()
);
alter table citizen_details enable row level security; revoke all on citizen_details from anon, authenticated;

create function my_details() returns jsonb language sql stable security definer set search_path = public as $$
  select pii_dec(pii)||jsonb_build_object('confirmed_at',confirmed_at) from citizen_details where user_id=auth.uid() $$;
create function save_details(p_name text, p_address text, p_locality text, p_phone text, p_confirmed boolean) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); begin
  if p_confirmed is not true then raise exception 'H360:CONFIRM_DETAILS'; end if;
  if char_length(trim(coalesce(p_name,''))) not between 5 and 100 or char_length(trim(coalesce(p_address,''))) not between 3 and 120 or char_length(trim(coalesce(p_locality,''))) not between 2 and 60 then raise exception 'H360:PETITIONER'; end if;
  if nullif(trim(p_phone),'') is not null and trim(p_phone) !~ '^\+?[0-9 ().-]{6,20}$' then raise exception 'H360:PHONE'; end if;
  insert into citizen_details(user_id,pii) values (u,pii_enc(jsonb_build_object('name',trim(p_name),'address',trim(p_address),'locality',trim(p_locality),'phone',nullif(trim(p_phone),''))))
  on conflict (user_id) do update set pii=excluded.pii, confirmed_at=now(); end $$;
create function delete_details() returns void language sql security definer set search_path = public as $$ delete from citizen_details where user_id=auth.uid() $$;
-- Telefonul este opțional și se adaugă la petiție înainte de trimitere.
create function set_petition_phone(p_petition uuid, p_phone text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); begin
  if p_phone is null or trim(p_phone) !~ '^\+?[0-9 ().-]{6,20}$' then raise exception 'H360:PHONE'; end if;
  update petitions p set pii=pii_enc(pii_dec(pii)||jsonb_build_object('phone',trim(p_phone))) where id=p_petition and citizen_id=u and pii is not null
    and not exists (select 1 from petition_recipients x where x.petition_id=p.id and x.status not in ('generated','approved','failed')); end $$;

-- Cel mult un email pe zi, numai către adresa confirmată a contului. Notificările existente nu se trimit retroactiv.
alter table notifications add column emailed_at timestamptz; update notifications set emailed_at=now();
create index notifications_email_idx on notifications(user_id) where emailed_at is null;
create function email_digest() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x),'[]') from (select n.user_id,u.email,p.locale,jsonb_agg(jsonb_build_object('id',n.id,'kind',n.kind,'payload',n.payload,'url',n.url) order by n.id) items
    from notifications n join profiles p on p.id=n.user_id join auth.users u on u.id=n.user_id
    where n.emailed_at is null and n.created_at>now()-interval '3 days' and p.notify_email and not p.is_banned and u.email is not null and u.email_confirmed_at is not null
      and ((n.kind in ('status','investment') and p.notify_status) or (n.kind='petition' and p.notify_petitions)) group by 1,2,3 limit 100) x $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure s, p.proname n from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('my_details','save_details','delete_details','set_petition_phone','email_digest') loop
    execute format('revoke execute on function %s from public, anon, authenticated, service_role', f.s);
    execute format('grant execute on function %s to %s', f.s, case when f.n='email_digest' then 'service_role' else 'authenticated' end); end loop; end $$;
