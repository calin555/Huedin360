-- Petiții structurate: bază legală pe categorii și instituții, compartiment, conținut pe secțiuni, ciorne, „Nesoluționată”.
set search_path = public, extensions;
alter type petition_status add value if not exists 'unresolved';

alter table institutions drop constraint institutions_kind_check;
alter table institutions add constraint institutions_kind_check check (kind in ('city_hall','local_police','water','sanitation','roads','lighting','county','environment','veterinary','other'));
update institutions set kind='environment' where name like 'Garda Națională de Mediu%'; update institutions set kind='veterinary' where name like 'Direcția Sanitară Veterinară%'; update institutions set kind='county' where name like 'Consiliul Județean%';

insert into categories(key,slug,name_ro,name_hu,icon,sort,dup_radius_m,dup_days,is_danger) values
('illegal_building','constructii-neautorizate','Construcții neautorizate','Engedély nélküli építkezés','barricade',205,60,120,false),
('pollution','poluare','Poluare','Környezetszennyezés','warning',195,150,60,true),
('public_safety','siguranta-publica','Siguranță publică','Közbiztonság','warning',125,100,60,true) on conflict (key) do nothing;

-- ---------- Registrul juridic ----------
-- Articolul este indicat numai unde a fost confirmat în textul oficial; altfel se citează actul.
insert into legal_references(key,citation,summary,source_url,verified_on,is_active) values
('hg1059_3','Normele metodologice aprobate prin HG nr. 1.059/2013, art. 3','Serviciile specializate desfășoară activitatea de gestionare a câinilor fără stăpân pe raza unității administrativ-teritoriale.','https://legislatie.just.ro/Public/DetaliiDocument/236399','2026-12-31',true),
('l155_1b','Legea nr. 155/2010 a poliției locale, republicată, art. 1 alin. (1) lit. b)','Poliția locală are atribuții în domeniul circulației pe drumurile publice.','https://legislatie.just.ro/Public/DetaliiDocument/306007','2026-12-31',true),
('l155_6a','Legea nr. 155/2010 a poliției locale, republicată, art. 6 lit. a)','Poliția locală menține ordinea și liniștea publică.','https://legislatie.just.ro/Public/DetaliiDocument/306007','2026-12-31',true),
('l155_8a','Legea nr. 155/2010 a poliției locale, republicată, art. 8 lit. a)','Poliția locală efectuează controale pentru identificarea lucrărilor de construcții executate fără autorizație.','https://legislatie.just.ro/Public/DetaliiDocument/306007','2026-12-31',true),
('l155_9a','Legea nr. 155/2010 a poliției locale, republicată, art. 9 lit. a)','Poliția locală controlează respectarea prevederilor privind ridicarea, transportul și depozitarea deșeurilor menajere și industriale.','https://legislatie.just.ro/Public/DetaliiDocument/306007','2026-12-31',true),
('l101_2','Legea nr. 101/2006 a serviciului de salubrizare a localităților, republicată, art. 2 alin. (1)','Serviciul de salubrizare se desfășoară sub controlul, conducerea sau coordonarea autorităților administrației publice locale.','https://legislatie.just.ro/Public/DetaliiDocument/268237','2026-12-31',true),
('l101_6','Legea nr. 101/2006 a serviciului de salubrizare a localităților, republicată, art. 6 alin. (1)','Autoritățile administrației publice locale au competențe exclusive privind organizarea, atribuirea, coordonarea și controlul activităților de salubrizare.','https://legislatie.just.ro/Public/DetaliiDocument/268237','2026-12-31',true),
('oug92_20','OUG nr. 92/2021 privind regimul deșeurilor, art. 20 alin. (3)','Abandonarea, aruncarea și ascunderea deșeurilor sunt interzise.','https://legislatie.just.ro/Public/DetaliiDocument/245846','2026-12-31',true),
('l241_2','Legea nr. 241/2006 a serviciului de alimentare cu apă și de canalizare, republicată, art. 2 alin. (1)','Serviciul se organizează și se gestionează sub conducerea, coordonarea, controlul și responsabilitatea autorităților administrației publice locale.','https://legislatie.just.ro/Public/DetaliiDocument/241421','2026-12-31',true),
('l241','Legea nr. 241/2006 a serviciului de alimentare cu apă și de canalizare, republicată','Operatorii asigură transportul și distribuția apei potabile, respectiv preluarea, canalizarea, epurarea și evacuarea apelor uzate.','https://legislatie.just.ro/Public/DetaliiDocument/241421','2026-12-31',true),
('l24','Legea nr. 24/2007 privind reglementarea și administrarea spațiilor verzi din intravilanul localităților, republicată','Spațiile verzi proprietate publică sunt administrate de autoritățile administrației publice locale.','https://legislatie.just.ro/Public/DetaliiDocumentAfis/113206','2026-12-31',true),
('l448_61','Legea nr. 448/2006 privind protecția și promovarea drepturilor persoanelor cu handicap, republicată, art. 61','Autoritățile publice au obligația de a lua măsuri pentru asigurarea accesului persoanelor cu handicap la mediul fizic.','https://legislatie.just.ro/Public/DetaliiDocumentAfis/294443','2026-12-31',true),
('l448_62','Legea nr. 448/2006 privind protecția și promovarea drepturilor persoanelor cu handicap, republicată, art. 62 alin. (1)','Regula de adaptare privește clădirile de utilitate publică, căile de acces, spațiile de parcare, străzile și drumurile publice.','https://legislatie.just.ro/Public/DetaliiDocumentAfis/294443','2026-12-31',true),
('oug195_5_1','OUG nr. 195/2002 privind circulația pe drumurile publice, republicată, art. 5 alin. (1)','Administratorul drumului public instalează indicatoarele, aplică marcajele și le menține în stare corespunzătoare.','https://legislatie.just.ro/Public/DetaliiDocument/280834','2026-12-31',true),
('oug195_5_2','OUG nr. 195/2002 privind circulația pe drumurile publice, republicată, art. 5 alin. (2)','Administratorul drumului public semnalizează corespunzător, cât mai repede posibil, orice obstacol aflat pe partea carosabilă.','https://legislatie.just.ro/Public/DetaliiDocumentAfis/280112','2026-12-31',true),
('hg1391_3','Regulamentul de aplicare a OUG nr. 195/2002, aprobat prin HG nr. 1.391/2006, art. 3 alin. (1)','Administratorul drumului public este obligat să asigure viabilitatea acestuia.','https://legislatie.just.ro/Public/DetaliiDocument/79058','2026-12-31',true),
('l421','Legea nr. 421/2002 privind regimul juridic al vehiculelor fără stăpân sau abandonate','Stabilește regimul vehiculelor fără stăpân sau abandonate pe terenuri aparținând domeniului public sau privat al unităților administrativ-teritoriale.','https://legislatie.just.ro/Public/DetaliiDocument/37086','2026-12-31',true),
('ca_129','OUG nr. 57/2019 privind Codul administrativ, art. 129','Consiliul local hotărăște în problemele de interes local și exercită atribuții privind administrarea domeniului public și serviciile de interes local.','https://legislatie.just.ro/Public/DetaliiDocument/215925','2026-12-31',true),
-- inactive până la confirmarea formei în vigoare (reforma legislației urbanismului)
('l50_1','Legea nr. 50/1991 privind autorizarea executării lucrărilor de construcții, republicată, art. 1 alin. (1)','Executarea lucrărilor de construcții este permisă numai pe baza unei autorizații de construire sau de desființare.','https://legislatie.just.ro/public/DetaliiDocument/1516','2026-12-31',false),
('l50_27','Legea nr. 50/1991 privind autorizarea executării lucrărilor de construcții, republicată, art. 27 alin. (1)','Primarii și organele de control ale administrației locale urmăresc respectarea disciplinei în domeniul autorizării construcțiilor.','https://legislatie.just.ro/public/DetaliiDocument/1516','2026-12-31',false)
on conflict (key) do nothing;

create table category_legal (
  id uuid primary key default gen_random_uuid(), category_id uuid not null references categories(id) on delete cascade, legal_key text not null references legal_references(key) on delete cascade,
  institution_kind text, sort int not null default 10, unique nulls not distinct (category_id,legal_key,institution_kind)
);
alter table category_legal enable row level security; revoke all on category_legal from anon, authenticated; grant all on category_legal to service_role;
grant select on category_legal to anon, authenticated; grant insert, update, delete on category_legal to authenticated;
create policy category_legal_read on category_legal for select using (true); create policy category_legal_admin on category_legal for all using (is_super()) with check (is_super());
create trigger audit after insert or update or delete on category_legal for each row execute function audit_row();
insert into category_legal(category_id,legal_key,institution_kind,sort) select c.id,v.l,v.k,v.s from (values
  (array['pothole','road_damage','snow','manhole'],'hg1391_3','roads',20),(array['pothole','road_damage','snow'],'hg1391_3','county',20),(array['pothole','road_damage','snow'],'hg1391_3','city_hall',20),
  (array['pothole','manhole'],'oug195_5_2','roads',30),(array['pothole'],'oug195_5_2','county',30),(array['pothole','manhole'],'oug195_5_2','city_hall',30),
  (array['traffic_sign','crosswalk'],'oug195_5_1',null,20),(array['traffic_sign','crosswalk'],'hg1391_3',null,30),
  (array['stray_dogs'],'hg1059_3','city_hall',20),
  (array['dumping','full_bins'],'l101_6','city_hall',10),(array['full_bins'],'l101_2','sanitation',10),(array['dumping'],'l155_9a','local_police',10),(array['dumping'],'oug92_20',null,20),
  (array['pollution'],'oug92_20','environment',30),(array['pollution'],'l155_9a','local_police',10),(array['pollution'],'ca_129','city_hall',20),
  (array['water_leak','sewer','manhole','flood'],'l241','water',10),(array['water_leak','sewer','flood'],'l241_2',null,20),
  (array['illegal_building'],'l155_8a','local_police',10),(array['illegal_building'],'l50_1',null,20),(array['illegal_building'],'l50_27','city_hall',10),
  (array['parking'],'l155_1b','local_police',10),(array['abandoned_car'],'l421',null,10),(array['public_safety','noise'],'l155_6a','local_police',10),
  (array['green_space','dangerous_tree'],'l24','city_hall',10),(array['accessibility'],'l448_61',null,10),(array['accessibility'],'l448_62',null,20),(array['sidewalk'],'l448_62','city_hall',30),
  (array['sidewalk','playground','building','flood','dangerous_animals','public_safety','other'],'ca_129','city_hall',25)) v(cats,l,k,s) join categories c on c.key=any(v.cats) on conflict do nothing;

-- ---------- Competențe: compartiment și reguli pentru categoriile noi ----------
alter table routing_rules add column department_id uuid references institutions(id) on delete set null;
do $$ declare c uuid := (select id from cities where slug='huedin'); ph uuid; begin
  if c is null then return; end if; select id into ph from institutions where city_id=c and name='Primăria Orașului Huedin';
  insert into routing_rules(city_id,category_id,institution_id,role,reason,legal_key,certainty)
    select c,cat.id,i.id,v.role,v.reason,v.l,v.cert from (values
    ('illegal_building','Poliția Locală Huedin','primary','Poliția Locală controlează lucrările de construcții executate fără autorizație.','l155_8a','high'),
    ('illegal_building','Primăria Orașului Huedin','secondary','Primăria emite autorizațiile de construire și poate verifica existența lor.',null,'medium'),
    ('pollution','Garda Națională de Mediu, Comisariatul Județean Cluj','primary','Garda de Mediu este autoritatea de control în domeniul protecției mediului.',null,'medium'),
    ('pollution','Primăria Orașului Huedin','secondary','Administrația locală poate verifica sursa și poate lua măsuri pe domeniul public.',null,'medium'),
    ('pollution','Poliția Locală Huedin','secondary','Poliția Locală are atribuții în protecția mediului.','l155_9a','medium'),
    ('public_safety','Poliția Locală Huedin','primary','Poliția Locală menține ordinea și liniștea publică.','l155_6a','medium'),
    ('public_safety','Primăria Orașului Huedin','secondary','Administrația locală răspunde de amenajarea și întreținerea spațiului public.',null,'low')) v(k,n,role,reason,l,cert)
    join categories cat on cat.key=v.k join institutions i on i.city_id=c and i.name=v.n on conflict do nothing;
  insert into category_routing(city_id,category_id,institution_id) select c,q.category_id,q.institution_id from routing_rules q join categories k on k.id=q.category_id and k.key in ('illegal_building','pollution','public_safety') where q.city_id=c and q.role='primary' and not exists (select 1 from category_routing w where w.city_id=c and w.category_id=q.category_id);
  update routing_rules q set department_id=d.id from categories k, institutions d where k.id=q.category_id and q.institution_id=ph and d.parent_id=ph
    and d.name=case when k.key in ('illegal_building','building') then 'Serviciul Amenajarea Teritoriului, Urbanism și Protecție Civilă' when k.key='flood' then 'Serviciul Amenajarea Teritoriului, Urbanism și Protecție Civilă' when k.key='lighting' then 'Compartiment Tehnic Administrativ' else 'Administrarea Domeniului Public și Privat' end;
end $$;

-- ---------- Conținutul structurat al petiției ----------
alter table petition_recipients add column doc jsonb; alter table petition_recipients drop constraint petition_recipients_body_check;
alter table petition_recipients add constraint petition_recipients_body_check check (char_length(body) between 100 and 16000);
create function set_petition_docs(p_petition uuid, p_docs jsonb) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); begin
  if octet_length(p_docs::text)>120000 then raise exception 'H360:PETITION_TEXT'; end if;
  update petition_recipients x set doc=p_docs->(x.institution_id::text) from petitions p where p.id=p_petition and x.petition_id=p.id and p.citizen_id=u and x.status in ('generated','approved') and p_docs ? (x.institution_id::text); end $$;

-- Planul este completat cu tipul instituției, compartimentul și temeiurile potrivite atribuțiilor ei.
alter function petition_plan(uuid) rename to petition_plan_base;
create function petition_plan(p_report uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare b jsonb := petition_plan_base(p_report); cat uuid := (select category_id from reports where id=p_report); res jsonb; begin
  select coalesce(jsonb_agg(e || jsonb_build_object('kind',i.kind,'department',(select d.name from routing_rules q join institutions d on d.id=q.department_id where q.category_id=cat and q.institution_id=i.id and q.is_active and d.is_active limit 1),
    'legals',(select coalesce(jsonb_agg(jsonb_build_object('key',l.key,'citation',l.citation,'summary',l.summary,'url',l.source_url) order by l.s,l.key),'[]') from (
      select r.key,r.citation,r.summary,r.source_url,min(r.s) s from (select lr.key,lr.citation,lr.summary,lr.source_url,0 s from legal_references lr where lr.citation=e->>'legal' and lr.key not like 'og27%' and lr.is_active
        union all select lr.key,lr.citation,lr.summary,lr.source_url,cl.sort from category_legal cl join legal_references lr on lr.key=cl.legal_key and lr.is_active where cl.category_id=cat and (cl.institution_kind is null or cl.institution_kind=i.kind)) r group by 1,2,3,4) l
      where l.key='l155' is not true or not exists (select 1 from category_legal cl join legal_references a on a.key=cl.legal_key and a.is_active where cl.category_id=cat and cl.legal_key like 'l155\_%' and (cl.institution_kind is null or cl.institution_kind=i.kind)))) order by n),'[]') into res
  from jsonb_array_elements(b->'recipients') with ordinality t(e,n) join institutions i on i.id=(e->>'institution_id')::uuid;
  return b || jsonb_build_object('recipients',res); end $$;

create or replace function recipient_json(x petition_recipients) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id',x.id,'institution_id',x.institution_id,'institution',i.name,'to_email',x.to_email,'role',x.role,'reason',x.reason,'legal',x.legal,'subject',x.subject,'body',x.body,'doc',x.doc,'status',x.status,'registration_no',x.registration_no,'registered_on',x.registered_on,'due_on',x.due_on,'answered_on',x.answered_on,
    'department_id',x.department_id,'days_left',x.due_on-current_date,'overdue',coalesce(x.due_on<current_date and x.answered_on is null and x.status::text not in ('resolved','redirected','unresolved'),false),
    'sent_at',(select min(created_at) from petition_deliveries where recipient_id=x.id and state<>'failed'),'delivered_at',(select max(delivered_at) from petition_deliveries where recipient_id=x.id),
    'actual_to',(select actual_to from petition_deliveries where recipient_id=x.id order by created_at desc limit 1),'message_id',(select provider_id from petition_deliveries where recipient_id=x.id and provider_id is not null order by created_at desc limit 1),
    'extended',exists(select 1 from petition_deadlines where recipient_id=x.id and kind='extension'),'extension_days',(select sum(days) from petition_deadlines where recipient_id=x.id and kind='extension'),'has_followup',exists(select 1 from petitions where parent_recipient_id=x.id)) from institutions i where i.id=x.institution_id $$;
create or replace function set_recipient_status(p_recipient uuid, p_status petition_status, p_note text default null) returns void language plpgsql security definer set search_path = public as $$
declare pr petition_recipients := my_recipient(p_recipient); begin
  if p_status::text not in ('redirected','in_review','answered','resolved','unresolved') or pr.status in ('generated','approved','sending','failed') then raise exception 'H360:STATE'; end if;
  if p_status::text='unresolved' and recipient_actor(pr.id)<>'citizen' then raise exception 'H360:FORBIDDEN'; end if;   -- numai petiționarul apreciază că problema a rămas nerezolvată
  -- la redirecționare termenul curge de la înregistrarea la instituția competentă; până atunci nu poate fi calculat
  update petition_recipients set status=p_status, answered_on=case when p_status='answered' then coalesce(answered_on,current_date) else answered_on end, due_on=case when p_status='redirected' then null else due_on end, registered_on=case when p_status='redirected' then null else registered_on end where id=pr.id;
  perform p_log(pr.petition_id,pr.id,p_status,left(p_note,500),recipient_actor(pr.id)); end $$;
create or replace function petition_daily() returns int language plpgsql security definer set search_path = public as $$
declare n int; begin
  insert into notifications(user_id,kind,payload,url)
    select p.citizen_id,'petition',jsonb_build_object('title',petition_no(p.seq)||case when x.due_on<current_date then ': termenul legal a fost depășit, revenirea este pregătită' else ': mai sunt 3 zile până la termen' end,'due',x.id||'/'||(x.due_on<current_date)),'/petitii/'||petition_no(p.seq)||case when x.due_on<current_date then '?revenire='||x.id else '' end
    from petition_recipients x join petitions p on p.id=x.petition_id where p.citizen_id is not null and x.answered_on is null and x.status::text not in ('resolved','redirected','unresolved') and (x.due_on<current_date or x.due_on=current_date+3)
      and not exists (select 1 from notifications q where q.user_id=p.citizen_id and q.kind='petition' and q.payload->>'due'=x.id||'/'||(x.due_on<current_date));
  get diagnostics n = row_count;
  update petitions set pii=null where pii is not null and created_at<now()-make_interval(days=>(select value::int from platform_settings where key='retention_days'));
  delete from petition_signatories s using petitions p where p.id=s.petition_id and p.created_at<now()-make_interval(days=>(select value::int from platform_settings where key='retention_days'));
  return n; end $$;
create or replace function report_petitions(p_report uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('sent',(select count(*) from petition_recipients x join petitions p on p.id=x.petition_id where p.report_id=p_report and p.mode='live' and x.status not in ('generated','approved','sending','failed')),
    'mine',(select coalesce(jsonb_agg(petition_no(p.seq) order by p.seq desc),'[]') from petitions p where p.report_id=p_report and p.citizen_id=auth.uid()),
    'collective',(select coalesce(jsonb_agg(jsonb_build_object('number',petition_no(p.seq),'signatures',(select count(*) from petition_signatories where petition_id=p.id))),'[]') from petitions p where p.report_id=p_report and p.collecting)) $$;

-- ---------- Ciorne („În redactare”): fără nume, adresă sau telefon ----------
create table petition_drafts (
  user_id uuid not null references profiles(id) on delete cascade, report_id uuid not null references reports(id) on delete cascade, content jsonb not null check (octet_length(content::text)<150000),
  updated_at timestamptz not null default now(), primary key (user_id,report_id)
);
alter table petition_drafts enable row level security; revoke all on petition_drafts from anon, authenticated; grant select, insert, update, delete on petition_drafts to authenticated; grant all on petition_drafts to service_role;
create policy drafts_own on petition_drafts for all using (user_id=auth.uid()) with check (user_id=auth.uid());
create function my_petition_drafts() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('report',report_json(r),'city_slug',c.slug,'updated_at',d.updated_at) order by d.updated_at desc),'[]') from petition_drafts d join reports r on r.id=d.report_id and not r.is_hidden join cities c on c.id=r.city_id where d.user_id=auth.uid() $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure s, p.proname n from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('petition_plan','petition_plan_base','set_petition_docs','my_petition_drafts') loop
    execute format('revoke execute on function %s from public, anon, authenticated, service_role', f.s);
    if f.n<>'petition_plan_base' then execute format('grant execute on function %s to authenticated', f.s); end if; end loop; end $$;
