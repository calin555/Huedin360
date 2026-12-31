\pset tuples_only on
\pset footer off
truncate t.log; select t.mode('sandbox');
insert into auth.users(email) values ('dora@t.ro'),('emil@t.ro');
set role authenticated; select t.act('dora@t.ro');
select create_report(t.city('huedin'),k,'Doc '||k,46.8667,23.0333,'Strada Gării') from unnest(array['stray_dogs','dumping','illegal_building','accessibility','sewer']) k \g /dev/null
create temp table dr as select id,description from reports where description like 'Doc %'; grant select on dr to public;
create function pg_temp.plan(k text) returns jsonb language sql as $$ select petition_plan((select id from dr where description='Doc '||k))->'recipients' $$;
create function pg_temp.keys(k text, inst text) returns text language sql as $$ select string_agg(l->>'key',',' order by l->>'key') from jsonb_array_elements(pg_temp.plan(k)) e, jsonb_array_elements(e->'legals') l where e->>'name' like inst $$;
select t.ok(pg_temp.keys('stray_dogs','Primăria%')='hg1059_3,oug155_1','câini: temei specific');
select t.ok(pg_temp.keys('dumping','Primăria%')='l101_6,oug92_20' and pg_temp.keys('dumping','Poliția Locală%') like '%l155_9a%' and pg_temp.keys('dumping','Poliția Locală%') not like '%l101_6%' and pg_temp.keys('dumping','Garda%')='oug92_20','deșeuri: temeiuri diferite pe instituții');
select t.ok(pg_temp.keys('illegal_building','Poliția Locală%')='l155_8a','construcții: temeiul neconfirmat rămâne inactiv');
select t.ok(pg_temp.keys('accessibility','Primăria%')='l448_61,l448_62' and pg_temp.keys('sewer','Compania%')='l241,l241_2','accesibilitate și canalizare');
select t.ok(pg_temp.plan('stray_dogs')->0->>'department'='Administrarea Domeniului Public și Privat','compartimentul este propus');
select t.fails($$select petition_plan_base(gen_random_uuid())$$,'permission denied','planul de bază este intern');
select create_petition((select id from dr where description='Doc stray_dogs'),'Dora Test','Str. Test nr. 1, Huedin',jsonb_build_array(t.body(t.inst('Primăria%')::text)),'33333333-3333-3333-3333-333333333333') \g /dev/null
create temp table dp as select (my_petitions()->0->>'id')::uuid id, my_petitions()->0->'recipients'->0->>'id' rid; grant select on dp to public;
select t.act('emil@t.ro'); select set_petition_docs((select id from dp),jsonb_build_object(t.inst('Primăria%')::text,'{"object":"fals"}'::jsonb)) \g /dev/null
select t.act('dora@t.ro'); select t.ok(my_petitions()->0->'recipients'->0->'doc'='null'::jsonb,'altcineva nu poate schimba petiția');
select set_petition_docs((select id from dp),jsonb_build_object(t.inst('Primăria%')::text,'{"object":"câini"}'::jsonb)) \g /dev/null
select t.ok(my_petitions()->0->'recipients'->0->'doc'->>'object'='câini','conținutul structurat este salvat');
select t.ok(report_petitions((select id from dr where description='Doc stray_dogs'))->'mine'->>0 like 'HD360-%','petiția proprie apare la sesizare');
insert into petition_drafts(user_id,report_id,content) values (auth.uid(),(select id from dr where description='Doc sewer'),'{}'); select t.ok(jsonb_array_length(my_petition_drafts())=1,'ciornă salvată');
select t.act('emil@t.ro'); select t.ok(jsonb_array_length(my_petition_drafts())=0 and not exists (select 1 from petition_drafts),'ciorna altuia este invizibilă');
reset role; set role service_role; select claim_petition((select id from dp)) \g /dev/null
select record_delivery((select rid::uuid from dp),'dora@t.ro','msg_doc',null,'d/1.pdf','p.pdf','abc') \g /dev/null
reset role; update petitions set created_at=now()-interval '40 days' where id=(select id from dp); set role authenticated; select t.act('dora@t.ro');
select t.ok((my_petitions()->0->'recipients'->0->>'due_on') is null,'expedierea nu pornește termenul');
select set_registration((select rid::uuid from dp),'77',current_date-33) \g /dev/null
select t.ok((my_petitions()->0->'recipients'->0->>'overdue')::boolean and (my_petitions()->0->'recipients'->0->>'due_on')::date=current_date-3,'termen legal depășit: 30 de zile de la înregistrare');
reset role; select petition_daily() \g /dev/null
select t.ok(exists(select 1 from notifications where url like '%?revenire='||(select rid from dp)),'notificarea duce la revenirea pregătită');
set role authenticated; select t.act('dora@t.ro'); select extend_deadline((select rid::uuid from dp),15) \g /dev/null
select t.ok(not (my_petitions()->0->'recipients'->0->>'overdue')::boolean and my_petitions()->0->'recipients'->0->>'extension_days'='15','prelungirea legală este înregistrată');
select set_recipient_status((select rid::uuid from dp),'unresolved') \g /dev/null
select t.ok(my_petitions()->0->'recipients'->0->>'status'='unresolved','status: nesoluționată');
reset role;
select case when ok then '  ok   ' else ' FAIL  ' end||name from t.log;
select count(*) filter (where ok)||' trecute, '||count(*) filter (where not ok)||' eșuate' from t.log;
do $$ begin if exists(select 1 from t.log where not ok) then raise exception 'teste eșuate'; end if; end $$;
-- Anunțul către administrator: o singură rezervare, oprit când adresa lipsește, inaccesibil cetățenilor
do $$ declare n int; rid text := (select public_id from reports where not is_hidden limit 1); begin
  delete from report_alerts; update platform_settings set value='' where key='report_alert_email';
  if claim_report_alerts(rid)<>'[]' then raise exception 'ESEC alertă fără adresă'; end if;
  update platform_settings set value='a@b.ro' where key='report_alert_email';
  if jsonb_array_length(claim_report_alerts(rid))<>1 or jsonb_array_length(claim_report_alerts(rid))<>0 then raise exception 'ESEC alertă dublă'; end if;
  if has_function_privilege('authenticated','claim_report_alerts(text)','execute') or has_function_privilege('anon','claim_report_alerts(text)','execute') or has_table_privilege('authenticated','report_alerts','select') then raise exception 'ESEC alertă: drepturi'; end if;
  raise notice 'ok   alertă la sesizare nouă'; end $$;
