\pset tuples_only on
\pset footer off
truncate t.log;
insert into auth.users(email) values ('ina@t.ro'),('leo@t.ro');
create function t.inst(n text) returns uuid language sql security definer as $$ select id from public.institutions where name like n and city_id=t.city('huedin') limit 1 $$;
create function t.body(x text) returns jsonb language sql as $$ select jsonb_build_object('institution_id',x,'subject','Petiție de test','body',repeat('Solicit remedierea problemei. ',6)) $$;
create function t.setroad(a text) returns void language sql security definer as $$ insert into public.report_roads(report_id,road_class,administrator,certainty,explanation) select id,'national',a,'high','test' from public.reports where description='Groapă Horea' on conflict (report_id) do update set administrator=a $$;
create function t.pr(n int default 1) returns uuid language sql security definer as $$ select pr.id from public.petition_recipients pr join public.petitions p on p.id=pr.petition_id order by p.seq desc, pr.id offset n-1 limit 1 $$;
create function t.mode(m text) returns void language sql security definer as $$ update public.platform_settings set value=m where key='petitions_mode' $$;
create function t.back(d int) returns void language sql security definer as $$ update public.petitions set created_at=now()-make_interval(days=>d) where seq=(select max(seq) from public.petitions) $$;
create function t.num(n int) returns text language sql security definer as $$ select public.petition_no(seq) from public.petitions order by seq offset n-1 limit 1 $$;
grant execute on all functions in schema t to public;
update public.cities set boundary=null where slug='huedin';
set role authenticated; select t.act('ina@t.ro');
select create_report(t.city('huedin'),'pothole','Groapă Horea',46.8667,23.0333,'Strada Horea') \g /dev/null
create temp table rep as select id from reports where description='Groapă Horea';
select t.ok((petition_plan((select id from rep))->>'needs_verification')::boolean,'drum necunoscut: cere verificare');
select t.setroad('national');
select t.ok(petition_plan((select id from rep))->'recipients'->0->>'name' like '%Poduri Cluj','drum național în Huedin → DRDP Cluj');
select t.ok(not exists (select 1 from jsonb_array_elements(petition_plan((select id from rep))->'recipients') e where e->>'name' like 'Primăria%'),'fără Primărie pe drum național');
select t.setroad('local'); select t.ok(petition_plan((select id from rep))->'recipients'->0->>'name' like 'Primăria%','stradă locală → Primăria');
select t.setroad('county'); select t.ok((select e->>'email'='infopublic@cjcluj.ro' from jsonb_array_elements(petition_plan((select id from rep))->'recipients') e where e->>'name'='Consiliul Județean Cluj'),'CJ Cluj: adresa generală oficială');
select t.ok((select e->>'form'='https://cjcluj.ro/contact/' from jsonb_array_elements(petition_plan((select id from rep))->'recipients') e where e->>'name'='Consiliul Județean Cluj'),'CJ Cluj: formular oficial, fără email automat');
select t.setroad('national');
select t.fails(format('select create_petition(%L,%L,%L,jsonb_build_array(t.body(%L)),gen_random_uuid())',(select id from rep),'Ina Test','Str. Test nr. 1',t.inst('Garda%')),'RECIPIENTS','destinatar din afara planului respins');
select create_petition((select id from rep),'Ina Test','Str. Test nr. 1',jsonb_build_array(t.body(t.inst('CNAIR SA, D%')::text)),'22222222-2222-2222-2222-222222222222') \g /dev/null
select t.ok((create_petition((select id from rep),'Ina Test','Str. Test nr. 1',jsonb_build_array(t.body(t.inst('CNAIR SA, D%')::text)),'22222222-2222-2222-2222-222222222222')->>'repeat')::boolean,'cheia de idempotență oprește dublarea');
select t.fails(format('select create_petition(%L,%L,%L,jsonb_build_array(t.body(%L)),gen_random_uuid())',(select id from rep),'Ina Test','Str. Test nr. 1',t.inst('CNAIR SA, D%')),'ALREADY','a doua petiție identică respinsă');
select t.fails('select * from petitions','permission denied','tabelul de petiții nu este citibil direct');
select t.fails('select claim_petition(gen_random_uuid())','permission denied','trimiterea este rezervată serverului');
select t.fails('select pii_dec(null)','permission denied','decriptarea este internă');
select t.fails($$update platform_settings set value='live' returning 1/0$$,'','setările nu se schimbă de cetățean');
select t.ok(petition_mode_check.v,'mod implicit: sandbox') from (select (my_petitions()->0->>'mode')='sandbox' v) petition_mode_check;
select t.act('leo@t.ro'); select t.ok(get_petition(t.num(1)) is null and jsonb_array_length(my_petitions())=0,'petiția altuia este invizibilă');
reset role;
select t.ok((select pii::text not like '%Ina%' from petitions limit 1),'identitatea este criptată în tabel');
set role service_role; select t.act('nimeni');
create temp table cl as select claim_petition((select id from petitions limit 1)) j;
select t.ok((select j->'who'->>'name'='Ina Test' and jsonb_array_length(j->'recipients')=1 from cl),'serverul primește datele pentru trimitere');
select t.ok(jsonb_array_length(claim_petition((select id from petitions limit 1))->'recipients')=0,'a doua revendicare nu mai trimite nimic');
select record_delivery(t.pr(),'ina@t.ro','msg_s',null,'x/1.pdf','p.pdf','abc') \g /dev/null
reset role; select t.ok((select status='reported' from reports where description='Groapă Horea'),'testul nu marchează sesizarea ca transmisă');
select t.ok(jsonb_array_length(institution_stats(t.city('huedin')))=0,'testele nu intră în statistici');
select t.mode('live'); set role authenticated; select t.act('ina@t.ro');
select create_petition((select id from rep),'Ina Test','Str. Test nr. 1',jsonb_build_array(t.body(t.inst('CNAIR SA, D%')::text)),gen_random_uuid()) \g /dev/null
select t.fails('select set_registration(t.pr(),''1/2026'',current_date)','STATE','nu se înregistrează ceva netrimis');
reset role; set role service_role; select t.act('nimeni');
select claim_petition((select id from petitions order by seq desc limit 1)) \g /dev/null
select record_delivery(t.pr(),'drdp@x.ro','msg_l',null,'x/2.pdf','p.pdf','abc') \g /dev/null
select delivery_event('msg_l','delivered',null) \g /dev/null
reset role; set role authenticated; select t.act('ina@t.ro');
select t.ok((select status='submitted' from reports where description='Groapă Horea'),'transmiterea reală marchează sesizarea');
select t.ok((get_petition(t.num(2))->'recipients'->0->>'status')='delivered' and get_petition(t.num(2))->'recipients'->0->>'registration_no' is null,'livrarea tehnică nu este înregistrare');
select t.back(50); select set_registration(t.pr(),'555/2026',current_date-40) \g /dev/null
select t.ok((get_petition(t.num(2))->'recipients'->0->>'overdue')::boolean,'termen de 30 de zile depășit');
select extend_deadline(t.pr(),15) \g /dev/null
select t.ok((get_petition(t.num(2))->'recipients'->0->>'days_left')::int=5,'prelungire cu 15 zile');
select t.fails('select extend_deadline(t.pr(),15)','STATE','o singură prelungire');
select set_recipient_status(t.pr(),'redirected') \g /dev/null
select t.ok(get_petition(t.num(2))->'recipients'->0->>'due_on' is null,'redirecționare: termen nedeterminat până la noua înregistrare');
select set_registration(t.pr(),'9/2026',current_date-35) \g /dev/null
reset role; select petition_daily() \g /dev/null
select petition_daily() \g /dev/null
select t.ok((select count(*)=1 from notifications where kind='petition'),'o singură notificare la depășire');
set role authenticated; select t.act('ina@t.ro');
select create_petition((select id from rep),'Ina Test','Str. Test nr. 1',jsonb_build_array(t.body(t.inst('CNAIR SA, D%')::text)),gen_random_uuid(),false,t.pr()) \g /dev/null
select t.ok((get_petition(t.num(3))->>'kind')='followup','revenire după depășirea termenului');
reset role; create temp table tok as select reply_token from petitions where petition_no(seq)=t.num(2); grant select on tok to public; set role service_role;
select t.ok(inbound_response(t.num(2),'gresit','a@b.ro','x','y',null,null,'e1') is null,'răspuns cu token greșit ignorat');
select t.ok(inbound_response(t.num(2),(select reply_token from tok),'x@drdpcluj.ro','Re','Răspuns','7/2027',null,'e2') is not null,'răspuns asociat petiției');
reset role; set role authenticated; select t.act('ina@t.ro');
select t.ok((get_petition(t.num(2))->'recipients'->0->>'answered_on') is null,'răspunsul primit nu schimbă statusul fără confirmare');
select t.setroad('local');
select create_petition((select id from rep),'Ina Test','Str. Test nr. 1',jsonb_build_array(t.body(t.inst('Primăria%')::text)),gen_random_uuid(),true) \g /dev/null
select t.act('leo@t.ro'); select t.ok(sign_petition(t.num(4),'Leo Test','Str. Test nr. 2')=2,'semnătură la petiția colectivă');
select t.ok(public_petition(t.num(4))::text not like '%Ina Test%' and public_petition(t.num(4))::text not like '%Leo%','pagina publică nu arată semnatarii');
reset role; delete from auth.users where email='ina@t.ro'; select t.ok((select bool_and(pii is null) from petitions),'ștergerea contului șterge identitatea din petiții');
select case when ok then '  ok   ' else ' FAIL  ' end||name from t.log;
select count(*) filter (where ok)||' trecute, '||count(*) filter (where not ok)||' eșuate' from t.log;
do $$ begin if exists(select 1 from t.log where not ok) then raise exception 'teste eșuate'; end if; end $$;
