\pset tuples_only on
\pset footer off
truncate t.log;
-- metadate controlate de client: nu pot acorda roluri
insert into auth.users(email,raw_user_meta_data) values ('gina@t.ro','{"full_name":"Gina Google","role":"super_admin","avatar_url":"https://x"}'),('horia@t.ro','{}');
select t.ok((select display_name='Cetățean' from profiles where id=(select id from auth.users where email='gina@t.ro')),'numele din Google nu devine public');
select t.ok(not exists (select 1 from user_roles where user_id=(select id from auth.users where email='gina@t.ro')),'cont nou: fără rol administrativ');
set role anon; select t.act('nimeni');
select t.fails('select my_details()','permission denied','anonimul nu citește datele petiționarului');
select t.fails('select email_digest()','permission denied','lista de emailuri nu este publică');
reset role; set role authenticated; select t.act('gina@t.ro');
select t.ok(my_details() is null,'datele pentru petiții lipsesc la început');
select t.fails($$select save_details('Gina Test','Str. Test 1','Huedin','',false)$$,'CONFIRM_DETAILS','salvarea cere confirmare');
select t.fails($$select save_details('Gina Test','Str. Test 1','Huedin','abc',true)$$,'PHONE','telefon invalid');
select save_details('Gina Test','Str. Test 1','Huedin','0740 000 000',true) \g /dev/null
select t.ok(my_details()->>'name'='Gina Test' and my_details()->>'phone'='0740 000 000','date salvate');
select t.fails('select * from citizen_details','permission denied','tabelul nu se citește direct');
select t.fails($$insert into user_roles(user_id,role) values (auth.uid(),'super_admin')$$,'permission denied','nu își poate acorda rol');
select t.fails($$select email_digest()$$,'permission denied','utilizatorul nu vede emailurile altora');
update profiles set notify_status=false where id=auth.uid();
select t.act('horia@t.ro'); select t.ok(my_details() is null,'altcineva nu vede datele');
reset role; select t.ok((select position('Gina' in encode(pii,'escape'))=0 from citizen_details),'datele sunt criptate');
insert into notifications(user_id,kind,payload,url) select id,k,'{"title":"x"}','/x' from auth.users, unnest(array['status','petition','alert']) k where email in ('gina@t.ro','horia@t.ro');
select t.ok(email_digest()::text not like '%gina@t.ro%','email neconfirmat: nu primește nimic');
update auth.users set email_confirmed_at=now() where email in ('gina@t.ro','horia@t.ro');
select t.ok((select jsonb_array_length(e->'items')=1 from jsonb_array_elements(email_digest()) e where e->>'email'='gina@t.ro'),'preferințele sunt respectate');
select t.ok((select jsonb_array_length(e->'items')=2 from jsonb_array_elements(email_digest()) e where e->>'email'='horia@t.ro'),'alertele nu intră în email');
delete from auth.users where email='gina@t.ro'; select t.ok(not exists (select 1 from citizen_details),'ștergerea contului șterge datele');
select case when ok then '  ok   ' else ' FAIL  ' end||name from t.log;
select count(*) filter (where ok)||' trecute, '||count(*) filter (where not ok)||' eșuate' from t.log;
do $$ begin if exists(select 1 from t.log where not ok) then raise exception 'teste eșuate'; end if; end $$;
