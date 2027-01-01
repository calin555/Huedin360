-- Matricea de competențe, registrul extins, depunerea de către petiționar, etapele de remediere, răspunsuri publice și transparență.
-- Valorile noi ale tipului petition_status se compară numai ca text în această migrare.
set search_path = public, extensions;
alter type petition_status add value if not exists 'in_repair'; alter type petition_status add value if not exists 'fix_confirmed'; alter type petition_status add value if not exists 'reopened';

-- ---------- Registrul instituțiilor ----------
alter table institutions drop constraint institutions_kind_check;
alter table institutions add constraint institutions_kind_check check (kind in ('city_hall','local_police','water','sanitation','roads','lighting','county','environment','veterinary','police','gendarmerie','emergency','waters','health','construction','consumer','social','other'));
alter table institutions add column competences text, add column coverage text;
alter table institution_contacts add column invalid_since timestamptz;   -- completat automat când serverul instituției respinge adresa
alter table categories add column keywords text[] not null default '{}';  -- rădăcini de cuvinte pentru „Alte probleme”
-- O adresă este folosită numai dacă este confirmată pentru petiții, nu a fost respinsă și a fost verificată în ultimul an.
create function petition_contact(p_institution uuid) returns institution_contacts language sql stable security definer set search_path = public as $$
  select c from institution_contacts c where c.institution_id=p_institution and c.kind='email' and c.for_petitions and c.invalid_since is null and c.verified_on>current_date-365 order by c.verified_on desc, c.value limit 1 $$;

create function plain_words(p text) returns text language sql immutable set search_path = public as $$ select ' '||regexp_replace(translate(lower(coalesce(p,'')),'ăâîșşțţáéíóöőúüű','aaissttaeiooouuu'),'[^a-z0-9]+',' ','g')||' ' $$;
/* Categoria sugerată pentru „Alte probleme”: cea cu cele mai multe potriviri. Este doar o propunere, cu certitudine scăzută. */
create function guess_category(p_text text) returns uuid language sql stable security definer set search_path = public as $$
  select id from (select c.id,c.sort,(select count(*) from unnest(c.keywords) k where plain_words(p_text) like '% '||k||'%') n from categories c where c.is_active and c.key<>'other') q where n>0 order by n desc, sort limit 1 $$;
update categories c set keywords=v.k from (values
  ('pothole',array['groapa','gropi','gropa']),('lighting',array['iluminat','bec','becuri','lampa','felinar','stalp de iluminat','intuneric']),('dumping',array['gunoi','deseu','moloz','gunoaie','saci']),('stray_dogs',array['caine','caini','cainii','haita']),
  ('water_leak',array['pierdere de apa','teava','conducta','apa curge','curge apa','avarie apa']),('sidewalk',array['trotuar','pavaj','dale']),('manhole',array['capac','camin de vizitare','gura de canal']),('dangerous_tree',array['copac','pom ','arbore','creanga','crengi']),
  ('road_damage',array['drum degradat','drum stricat','asfalt']),('dangerous_animals',array['urs ','ursul','animal periculos','mistret','taur','sarpe']),('full_bins',array['container','tomberon','pubela','pubele']),('sewer',array['canalizare','miros de canal','refuleaza','infundat']),
  ('public_safety',array['bataie','scandal','vandal','furt','agres']),('flood',array['inunda','balta','apa pe strada','viitura']),('parking',array['parcat','parcare','blocheaza accesul']),('abandoned_car',array['masina abandonata','rabla','epava','vehicul abandonat']),
  ('traffic_sign',array['indicator','semn de circulatie','semafor']),('crosswalk',array['trecere de pietoni','zebra','marcaj']),('snow',array['zapada','gheata','polei','deszapez']),('noise',array['zgomot','muzica','galagie']),('pollution',array['polua','fum ','miros chimic','ulei in','spuma pe']),
  ('building',array['cladire','tencuiala','fatada','darapan','ruina']),('illegal_building',array['autorizatie','constructie ilegala','constructie fara']),('playground',array['loc de joaca','leagan','tobogan']),('green_space',array['iarba','parc ','buruieni','spatiu verde']),('accessibility',array['rampa','scaun rulant','dizabilit','handicap'])) v(c,k) where c.key=v.c;

-- ---------- Depunerea de către petiționar, când instituția nu are o adresă de email confirmată ----------
alter table petition_recipients add column channel text not null default 'email' check (channel in ('email','self')), add column filed_on date, add column fix_due_on date, add column resolved_on date, alter column to_email drop not null;
alter table petition_recipients add constraint petition_recipients_email_check check (channel='self' or to_email is not null);
alter table petition_responses add column suggested_fix_on date;

create or replace function petition_plan_base(p_report uuid) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare r reports; rd report_roads; dep boolean; adm text; res jsonb; g uuid; begin
  select * into r from reports where id=p_report and not is_hidden; if not found then raise exception 'H360:NOT_FOUND'; end if;
  select * into rd from report_roads where report_id=p_report;
  if exists (select 1 from categories where id=r.category_id and key='other') then g := guess_category(r.description); end if;
  dep := exists (select 1 from routing_rules where city_id=r.city_id and category_id in (r.category_id,g) and road is not null and is_active);
  adm := coalesce(rd.administrator,'unknown');
  select coalesce(jsonb_agg(x order by x->>'role', case x->>'certainty' when 'high' then 1 when 'medium' then 2 else 3 end, x->>'name'),'[]') into res from (select distinct on (i.id)
    jsonb_build_object('institution_id',i.id,'name',i.name,'role',case when q.category_id=r.category_id then q.role else 'secondary' end,'reason',case when q.category_id=r.category_id then q.reason else 'Descrierea pare să țină de categoria „'||k.name_ro||'”. '||q.reason end,
      'certainty',case when q.category_id=r.category_id then q.certainty else 'low' end,'legal',l.citation,'legal_summary',l.summary,'legal_url',l.source_url,'address',i.address,'website',i.website,'competences',i.competences,'category_id',q.category_id,
      'phone',(select value from institution_contacts c where c.institution_id=i.id and kind='phone' order by verified_on desc limit 1),
      'email',(petition_contact(i.id)).value,'email_source',(petition_contact(i.id)).source_url,'email_verified_on',(petition_contact(i.id)).verified_on,
      'form',(select value from institution_contacts c where c.institution_id=i.id and kind='form' order by verified_on desc limit 1),
      'already',exists(select 1 from petition_recipients pr join petitions p on p.id=pr.petition_id where p.report_id=r.id and p.citizen_id=auth.uid() and pr.institution_id=i.id and p.kind<>'followup' and p.mode=petition_mode() and pr.status<>'failed'),
      'others',(select count(*) from petition_recipients pr join petitions p on p.id=pr.petition_id where p.report_id=r.id and p.mode='live' and p.citizen_id is distinct from auth.uid() and pr.institution_id=i.id and pr.status not in ('failed','generated','approved'))) x
    from routing_rules q join institutions i on i.id=q.institution_id and i.is_active join categories k on k.id=q.category_id left join legal_references l on l.key=q.legal_key and l.is_active
    where q.city_id=r.city_id and q.category_id in (r.category_id,g) and q.is_active and (q.road is null or q.road=adm)
      and (not exists (select 1 from institution_jurisdictions j where j.institution_id=i.id) or exists (select 1 from institution_jurisdictions j where j.institution_id=i.id and ST_Covers(j.zone, ST_SetSRID(ST_MakePoint(r.lng,r.lat),4326))))
    order by i.id, (q.category_id=r.category_id) desc, q.role, q.road nulls last) z;
  return jsonb_build_object('recipients',res,'road_dependent',dep,'road',case when dep and rd.report_id is not null then to_jsonb(rd)-'report_id' end,'mode',petition_mode(),
    'needs_verification', jsonb_array_length(res)=0 or (dep and adm in ('unknown','private')) or not exists (select 1 from jsonb_array_elements(res) e where e->>'role'='primary' and e->>'certainty'<>'low')); end $$;
create or replace function petition_plan(p_report uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare b jsonb := petition_plan_base(p_report); res jsonb; begin
  select coalesce(jsonb_agg((e-'category_id') || jsonb_build_object('kind',i.kind,'department',(select d.name from routing_rules q join institutions d on d.id=q.department_id where q.category_id=(e->>'category_id')::uuid and q.institution_id=i.id and q.is_active and d.is_active limit 1),
    'legals',(select coalesce(jsonb_agg(jsonb_build_object('key',l.key,'citation',l.citation,'summary',l.summary,'url',l.source_url) order by l.s,l.key),'[]') from (
      select r.key,r.citation,r.summary,r.source_url,min(r.s) s from (select lr.key,lr.citation,lr.summary,lr.source_url,0 s from legal_references lr where lr.citation=e->>'legal' and lr.key not like 'og27%' and lr.is_active
        union all select lr.key,lr.citation,lr.summary,lr.source_url,cl.sort from category_legal cl join legal_references lr on lr.key=cl.legal_key and lr.is_active where cl.category_id=(e->>'category_id')::uuid and (cl.institution_kind is null or cl.institution_kind=i.kind)) r group by 1,2,3,4) l
      where l.key='l155' is not true or not exists (select 1 from category_legal cl join legal_references a on a.key=cl.legal_key and a.is_active where cl.category_id=(e->>'category_id')::uuid and cl.legal_key like 'l155\_%' and (cl.institution_kind is null or cl.institution_kind=i.kind)))) order by n),'[]') into res
  from jsonb_array_elements(b->'recipients') with ordinality t(e,n) join institutions i on i.id=(e->>'institution_id')::uuid;
  return b || jsonb_build_object('recipients',res); end $$;

create or replace function create_petition(p_report uuid, p_name text, p_address text, p_recipients jsonb, p_key uuid, p_collective boolean default false, p_parent uuid default null) returns jsonb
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
    if p_parent is null and (pl->>'already')::boolean then raise exception 'H360:ALREADY'; end if;
    -- fără adresă confirmată nu se trimite nimic automat: documentul este pregătit, iar petiționarul îl depune
    insert into petition_recipients(petition_id,institution_id,to_email,channel,role,reason,certainty,legal,subject,body,status)
    values (p.id,(x->>'institution_id')::uuid,pl->>'email',case when pl->>'email' is null then 'self' else 'email' end,pl->>'role',pl->>'reason',pl->>'certainty',pl->>'legal',trim(x->>'subject'),trim(x->>'body'),case when p_collective then 'generated' else 'approved' end::petition_status) returning id into rec;
  end loop;
  if p_collective then insert into petition_signatories(petition_id,user_id,pii) values (p.id,u,p.pii); end if;
  return jsonb_build_object('id',p.id,'number',petition_no(p.seq),'repeat',false); end $$;

create or replace function claim_petition(p_petition uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p petitions; res jsonb; own jsonb; begin
  select * into p from petitions where id=p_petition and approved_at is not null and not collecting for update; if not found then raise exception 'H360:STATE'; end if;
  with c as (update petition_recipients set status='sending' where petition_id=p.id and channel='email' and (status in ('approved','failed')
      -- trimitere întreruptă: reluăm cât timp cheia de idempotență a furnizorului (24 h) încă previne dublarea
      or (status='sending' and exists (select 1 from petition_status_history h where h.recipient_id=petition_recipients.id and h.status='sending' having max(h.created_at) between now()-interval '20 hours' and now()-interval '10 minutes'))) returning *)
  select jsonb_agg(jsonb_build_object('id',c.id,'to',c.to_email,'subject',c.subject,'body',c.body,'institution',i.name,'channel','email')) into res from c join institutions i on i.id=c.institution_id;
  insert into petition_status_history(petition_id,recipient_id,status) select p.id,(e->>'id')::uuid,'sending' from jsonb_array_elements(coalesce(res,'[]')) e;
  select jsonb_agg(jsonb_build_object('id',c.id,'to',null,'subject',c.subject,'body',c.body,'institution',i.name,'channel','self')) into own from petition_recipients c join institutions i on i.id=c.institution_id
    where c.petition_id=p.id and c.channel='self' and c.status='approved' and not exists (select 1 from petition_documents d where d.recipient_id=c.id and d.kind='petition');
  return jsonb_build_object('id',p.id,'number',petition_no(p.seq),'mode',p.mode,'token',p.reply_token,'citizen_id',p.citizen_id,'report_id',p.report_id,'who',pii_dec(p.pii),'kind',p.kind,'recipients',coalesce(res,'[]')||coalesce(own,'[]'),
    'signatories',(select coalesce(jsonb_agg(pii_dec(pii) order by consented_at),'[]') from petition_signatories where petition_id=p.id)); end $$;
create function record_document(p_recipient uuid, p_path text, p_name text, p_sha text) returns void language sql security definer set search_path = public as $$
  insert into petition_documents(petition_id,recipient_id,kind,path,name,sha256) select petition_id,id,'petition',p_path,p_name,p_sha from petition_recipients where id=p_recipient and channel='self' on conflict do nothing $$;
-- Petiționarul declară că a depus documentul. Devine dovadă publică abia după numărul oficial de înregistrare.
create function mark_filed(p_recipient uuid, p_date date) returns void language plpgsql security definer set search_path = public as $$
declare pr petition_recipients := my_recipient(p_recipient); begin
  if recipient_actor(pr.id)<>'citizen' then raise exception 'H360:FORBIDDEN'; end if;
  if not ((pr.channel='self' and pr.status='approved') or pr.status='failed') then raise exception 'H360:STATE'; end if;
  if p_date is null or p_date>current_date or p_date<(select created_at::date from petitions where id=pr.petition_id) then raise exception 'H360:REGISTRATION'; end if;
  update petition_recipients set channel='self', status='sent', filed_on=p_date where id=pr.id;
  perform p_log(pr.petition_id,pr.id,'sent','Depusă direct de petiționar la '||to_char(p_date,'DD.MM.YYYY'),'citizen'); end $$;

create or replace function delivery_event(p_provider_id text, p_event text, p_detail text) returns void language plpgsql security definer set search_path = public as $$
declare d petition_deliveries; pr petition_recipients; live boolean; begin
  update petition_deliveries set state=p_event, delivered_at=case when p_event='delivered' then now() end, error=left(p_detail,500) where provider_id=p_provider_id and state in ('accepted','delivered') and state<>p_event returning * into d; if not found then return; end if;
  select * into pr from petition_recipients where id=d.recipient_id; select mode='live' into live from petitions where id=pr.petition_id;
  if p_event='delivered' and pr.status='sent' then update petition_recipients set status='delivered' where id=pr.id; perform p_log(pr.petition_id,pr.id,'delivered','Confirmare tehnică, nu înregistrare oficială','system');
  elsif p_event='bounced' and pr.status in ('sent','delivered') then update petition_recipients set status='failed' where id=pr.id; perform p_log(pr.petition_id,pr.id,'failed',left(p_detail,200),'system');
    insert into notifications(user_id,kind,payload,url) select citizen_id,'petition',jsonb_build_object('title',petition_no(seq)||': emailul nu a putut fi livrat'),'/petitii/'||petition_no(seq) from petitions where id=pr.petition_id and citizen_id is not null;
    if live then   -- adresa respinsă nu mai primește petiții până la o nouă verificare
      update institution_contacts set invalid_since=now() where institution_id=pr.institution_id and kind='email' and lower(value)=lower(d.actual_to) and invalid_since is null;
      if found then insert into notifications(user_id,kind,payload,url) select distinct user_id,'petition',jsonb_build_object('title','Adresă de instituție respinsă: '||d.actual_to),'/admin/contacte' from user_roles where role='super_admin'; end if; end if; end if; end $$;
-- Un administrator care reverifică adresa o reactivează.
create function contact_rechecked() returns trigger language plpgsql set search_path = public as $$ begin if new.value is distinct from old.value or new.verified_on>old.verified_on then new.invalid_since := null; end if; return new; end $$;
create trigger contact_rechecked before update on institution_contacts for each row execute function contact_rechecked();

-- ---------- Răspunsuri: termenul de remediere comunicat ----------
drop function inbound_response(text,text,text,text,text,text,date,text);
create function inbound_response(p_number text, p_token text, p_from text, p_subject text, p_body text, p_no text, p_date date, p_external text, p_fix date default null) returns uuid language plpgsql security definer set search_path = public as $$
declare p petitions; rid uuid; pr uuid; begin
  select * into p from petitions where petition_no(seq)=upper(p_number) and reply_token=lower(p_token); if not found then return null; end if;
  -- asociere după domeniul expeditorului; altfel, dacă există un singur destinatar
  select id into pr from petition_recipients where petition_id=p.id and lower(split_part(to_email,'@',2))=lower(split_part(p_from,'@',2)) limit 1;
  if pr is null and (select count(*) from petition_recipients where petition_id=p.id)=1 then select id into pr from petition_recipients where petition_id=p.id; end if;
  insert into petition_responses(recipient_id,petition_id,source,from_email,subject,body,suggested_no,suggested_date,suggested_fix_on,external_id) values (pr,p.id,'inbound',left(p_from,200),left(p_subject,300),left(p_body,20000),left(p_no,60),p_date,p_fix,p_external) on conflict (external_id) do nothing returning id into rid;
  if rid is not null and p.citizen_id is not null then insert into notifications(user_id,kind,payload,url) values (p.citizen_id,'petition',jsonb_build_object('title',petition_no(p.seq)||': ai primit un răspuns'),'/petitii/'||petition_no(p.seq)); end if;
  return rid; end $$;
drop function confirm_response(uuid,uuid);
create function confirm_response(p_response uuid, p_recipient uuid, p_fix date default null) returns void language plpgsql security definer set search_path = public as $$
declare pr petition_recipients := my_recipient(p_recipient); begin update petition_responses set confirmed=true, recipient_id=pr.id where id=p_response and petition_id=pr.petition_id; if not found then raise exception 'H360:NOT_FOUND'; end if;
  if p_fix is not null then update petition_recipients set fix_due_on=p_fix where id=pr.id; perform p_log(pr.petition_id,pr.id,pr.status,'Termen de remediere comunicat: '||to_char(p_fix,'DD.MM.YYYY'),recipient_actor(pr.id)); end if; end $$;

create or replace function set_registration(p_recipient uuid, p_no text, p_date date) returns void language plpgsql security definer set search_path = public as $$
declare pr petition_recipients := my_recipient(p_recipient); p petitions; begin
  select * into p from petitions where id=pr.petition_id;
  if char_length(trim(coalesce(p_no,'')))<1 or p_date is null or p_date>current_date or p_date<p.created_at::date then raise exception 'H360:REGISTRATION'; end if;
  if pr.status not in ('sent','delivered','registered','redirected') then raise exception 'H360:STATE'; end if;
  delete from petition_deadlines where recipient_id=pr.id;
  insert into petition_deadlines(recipient_id,kind,starts_on,days,due_on,legal_key) values (pr.id,case when pr.status='redirected' then 'redirect' else 'base' end,p_date,30,p_date+30,'og27_8');
  update petition_recipients set registration_no=left(trim(p_no),60),registered_on=p_date,due_on=p_date+30,status='registered' where id=pr.id;
  perform p_log(pr.petition_id,pr.id,'registered',trim(p_no),recipient_actor(pr.id));
  if p.mode='live' then
    update reports set registration_no=coalesce(registration_no,left(trim(p_no),60)) where id=p.report_id;
    if pr.channel='self' and not exists (select 1 from official_submissions where report_id=p.report_id and institution_id=pr.institution_id and channel='manual') then
      insert into official_submissions(report_id,institution_id,requested_by,channel,state,sent_at,proof_note) values (p.report_id,pr.institution_id,p.citizen_id,'manual','sent',coalesce(pr.filed_on,p_date),'Număr de înregistrare: '||left(trim(p_no),60));
      perform set_config('h360.note',petition_no(p.seq),true); update reports set status='submitted' where id=p.report_id and status in ('reported','confirmed','reopened'); perform set_config('h360.note','',true);
    end if; end if; end $$;
create or replace function set_recipient_status(p_recipient uuid, p_status petition_status, p_note text default null) returns void language plpgsql security definer set search_path = public as $$
declare pr petition_recipients := my_recipient(p_recipient); s text := p_status::text; cur text := pr.status::text; mine boolean := recipient_actor(pr.id)='citizen'; begin
  if s not in ('redirected','in_review','answered','in_repair','resolved','unresolved','fix_confirmed','reopened') or cur in ('generated','approved','sending','failed') then raise exception 'H360:STATE'; end if;
  if s in ('unresolved','fix_confirmed','reopened') and not mine then raise exception 'H360:FORBIDDEN'; end if;   -- numai petiționarul apreciază rezultatul
  if (s='fix_confirmed' and cur<>'resolved') or (s='reopened' and cur not in ('resolved','fix_confirmed','unresolved','answered','in_repair')) then raise exception 'H360:STATE'; end if;
  -- la redirecționare termenul curge de la înregistrarea la instituția competentă; până atunci nu poate fi calculat
  update petition_recipients set status=p_status, answered_on=case when s='answered' then coalesce(answered_on,current_date) else answered_on end, resolved_on=case when s='resolved' then current_date when s in ('reopened','unresolved') then null else resolved_on end,
    due_on=case when s='redirected' then null else due_on end, registered_on=case when s='redirected' then null else registered_on end where id=pr.id;
  perform p_log(pr.petition_id,pr.id,p_status,left(p_note,500),recipient_actor(pr.id)); end $$;

create or replace function recipient_json(x petition_recipients) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id',x.id,'institution_id',x.institution_id,'institution',i.name,'to_email',x.to_email,'channel',x.channel,'form',(select value from institution_contacts c where c.institution_id=i.id and kind='form' order by verified_on desc limit 1),'address',i.address,'role',x.role,'reason',x.reason,'legal',x.legal,'subject',x.subject,'body',x.body,'doc',x.doc,'status',x.status,'registration_no',x.registration_no,'registered_on',x.registered_on,'due_on',x.due_on,'answered_on',x.answered_on,'fix_due_on',x.fix_due_on,'resolved_on',x.resolved_on,
    'department_id',x.department_id,'days_left',x.due_on-current_date,'overdue',coalesce(x.due_on<current_date and x.answered_on is null and x.status::text not in ('resolved','fix_confirmed','redirected','unresolved'),false),
    'sent_at',coalesce(x.filed_on::timestamptz,(select min(created_at) from petition_deliveries where recipient_id=x.id and state not in ('failed','bounced'))),'delivered_at',(select max(delivered_at) from petition_deliveries where recipient_id=x.id),
    'actual_to',(select actual_to from petition_deliveries where recipient_id=x.id order by created_at desc limit 1),'message_id',(select provider_id from petition_deliveries where recipient_id=x.id and provider_id is not null order by created_at desc limit 1),
    'extended',exists(select 1 from petition_deadlines where recipient_id=x.id and kind='extension'),'extension_days',(select sum(days) from petition_deadlines where recipient_id=x.id and kind='extension'),'has_followup',exists(select 1 from petitions where parent_recipient_id=x.id)) from institutions i where i.id=x.institution_id $$;
create or replace function petition_daily() returns int language plpgsql security definer set search_path = public as $$
declare n int; begin
  insert into notifications(user_id,kind,payload,url)
    select p.citizen_id,'petition',jsonb_build_object('title',petition_no(p.seq)||case when x.due_on<current_date then ': termenul legal a fost depășit, revenirea este pregătită' else ': mai sunt 3 zile până la termen' end,'due',x.id||'/'||x.due_on||'/'||(x.due_on<current_date)),'/petitii/'||petition_no(p.seq)||case when x.due_on<current_date then '?revenire='||x.id else '' end
    from petition_recipients x join petitions p on p.id=x.petition_id where p.citizen_id is not null and x.answered_on is null and x.status::text not in ('resolved','fix_confirmed','redirected','unresolved') and (x.due_on<current_date or x.due_on=current_date+3)
      and not exists (select 1 from notifications q where q.user_id=p.citizen_id and q.kind='petition' and q.payload->>'due' in (x.id||'/'||x.due_on||'/'||(x.due_on<current_date), x.id||'/'||(x.due_on<current_date)));
  get diagnostics n = row_count;
  -- termenul de remediere comunicat de instituție a trecut: întrebăm petiționarul dacă problema s-a rezolvat
  insert into notifications(user_id,kind,payload,url)
    select p.citizen_id,'petition',jsonb_build_object('title',petition_no(p.seq)||': a trecut termenul de remediere comunicat. S-a rezolvat problema?','fix',x.id||'/'||x.fix_due_on),'/petitii/'||petition_no(p.seq)
    from petition_recipients x join petitions p on p.id=x.petition_id where p.citizen_id is not null and x.fix_due_on<current_date and x.status::text not in ('resolved','fix_confirmed','unresolved') and not exists (select 1 from notifications q where q.user_id=p.citizen_id and q.payload->>'fix'=x.id||'/'||x.fix_due_on);
  update petitions set pii=null where pii is not null and created_at<now()-make_interval(days=>(select value::int from platform_settings where key='retention_days'));
  delete from petition_signatories s using petitions p where p.id=s.petition_id and p.created_at<now()-make_interval(days=>(select value::int from platform_settings where key='retention_days'));
  return n; end $$;
-- Petiționarul află ce a înregistrat instituția; cei care urmăresc sesizarea află că există un răspuns, fără conținutul lui.
create function petition_history_notify() returns trigger language plpgsql security definer set search_path = public as $$
declare p petitions; what text; begin
  select * into p from petitions where id=new.petition_id; if new.recipient_id is null then return new; end if;
  what := case when new.note like 'Termen prelungit%' then 'termenul a fost prelungit' when new.note like 'Termen de remediere%' then 'a fost comunicat un termen de remediere' else case new.status::text when 'registered' then 'a fost înregistrată oficial' when 'redirected' then 'a fost redirecționată' when 'in_review' then 'este în analiză' when 'in_repair' then 'este în curs de remediere' when 'resolved' then 'instituția a declarat problema rezolvată' end end;
  if new.actor='institution' and what is not null and p.citizen_id is not null then insert into notifications(user_id,kind,payload,url) values (p.citizen_id,'petition',jsonb_build_object('title',petition_no(p.seq)||': '||what),'/petitii/'||petition_no(p.seq)); end if;
  if new.status::text='answered' and p.mode='live' then
    insert into notifications(user_id,kind,payload,url) select f.user_id,'petition',jsonb_build_object('title','O sesizare pe care o urmărești a primit un răspuns oficial'),'/'||c.slug||'/sesizari/'||r.public_id from report_follows f join reports r on r.id=f.report_id join cities c on c.id=r.city_id where f.report_id=p.report_id and f.user_id is distinct from p.citizen_id; end if;
  return new; end $$;
create trigger petition_history_notify after insert on petition_status_history for each row execute function petition_history_notify();

-- ---------- Răspunsuri publicate: numai text anonimizat de petiționar și aprobat de un moderator ----------
create table public_responses (
  id uuid primary key default gen_random_uuid(), city_id uuid not null references cities(id) on delete cascade, report_id uuid not null references reports(id) on delete cascade, institution_id uuid not null references institutions(id) on delete cascade,
  response_id uuid unique references petition_responses(id) on delete set null, body text not null check (char_length(body) between 20 and 6000), answered_on date, status text not null default 'pending' check (status in ('pending','approved','rejected')), created_at timestamptz not null default now()
);
alter table public_responses enable row level security; revoke all on public_responses from anon, authenticated; grant all on public_responses to service_role;
grant select on public_responses to anon, authenticated; grant update, delete on public_responses to authenticated;
create policy public_responses_read on public_responses for select using (status='approved' or is_admin(city_id)); create policy public_responses_admin on public_responses for update using (is_admin(city_id)) with check (is_admin(city_id)); create policy public_responses_del on public_responses for delete using (is_admin(city_id));
create trigger audit after insert or update or delete on public_responses for each row execute function audit_row();
create function submit_public_response(p_response uuid, p_text text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); s petition_responses; p petitions; who jsonb; w text; begin
  perform rate_limit('pubresp:'||u, 10, interval '1 day');
  select * into s from petition_responses where id=p_response and confirmed; select * into p from petitions where id=s.petition_id;
  if s.id is null or p.citizen_id is distinct from u or s.recipient_id is null then raise exception 'H360:FORBIDDEN'; end if; if p.mode<>'live' then raise exception 'H360:STATE'; end if;
  if char_length(trim(coalesce(p_text,'')))<20 then raise exception 'H360:DESCRIPTION'; end if; perform assert_public_text(p_text);
  who := pii_dec(p.pii);   -- numele, adresa și emailul petiționarului nu pot fi publicate nici din greșeală
  if who is not null then foreach w in array regexp_split_to_array(trim(plain_words(who->>'name')),' ') loop if char_length(w)>=4 and plain_words(p_text) like '% '||w||' %' then raise exception 'H360:PERSONAL_DATA'; end if; end loop;
    if plain_words(p_text) like '%'||plain_words(who->>'address')||'%' then raise exception 'H360:PERSONAL_DATA'; end if; end if;
  insert into public_responses(city_id,report_id,institution_id,response_id,body,answered_on) select p.city_id,p.report_id,x.institution_id,s.id,trim(p_text),x.answered_on from petition_recipients x where x.id=s.recipient_id
    on conflict (response_id) do update set body=excluded.body,status='pending'; end $$;

-- ---------- Transparență: numai petiții reale, cu dovadă ----------
-- Emailurile au confirmarea furnizorului; depunerile proprii intră în statistică abia după numărul oficial de înregistrare.
create function counted_recipients(p_city uuid) returns table(institution_id uuid, report_id uuid, sent date, registration_no text, registered_on date, due_on date, answered_on date, status text, channel text) language sql stable security definer set search_path = public as $$
  select x.institution_id,p.report_id,coalesce(x.filed_on,(select min(d.created_at)::date from petition_deliveries d where d.recipient_id=x.id and d.state in ('accepted','delivered')),p.created_at::date),x.registration_no,x.registered_on,x.due_on,x.answered_on,x.status::text,x.channel
  from petition_recipients x join petitions p on p.id=x.petition_id where p.city_id=p_city and p.mode='live' and p.kind<>'followup' and x.status::text not in ('generated','approved','sending','failed') and (x.channel='email' or x.registration_no is not null) $$;
create or replace function institution_stats(p_city uuid) returns jsonb language sql stable security definer set search_path = public as $$
  with x as (select * from counted_recipients(p_city)), j as (select *, (registered_on is not null and status<>'redirected' and (answered_on is not null or due_on<current_date)) judged from x)
  select coalesce(jsonb_agg(jsonb_build_object('name',i.name,'sent',s.sent,'registered',s.registered,'answered',s.answered,'avg_days',s.avg_days,'overdue',s.overdue,'resolved',s.resolved,'unresolved',s.sent-s.resolved-s.redirected,'judged',s.judged,
    'index',case when s.judged>=5 then round(100.0*s.in_time/s.judged) end,'monthly',(select jsonb_agg(jsonb_build_object('month',m,'n',n) order by m) from (select to_char(sent,'YYYY-MM') m,count(*) n from x where institution_id=i.id group by 1) q)) order by s.sent desc),'[]')
  from (select institution_id,count(*) sent,count(*) filter (where registration_no is not null) registered,count(*) filter (where answered_on is not null) answered,round(avg(answered_on-registered_on) filter (where answered_on is not null and registered_on is not null),1) avg_days,
    count(*) filter (where judged and answered_on is null) overdue,count(*) filter (where status in ('resolved','fix_confirmed')) resolved,count(*) filter (where status='redirected') redirected,count(*) filter (where judged) judged,count(*) filter (where judged and answered_on<=due_on) in_time from j group by 1) s join institutions i on i.id=s.institution_id $$;
create function transparency_stats(p_city uuid) returns jsonb language sql stable security definer set search_path = public as $$
  with x as (select * from counted_recipients(p_city)), r as (select * from reports where city_id=p_city and not is_hidden and status<>'duplicate'),
  m as (select generate_series(date_trunc('month',now())-interval '11 months',date_trunc('month',now()),interval '1 month')::date d)
  select jsonb_build_object('reports',(select count(*) from r),'resolved',(select count(*) from r where status='resolved'),'open',(select count(*) from r where status not in ('resolved','rejected')),
    'sent',(select count(*) from x),'registered',(select count(*) from x where registration_no is not null),'answered',(select count(*) from x where answered_on is not null),
    'unanswered',(select count(*) from x where answered_on is null and status not in ('resolved','fix_confirmed')),'overdue',(select count(*) from x where answered_on is null and due_on<current_date and status not in ('resolved','fix_confirmed','redirected')),
    'response',(select jsonb_build_object('avg',round(avg(answered_on-registered_on),1),'n',count(*)) from x where answered_on is not null and registered_on is not null),
    'fix',(select jsonb_build_object('avg',round((avg(extract(epoch from resolved_at-created_at))/86400)::numeric,1),'n',count(*)) from r where status='resolved' and resolved_at is not null),
    'monthly',(select jsonb_agg(jsonb_build_object('month',to_char(d,'YYYY-MM'),'reports',(select count(*) from r where date_trunc('month',created_at)=d),'resolved',(select count(*) from r where status='resolved' and date_trunc('month',resolved_at)=d),'sent',(select count(*) from x where date_trunc('month',sent)=d),'answered',(select count(*) from x where date_trunc('month',answered_on)=d)) order by d) from m),
    'updated_at',now()) $$;

-- ---------- Duplicate: categorie, distanță și asemănarea descrierii ----------
create function text_overlap(a text, b text) returns numeric language sql immutable set search_path = public as $$
  with x as (select distinct left(w,6) w from regexp_split_to_table(plain_words(a),' ') w where char_length(w)>=4), y as (select distinct left(w,6) w from regexp_split_to_table(plain_words(b),' ') w where char_length(w)>=4)
  select coalesce(round((select count(*) from x join y using (w))::numeric/nullif((select count(*) from (select w from x union select w from y) u),0),2),0) $$;
drop function find_duplicates(uuid,text,float8,float8);
create function find_duplicates(p_city uuid, p_category text, p_lat float8, p_lng float8, p_description text default null) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(jsonb_agg(j order by s desc, d),'[]') from (
    select report_json(r) || jsonb_build_object('distance_m',round(ST_Distance(r.geog,ST_SetSRID(ST_MakePoint(p_lng,p_lat),4326)::geography))) j, ST_Distance(r.geog,ST_SetSRID(ST_MakePoint(p_lng,p_lat),4326)::geography) d, text_overlap(r.description,p_description) s
    from reports r join categories c on c.id=r.category_id
    where r.city_id=p_city and not r.is_hidden and r.status not in ('resolved','rejected','duplicate') and r.created_at > now() - make_interval(days=>c.dup_days)
      and (c.key=p_category or text_overlap(r.description,p_description)>=0.5)   -- aceeași problemă raportată la altă categorie
      and ST_DWithin(r.geog, ST_SetSRID(ST_MakePoint(p_lng,p_lat),4326)::geography, c.dup_radius_m)
    order by text_overlap(r.description,p_description) desc, ST_Distance(r.geog,ST_SetSRID(ST_MakePoint(p_lng,p_lat),4326)::geography) limit 3) q $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure s, p.proname n from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('petition_contact','plain_words','guess_category','record_document','mark_filed','inbound_response','confirm_response','petition_history_notify','contact_rechecked','submit_public_response','counted_recipients','transparency_stats','text_overlap','find_duplicates') loop
    execute format('revoke execute on function %s from public, anon, authenticated, service_role', f.s);
    if f.n in ('mark_filed','confirm_response','submit_public_response') then execute format('grant execute on function %s to authenticated', f.s);
    elsif f.n in ('transparency_stats','find_duplicates') then execute format('grant execute on function %s to anon, authenticated', f.s);
    elsif f.n in ('record_document','inbound_response') then execute format('grant execute on function %s to service_role', f.s); end if; end loop; end $$;
