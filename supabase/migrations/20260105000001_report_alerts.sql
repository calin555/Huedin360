-- Email către administrator la fiecare sesizare publicată. Adresa se setează în platform_settings; gol = oprit.
set search_path = public, extensions;
insert into platform_settings(key,value,description) values ('report_alert_email','','Adresa care primește un email la fiecare sesizare nouă; gol = oprit') on conflict (key) do nothing;
create table report_alerts (report_id uuid primary key references reports(id) on delete cascade, claimed_at timestamptz not null default now());
alter table report_alerts enable row level security; revoke all on report_alerts from anon, authenticated; grant all on report_alerts to service_role;
insert into report_alerts(report_id) select id from reports;   -- sesizările vechi nu declanșează emailuri

-- Rezervă atomic sesizările neanunțate, ca un email să nu plece de două ori. Fără p_public_id le ia pe toate (recuperarea zilnică).
create function claim_report_alerts(p_public_id text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare dest text := (select nullif(trim(value),'') from platform_settings where key='report_alert_email'); res jsonb; begin
  if dest is null then return '[]'; end if;
  with n as (insert into report_alerts(report_id) select r.id from reports r where not r.is_hidden and (p_public_id is null or r.public_id=p_public_id) and not exists (select 1 from report_alerts a where a.report_id=r.id) order by r.created_at limit 20 on conflict do nothing returning report_id)
  select coalesce(jsonb_agg(report_json(r) || jsonb_build_object('to',dest,'city',c.name,'city_slug',c.slug,'author',case when r.is_anonymous then null else (select display_name from profiles where id=r.author_id) end,'institution',(select name from institutions where id=r.institution_id),'photos',(select count(*) from report_media where report_id=r.id)) order by r.created_at),'[]') into res
    from n join reports r on r.id=n.report_id join cities c on c.id=r.city_id;
  return res; end $$;
revoke execute on function claim_report_alerts(text) from public, anon, authenticated; grant execute on function claim_report_alerts(text) to service_role;
