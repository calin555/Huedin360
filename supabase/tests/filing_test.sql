\pset tuples_only on
\pset footer off
truncate t.log; select t.mode('live');
insert into auth.users(email) values ('fila@t.ro'),('filb@t.ro');
select t.ok(not exists (select 1 from institution_contacts where value in ('politia.huedin@cj.politiaromana.ro','cabinet@cj.politiaromana.ro','contact@jandarmeriaardeleana.ro','secretariat.cluj@anpc.ro','contact@supercom.ro') and for_petitions) and (select count(*) from institution_contacts where value in ('politia.huedin@cj.politiaromana.ro','cabinet@cj.politiaromana.ro','contact@jandarmeriaardeleana.ro','secretariat.cluj@anpc.ro','contact@supercom.ro'))=5,'adresele neconfirmate sunt în registru, dar nu se trimite la ele');
select t.ok(filing_methods(t.inst('Poliția Orașului%'))='["form","pdf"]' and filing_methods(t.inst('Inspectoratul de Jandarmi%'))='["form","pdf"]' and filing_methods(t.inst('Comisariatul%'))='["form","pdf"]','poliție, jandarmerie, ANPC: formular sau PDF');
select t.ok(filing_methods(t.inst('Consiliul%'))='["email","form","pdf"]' and filing_methods(t.inst('Supercom%'))='["email","form","pdf"]','CJ și Supercom: email, formular sau PDF');
update institution_contacts set for_petitions=true where value='secretariat.cluj@anpc.ro'; select t.ok(not filing_methods(t.inst('Comisariatul%')) ? 'email','ANPC: emailul rămâne oprit din setarea instituției'); update institution_contacts set for_petitions=false where value='secretariat.cluj@anpc.ro';
update institutions set filing_email=false where id=t.inst('Consiliul%'); select t.ok(filing_methods(t.inst('Consiliul%'))='["form","pdf"]','modalitatea se oprește din administrare'); update institutions set filing_email=true where id=t.inst('Consiliul%');
update institutions set filing_form=false,filing_pdf=false,filing_email=false where id=t.inst('Consiliul%'); select t.ok(filing_methods(t.inst('Consiliul%'))='["pdf"]','rămâne mereu o cale de depunere'); update institutions set filing_form=true,filing_pdf=true,filing_email=true where id=t.inst('Consiliul%');
create temp table fr as select gen_random_uuid() a, gen_random_uuid() b, (select id from auth.users where email='fila@t.ro') u; grant select on fr to public;
insert into reports(id,city_id,author_id,category_id,description,severity,lat,lng,street) select x,t.city('huedin'),(select id from auth.users where email='filb@t.ro'),(select id from categories where key=k),'Text neutru de verificare',2,46.8667,23.0333,'Strada Gării' from fr, lateral (values (a,'full_bins'),(b,'playground')) v(x,k);
create function pg_temp.r(n text) returns jsonb language sql as $$ select e from jsonb_array_elements(my_petitions()) p, jsonb_array_elements(p->'recipients') e where e->>'institution' like n order by p->>'created_at' desc limit 1 $$;
-- Documente justificative
set role service_role; select add_attachment((select u from fr),(select a from fr),'pending/1.pdf','factura.pdf',3000000,'x') \g /dev/null
select add_attachment((select u from fr),(select a from fr),'pending/2.jpg','foto.jpg',3000000,'y') \g /dev/null
select t.fails($$select add_attachment((select u from fr),(select a from fr),'pending/3.jpg','c.jpg',3000000,'z')$$,'ATTACHMENTS','peste 8 MB în total: refuzat');
reset role; set role authenticated; select t.act('filb@t.ro'); select t.ok(my_attachments((select a from fr))='[]','documentele altcuiva nu se văd'); select t.fails('select * from pending_attachments','permission denied','tabela de documente este privată');
select t.fails($$select add_attachment(auth.uid(),(select a from fr),'p','n',10,'z')$$,'permission denied','documentele intră numai prin server');
select t.act('fila@t.ro'); select t.ok(jsonb_array_length(my_attachments((select a from fr)))=2,'îmi văd documentele');
select t.fails(format('select create_petition(%L,%L,%L,%L,%L)',(select a from fr),'Fila Testescu','Str. Test nr. 1, Huedin',jsonb_build_array(t.body(t.inst('Supercom%')::text)||'{"method":"fax"}'),gen_random_uuid()),'METHOD','modalitate inexistentă: refuzată');
select create_petition((select a from fr),'Fila Testescu','Str. Test nr. 1, Huedin',jsonb_build_array(t.body(t.inst('Supercom%')::text)||'{"method":"form"}',t.body(t.inst('Primăria%')::text)),gen_random_uuid()) \g /dev/null
select t.ok(pg_temp.r('Supercom%')->>'channel'='self' and pg_temp.r('Supercom%')->>'method'='form' and pg_temp.r('Supercom%')->>'regime'='operator' and pg_temp.r('Primăria%')->>'channel'='email','petiționarul alege formularul chiar dacă există email');
select t.ok(my_attachments((select a from fr))='[]' and jsonb_array_length(my_petition_files())=2,'documentele trec în petiție');
-- Accesarea formularului nu schimbă nimic; numai confirmarea
select t.ok(pg_temp.r('Supercom%')->>'status'='approved' and pg_temp.r('Supercom%')->>'sent_at' is null,'înainte de confirmare nu este transmisă');
select t.fails($$select add_proof((pg_temp.r('Supercom%')->>'id')::uuid,'p','n','s')$$,'permission denied','dovada intră numai prin server');
reset role; set role service_role; select t.fails(format('select add_proof(%L,%L,%L,%L)',(select x.id from petition_recipients x join petitions p on p.id=x.petition_id where x.method='form' and p.citizen_id=(select u from fr)),'p','n','s'),'STATE','dovada cere întâi confirmarea'); reset role;
set role authenticated; select t.act('fila@t.ro'); select mark_filed((pg_temp.r('Supercom%')->>'id')::uuid,current_date), set_registration((pg_temp.r('Supercom%')->>'id')::uuid,'R-77',current_date) \g /dev/null
select t.ok(pg_temp.r('Supercom%')->>'status'='registered' and pg_temp.r('Supercom%')->>'due_on' is null,'operator: număr salvat, fără termenul legal al petițiilor');
create temp table sid as select (pg_temp.r('Supercom%')->>'id')::uuid id; grant select on sid to public; reset role; set role service_role; select add_proof((select id from sid),'p/dovada.pdf','dovada.pdf','s') \g /dev/null
reset role; select t.ok(exists (select 1 from petition_documents where kind='proof' and recipient_id=(select id from sid)),'dovada depunerii este salvată');
select t.ok((select count(*) from petition_deadlines where recipient_id=(select id from sid))=0,'operator: fără termen calculat');
-- ANPC
set role authenticated; select t.act('fila@t.ro');
select t.fails(format('select create_petition(%L,%L,%L,%L,%L)',(select b from fr),'Fila Testescu','Str. Test nr. 1, Huedin',jsonb_build_array(t.body(t.inst('Comisariatul%')::text)),gen_random_uuid()),'CONSUMER','ANPC: fără firmă, reclamația nu se generează');
select create_petition((select b from fr),'Fila Testescu','Str. Test nr. 1, Huedin',jsonb_build_array(t.body(t.inst('Comisariatul%')::text)||'{"trader":"Firma Exemplu SRL"}'),gen_random_uuid()) \g /dev/null
select t.ok(pg_temp.r('Comisariatul%')->>'trader'='Firma Exemplu SRL' and pg_temp.r('Comisariatul%')->>'channel'='self' and pg_temp.r('Comisariatul%')->>'method'='form','ANPC: firma este reținută, depunere prin pagina oficială');
reset role; select t.ok(institution_stats(t.city('huedin'))::text like '%Supercom%','reclamația înregistrată apare în statistici');
select t.mode('sandbox');
select case when ok then '  ok   ' else ' FAIL  ' end||name from t.log;
select count(*) filter (where ok)||' trecute, '||count(*) filter (where not ok)||' eșuate' from t.log;
do $$ begin if exists(select 1 from t.log where not ok) then raise exception 'teste eșuate'; end if; end $$;
