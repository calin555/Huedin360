-- Smart Civic: registru de instituții cu surse, motor de reguli, petiții, livrări, răspunsuri, termene.
create extension if not exists pgcrypto with schema extensions;
set search_path = public, extensions;

-- Cheia de criptare a identității petiționarilor stă în Supabase Vault, nu în tabele și nu în cod.
do $$ begin if not exists (select 1 from vault.secrets where name='petition_pii') then
  perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'petition_pii','Cheia identității petiționarilor'); end if; end $$;
create function pii_enc(p jsonb) returns bytea language sql volatile security definer set search_path = public, extensions as $$
  select pgp_sym_encrypt(p::text,(select decrypted_secret from vault.decrypted_secrets where name='petition_pii')) $$;
create function pii_dec(p bytea) returns jsonb language sql stable security definer set search_path = public, extensions as $$
  select pgp_sym_decrypt(p,(select decrypted_secret from vault.decrypted_secrets where name='petition_pii'))::jsonb $$;

alter table cities add constraint cities_slug_reserved check (slug not in ('petitii','institutie'));
alter table cities add column is_municipality boolean not null default false;  -- decide administratorul drumurilor naționale (OG 43/1997, art. 21)
alter table institutions add column parent_id uuid references institutions(id) on delete cascade, add column scope text not null default 'local' check (scope in ('local','county','national')),
  add column address text, add column notes text, add column source_url text check (source_url is null or source_url ~ '^https?://');

create table platform_settings (key text primary key, value text not null, description text not null);
insert into platform_settings values ('petitions_mode','sandbox','sandbox = emailul ajunge doar la petiționar; live = ajunge la instituții'),('retention_days','1095','După câte zile de la crearea petiției se șterge identitatea petiționarului');

create table institution_contacts (
  id uuid primary key default gen_random_uuid(), city_id uuid not null references cities(id) on delete cascade, institution_id uuid not null references institutions(id) on delete cascade,
  kind text not null check (kind in ('email','phone','form')), value text not null, purpose text,
  for_petitions boolean not null default false,       -- numai canalele confirmate pentru petiții pot primi emailuri
  source_url text not null check (source_url ~ '^https?://'), verified_on date not null default current_date,
  check (kind<>'email' or value ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'), check (kind<>'form' or value ~ '^https?://'), unique (institution_id,kind,value)
);
create table institution_jurisdictions (
  id uuid primary key default gen_random_uuid(), city_id uuid not null references cities(id) on delete cascade, institution_id uuid not null references institutions(id) on delete cascade,
  zone geometry(MultiPolygon,4326) not null, source_url text
);
create table legal_references (
  id uuid primary key default gen_random_uuid(), key text not null unique, citation text not null, summary text not null,
  source_url text not null check (source_url ~ '^https?://'), verified_on date not null, is_active boolean not null default true
);
create table routing_rules (
  id uuid primary key default gen_random_uuid(), city_id uuid not null references cities(id) on delete cascade, category_id uuid not null references categories(id) on delete cascade,
  road text check (road in ('national','county','local','private','unknown')),   -- null = nu depinde de drum
  institution_id uuid not null references institutions(id) on delete cascade, role text not null default 'primary' check (role in ('primary','secondary')),
  reason text not null, legal_key text references legal_references(key), certainty text not null check (certainty in ('high','medium','low')),
  is_active boolean not null default true, unique nulls not distinct (city_id,category_id,road,institution_id)
);
create table report_roads (
  report_id uuid primary key references reports(id) on delete cascade, osm_way bigint, ref text, name text, road_class text not null check (road_class in ('national','county','communal','street','private','unknown')),
  administrator text not null check (administrator in ('national','county','local','private','unknown')), certainty text not null check (certainty in ('high','medium','low')), explanation text not null, checked_at timestamptz not null default now()
);

create type petition_status as enum ('collecting','generated','approved','sending','sent','delivered','registered','redirected','in_review','answered','resolved','failed');
create table petitions (
  id uuid primary key default gen_random_uuid(), seq bigint generated always as identity unique, city_id uuid not null references cities(id) on delete restrict,
  report_id uuid not null references reports(id) on delete restrict, citizen_id uuid references profiles(id) on delete set null, pii bytea,
  kind text not null default 'individual' check (kind in ('individual','collective','followup')), parent_recipient_id uuid,
  mode text not null check (mode in ('sandbox','live')), reply_token text not null unique default substr(md5(gen_random_uuid()::text),1,10),
  collecting boolean not null default false, idempotency_key uuid not null unique, approved_at timestamptz, created_at timestamptz not null default now()
);
create table petition_recipients (
  id uuid primary key default gen_random_uuid(), petition_id uuid not null references petitions(id) on delete cascade, institution_id uuid not null references institutions(id) on delete restrict,
  department_id uuid references institutions(id) on delete set null, to_email text not null, role text not null, reason text not null, certainty text not null, legal text,
  subject text not null check (char_length(subject) between 5 and 200), body text not null check (char_length(body) between 100 and 8000),
  status petition_status not null default 'generated', registration_no text, registered_on date, due_on date, answered_on date, unique (petition_id,institution_id)
);
alter table petitions add foreign key (parent_recipient_id) references petition_recipients(id) on delete set null;
create table petition_signatories (
  petition_id uuid not null references petitions(id) on delete cascade, user_id uuid not null references profiles(id) on delete cascade, pii bytea not null, consented_at timestamptz not null default now(), primary key (petition_id,user_id)
);
create table petition_deliveries (
  id uuid primary key default gen_random_uuid(), recipient_id uuid not null references petition_recipients(id) on delete cascade, actual_to text not null, provider_id text unique,
  state text not null check (state in ('accepted','delivered','bounced','failed')), error text, created_at timestamptz not null default now(), delivered_at timestamptz
);
create table petition_responses (
  id uuid primary key default gen_random_uuid(), recipient_id uuid references petition_recipients(id) on delete cascade, petition_id uuid not null references petitions(id) on delete cascade,
  source text not null check (source in ('inbound','manual','portal')), from_email text, subject text, body text, suggested_no text, suggested_date date, external_id text unique,
  confirmed boolean not null default false, received_at timestamptz not null default now()
);
create table petition_documents (
  id uuid primary key default gen_random_uuid(), petition_id uuid not null references petitions(id) on delete cascade, recipient_id uuid references petition_recipients(id) on delete cascade,
  response_id uuid references petition_responses(id) on delete cascade, kind text not null check (kind in ('petition','response')), path text not null unique, name text not null, sha256 text not null, created_at timestamptz not null default now()
);
create table petition_deadlines (
  id uuid primary key default gen_random_uuid(), recipient_id uuid not null references petition_recipients(id) on delete cascade, kind text not null check (kind in ('base','extension','redirect')),
  starts_on date not null, days int not null check (days between 1 and 60), due_on date not null, legal_key text references legal_references(key), created_at timestamptz not null default now()
);
create table petition_status_history (
  id bigint generated always as identity primary key, petition_id uuid not null references petitions(id) on delete cascade, recipient_id uuid references petition_recipients(id) on delete cascade,
  status petition_status not null, note text, actor text not null default 'system', created_at timestamptz not null default now()
);
create index petitions_citizen_idx on petitions(citizen_id, created_at desc); create index petitions_report_idx on petitions(report_id);
create index petition_recipients_inst_idx on petition_recipients(institution_id);

-- ---------- RLS ----------
do $$ declare t text; begin
  foreach t in array array['platform_settings','institution_contacts','institution_jurisdictions','legal_references','routing_rules','report_roads','petitions','petition_recipients','petition_signatories','petition_deliveries','petition_responses','petition_documents','petition_deadlines','petition_status_history'] loop
    execute format('alter table %I enable row level security', t); execute format('revoke all on %I from anon, authenticated', t); execute format('grant all on %I to service_role', t); end loop;
  foreach t in array array['institution_contacts','institution_jurisdictions','legal_references','routing_rules','report_roads'] loop
    execute format('grant select on %I to anon, authenticated', t); execute format('create policy %I on %I for select using (true)', t||'_read', t); end loop;
  foreach t in array array['institution_contacts','institution_jurisdictions','routing_rules'] loop
    execute format('grant insert, update, delete on %I to authenticated', t);
    execute format('create policy %I on %I for all using (is_admin(city_id)) with check (is_admin(city_id))', t||'_admin', t);
    execute format('create trigger audit after insert or update or delete on %I for each row execute function audit_row()', t); end loop;
end $$;
grant usage, select on all sequences in schema public to service_role;
grant insert, update, delete on legal_references to authenticated; create policy legal_admin on legal_references for all using (is_super()) with check (is_super());
grant select, update on platform_settings to authenticated; create policy settings_admin on platform_settings for all using (is_super()) with check (is_super());
create trigger audit after insert or update or delete on legal_references for each row execute function audit_row();
-- Petițiile nu se citesc direct din tabele de către nimeni: numai prin funcțiile de mai jos, care filtrează după cine întreabă.

create function same_city_petitions() returns trigger language plpgsql security definer set search_path = public as $$
begin if new.city_id is distinct from (select city_id from institutions where id=new.institution_id) then raise exception 'H360:CROSS_CITY'; end if; return new; end $$;
create trigger same_city before insert or update on institution_contacts for each row execute function same_city_petitions();
create trigger same_city before insert or update on institution_jurisdictions for each row execute function same_city_petitions();
create trigger same_city before insert or update on routing_rules for each row execute function same_city_petitions();
create function audit_setting() returns trigger language plpgsql security definer set search_path = public as $$
begin if new.key='petitions_mode' and new.value not in ('sandbox','live') then raise exception 'H360:STATE'; end if;
  insert into audit_log(actor_id,action,table_name,row_id,before,after) values (auth.uid(),'UPDATE','platform_settings',new.key,to_jsonb(old.value),to_jsonb(new.value)); return new; end $$;
create trigger audit_setting before update on platform_settings for each row execute function audit_setting();

create function petition_no(p_seq bigint) returns text language sql immutable set search_path = public as $$ select 'HD360-'||lpad(p_seq::text,6,'0') $$;
create function petition_mode() returns text language sql stable security definer set search_path = public as $$ select value from platform_settings where key='petitions_mode' $$;

-- ---------- Motorul de reguli ----------
create function petition_plan(p_report uuid) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare r reports; rd report_roads; dep boolean; adm text; res jsonb; begin
  select * into r from reports where id=p_report and not is_hidden; if not found then raise exception 'H360:NOT_FOUND'; end if;
  select * into rd from report_roads where report_id=p_report;
  dep := exists (select 1 from routing_rules where city_id=r.city_id and category_id=r.category_id and road is not null and is_active);
  adm := coalesce(rd.administrator,'unknown');
  select coalesce(jsonb_agg(x order by x->>'role', x->>'certainty', x->>'name'),'[]') into res from (
    select jsonb_build_object('institution_id',i.id,'name',i.name,'role',q.role,'reason',q.reason,'certainty',q.certainty,'legal',l.citation,'legal_summary',l.summary,'legal_url',l.source_url,'address',i.address,
      'email',(select value from institution_contacts c where c.institution_id=i.id and kind='email' and for_petitions order by verified_on desc limit 1),
      'email_source',(select c.source_url from institution_contacts c where c.institution_id=i.id and kind='email' and for_petitions order by verified_on desc limit 1),
      'email_verified_on',(select c.verified_on from institution_contacts c where c.institution_id=i.id and kind='email' and for_petitions order by verified_on desc limit 1),
      'form',(select value from institution_contacts c where c.institution_id=i.id and kind='form' order by verified_on desc limit 1),
      'already',exists(select 1 from petition_recipients pr join petitions p on p.id=pr.petition_id where p.report_id=r.id and p.citizen_id=auth.uid() and pr.institution_id=i.id and p.kind<>'followup' and p.mode=petition_mode() and pr.status<>'failed'),
      'others',(select count(*) from petition_recipients pr join petitions p on p.id=pr.petition_id where p.report_id=r.id and p.mode='live' and p.citizen_id is distinct from auth.uid() and pr.institution_id=i.id and pr.status not in ('failed','generated'))) x
    from routing_rules q join institutions i on i.id=q.institution_id and i.is_active left join legal_references l on l.key=q.legal_key and l.is_active
    where q.city_id=r.city_id and q.category_id=r.category_id and q.is_active and (q.road is null or q.road=adm)
      and (not exists (select 1 from institution_jurisdictions j where j.institution_id=i.id) or exists (select 1 from institution_jurisdictions j where j.institution_id=i.id and ST_Covers(j.zone, ST_SetSRID(ST_MakePoint(r.lng,r.lat),4326))))) z;
  return jsonb_build_object('recipients',res,'road_dependent',dep,'road',case when dep and rd.report_id is not null then to_jsonb(rd)-'report_id' end,'mode',petition_mode(),
    'needs_verification', jsonb_array_length(res)=0 or (dep and adm in ('unknown','private')) or not exists (select 1 from jsonb_array_elements(res) e where e->>'role'='primary' and e->>'certainty'<>'low')); end $$;

create function p_log(p_petition uuid, p_recipient uuid, p_status petition_status, p_note text, p_actor text) returns void language sql security definer set search_path = public as $$
  insert into petition_status_history(petition_id,recipient_id,status,note,actor) values (p_petition,p_recipient,p_status,p_note,p_actor) $$;

-- p_recipients: [{institution_id, subject, body}]. Adresa, motivul și temeiul vin din registru, nu de la client.
create function create_petition(p_report uuid, p_name text, p_address text, p_recipients jsonb, p_key uuid, p_collective boolean default false, p_parent uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); r reports; p petitions; x jsonb; pl jsonb; rec uuid; mail text; par petition_recipients; begin
  select * into p from petitions where idempotency_key=p_key; if found then if p.citizen_id is distinct from u then raise exception 'H360:FORBIDDEN'; end if; return jsonb_build_object('id',p.id,'number',petition_no(p.seq),'repeat',true); end if;
  perform rate_limit('petition:'||u, 10, interval '1 day');
  select * into r from reports where id=p_report and not is_hidden for update; if not found then raise exception 'H360:NOT_FOUND'; end if;
  if r.status in ('resolved','rejected','duplicate') then raise exception 'H360:STATE'; end if;
  select email into mail from auth.users where id=u;
  if char_length(trim(coalesce(p_name,'')))<5 or char_length(trim(coalesce(p_address,'')))<8 or mail is null then raise exception 'H360:PETITIONER'; end if;
  if coalesce(jsonb_array_length(p_recipients),0) not between 1 and 5 then raise exception 'H360:RECIPIENTS'; end if;
  if p_parent is not null then
    select pr.* into par from petition_recipients pr join petitions q on q.id=pr.petition_id where pr.id=p_parent and q.citizen_id=u;
    if par.id is null or par.due_on is null or par.due_on>=current_date or par.answered_on is not null then raise exception 'H360:NOT_OVERDUE'; end if;
    if exists (select 1 from petitions where parent_recipient_id=p_parent and created_at>now()-interval '30 days') then raise exception 'H360:ALREADY'; end if;
  end if;
  insert into petitions(city_id,report_id,citizen_id,pii,kind,parent_recipient_id,mode,collecting,idempotency_key,approved_at)
  values (r.city_id,r.id,u,pii_enc(jsonb_build_object('name',trim(p_name),'address',trim(p_address),'email',mail)),case when p_parent is not null then 'followup' when p_collective then 'collective' else 'individual' end,p_parent,petition_mode(),p_collective,p_key,case when p_collective then null else now() end) returning * into p;
  perform p_log(p.id,null,'generated',null,'citizen'); if p_collective then perform p_log(p.id,null,'collecting',null,'citizen'); else perform p_log(p.id,null,'approved',null,'citizen'); end if;
  for x in select * from jsonb_array_elements(p_recipients) loop
    select e into pl from jsonb_array_elements(petition_plan(r.id)->'recipients') e where e->>'institution_id'=x->>'institution_id';
    if pl is null or (p_parent is not null and par.institution_id::text is distinct from x->>'institution_id') then raise exception 'H360:RECIPIENTS'; end if;
    if pl->>'email' is null then raise exception 'H360:NO_INSTITUTION_EMAIL'; end if;
    if p_parent is null and (pl->>'already')::boolean then raise exception 'H360:ALREADY'; end if;
    insert into petition_recipients(petition_id,institution_id,to_email,role,reason,certainty,legal,subject,body,status)
    values (p.id,(x->>'institution_id')::uuid,pl->>'email',pl->>'role',pl->>'reason',pl->>'certainty',pl->>'legal',trim(x->>'subject'),trim(x->>'body'),case when p_collective then 'generated' else 'approved' end::petition_status) returning id into rec;
  end loop;
  if p_collective then insert into petition_signatories(petition_id,user_id,pii) values (p.id,u,p.pii); end if;
  return jsonb_build_object('id',p.id,'number',petition_no(p.seq),'repeat',false); end $$;

create function sign_petition(p_number text, p_name text, p_address text) returns int language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); p petitions; mail text; begin perform rate_limit('sign:'||u, 10, interval '1 day');
  select * into p from petitions where petition_no(seq)=p_number; if not found or not p.collecting then raise exception 'H360:STATE'; end if;
  if char_length(trim(coalesce(p_name,'')))<5 or char_length(trim(coalesce(p_address,'')))<8 then raise exception 'H360:PETITIONER'; end if;
  select email into mail from auth.users where id=u;
  insert into petition_signatories(petition_id,user_id,pii) values (p.id,u,pii_enc(jsonb_build_object('name',trim(p_name),'address',trim(p_address),'email',mail))) on conflict do nothing;
  return (select count(*) from petition_signatories where petition_id=p.id); end $$;
create function unsign_petition(p_number text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); begin delete from petition_signatories s using petitions p where p.id=s.petition_id and petition_no(p.seq)=p_number and s.user_id=u and p.collecting and p.citizen_id is distinct from u; end $$;
create function close_collection(p_petition uuid) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); begin
  update petitions set collecting=false, approved_at=now() where id=p_petition and citizen_id=u and collecting; if not found then raise exception 'H360:STATE'; end if;
  update petition_recipients set status='approved' where petition_id=p_petition and status='generated'; perform p_log(p_petition,null,'approved',null,'citizen'); end $$;

-- ---------- Server: revendicare atomică înainte de trimitere (o singură trimitere, chiar la dublu click) ----------
create function claim_petition(p_petition uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p petitions; res jsonb; begin
  select * into p from petitions where id=p_petition and approved_at is not null and not collecting for update; if not found then raise exception 'H360:STATE'; end if;
  with c as (update petition_recipients set status='sending' where petition_id=p.id and (status in ('approved','failed')
      -- trimitere întreruptă: reluăm cât timp cheia de idempotență a furnizorului (24 h) încă previne dublarea
      or (status='sending' and exists (select 1 from petition_status_history h where h.recipient_id=petition_recipients.id and h.status='sending' having max(h.created_at) between now()-interval '20 hours' and now()-interval '10 minutes'))) returning *)
  select jsonb_agg(jsonb_build_object('id',c.id,'to',c.to_email,'subject',c.subject,'body',c.body,'institution',i.name)) into res from c join institutions i on i.id=c.institution_id;
  insert into petition_status_history(petition_id,recipient_id,status) select p.id,(e->>'id')::uuid,'sending' from jsonb_array_elements(coalesce(res,'[]')) e;
  return jsonb_build_object('id',p.id,'number',petition_no(p.seq),'mode',p.mode,'token',p.reply_token,'citizen_id',p.citizen_id,'report_id',p.report_id,'who',pii_dec(p.pii),'kind',p.kind,'recipients',coalesce(res,'[]'),
    'signatories',(select coalesce(jsonb_agg(pii_dec(pii) order by consented_at),'[]') from petition_signatories where petition_id=p.id)); end $$;
create function record_delivery(p_recipient uuid, p_actual_to text, p_provider_id text, p_error text, p_path text, p_name text, p_sha text) returns void language plpgsql security definer set search_path = public as $$
declare pr petition_recipients; p petitions; r reports; begin
  select * into pr from petition_recipients where id=p_recipient and status='sending' for update; if not found then raise exception 'H360:STATE'; end if;
  select * into p from petitions where id=pr.petition_id;
  insert into petition_deliveries(recipient_id,actual_to,provider_id,state,error) values (pr.id,p_actual_to,p_provider_id,case when p_error is null then 'accepted' else 'failed' end,left(p_error,500));
  update petition_recipients set status=case when p_error is null then 'sent' else 'failed' end::petition_status where id=pr.id;
  perform p_log(p.id,pr.id,case when p_error is null then 'sent' else 'failed' end::petition_status,case when p.mode='sandbox' then 'TEST: emailul nu a ajuns la instituție' end,'system');
  if p_error is not null then return; end if;
  insert into petition_documents(petition_id,recipient_id,kind,path,name,sha256) values (p.id,pr.id,'petition',p_path,p_name,p_sha) on conflict do nothing;
  if p.mode='live' then   -- numai transmiterile reale schimbă statusul public al sesizării
    insert into official_submissions(report_id,institution_id,requested_by,channel,state,sent_at,provider_message_id) values (p.report_id,pr.institution_id,p.citizen_id,'email','sent',now(),p_provider_id);
    select * into r from reports where id=p.report_id;
    if r.status in ('reported','confirmed','reopened') then perform set_config('h360.note',petition_no(p.seq),true); update reports set status='submitted' where id=r.id; perform set_config('h360.note','',true); end if;
  end if; end $$;
create function delivery_event(p_provider_id text, p_event text, p_detail text) returns void language plpgsql security definer set search_path = public as $$
declare d petition_deliveries; pr petition_recipients; begin
  update petition_deliveries set state=p_event, delivered_at=case when p_event='delivered' then now() end, error=left(p_detail,500) where provider_id=p_provider_id and state in ('accepted','delivered') and state<>p_event returning * into d; if not found then return; end if;
  select * into pr from petition_recipients where id=d.recipient_id;
  if p_event='delivered' and pr.status='sent' then update petition_recipients set status='delivered' where id=pr.id; perform p_log(pr.petition_id,pr.id,'delivered','Confirmare tehnică, nu înregistrare oficială','system');
  elsif p_event='bounced' and pr.status in ('sent','delivered') then update petition_recipients set status='failed' where id=pr.id; perform p_log(pr.petition_id,pr.id,'failed',left(p_detail,200),'system');
    insert into notifications(user_id,kind,payload,url) select citizen_id,'petition',jsonb_build_object('title',petition_no(seq)||': emailul nu a putut fi livrat'),'/petitii/'||petition_no(seq) from petitions where id=pr.petition_id and citizen_id is not null; end if; end $$;
create function inbound_response(p_number text, p_token text, p_from text, p_subject text, p_body text, p_no text, p_date date, p_external text) returns uuid language plpgsql security definer set search_path = public as $$
declare p petitions; rid uuid; pr uuid; begin
  select * into p from petitions where petition_no(seq)=upper(p_number) and reply_token=lower(p_token); if not found then return null; end if;
  -- asociere după domeniul expeditorului; altfel, dacă există un singur destinatar
  select id into pr from petition_recipients where petition_id=p.id and lower(split_part(to_email,'@',2))=lower(split_part(p_from,'@',2)) limit 1;
  if pr is null and (select count(*) from petition_recipients where petition_id=p.id)=1 then select id into pr from petition_recipients where petition_id=p.id; end if;
  insert into petition_responses(recipient_id,petition_id,source,from_email,subject,body,suggested_no,suggested_date,external_id) values (pr,p.id,'inbound',left(p_from,200),left(p_subject,300),left(p_body,20000),left(p_no,60),p_date,p_external) on conflict (external_id) do nothing returning id into rid;
  if rid is not null and p.citizen_id is not null then insert into notifications(user_id,kind,payload,url) values (p.citizen_id,'petition',jsonb_build_object('title',petition_no(p.seq)||': ai primit un răspuns'),'/petitii/'||petition_no(p.seq)); end if;
  return rid; end $$;

-- ---------- Termene (OG 27/2002): 30 de zile de la înregistrare; prelungire; redirecționare ----------
create function my_recipient(p_recipient uuid) returns petition_recipients language plpgsql stable security definer set search_path = public as $$
declare pr petition_recipients; begin select x.* into pr from petition_recipients x join petitions p on p.id=x.petition_id where x.id=p_recipient and (p.citizen_id=require_user() or (my_institution(x.institution_id) and p.mode='live'));
  if pr.id is null then raise exception 'H360:FORBIDDEN'; end if; return pr; end $$;
create function recipient_actor(p_recipient uuid) returns text language sql stable security definer set search_path = public as $$
  select case when p.citizen_id=auth.uid() then 'citizen' else 'institution' end from petition_recipients x join petitions p on p.id=x.petition_id where x.id=p_recipient $$;
create function set_registration(p_recipient uuid, p_no text, p_date date) returns void language plpgsql security definer set search_path = public as $$
declare pr petition_recipients := my_recipient(p_recipient); begin
  if char_length(trim(coalesce(p_no,'')))<1 or p_date is null or p_date>current_date or p_date<(select created_at::date from petitions where id=pr.petition_id) then raise exception 'H360:REGISTRATION'; end if;
  if pr.status not in ('sent','delivered','registered','redirected') then raise exception 'H360:STATE'; end if;
  delete from petition_deadlines where recipient_id=pr.id;
  insert into petition_deadlines(recipient_id,kind,starts_on,days,due_on,legal_key) values (pr.id,case when pr.status='redirected' then 'redirect' else 'base' end,p_date,30,p_date+30,'og27_8');
  update petition_recipients set registration_no=left(trim(p_no),60),registered_on=p_date,due_on=p_date+30,status='registered' where id=pr.id;
  perform p_log(pr.petition_id,pr.id,'registered',trim(p_no),recipient_actor(pr.id));
  update reports set registration_no=coalesce(registration_no,left(trim(p_no),60)) where id=(select report_id from petitions where id=pr.petition_id and mode='live'); end $$;
create function extend_deadline(p_recipient uuid, p_days int) returns void language plpgsql security definer set search_path = public as $$
declare pr petition_recipients := my_recipient(p_recipient); begin
  if pr.due_on is null or p_days not between 1 and 30 or exists (select 1 from petition_deadlines where recipient_id=pr.id and kind='extension') then raise exception 'H360:STATE'; end if;
  insert into petition_deadlines(recipient_id,kind,starts_on,days,due_on,legal_key) values (pr.id,'extension',pr.due_on,p_days,pr.due_on+p_days,'og27_9');
  update petition_recipients set due_on=pr.due_on+p_days where id=pr.id; perform p_log(pr.petition_id,pr.id,pr.status,'Termen prelungit cu '||p_days||' zile',recipient_actor(pr.id)); end $$;
create function set_recipient_status(p_recipient uuid, p_status petition_status, p_note text default null) returns void language plpgsql security definer set search_path = public as $$
declare pr petition_recipients := my_recipient(p_recipient); begin
  if p_status not in ('redirected','in_review','answered','resolved') or pr.status in ('generated','approved','sending','failed') then raise exception 'H360:STATE'; end if;
  -- la redirecționare termenul curge de la înregistrarea la instituția competentă; până atunci nu poate fi calculat
  update petition_recipients set status=p_status, answered_on=case when p_status='answered' then coalesce(answered_on,current_date) else answered_on end, due_on=case when p_status='redirected' then null else due_on end, registered_on=case when p_status='redirected' then null else registered_on end where id=pr.id;
  perform p_log(pr.petition_id,pr.id,p_status,left(p_note,500),recipient_actor(pr.id)); end $$;
create function add_response(p_recipient uuid, p_body text) returns uuid language plpgsql security definer set search_path = public as $$
declare pr petition_recipients := my_recipient(p_recipient); rid uuid; begin
  insert into petition_responses(recipient_id,petition_id,source,body,confirmed) values (pr.id,pr.petition_id,case when recipient_actor(pr.id)='citizen' then 'manual' else 'portal' end,left(p_body,20000),true) returning id into rid;
  if recipient_actor(pr.id)='institution' then insert into notifications(user_id,kind,payload,url) select citizen_id,'petition',jsonb_build_object('title',petition_no(seq)||': ai primit un răspuns'),'/petitii/'||petition_no(seq) from petitions where id=pr.petition_id and citizen_id is not null; end if;
  perform set_recipient_status(pr.id,'answered'); return rid; end $$;
create function confirm_response(p_response uuid, p_recipient uuid) returns void language plpgsql security definer set search_path = public as $$
declare pr petition_recipients := my_recipient(p_recipient); begin update petition_responses set confirmed=true, recipient_id=pr.id where id=p_response and petition_id=pr.petition_id; if not found then raise exception 'H360:NOT_FOUND'; end if; end $$;
create function assign_department(p_recipient uuid, p_department uuid) returns void language plpgsql security definer set search_path = public as $$
declare pr petition_recipients := my_recipient(p_recipient); begin
  if not my_institution(pr.institution_id) or (p_department is not null and not exists (select 1 from institutions where id=p_department and parent_id=pr.institution_id)) then raise exception 'H360:FORBIDDEN'; end if;
  update petition_recipients set department_id=p_department where id=pr.id; end $$;

-- ---------- Citiri ----------
create function recipient_json(x petition_recipients) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id',x.id,'institution_id',x.institution_id,'institution',i.name,'to_email',x.to_email,'role',x.role,'reason',x.reason,'legal',x.legal,'subject',x.subject,'body',x.body,'status',x.status,'registration_no',x.registration_no,'registered_on',x.registered_on,'due_on',x.due_on,'answered_on',x.answered_on,
    'department_id',x.department_id,'days_left',x.due_on-current_date,'overdue',coalesce(x.due_on<current_date and x.answered_on is null and x.status not in ('resolved','redirected'),false),
    'sent_at',(select min(created_at) from petition_deliveries where recipient_id=x.id and state<>'failed'),'delivered_at',(select max(delivered_at) from petition_deliveries where recipient_id=x.id),
    'actual_to',(select actual_to from petition_deliveries where recipient_id=x.id order by created_at desc limit 1),'message_id',(select provider_id from petition_deliveries where recipient_id=x.id and provider_id is not null order by created_at desc limit 1),
    'extended',exists(select 1 from petition_deadlines where recipient_id=x.id and kind='extension'),'has_followup',exists(select 1 from petitions where parent_recipient_id=x.id)) from institutions i where i.id=x.institution_id $$;
create function petition_json(p petitions, p_full boolean) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id',p.id,'number',petition_no(p.seq),'kind',p.kind,'mode',p.mode,'collecting',p.collecting,'created_at',p.created_at,'signatures',(select count(*) from petition_signatories where petition_id=p.id),
    'report',report_json(r),'city_slug',c.slug,'recipients',(select coalesce(jsonb_agg(recipient_json(x) order by x.role,x.id),'[]') from petition_recipients x where x.petition_id=p.id))
    || case when p_full then jsonb_build_object('who',case when p.pii is null then null else pii_dec(p.pii) end,
      'history',(select coalesce(jsonb_agg(jsonb_build_object('status',h.status,'note',h.note,'actor',h.actor,'at',h.created_at,'recipient_id',h.recipient_id) order by h.id),'[]') from petition_status_history h where h.petition_id=p.id),
      'responses',(select coalesce(jsonb_agg(to_jsonb(s)-'external_id' order by s.received_at),'[]') from petition_responses s where s.petition_id=p.id),
      'documents',(select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'kind',d.kind,'name',d.name,'recipient_id',d.recipient_id,'response_id',d.response_id) order by d.created_at),'[]') from petition_documents d where d.petition_id=p.id)) else '{}'::jsonb end
  from reports r, cities c where r.id=p.report_id and c.id=p.city_id $$;
create function my_petitions() returns jsonb language sql stable security definer set search_path = public as $$ select coalesce(jsonb_agg(petition_json(p,false) order by p.created_at desc),'[]') from petitions p where citizen_id=auth.uid() $$;
create function get_petition(p_number text) returns jsonb language sql stable security definer set search_path = public as $$ select petition_json(p,true) from petitions p where petition_no(seq)=upper(p_number) and citizen_id=auth.uid() $$;
-- Pagina publică a unei petiții colective: fără nume, adrese sau emailuri.
create function public_petition(p_number text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('number',petition_no(p.seq),'collecting',p.collecting,'mode',p.mode,'signatures',(select count(*) from petition_signatories where petition_id=p.id),'signed',exists(select 1 from petition_signatories where petition_id=p.id and user_id=auth.uid()),
    'mine',coalesce(p.citizen_id=auth.uid(),false),'report',report_json(r),'city_slug',c.slug,'recipients',(select jsonb_agg(jsonb_build_object('institution',i.name)) from petition_recipients x join institutions i on i.id=x.institution_id where x.petition_id=p.id))
  from petitions p join reports r on r.id=p.report_id and not r.is_hidden join cities c on c.id=p.city_id where petition_no(p.seq)=upper(p_number) and p.kind='collective' $$;
create function report_petitions(p_report uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('sent',(select count(*) from petition_recipients x join petitions p on p.id=x.petition_id where p.report_id=p_report and p.mode='live' and x.status not in ('generated','approved','sending','failed')),
    'collective',(select coalesce(jsonb_agg(jsonb_build_object('number',petition_no(p.seq),'signatures',(select count(*) from petition_signatories where petition_id=p.id))),'[]') from petitions p where p.report_id=p_report and p.collecting)) $$;
create function petition_document(p_id uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('path',d.path,'name',d.name) from petition_documents d join petitions p on p.id=d.petition_id left join petition_recipients x on x.id=d.recipient_id where d.id=p_id and (p.citizen_id=auth.uid() or (p.mode='live' and my_institution(x.institution_id))) $$;
create function portal_petitions() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(recipient_json(x) || jsonb_build_object('number',petition_no(p.seq),'who',case when p.pii is null then null else pii_dec(p.pii) end,'report',report_json(r),'city_slug',c.slug,
    'documents',(select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'name',d.name)),'[]') from petition_documents d where d.recipient_id=x.id)) order by p.created_at desc),'[]')
  from petition_recipients x join petitions p on p.id=x.petition_id join reports r on r.id=p.report_id join cities c on c.id=p.city_id where p.mode='live' and my_institution(x.institution_id) and x.status not in ('generated','approved','sending','failed') $$;

-- Indice de receptivitate: numai petiții reale, cu număr oficial și termen ajuns la scadență sau răspuns; cele redirecționate nu se numără.
create function institution_stats(p_city uuid) returns jsonb language sql stable security definer set search_path = public as $$
  with x as (select pr.*, p.created_at::date sent from petition_recipients pr join petitions p on p.id=pr.petition_id where p.city_id=p_city and p.mode='live' and p.kind<>'followup' and pr.status not in ('generated','approved','sending','failed')),
  j as (select *, (registered_on is not null and status<>'redirected' and (answered_on is not null or due_on<current_date)) judged from x)
  select coalesce(jsonb_agg(jsonb_build_object('name',i.name,'sent',s.sent,'registered',s.registered,'answered',s.answered,'avg_days',s.avg_days,'overdue',s.overdue,'resolved',s.resolved,'unresolved',s.sent-s.resolved-s.redirected,'judged',s.judged,
    'index',case when s.judged>=5 then round(100.0*s.in_time/s.judged) end,'monthly',(select jsonb_agg(jsonb_build_object('month',m,'n',n) order by m) from (select to_char(sent,'YYYY-MM') m,count(*) n from x where institution_id=i.id group by 1) q)) order by s.sent desc),'[]')
  from (select institution_id,count(*) sent,count(*) filter (where registration_no is not null) registered,count(*) filter (where answered_on is not null) answered,round(avg(answered_on-registered_on) filter (where answered_on is not null and registered_on is not null),1) avg_days,
    count(*) filter (where judged and answered_on is null) overdue,count(*) filter (where status='resolved') resolved,count(*) filter (where status='redirected') redirected,count(*) filter (where judged) judged,count(*) filter (where judged and answered_on<=due_on) in_time from j group by 1) s join institutions i on i.id=s.institution_id $$;

-- Rulează zilnic: anunță înainte de expirare și la depășire, câte o singură dată; șterge identitățile după perioada de retenție.
create function petition_daily() returns int language plpgsql security definer set search_path = public as $$
declare n int; begin
  insert into notifications(user_id,kind,payload,url)
    select p.citizen_id,'petition',jsonb_build_object('title',petition_no(p.seq)||case when x.due_on<current_date then ': termenul de răspuns a fost depășit' else ': mai sunt 3 zile până la termen' end,'due',x.id||'/'||(x.due_on<current_date)),'/petitii/'||petition_no(p.seq)
    from petition_recipients x join petitions p on p.id=x.petition_id where p.citizen_id is not null and x.answered_on is null and x.status not in ('resolved','redirected') and (x.due_on<current_date or x.due_on=current_date+3)
      and not exists (select 1 from notifications q where q.user_id=p.citizen_id and q.kind='petition' and q.payload->>'due'=x.id||'/'||(x.due_on<current_date));
  get diagnostics n = row_count;
  update petitions set pii=null where pii is not null and created_at<now()-make_interval(days=>(select value::int from platform_settings where key='retention_days'));
  delete from petition_signatories s using petitions p where p.id=s.petition_id and p.created_at<now()-make_interval(days=>(select value::int from platform_settings where key='retention_days'));
  return n; end $$;
create or replace function on_profile_delete() returns trigger language plpgsql security definer set search_path = public as $$
begin update official_submissions set petitioner_name=null,petitioner_address=null,petitioner_email=null where requested_by=old.id;
  update petitions set pii=null where citizen_id=old.id; update petition_responses s set body=null,subject=null,from_email=null from petitions p where p.id=s.petition_id and p.citizen_id=old.id; return old; end $$;
create function my_petition_export() returns jsonb language sql stable security definer set search_path = public as $$ select coalesce(jsonb_agg(petition_json(p,true)),'[]') from petitions p where citizen_id=auth.uid() $$;
create function my_petition_files() returns jsonb language sql stable security definer set search_path = public as $$ select coalesce(jsonb_agg(d.path),'[]') from petition_documents d join petitions p on p.id=d.petition_id where p.citizen_id=auth.uid() $$;

-- ---------- Privilegii ----------
do $$ declare f record; pub text[] := array['public_petition','report_petitions','institution_stats'];
  usr text[] := array['petition_plan','create_petition','sign_petition','unsign_petition','close_collection','set_registration','extend_deadline','set_recipient_status','add_response','confirm_response','assign_department','my_petitions','get_petition','petition_document','portal_petitions','my_petition_export','my_petition_files'];
  srv text[] := array['claim_petition','record_delivery','delivery_event','inbound_response','petition_daily','petition_mode'];
  internal text[] := array['pii_enc','pii_dec','same_city_petitions','audit_setting','petition_no','p_log','my_recipient','recipient_actor','recipient_json','petition_json'];
begin
  for f in select p.oid::regprocedure s, p.proname n from pg_proc p where p.pronamespace='public'::regnamespace and p.proname = any(pub||usr||srv||internal) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.s);
    if f.n = any(pub) then execute format('grant execute on function %s to anon, authenticated, service_role', f.s); elsif f.n = any(usr) then execute format('grant execute on function %s to authenticated', f.s);
    elsif f.n = any(srv) then execute format('grant execute on function %s to service_role', f.s); else execute format('revoke execute on function %s from service_role', f.s); end if; end loop;
  -- vechiul flux de transmitere cu un singur destinatar este înlocuit de petiții
  revoke execute on function begin_submission(uuid,text,text,text) from authenticated; revoke execute on function finish_submission(uuid,boolean,text,text) from service_role;
end $$;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values ('petitions','petitions',false,10485760,array['application/pdf','image/webp']) on conflict (id) do nothing;
