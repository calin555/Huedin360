\pset tuples_only on
\pset footer off
truncate t.log; select t.mode('live'); update cities set boundary=null where slug='huedin';
insert into auth.users(email) values ('mara@t.ro'),('vlad@t.ro');
-- Matricea: fiecare dintre cele 27 de categorii are destinatar principal și numai instituțiile așteptate
create temp table exp(k text, road text, main text[], extra text[]);
insert into exp values
('pothole','national',array['CNAIR SA, D%'],array['Inspectoratul de Poliție%']),('pothole','county',array['Consiliul%'],array['Primăria%','Inspectoratul de Poliție%']),('pothole','local',array['Primăria%'],array['Inspectoratul de Poliție%']),('pothole','unknown',array['Primăria%'],array['Consiliul%','CNAIR SA, D%','Inspectoratul de Poliție%']),
('lighting',null,array['Primăria%'],'{}'),('dumping',null,array['Primăria%'],array['Garda%','Poliția Locală%']),('stray_dogs',null,array['Primăria%'],'{}'),('water_leak',null,array['Compania%'],'{}'),('sidewalk',null,array['Primăria%'],'{}'),
('manhole',null,array['Compania%'],array['Primăria%','Inspectoratul de Poliție%']),('dangerous_tree',null,array['Primăria%'],array['CNAIR SA, D%']),('road_damage','national',array['CNAIR SA, D%'],'{}'),('dangerous_animals',null,array['Primăria%','Inspectoratul de Poliție%'],array['Poliția Orașului%','Direcția Sanitară%']),
('full_bins',null,array['Primăria%'],array['Supercom%']),('sewer',null,array['Compania%'],array['Primăria%']),('public_safety',null,array['Poliția Locală%','Poliția Orașului%'],array['Inspectoratul de Jandarmi%','Primăria%']),('flood',null,array['Primăria%'],array['Compania%','Inspectoratul pentru Situații%','Administrația Națională%']),
('parking',null,array['Poliția Locală%'],array['Inspectoratul de Poliție%']),('abandoned_car',null,array['Poliția Locală%'],array['Primăria%','Poliția Orașului%']),('traffic_sign','national',array['CNAIR SA, D%'],array['Inspectoratul de Poliție%']),('crosswalk','local',array['Primăria%'],array['Inspectoratul de Poliție%']),
('snow','county',array['Consiliul%'],array['Primăria%']),('noise',null,array['Poliția Locală%'],array['Poliția Orașului%','Direcția de Sănătate%','Garda%']),('pollution',null,array['Garda%'],array['Poliția Locală%','Primăria%','Administrația Națională%','Direcția de Sănătate%']),
('building',null,array['Primăria%'],array['Inspectoratul de Stat%']),('illegal_building',null,array['Poliția Locală%'],array['Primăria%','Inspectoratul de Stat%']),('playground',null,array['Primăria%'],array['Comisariatul%']),('green_space',null,array['Primăria%'],array['CNAIR SA, D%']),
('accessibility',null,array['Primăria%'],array['Agenția Județeană%']),('other',null,array['Primăria%'],'{}');
create temp table mr as select exp.*, gen_random_uuid() id from exp;
insert into reports(id,city_id,author_id,category_id,description,severity,lat,lng,street) select mr.id,t.city('huedin'),(select id from auth.users where email='vlad@t.ro'),c.id,'Text neutru de verificare',2,46.8667,23.0333,'Strada Gării' from mr join categories c on c.key=mr.k;
insert into report_roads(report_id,road_class,administrator,certainty,explanation) select id,'street',road,'high','test' from mr where road is not null and road<>'unknown';
select t.ok((select count(distinct k) from exp)=(select count(*) from categories where is_active and not is_proposal),'toate categoriile active sunt testate ('||(select count(distinct k) from exp)||')');
create function pg_temp.who(r uuid, p text) returns text[] language sql as $$ select coalesce(array_agg(e->>'name'),'{}') from jsonb_array_elements(petition_plan(r)->'recipients') e where e->>'role'=p $$;
select t.ok((select bool_and(exists(select 1 from unnest(a) n where n like m)) from unnest(mr.main) m) and cardinality(a)=cardinality(mr.main) and coalesce((select bool_and(exists(select 1 from unnest(b) n where n like m)) from unnest(mr.extra) m),true) and cardinality(b)=cardinality(mr.extra),
  'matrice: '||k||coalesce(' / '||road,'')||' → '||array_to_string(a,' + ')||case when b<>'{}' then ' ('||cardinality(b)||' secundare)' else '' end) from mr, lateral (select pg_temp.who(mr.id,'primary') a, pg_temp.who(mr.id,'secondary') b) w;
select t.ok((petition_plan((select id from mr where road='unknown'))->>'needs_verification')::boolean and not exists (select 1 from jsonb_array_elements(petition_plan((select id from mr where road='unknown'))->'recipients') e where e->>'role'='primary' and e->>'certainty'<>'low'),'administrator necunoscut: nesigur, cere alegerea manuală');
select t.ok((select e->>'department' from jsonb_array_elements(petition_plan((select id from mr where k='parking'))->'recipients') e where e->>'name' like 'Inspectoratul de Poliție%')='Poliția Rutieră' and (select e->>'department' from jsonb_array_elements(petition_plan((select id from mr where k='dangerous_animals'))->'recipients') e where e->>'name' like 'Inspectoratul de Poliție%')='Biroul pentru Protecția Animalelor','structura din poliție depinde de problemă');
select t.ok((select i.name from institution_contacts x join institutions i on i.id=x.institution_id where value='secretariat@dac.rowater.ro') like '%Crișuri','Huedin ține de Apele Române Crișuri');
select t.ok(not exists (select 1 from institution_contacts where for_petitions and source_url is null) and (petition_contact(t.inst('Comisariatul%'))).value is null and (petition_contact(t.inst('Inspectoratul de Poliție%'))).value is null,'fără sursă oficială nu există adresă de trimitere');
-- „Alte probleme”
update reports set description='Un câine mare și o haită lângă școală' where id=(select id from mr where k='other');
select t.ok(petition_plan((select id from mr where k='other'))::text like '%Câini fără stăpân%' or exists (select 1 from categories where id=guess_category('Un câine mare și o haită lângă școală') and key='stray_dogs'),'alte probleme: categoria este dedusă din descriere');
update reports set description='Bătaie și scandal în fața magazinului' where id=(select id from mr where k='other');
select t.ok((select bool_and(e->>'certainty'='low') from jsonb_array_elements(petition_plan((select id from mr where k='other'))->'recipients') e where e->>'role'='secondary') and 'Poliția Orașului Huedin'=any(pg_temp.who((select id from mr where k='other'),'secondary')),'sugestiile rămân nesigure și secundare');
-- Duplicate
select t.ok(text_overlap('Groapă adâncă lângă trecerea de pietoni','groapa adanca langa trecere pietoni')>=0.5 and text_overlap('Groapă adâncă','Câine agresiv în parc')=0,'asemănarea descrierilor');
-- Depunere de către petiționar
insert into report_follows(report_id,user_id) select (select id from mr where k='public_safety'),id from auth.users where email='vlad@t.ro' on conflict do nothing;
grant select on mr to public;
set role authenticated; select t.act('mara@t.ro');
create temp table cp as select create_petition((select id from mr where k='public_safety'),'Mara Testescu','Str. Test nr. 1, Huedin',jsonb_build_array(t.body(t.inst('Poliția Orașului%')::text),t.body(t.inst('Poliția Locală%')::text)),'44444444-4444-4444-4444-444444444444') j; grant select on cp to public;
create function pg_temp.rc(n text) returns jsonb language sql as $$ select e from jsonb_array_elements(my_petitions()->0->'recipients') e where e->>'institution' like n $$;
select t.ok(pg_temp.rc('Poliția Orașului%')->>'channel'='self' and pg_temp.rc('Poliția Locală%')->>'channel'='email','canal: formular pentru poliție, email pentru poliția locală');
select t.fails(format('select set_recipient_status(%L,%L)',pg_temp.rc('Poliția Orașului%')->>'id','resolved'),'STATE','nedepusă: statusul nu se poate schimba');
reset role; set role service_role; create temp table c1 as select claim_petition((select (j->>'id')::uuid from cp)) j; grant select on c1 to public;
select t.ok((select count(*) from c1, jsonb_array_elements(j->'recipients') e where e->>'channel'='self' and e->>'to' is null)=1,'serverul primește documentul de pregătit, fără adresă');
select record_document((select (e->>'id')::uuid from c1, jsonb_array_elements(j->'recipients') e where e->>'channel'='self'),'s/1.pdf','p.pdf','x') \g /dev/null
select record_delivery((select (e->>'id')::uuid from c1, jsonb_array_elements(j->'recipients') e where e->>'channel'='email'),'politialocala@primariahuedin.ro','msg_b',null,'s/2.pdf','p.pdf','y') \g /dev/null
select t.ok(jsonb_array_length(claim_petition((select (j->>'id')::uuid from cp))->'recipients')=0,'nimic de trimis a doua oară');
reset role; set role authenticated; select t.act('vlad@t.ro'); select t.fails(format('select mark_filed(%L,current_date)',(select (e->>'id') from c1, jsonb_array_elements(j->'recipients') e where e->>'channel'='self')),'FORBIDDEN','altcineva nu poate declara depunerea');
select t.act('mara@t.ro'); select mark_filed((pg_temp.rc('Poliția Orașului%')->>'id')::uuid,current_date) \g /dev/null
select t.ok(pg_temp.rc('Poliția Orașului%')->>'status'='sent' and pg_temp.rc('Poliția Orașului%')->>'sent_at' is not null,'depusă de petiționar');
select t.ok((transparency_stats(t.city('huedin'))->>'sent')::int=(select count(*) from jsonb_array_elements(institution_stats(t.city('huedin'))) e, generate_series(1,(e->>'sent')::int)) and institution_stats(t.city('huedin'))::text not like '%Poliția Orașului%','fără număr oficial, depunerea proprie nu intră în statistici');
select set_registration((pg_temp.rc('Poliția Orașului%')->>'id')::uuid,'900',current_date) \g /dev/null
select t.ok(institution_stats(t.city('huedin'))::text like '%Poliția Orașului%','cu număr oficial intră în statistici');
-- Etape
select set_recipient_status((pg_temp.rc('Poliția Orașului%')->>'id')::uuid,'answered') \g /dev/null
select t.ok((select status from reports where id=(select id from mr where k='public_safety'))<>'resolved','un răspuns nu înseamnă rezolvare');
select t.fails(format('select set_recipient_status(%L,%L)',pg_temp.rc('Poliția Orașului%')->>'id','fix_confirmed'),'STATE','confirmarea cere întâi „rezolvată”');
select set_recipient_status((pg_temp.rc('Poliția Orașului%')->>'id')::uuid,'in_repair'), set_recipient_status((pg_temp.rc('Poliția Orașului%')->>'id')::uuid,'resolved') \g /dev/null
select set_recipient_status((pg_temp.rc('Poliția Orașului%')->>'id')::uuid,'fix_confirmed') \g /dev/null
select t.ok(pg_temp.rc('Poliția Orașului%')->>'status'='fix_confirmed' and pg_temp.rc('Poliția Orașului%')->>'resolved_on' is not null,'rezolvare confirmată de cetățean');
select set_recipient_status((pg_temp.rc('Poliția Orașului%')->>'id')::uuid,'reopened') \g /dev/null
select t.ok(pg_temp.rc('Poliția Orașului%')->>'status'='reopened' and pg_temp.rc('Poliția Orașului%')->>'resolved_on' is null,'sesizare redeschisă');
-- Adresă respinsă
reset role; set role service_role; select delivery_event('msg_b','bounced','550 mailbox unavailable') \g /dev/null
reset role; select t.ok((petition_contact(t.inst('Poliția Locală%'))).value is null,'adresa respinsă este scoasă din uz');
update institution_contacts set verified_on=current_date where value='politialocala@primariahuedin.ro'; select t.ok((select invalid_since is null from institution_contacts where value='politialocala@primariahuedin.ro'),'reverificarea o reactivează');
update institution_contacts set verified_on=current_date-400 where value='politialocala@primariahuedin.ro'; select t.ok((petition_contact(t.inst('Poliția Locală%'))).value is null,'o adresă neverificată de peste un an nu se folosește');
set role authenticated; select t.act('mara@t.ro'); select mark_filed((pg_temp.rc('Poliția Locală%')->>'id')::uuid,current_date) \g /dev/null
select t.ok(pg_temp.rc('Poliția Locală%')->>'channel'='self' and pg_temp.rc('Poliția Locală%')->>'status'='sent','după eșec, petiționarul o poate depune singur');
-- Răspuns, termen de remediere, publicare anonimizată
reset role;
set role service_role; create temp table rs as select inbound_response((select j->>'number' from cp),(select reply_token from petitions where id=(select (j->>'id')::uuid from cp)),'x@politiaromana.ro','Re','Nr. 900 din '||to_char(current_date,'DD.MM.YYYY'),'900',current_date,'ext_z',current_date+10) id; grant select on rs to public; reset role;
set role authenticated; select t.act('mara@t.ro'); select confirm_response((select id from rs),(pg_temp.rc('Poliția Orașului%')->>'id')::uuid,current_date+10) \g /dev/null
select t.ok((pg_temp.rc('Poliția Orașului%')->>'fix_due_on')::date=current_date+10,'termenul de remediere comunicat este salvat');
select t.fails($$select submit_public_response((select id from rs),'Stimată doamnă Testescu, patrulele au fost suplimentate în zonă.')$$,'PERSONAL_DATA','numele petiționarului nu poate fi publicat');
select t.fails($$select submit_public_response((select id from rs),'Sunați la 0740 123 456 pentru detalii suplimentare.')$$,'PERSONAL_DATA','telefonul nu poate fi publicat');
select submit_public_response((select id from rs),'Patrulele au fost suplimentate în zonă, iar situația este monitorizată.') \g /dev/null
select t.ok(not exists (select 1 from public_responses),'răspunsul așteaptă moderarea');
reset role; update public_responses set status='approved'; set role anon; select t.ok((select count(*) from public_responses)=1,'după aprobare este public'); select t.fails('select * from petition_responses','permission denied','răspunsul original rămâne privat');
reset role; select t.ok(exists(select 1 from notifications n join auth.users u on u.id=n.user_id where u.email='vlad@t.ro' and n.payload->>'title' like '%răspuns oficial%'),'urmăritorii sunt anunțați despre răspuns');
select t.mode('sandbox');
select case when ok then '  ok   ' else ' FAIL  ' end||name from t.log;
select count(*) filter (where ok)||' trecute, '||count(*) filter (where not ok)||' eșuate' from t.log;
do $$ begin if exists(select 1 from t.log where not ok) then raise exception 'teste eșuate'; end if; end $$;
