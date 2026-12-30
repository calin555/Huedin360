\set QUIET 1
\pset tuples_only on
\pset footer off
set client_min_messages=notice;
create schema t; grant usage on schema t to public;
create table t.log(ok boolean,name text); grant all on t.log to public;
create function t.ok(b boolean,n text) returns void language sql as $$ insert into t.log values (coalesce(b,false),n) $$;
create function t.fails(q text,code text,n text) returns void language plpgsql as $$ begin execute q; insert into t.log values(false,n||' (nu a eșuat)');
  exception when others then insert into t.log values (sqlerrm like '%'||code||'%', n||case when sqlerrm like '%'||code||'%' then '' else ' → '||sqlerrm end); end $$;
create function t.act(e text) returns void language plpgsql security definer as $$ begin perform set_config('request.jwt.claim.sub',coalesce((select id::text from auth.users where email=e),''),false); end $$;
create function t.rid(n int) returns uuid language sql security definer as $$ select id from public.reports order by created_at,id offset n-1 limit 1 $$;
create function t.city(s text) returns uuid language sql security definer as $$ select id from public.cities where slug=s $$;
insert into auth.users(email) select x||'@t.ro' from unnest(array['ana','bela','csilla','dan','mod','adm','adm2','super','rep']) x;
create function t.u(e text) returns uuid language sql security definer as $$ select id from auth.users where email=e||'@t.ro' $$;
select t.ok((select count(*)=9 from profiles),'profil creat automat la înscriere');
insert into cities(slug,name,county,center_lat,center_lng,is_active) values('zalau','Zalău','Sălaj',47.18,23.06,true);
insert into institutions(city_id,kind,name,email,is_verified) values (t.city('huedin'),'city_hall','Instituție de test','test@example.org',true),(t.city('zalau'),'city_hall','Altă instituție','z@example.org',true);
insert into category_routing(city_id,category_id,institution_id) select t.city('huedin'),c.id,i.id from categories c,institutions i where c.key='pothole' and i.city_id=t.city('huedin');
insert into user_roles(user_id,role,city_id,institution_id) values (t.u('mod'),'moderator',t.city('huedin'),null),(t.u('adm'),'city_admin',t.city('huedin'),null),(t.u('adm2'),'city_admin',t.city('zalau'),null),
 (t.u('super'),'super_admin',null,null),(t.u('rep'),'institution_rep',t.city('huedin'),(select id from institutions where city_id=t.city('huedin')));
insert into storage.objects select 'media',t.u('ana')||'/a.webp';

set role anon;
select t.act('nimeni');
select t.fails($$select create_report(t.city('huedin'),'pothole','Groapă mare',46.8667,23.0333)$$,'permission denied','anonimul nu poate raporta');
select t.fails('select * from profiles','permission denied','anonimul nu citește profiluri');
select t.fails('select author_id from reports','permission denied','author_id nu este citibil public');
select t.fails('select finish_submission(gen_random_uuid(),true,null,null)','permission denied','finish_submission interzis public');
reset role; set role authenticated;
select t.act('ana@t.ro');
select t.ok((create_report(t.city('huedin'),'pothole','Groapă mare lângă trecere',46.8667,23.0333,'Strada Horea',3,true,array[t.u('ana')||'/a.webp'],'{}','11111111-1111-1111-1111-111111111111')->>'institution')='Instituție de test','sesizare creată și rutată');
select create_report(t.city('huedin'),'pothole','Groapă mare lângă trecere',46.8667,23.0333,null,2,false,'{}','{}','11111111-1111-1111-1111-111111111111') \g /dev/null
select t.ok((select count(*)=1 from reports),'retrimiterea aceleiași sesizări nu dublează');
select t.ok((get_report((select public_id from reports))->>'author') is null,'numele ascuns nu apare public');
select t.fails($$select create_report(t.city('huedin'),'pothole','Sunați la 0745 123 456',46.8667,23.0333)$$,'PERSONAL_DATA','telefon blocat în descriere');
select t.fails($$select create_report(t.city('huedin'),'parking','Mașina CJ 12 ABC blochează',46.8667,23.0333)$$,'PERSONAL_DATA','număr de înmatriculare blocat');
select t.fails($$select create_report(t.city('huedin'),'pothole','Groapă în alt oraș',47.18,23.06)$$,'OUTSIDE_CITY','locație din afara orașului respinsă');
select t.fails($$select create_report(t.city('huedin'),'pothole','Fișier străin',46.8667,23.0333,null,2,false,array[t.u('dan')||'/x.webp'])$$,'MEDIA','fișierul altcuiva respins');
select t.fails($$update reports set status='resolved'$$,'permission denied','UPDATE direct pe sesizări interzis');
select t.fails($$update profiles set is_banned=false$$,'permission denied','is_banned nemodificabil de utilizator');
select t.fails($$insert into user_roles(user_id,role) values (auth.uid(),'super_admin')$$,'permission denied','nu-ți poți acorda roluri');
select t.fails($$select grant_role(auth.uid(),'super_admin',null)$$,'FORBIDDEN','grant_role refuzat cetățeanului');
select t.fails($$select toggle_vote(t.rid(1),'confirm')$$,'OWN_REPORT','nu-ți confirmi propria sesizare');
select t.ok(jsonb_array_length(find_duplicates(t.city('huedin'),'pothole',46.86675,23.0334))=1,'duplicat găsit în apropiere');
select t.ok(jsonb_array_length(find_duplicates(t.city('huedin'),'pothole',46.8690,23.0400))=0,'fără duplicat la distanță');
select t.ok(jsonb_array_length(find_duplicates(t.city('huedin'),'lighting',46.8667,23.0333))=0,'fără duplicat în altă categorie');
select t.act('bela@t.ro'); select toggle_vote(t.rid(1),'confirm') \g /dev/null
select t.act('csilla@t.ro'); select toggle_vote(t.rid(1),'confirm') \g /dev/null
select t.ok((select status='reported' from reports),'sub prag: rămâne raportată');
select t.act('dan@t.ro'); select toggle_vote(t.rid(1),'confirm') \g /dev/null
select t.ok((select status='confirmed' and confirm_count=3 from reports),'la 3 confirmări devine confirmată');
select t.fails($$select change_status(t.rid(1),'resolved')$$,'FORBIDDEN','cetățeanul nu schimbă statusul');
select t.act('ana@t.ro'); select t.ok((my_civic()->>'points')::int=10,'10 puncte abia după confirmare');
select t.ok((select count(*)=1 from notifications),'autorul primește notificare');
select t.act('dan@t.ro'); select t.ok((select count(*)=0 from notifications where kind='x'),'notificările altora invizibile');
select t.act('adm2@t.ro');
select t.fails($$select change_status(t.rid(1),'in_review')$$,'FORBIDDEN','administratorul altui oraș nu are acces');
with x as (update institutions set name='hack' where city_id=t.city('huedin') returning 1) select t.ok((select count(*)=0 from x),'instituțiile altui oraș nemodificabile');
select t.fails($$insert into category_routing(city_id,category_id,institution_id) select t.city('zalau'),(select id from categories limit 1),(select id from institutions where city_id=t.city('huedin'))$$,'CROSS_CITY','rutare către alt oraș respinsă');
select t.fails($$update cities set official_partnership=true where slug='zalau'$$,'FORBIDDEN','parteneriatul oficial: doar superadmin');
select t.act('mod@t.ro');
select t.fails($$select change_status(t.rid(1),'submitted')$$,'NOT_SUBMITTED','„Transmisă” imposibil fără transmitere reală');
select t.fails($$select change_status(t.rid(1),'rejected','nu')$$,'REASON_REQUIRED','respingerea cere motiv');
select t.ok((select count(*)=0 from audit_log),'moderatorul nu vede auditul');
select t.act('bela@t.ro');
select t.fails($$select begin_submission(t.rid(1),'Bela Test','Str. X nr. 1','b@t.ro')$$,'FORBIDDEN','doar autorul transmite oficial');
select t.act('ana@t.ro');
select t.fails($$select begin_submission(t.rid(1),'','','')$$,'PETITIONER','petiția cere identificarea petiționarului');
create temp table s as select begin_submission(t.rid(1),'Ana Test','Str. Horea nr. 1','ana@t.ro') j;
select t.ok((select status='confirmed' from reports),'statusul nu se schimbă înainte de trimitere'); grant all on s to service_role;
reset role; set role service_role; select t.act('nimeni');
select finish_submission((j->>'submission_id')::uuid,false,null,'smtp down') from s \g /dev/null
reset role; set role authenticated; select t.act('ana@t.ro');
select t.ok((select status='confirmed' and submitted_at is null from reports),'eșecul emailului nu marchează transmisă');
create temp table s2 as select begin_submission(t.rid(1),'Ana Test','Str. Horea nr. 1','ana@t.ro') j; grant all on s2 to service_role;
reset role; set role service_role; select t.act('nimeni');
select finish_submission((j->>'submission_id')::uuid,true,'msg_1',null) from s2 \g /dev/null
reset role; set role authenticated; select t.act('mod@t.ro');
select t.ok((select status='submitted' and submitted_at is not null from reports),'transmisă după acceptul furnizorului');
select t.ok((select count(*)=0 from official_submissions),'moderatorul nu vede identitatea petiționarului');
select t.act('rep@t.ro');
select respond_official(t.rid(1),'Lucrarea este programată.','1234/2026') \g /dev/null
select change_status(t.rid(1),'in_progress') \g /dev/null
select t.ok((select registration_no='1234/2026' and status='in_progress' from reports),'instituția răspunde și schimbă statusul');
select t.fails($$select change_status(t.rid(1),'confirmed')$$,'FORBIDDEN','instituția nu poate da înapoi statusul');
select change_status(t.rid(1),'resolved','Asfaltat') \g /dev/null
select t.act('ana@t.ro'); select contest_resolution(t.rid(1),'Groapa a reapărut după ploaie') \g /dev/null
select t.ok((select status='reopened' and resolved_at is null from reports),'autorul redeschide');
select t.ok((select count(*)>=6 from report_history),'istoric complet');
select t.act('bela@t.ro'); select create_report(t.city('huedin'),'pothole','Aceeași groapă, altă poză',46.86671,23.03331) \g /dev/null
select t.act('mod@t.ro'); select merge_reports(t.rid(2),t.rid(1)) \g /dev/null
select t.ok((select status='duplicate' from reports where id=t.rid(2)),'comasare duplicat');
select t.ok((city_stats(t.city('huedin'))->>'total')::int=1 and (city_stats(t.city('huedin'))->>'active')::int=1,'statisticile exclud duplicatele');
select t.ok((weekly_report(t.city('huedin'),current_date)->>'new')::int=1,'raport săptămânal din date reale');
select t.act('adm@t.ro');
select set_city_boundary(t.city('huedin'),'{"type":"Polygon","coordinates":[[[23.0,46.85],[23.06,46.85],[23.06,46.89],[23.0,46.89],[23.0,46.85]]]}','test') \g /dev/null
select t.ok(jsonb_typeof(get_city('huedin')->'boundary')='object','limita administrativă setată');
select t.fails($$select set_city_boundary(t.city('zalau'),'{"type":"Polygon","coordinates":[]}','test')$$,'FORBIDDEN','limita altui oraș interzisă');
insert into polls(city_id,question_ro,ends_at,is_published) values (t.city('huedin'),'Întrebare de test?',now()+interval '1 day',true);
insert into poll_options(city_id,poll_id,label_ro) select city_id,id,x from polls,unnest(array['Da','Nu']) x;
select t.ok((select count(*)>0 from audit_log where city_id=t.city('huedin')),'administratorul vede auditul orașului');
select t.ok((select count(*)=0 from audit_log where city_id=t.city('zalau')),'nu și pe al altui oraș');
select t.act('ana@t.ro');
select vote_poll(poll_id,id) from poll_options limit 1 \g /dev/null
select t.fails($$select vote_poll(poll_id,id) from poll_options offset 1 limit 1$$,'ALREADY','vot multiplu blocat');
select t.fails($$select create_report(t.city('huedin'),'pothole','În afara limitei',46.8960,23.0333)$$,'OUTSIDE_CITY','limita administrativă aplicată');
select create_proposal(t.city('huedin'),'park','Parc lângă gară','Un parc mic cu bănci și umbră lângă gară.') \g /dev/null
select toggle_proposal_vote((list_proposals(t.city('huedin'))->0->>'id')::uuid) \g /dev/null
select t.ok((list_proposals(t.city('huedin'))->0->>'vote_count')='1','vot la idee');
select t.act('bela@t.ro'); insert into alert_subscriptions(user_id,city_id,types,lat,lng,radius_m) values (auth.uid(),t.city('huedin'),array['dogs'],46.8667,23.0333,1000);
select t.act('ana@t.ro'); select create_alert(t.city('huedin'),'dogs','Haită agresivă lângă școală',null,46.8670,23.0340) \g /dev/null
select t.ok((select not is_official from alerts),'alerta cetățeanului nu este oficială');
select t.act('bela@t.ro'); select t.ok((select count(*)=1 from notifications where kind='alert'),'abonatul din zonă este notificat');
select add_comment(t.rid(1),null,'Confirm, am văzut și eu') \g /dev/null
select t.ok((get_report((select public_id from reports where id=t.rid(1)))->>'comment_count')='1','comentariu numărat');
select t.act('ana@t.ro');
do $$ begin for i in 1..12 loop perform create_report(t.city('huedin'),'other','Mesaj repetat '||i,46.8667,23.0333); end loop; exception when others then perform t.ok(sqlerrm like '%RATE_LIMIT%','limita anti-spam'); end $$;
select t.ok(jsonb_array_length(export_my_data()->'reports')>=1,'export GDPR');
reset role;
delete from auth.users where email='ana@t.ro';
select t.ok((select author_id is null from reports where id=t.rid(1)),'ștergerea contului anonimizează sesizarea');
select t.ok((select bool_and(petitioner_name is null) from official_submissions),'ștergerea contului șterge identitatea petiționarului');
\pset footer off
\pset tuples_only on
select case when ok then '  ok   ' else ' FAIL  ' end||name from t.log;
select count(*) filter (where ok)||' trecute, '||count(*) filter (where not ok)||' eșuate' from t.log;
do $$ begin if exists(select 1 from t.log where not ok) then raise exception 'teste eșuate'; end if; end $$;
