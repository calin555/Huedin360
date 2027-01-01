-- Modalități de depunere configurabile pentru fiecare instituție, dovada depunerii, documente justificative, reclamații către operatori și verificarea relației de consum.
set search_path = public, extensions;
-- authority: petiție (OG 27/2002); consumer: reclamație la autoritatea pentru protecția consumatorilor; operator: reclamație la un prestator, fără termenele petițiilor
alter table institutions add column regime text not null default 'authority' check (regime in ('authority','consumer','operator')), add column filing_email boolean not null default true, add column filing_form boolean not null default true, add column filing_pdf boolean not null default true, add column filing_note text, add column filing_note_hu text;
alter table petition_recipients add column method text check (method in ('email','form','pdf')), add column trader text check (char_length(trader) between 3 and 160);
alter table petition_documents drop constraint petition_documents_kind_check; alter table petition_documents add constraint petition_documents_kind_check check (kind in ('petition','response','proof','attachment'));

create or replace function petition_contact(p_institution uuid) returns institution_contacts language sql stable security definer set search_path = public as $$
  select c from institution_contacts c where c.institution_id=p_institution and exists (select 1 from institutions i where i.id=c.institution_id and i.filing_email) and c.kind='email' and c.for_petitions and c.invalid_since is null and c.verified_on>current_date-365 order by c.verified_on desc, c.value limit 1 $$;
-- Modalitățile disponibile, în ordinea recomandată. PDF-ul rămâne mereu posibil dacă nu există altceva.
create function filing_methods(p_institution uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select case when m='[]' then '["pdf"]'::jsonb else m end from (select (case when (petition_contact(i.id)).value is not null then '["email"]'::jsonb else '[]' end) || (case when i.filing_form and exists (select 1 from institution_contacts c where c.institution_id=i.id and c.kind='form') then '["form"]'::jsonb else '[]' end) || (case when i.filing_pdf then '["pdf"]'::jsonb else '[]' end) m from institutions i where i.id=p_institution) q $$;
create or replace function petition_plan(p_report uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare b jsonb := petition_plan_base(p_report); res jsonb; begin
  select coalesce(jsonb_agg((e-'category_id') || jsonb_build_object('kind',i.kind,'regime',i.regime,'methods',filing_methods(i.id),'form',case when i.filing_form then e->>'form' end,'filing_note',i.filing_note,'filing_note_hu',i.filing_note_hu,'department',(select d.name from routing_rules q join institutions d on d.id=q.department_id where q.category_id=(e->>'category_id')::uuid and q.institution_id=i.id and q.is_active and d.is_active limit 1),
    'legals',(select coalesce(jsonb_agg(jsonb_build_object('key',l.key,'citation',l.citation,'summary',l.summary,'url',l.source_url) order by l.s,l.key),'[]') from (
      select r.key,r.citation,r.summary,r.source_url,min(r.s) s from (select lr.key,lr.citation,lr.summary,lr.source_url,0 s from legal_references lr where lr.citation=e->>'legal' and lr.key not like 'og27%' and lr.is_active
        union all select lr.key,lr.citation,lr.summary,lr.source_url,cl.sort from category_legal cl join legal_references lr on lr.key=cl.legal_key and lr.is_active where cl.category_id=(e->>'category_id')::uuid and (cl.institution_kind is null or cl.institution_kind=i.kind)) r group by 1,2,3,4) l
      where l.key='l155' is not true or not exists (select 1 from category_legal cl join legal_references a on a.key=cl.legal_key and a.is_active where cl.category_id=(e->>'category_id')::uuid and cl.legal_key like 'l155\_%' and (cl.institution_kind is null or cl.institution_kind=i.kind)))) order by n),'[]') into res
  from jsonb_array_elements(b->'recipients') with ordinality t(e,n) join institutions i on i.id=(e->>'institution_id')::uuid;
  return b || jsonb_build_object('recipients',res); end $$;

-- ---------- Documente justificative, păstrate privat până la aprobarea petiției ----------
create table pending_attachments (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, report_id uuid not null references reports(id) on delete cascade,
  path text not null unique, name text not null, size int not null check (size between 1 and 4200000), sha256 text not null, created_at timestamptz not null default now()
);
alter table pending_attachments enable row level security; revoke all on pending_attachments from anon, authenticated; grant all on pending_attachments to service_role; create index on pending_attachments(user_id,report_id);
create function add_attachment(p_user uuid, p_report uuid, p_path text, p_name text, p_size int, p_sha text) returns uuid language plpgsql security definer set search_path = public as $$
declare n int; total bigint; rid uuid; begin
  perform 1 from reports where id=p_report and not is_hidden for share; if not found then raise exception 'H360:NOT_FOUND'; end if;
  perform pg_advisory_xact_lock(hashtext('att:'||p_user||p_report));
  select count(*),coalesce(sum(size),0) into n,total from pending_attachments where user_id=p_user and report_id=p_report;
  if n>=5 or total+p_size>8000000 then raise exception 'H360:ATTACHMENTS'; end if;
  insert into pending_attachments(user_id,report_id,path,name,size,sha256) values (p_user,p_report,p_path,p_name,p_size,p_sha) returning id into rid; return rid; end $$;
create function my_attachments(p_report uuid) returns jsonb language sql stable security definer set search_path = public as $$ select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'size',size) order by created_at),'[]') from pending_attachments where user_id=auth.uid() and report_id=p_report $$;
create or replace function my_petition_files() returns jsonb language sql stable security definer set search_path = public as $$ select coalesce(jsonb_agg(path),'[]') from (select d.path from petition_documents d join petitions p on p.id=d.petition_id where p.citizen_id=auth.uid() union all select path from pending_attachments where user_id=auth.uid()) q $$;

create or replace function create_petition(p_report uuid, p_name text, p_address text, p_recipients jsonb, p_key uuid, p_collective boolean default false, p_parent uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); r reports; p petitions; x jsonb; pl jsonb; rec uuid; mail text; how text; firm text; par petition_recipients; begin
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
    how := coalesce(x->>'method',pl->'methods'->>0); if not (pl->'methods' ? how) then raise exception 'H360:METHOD'; end if;
    firm := coalesce(nullif(trim(x->>'trader'),''),par.trader); if pl->>'regime'='consumer' and (firm is null or char_length(firm) not between 3 and 160) then raise exception 'H360:CONSUMER'; end if;
    -- fără adresă confirmată nu se trimite nimic automat: documentul este pregătit, iar petiționarul îl depune
    insert into petition_recipients(petition_id,institution_id,to_email,channel,role,reason,certainty,legal,subject,body,status,method,trader)
    values (p.id,(x->>'institution_id')::uuid,pl->>'email',case when how='email' then 'email' else 'self' end,pl->>'role',pl->>'reason',pl->>'certainty',pl->>'legal',trim(x->>'subject'),trim(x->>'body'),case when p_collective then 'generated' else 'approved' end::petition_status,how,case when pl->>'regime'='consumer' then firm end) returning id into rec;
  end loop;
  if p_parent is null then
    insert into petition_documents(petition_id,kind,path,name,sha256) select p.id,'attachment',path,name,sha256 from pending_attachments where user_id=u and report_id=r.id;
    delete from pending_attachments where user_id=u and report_id=r.id; end if;
  if p_collective then insert into petition_signatories(petition_id,user_id,pii) values (p.id,u,p.pii); end if;
  return jsonb_build_object('id',p.id,'number',petition_no(p.seq),'repeat',false); end $$;
create or replace function set_registration(p_recipient uuid, p_no text, p_date date) returns void language plpgsql security definer set search_path = public as $$
declare pr petition_recipients := my_recipient(p_recipient); p petitions; op boolean; begin
  select * into p from petitions where id=pr.petition_id;
  if char_length(trim(coalesce(p_no,'')))<1 or p_date is null or p_date>current_date or p_date<p.created_at::date then raise exception 'H360:REGISTRATION'; end if;
  if pr.status not in ('sent','delivered','registered','redirected') then raise exception 'H360:STATE'; end if;
  select regime='operator' into op from institutions where id=pr.institution_id;   -- termenul de 30 de zile privește petițiile către autorități
  delete from petition_deadlines where recipient_id=pr.id;
  if not op then insert into petition_deadlines(recipient_id,kind,starts_on,days,due_on,legal_key) values (pr.id,case when pr.status='redirected' then 'redirect' else 'base' end,p_date,30,p_date+30,'og27_8'); end if;
  update petition_recipients set registration_no=left(trim(p_no),60),registered_on=p_date,due_on=case when op then null else p_date+30 end,status='registered' where id=pr.id;
  perform p_log(pr.petition_id,pr.id,'registered',trim(p_no),recipient_actor(pr.id));
  if p.mode='live' then
    update reports set registration_no=coalesce(registration_no,left(trim(p_no),60)) where id=p.report_id;
    if pr.channel='self' and not exists (select 1 from official_submissions where report_id=p.report_id and institution_id=pr.institution_id and channel='manual') then
      insert into official_submissions(report_id,institution_id,requested_by,channel,state,sent_at,proof_note) values (p.report_id,pr.institution_id,p.citizen_id,'manual','sent',coalesce(pr.filed_on,p_date),'Număr de înregistrare: '||left(trim(p_no),60));
      perform set_config('h360.note',petition_no(p.seq),true); update reports set status='submitted' where id=p.report_id and status in ('reported','confirmed','reopened'); perform set_config('h360.note','',true);
    end if; end if; end $$;
-- Dovada depunerii: numai pentru documentele depuse de petiționar.
create function add_proof(p_recipient uuid, p_path text, p_name text, p_sha text) returns void language plpgsql security definer set search_path = public as $$
declare pr petition_recipients; begin select * into pr from petition_recipients where id=p_recipient and channel='self' and status::text not in ('generated','approved','sending','failed'); if not found then raise exception 'H360:STATE'; end if;
  insert into petition_documents(petition_id,recipient_id,kind,path,name,sha256) values (pr.petition_id,pr.id,'proof',p_path,p_name,p_sha); perform p_log(pr.petition_id,pr.id,pr.status,'Dovada depunerii a fost încărcată','citizen'); end $$;
create or replace function recipient_json(x petition_recipients) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id',x.id,'institution_id',x.institution_id,'institution',i.name,'to_email',x.to_email,'channel',x.channel,'method',coalesce(x.method,case when x.channel='email' then 'email' else 'form' end),'regime',i.regime,'trader',x.trader,'filing_note',i.filing_note,'filing_note_hu',i.filing_note_hu,'form',(select value from institution_contacts c where c.institution_id=i.id and kind='form' and i.filing_form order by verified_on desc limit 1),'address',i.address,'role',x.role,'reason',x.reason,'legal',x.legal,'subject',x.subject,'body',x.body,'doc',x.doc,'status',x.status,'registration_no',x.registration_no,'registered_on',x.registered_on,'due_on',x.due_on,'answered_on',x.answered_on,'fix_due_on',x.fix_due_on,'resolved_on',x.resolved_on,
    'department_id',x.department_id,'days_left',x.due_on-current_date,'overdue',coalesce(x.due_on<current_date and x.answered_on is null and x.status::text not in ('resolved','fix_confirmed','redirected','unresolved'),false),
    'sent_at',coalesce(x.filed_on::timestamptz,(select min(created_at) from petition_deliveries where recipient_id=x.id and state not in ('failed','bounced'))),'delivered_at',(select max(delivered_at) from petition_deliveries where recipient_id=x.id),
    'actual_to',(select actual_to from petition_deliveries where recipient_id=x.id order by created_at desc limit 1),'message_id',(select provider_id from petition_deliveries where recipient_id=x.id and provider_id is not null order by created_at desc limit 1),
    'extended',exists(select 1 from petition_deadlines where recipient_id=x.id and kind='extension'),'extension_days',(select sum(days) from petition_deadlines where recipient_id=x.id and kind='extension'),'has_followup',exists(select 1 from petitions where parent_recipient_id=x.id)) from institutions i where i.id=x.institution_id $$;
create or replace function institution_stats(p_city uuid) returns jsonb language sql stable security definer set search_path = public as $$
  with x as (select * from counted_recipients(p_city)), j as (select *, (registered_on is not null and due_on is not null and status<>'redirected' and (answered_on is not null or due_on<current_date)) judged from x)
  select coalesce(jsonb_agg(jsonb_build_object('name',i.name,'sent',s.sent,'registered',s.registered,'answered',s.answered,'avg_days',s.avg_days,'overdue',s.overdue,'resolved',s.resolved,'unresolved',s.sent-s.resolved-s.redirected,'judged',s.judged,
    'index',case when s.judged>=5 then round(100.0*s.in_time/s.judged) end,'monthly',(select jsonb_agg(jsonb_build_object('month',m,'n',n) order by m) from (select to_char(sent,'YYYY-MM') m,count(*) n from x where institution_id=i.id group by 1) q)) order by s.sent desc),'[]')
  from (select institution_id,count(*) sent,count(*) filter (where registration_no is not null) registered,count(*) filter (where answered_on is not null) answered,round(avg(answered_on-registered_on) filter (where answered_on is not null and registered_on is not null),1) avg_days,
    count(*) filter (where judged and answered_on is null) overdue,count(*) filter (where status in ('resolved','fix_confirmed')) resolved,count(*) filter (where status='redirected') redirected,count(*) filter (where judged) judged,count(*) filter (where judged and answered_on<=due_on) in_time from j group by 1) s join institutions i on i.id=s.institution_id $$;
create or replace function petition_document(p_id uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('path',d.path,'name',d.name) from petition_documents d join petitions p on p.id=d.petition_id left join petition_recipients x on x.id=d.recipient_id where d.id=p_id and (p.citizen_id=auth.uid() or (p.mode='live' and (my_institution(x.institution_id) or (d.kind='attachment' and exists (select 1 from petition_recipients q where q.petition_id=p.id and my_institution(q.institution_id) and q.status::text not in ('generated','approved','sending','failed')))))) $$;
create or replace function portal_petitions() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(recipient_json(x) || jsonb_build_object('number',petition_no(p.seq),'who',case when p.pii is null then null else pii_dec(p.pii) end,'report',report_json(r),'city_slug',c.slug,
    'documents',(select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'name',d.name)),'[]') from petition_documents d where d.recipient_id=x.id or (d.petition_id=p.id and d.kind='attachment'))) order by p.created_at desc),'[]')
  from petition_recipients x join petitions p on p.id=x.petition_id join reports r on r.id=p.report_id join cities c on c.id=p.city_id where p.mode='live' and my_institution(x.institution_id) and x.status not in ('generated','approved','sending','failed') $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure s, p.proname n from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('filing_methods','add_attachment','my_attachments','add_proof') loop
    execute format('revoke execute on function %s from public, anon, authenticated, service_role', f.s);
    if f.n='my_attachments' then execute format('grant execute on function %s to authenticated', f.s); elsif f.n in ('add_attachment','add_proof') then execute format('grant execute on function %s to service_role', f.s); end if; end loop; end $$;

-- ---------- Huedin: contacte verificate pe paginile oficiale la 01.01.2027 ----------
do $$ declare c uuid := (select id from cities where slug='huedin'); begin if c is null then return; end if;
  update institutions set regime='operator', address='Str. Horea nr. 22, Huedin (punct de lucru)', website='https://www.supercom.ro', source_url='https://www.supercom.ro/contact/', coverage='Zonele de colectare din județul Cluj', competences='Colectează și transportă deșeurile, ca operator al serviciului public de salubritate. Este o firmă, nu o autoritate, de aceea primește o reclamație.',
    filing_note='În formular alege punctul de lucru din Cluj.', filing_note_hu='Az űrlapon a kolozsvári munkapontot válaszd.' where city_id=c and name like 'Supercom%';
  update institutions set regime='consumer', filing_email=false, source_url='https://anpc.ro/contact/', filing_note='Reclamația se depune online, din site-ul ANPC, și poate cere autentificare. Pregătește bonul, factura sau contractul.', filing_note_hu='A panaszt online, az ANPC honlapjáról kell benyújtani, és bejelentkezésre lehet szükség. Készítsd elő a nyugtát, a számlát vagy a szerződést.' where city_id=c and name like 'Comisariatul Județean pentru Protecția%';
  update institutions set website='https://www.jandarmeriaardeleana.ro', source_url='https://www.jandarmeriaromana.ro/petitii-online', filing_note='Jandarmeria primește petițiile prin formularul național. Alege Cluj, dacă formularul cere structura.', filing_note_hu='A csendőrség az országos űrlapon fogadja a beadványokat. Válaszd Kolozs megyét, ha az űrlap kéri az egységet.' where city_id=c and name like 'Inspectoratul de Jandarmi%';
  update institutions set filing_note='La „Destinatarul petiției” alege „I.P.J. CLUJ”. Fișierul atașat trebuie să aibă cel mult 2 MB și un nume fără diacritice.', filing_note_hu='A „Destinatarul petiției” mezőben az „I.P.J. CLUJ” lehetőséget válaszd. A csatolt fájl legfeljebb 2 MB lehet, a nevében ékezet nélkül.' where city_id=c and name in ('Inspectoratul de Poliție Județean Cluj','Poliția Orașului Huedin');
  update institutions set filing_note='Formularul „Petiții online” este în partea de jos a paginii și acceptă fișiere.', filing_note_hu='A „Petiții online” űrlap az oldal alján található, és fájlok is csatolhatók.' where city_id=c and name='Consiliul Județean Cluj';
  insert into institution_contacts(city_id,institution_id,kind,value,purpose,for_petitions,source_url,verified_on) select c,i.id,v.kind,v.value,v.purpose,v.p,v.src,'2027-01-01' from (values
    ('Poliția Orașului Huedin','email','politia.huedin@cj.politiaromana.ro','NU pentru petiții: pagina IPJ o indică pentru dovezi de plată și copii de acte, iar linkul din pagină duce la huedin@cj.politiaromana.ro. De clarificat telefonic.',false,'https://cj.politiaromana.ro/ro/utile/trimitere-documente-scanate'),
    ('Inspectoratul de Poliție Județean Cluj','email','cabinet@cj.politiaromana.ro','Email general. Pagina oficială cere ca petițiile să fie depuse prin formular, care dă și numărul de înregistrare.',false,'https://cj.politiaromana.ro/ro/contact'),
    ('Consiliul Județean Cluj','email','infopublic@cjcluj.ro','Adresa generală afișată la Date de contact',true,'https://cjcluj.ro/contact/'),
    ('Supercom%','email','cluj@supercom.ro','Punctul de lucru Cluj',true,'https://www.supercom.ro/contact/'),('Supercom%','email','contact@supercom.ro','Sediul central, rezervă. Nu se trimite în paralel cu adresa din Cluj.',false,'https://www.supercom.ro/contact/'),
    ('Supercom%','phone','0264 954','Punctul de lucru Cluj',false,'https://www.supercom.ro/contact/'),('Supercom%','form','https://www.supercom.ro/contact/','Formular de contact',false,'https://www.supercom.ro/contact/'),
    ('Inspectoratul de Jandarmi%','email','contact@jandarmeriaardeleana.ro','NECONFIRMAT: necesită confirmare oficială înainte de activare',false,'https://www.jandarmeriaardeleana.ro/'),
    ('Inspectoratul de Jandarmi%','form','https://www.jandarmeriaromana.ro/petitii-online','Formularul oficial de petiții al Jandarmeriei Române',false,'https://www.jandarmeriaromana.ro/petitii-online'),
    ('Comisariatul Județean pentru Protecția%','email','secretariat.cluj@anpc.ro','Adresă de contact. Nu se folosește pentru trimiterea automată a reclamațiilor.',false,'https://anpc.ro/contact/'),
    ('Comisariatul Județean pentru Protecția%','form','https://anpc.ro/contact/','Pagina oficială pentru reclamații',false,'https://anpc.ro/contact/')) v(n,kind,value,purpose,p,src) join institutions i on i.city_id=c and i.name like v.n
    on conflict (institution_id,kind,value) do update set purpose=excluded.purpose, for_petitions=excluded.for_petitions, source_url=excluded.source_url, verified_on=excluded.verified_on;
  update routing_rules q set reason='Protecția Consumatorilor verifică relația dintre un consumator și o firmă. Alege-o numai dacă locul de joacă sau echipamentul este oferit de o firmă, nu de Primărie.' from institutions i, categories k where i.id=q.institution_id and k.id=q.category_id and i.city_id=c and i.regime='consumer' and k.key='playground';
end $$;
