\pset tuples_only on
\pset footer off
truncate t.log;
insert into auth.users(email) values ('au-autor@t.ro'),('au-super@t.ro'),('au-local@t.ro'),('au-moder@t.ro');
create temp table au as select gen_random_uuid() a, gen_random_uuid() b, t.city('huedin') c; grant select on au to public;
insert into reports(id,city_id,author_id,category_id,description,severity,lat,lng,is_anonymous) select x,c,w,(select id from categories where key='other'),'Text neutru de verificare',2,46.8667,23.0333,true from au, lateral (values (a,(select id from auth.users where email='au-autor@t.ro')),(b,null)) v(x,w);
insert into user_roles(user_id,role,city_id) select u.id,v.r::app_role,case when v.r<>'super_admin' then (select c from au) end from (values ('au-super@t.ro','super_admin'),('au-local@t.ro','city_admin'),('au-moder@t.ro','moderator')) v(e,r) join auth.users u on u.email=v.e;
set role anon; select t.fails('select report_authors((select c from au),array(select a from au))','permission denied','vizitatorul nu vede autorii');
reset role; set role authenticated; select t.act('au-autor@t.ro'); select t.fails('select report_authors((select c from au),array(select a from au))','FORBIDDEN','cetățeanul nu vede autorii');
select t.act('au-moder@t.ro'); select t.fails('select report_authors((select c from au),array(select a from au))','FORBIDDEN','moderatorul nu vede autorii');
select t.act('au-local@t.ro'); select t.ok((report_authors((select c from au),array(select a from au))->(select a::text from au)) @> '{"name":"Cetățean","email":null,"hidden":true}','administratorul local vede numele, nu emailul');
select t.act('au-super@t.ro'); select t.ok(report_authors((select c from au),array(select a from au))->(select a::text from au)->>'email'='au-autor@t.ro','superadministratorul vede emailul');
select t.ok(report_authors((select c from au),array(select b from au))->(select b::text from au)->>'name' is null,'cont șters: fără autor');
reset role; select t.ok((select count(*) from audit_log where table_name='report_authors' and actor_id=(select id from auth.users where email='au-super@t.ro'))=1,'consultarea este în jurnal, fără repetări');
set role anon; select t.ok((select get_report(public_id) from reports where id=(select a from au))::text not like '%au-autor@t.ro%','emailul nu apare public'); reset role;
select case when ok then '  ok   ' else ' FAIL  ' end||name from t.log;
select count(*) filter (where ok)||' trecute, '||count(*) filter (where not ok)||' eșuate' from t.log;
do $$ begin if exists(select 1 from t.log where not ok) then raise exception 'teste eșuate'; end if; end $$;
