-- Huedin: instituții, contacte verificate la 01.01.2027 și matricea de competențe. Datele sunt editabile din Administrare.
set search_path = public, extensions;
do $$ declare c uuid := (select id from cities where slug='huedin'); begin if c is null then return; end if;
  create temp table _n(k text primary key, parent text, kind text, scope text, name text, address text, website text, src text, competences text, coverage text) on commit drop;
  insert into _n values
  ('ph',null,'city_hall','local','Primăria Orașului Huedin',null,'https://primariahuedin.ro','https://primariahuedin.ro/contact/','Administrează străzile și drumurile de interes local, domeniul public, iluminatul, salubrizarea, spațiile verzi și gestionarea câinilor fără stăpân. Emite autorizațiile de construire.','Orașul Huedin'),
  ('pl',null,'local_police','local','Poliția Locală Huedin',null,'https://politialocala.primariahuedin.ro','https://politialocala.primariahuedin.ro/contact/','Ordine și liniște publică, circulație, disciplina în construcții și protecția mediului, în limitele legii poliției locale.','Orașul Huedin'),
  ('cas',null,'water','local','Compania de Apă Someș SA, Sucursala Huedin',null,'https://casomes.ro','https://casomes.ro/contact/','Exploatează rețelele publice de apă și canalizare.','Zona deservită de Sucursala Huedin'),
  ('drdp',null,'roads','county','CNAIR SA, Direcția Regională de Drumuri și Poduri Cluj',null,null,'http://cluj.cnadnr.ro/contact','Administrează drumurile naționale din zona sa.','Drumurile naționale din zona DRDP Cluj'),
  ('cj',null,'county','county','Consiliul Județean Cluj','Calea Dorobanților nr. 106, 400609 Cluj-Napoca','https://cjcluj.ro','https://cjcluj.ro/contact/','Administrează drumurile județene și serviciile publice de interes județean.','Județul Cluj'),
  ('gnm',null,'environment','county','Garda Națională de Mediu, Comisariatul Județean Cluj',null,'https://www.gnm.ro','https://www.gnm.ro/en/contact/','Controlează respectarea legislației de mediu.','Județul Cluj'),
  ('dsv',null,'veterinary','county','Direcția Sanitară Veterinară și pentru Siguranța Alimentelor Cluj',null,'https://cluj.dsvsa.ro','https://cluj.dsvsa.ro/contact/solicitari-si-reclamatii/','Supraveghează sănătatea și bunăstarea animalelor și siguranța alimentelor.','Județul Cluj'),
  ('dsp',null,'health','county','Direcția de Sănătate Publică Cluj','Str. Constanța nr. 5, Cluj-Napoca','https://www.dspcluj.ro','https://www.dspcluj.ro/','Controlează respectarea normelor de igienă și sănătate publică.','Județul Cluj'),
  ('ipj',null,'police','county','Inspectoratul de Poliție Județean Cluj','Str. Traian nr. 27, Cluj-Napoca','https://cj.politiaromana.ro','https://cj.politiaromana.ro/ro/contact','Ordine publică, siguranța circulației și protecția animalelor, prin structurile specializate.','Județul Cluj'),
  ('po',null,'police','local','Poliția Orașului Huedin',null,'https://cj.politiaromana.ro','https://cj.politiaromana.ro/ro/contact','Ordine și siguranță publică în oraș.','Orașul Huedin'),
  ('rut','ipj','police','county','Poliția Rutieră',null,null,'https://cj.politiaromana.ro/ro/contact',null,null),
  ('bpa','ipj','police','county','Biroul pentru Protecția Animalelor',null,null,'https://cj.politiaromana.ro/ro/contact',null,null),
  ('jand',null,'gendarmerie','county','Inspectoratul de Jandarmi Județean Cluj',null,null,null,'Asigură și restabilește ordinea publică, în special la adunări și evenimente.','Județul Cluj'),
  ('isu',null,'emergency','county','Inspectoratul pentru Situații de Urgență „Avram Iancu” al județului Cluj','Bulevardul 21 Decembrie 1989 nr. 69-71, 400124 Cluj-Napoca','https://isucj.igsu.ro','https://isucj.igsu.ro/','Previne și gestionează situațiile de urgență. Pentru intervenții imediate se sună la 112.','Județul Cluj'),
  ('aba',null,'waters','national','Administrația Națională „Apele Române”, Administrația Bazinală de Apă Crișuri','Str. Atelierelor nr. 6-8, 410542 Oradea, jud. Bihor','https://crisuri.rowater.ro','https://crisuri.rowater.ro/?page_id=3012','Administrează cursurile de apă din bazinul Crișurilor, din care face parte și orașul Huedin.','Bazinul hidrografic Crișuri'),
  ('isc',null,'construction','national','Inspectoratul de Stat în Construcții','Str. C.F. Robescu nr. 23, sector 3, București','https://isc.gov.ro','https://edirect.e-guvernare.ro/Admin/Proceduri/ProceduraVizualizare_old.aspx?IdInregistrare=24951','Exercită controlul de stat al calității în construcții, inclusiv prin inspectoratele județene.','Național'),
  ('anpc',null,'consumer','county','Comisariatul Județean pentru Protecția Consumatorilor Cluj',null,'https://anpc.ro',null,'Controlează siguranța produselor și a serviciilor oferite consumatorilor.','Județul Cluj'),
  ('ajpis',null,'social','county','Agenția Județeană pentru Plăți și Inspecție Socială Cluj','Str. George Coșbuc nr. 2, Cluj-Napoca','https://cluj.mmanpis.ro','https://cj.prefectura.mai.gov.ro/acasa-la-cluj-hubul-serviciilor-digitale-pentru-diaspora/','Exercită inspecția socială, inclusiv privind accesul persoanelor cu dizabilități.','Județul Cluj');
  insert into institutions(city_id,kind,scope,name,address,website,source_url) select c,n.kind,n.scope,n.name,n.address,n.website,n.src from _n n where not exists (select 1 from institutions z where z.city_id=c and z.name=n.name);
  update institutions i set kind=n.kind, scope=n.scope, address=coalesce(i.address,n.address), website=coalesce(i.website,n.website), source_url=coalesce(i.source_url,n.src), competences=n.competences, coverage=n.coverage, parent_id=(select p.id from _n q join institutions p on p.city_id=c and p.name=q.name where q.k=n.parent) from _n n where i.city_id=c and i.name=n.name;
  insert into institution_contacts(city_id,institution_id,kind,value,purpose,for_petitions,source_url,verified_on) select c,i.id,v.kind,v.value,v.purpose,v.p,v.src,'2027-01-01' from (values
    ('aba','email','secretariat@dac.rowater.ro','Adresa indicată de instituție pentru petiții',true,'https://crisuri.rowater.ro/?page_id=3012'),('aba','phone','0259 442 033','Centrală',false,'https://crisuri.rowater.ro/?page_id=47'),
    ('isu','email','contact@isucj.igsu.ro','Adresa oficială de contact',true,'https://isucj.igsu.ro/'),('isu','phone','0264 591 255','Centrală; pentru urgențe: 112',false,'https://isucj.igsu.ro/'),
    ('dsp','email','secretariat@dspcluj.ro','Secretariat',true,'https://www.dspcluj.ro/'),('dsp','phone','0264 433 645','Secretariat',false,'https://www.dspcluj.ro/'),
    ('isc','email','isc@isc.gov.ro','Adresa oficială a instituției centrale',true,'https://edirect.e-guvernare.ro/Admin/Proceduri/ProceduraVizualizare_old.aspx?IdInregistrare=24951'),('isc','phone','021 318 17 00','Centrală',false,'https://edirect.e-guvernare.ro/Admin/Proceduri/ProceduraVizualizare_old.aspx?IdInregistrare=24951'),
    ('ajpis','email','ajpis.cluj@mmanpis.ro','Adresa publicată de Instituția Prefectului',true,'https://cj.prefectura.mai.gov.ro/acasa-la-cluj-hubul-serviciilor-digitale-pentru-diaspora/'),('ajpis','phone','0730 658 691','Telefon',false,'https://cj.prefectura.mai.gov.ro/acasa-la-cluj-hubul-serviciilor-digitale-pentru-diaspora/'),
    ('cj','form','https://cjcluj.ro/contact/','Formular oficial „Petiții online”',false,'https://cjcluj.ro/contact/'),('ipj','phone','0264 432 727','Centrală',false,'https://cj.politiaromana.ro/ro/contact'),
    ('ipj','email','cabinet@cj.politiaromana.ro','Email general; petițiile se depun prin formular',false,'https://cj.politiaromana.ro/ro/contact')) v(k,kind,value,purpose,p,src) join _n n on n.k=v.k join institutions i on i.city_id=c and i.name=n.name on conflict do nothing;

  create temp table _q(cats text[], road text, k text, role text, certainty text, dept text, legal text, reason text) on commit drop;
  insert into _q values
  (array['pothole','traffic_sign','crosswalk'],null,'ipj','secondary','medium','rut',null,'Poliția Rutieră verifică siguranța circulației și poate cere administratorului drumului să intervină. Nu repară drumul.'),
  (array['manhole'],null,'ipj','secondary','low','rut',null,'Poliția Rutieră are atribuții privind siguranța circulației. Alege-o dacă lipsa capacului pune în pericol traficul.'),
  (array['parking'],null,'ipj','secondary','medium','rut',null,'Poliția Rutieră aplică regulile de oprire, staționare și parcare pe drumurile publice.'),
  (array['pothole','road_damage','traffic_sign','crosswalk','snow'],'unknown','cj','secondary','low',null,'og43_22','Consiliul Județean administrează drumurile județene. Alege-l numai dacă știi că drumul este județean (DJ).'),
  (array['pothole','road_damage','traffic_sign','crosswalk','snow'],'unknown','drdp','secondary','low',null,'og43_21','Direcția Regională administrează drumurile naționale. Alege-o numai dacă știi că drumul este național (DN).'),
  (array['pothole','road_damage','traffic_sign','crosswalk','snow'],'private','ph','secondary','low',null,null,'Drumul pare privat, iar întreținerea revine proprietarului. Primăria poate confirma cui îi aparține.'),
  (array['dangerous_animals'],null,'ipj','primary','medium','bpa',null,'Biroul pentru Protecția Animalelor din cadrul poliției intervine în cazurile care privesc animalele și deținătorii lor.'),
  (array['dangerous_animals'],null,'po','secondary','medium',null,null,'Poliția intervine când animalele pun în pericol persoanele.'),
  (array['public_safety'],null,'po','primary','medium',null,null,'Poliția apără ordinea și siguranța publică în oraș.'),
  (array['public_safety'],null,'jand','secondary','low',null,null,'Jandarmeria are atribuții de ordine publică. Alege-o pentru probleme legate de adunări sau evenimente.'),
  (array['flood'],null,'isu','secondary','medium',null,null,'Inspectoratul pentru Situații de Urgență coordonează prevenirea și gestionarea inundațiilor. Pentru intervenție imediată sună la 112.'),
  (array['flood'],null,'aba','secondary','low',null,null,'Apele Române administrează cursurile de apă din bazinul Crișurilor. Alege-o dacă apa vine dintr-un râu sau pârâu.'),
  (array['abandoned_car'],null,'ph','secondary','medium',null,null,'Administrația locală aplică procedura pentru vehiculele abandonate pe domeniul public.'),
  (array['abandoned_car'],null,'po','secondary','low',null,null,'Poliția poate verifica situația vehiculului. Alege-o dacă bănuiești că este furat.'),
  (array['noise'],null,'po','secondary','medium',null,null,'Poliția intervine când este tulburată liniștea publică.'),
  (array['noise'],null,'dsp','secondary','low',null,null,'Direcția de Sănătate Publică controlează normele de igienă. Alege-o pentru zgomot repetat de la o firmă sau un local.'),
  (array['noise'],null,'gnm','secondary','low',null,null,'Garda de Mediu controlează sursele de poluare. Alege-o pentru zgomot de la o activitate industrială.'),
  (array['pollution'],null,'aba','secondary','low',null,null,'Apele Române protejează calitatea cursurilor de apă. Alege-o dacă este poluat un râu sau un pârâu.'),
  (array['pollution'],null,'dsp','secondary','low',null,null,'Direcția de Sănătate Publică intervine când este afectată sănătatea locuitorilor. Alege-o dacă există un risc pentru sănătate.'),
  (array['building','illegal_building'],null,'isc','secondary','medium',null,null,'Inspectoratul de Stat în Construcții controlează calitatea și siguranța construcțiilor.'),
  (array['playground'],null,'anpc','secondary','low',null,null,'Protecția Consumatorilor controlează siguranța produselor și a serviciilor. Alege-o pentru echipamente periculoase sau locuri de joacă administrate de o firmă.'),
  (array['accessibility'],null,'ajpis','secondary','medium',null,null,'Inspecția socială controlează respectarea obligațiilor de accesibilitate pentru persoanele cu dizabilități.'),
  (array['sewer'],null,'ph','secondary','medium',null,null,'Administrația locală răspunde de scurgerea apelor de ploaie care nu sunt preluate de operator.'),
  (array['dangerous_tree','green_space'],null,'drdp','secondary','low',null,null,'Direcția Regională administrează și zona drumului național. Alege-o numai dacă locul este lângă un drum național.');
  insert into routing_rules(city_id,category_id,road,institution_id,role,reason,legal_key,certainty,department_id)
    select c,cat.id,_q.road,i.id,_q.role,_q.reason,(select key from legal_references where key=_q.legal),_q.certainty,(select d.id from _n m join institutions d on d.city_id=c and d.name=m.name where m.k=_q.dept)
    from _q join categories cat on cat.key=any(_q.cats) join _n n on n.k=_q.k join institutions i on i.city_id=c and i.name=n.name on conflict do nothing;
  -- „Mașini abandonate”: principala instituție este Primăria, prin Poliția Locală; regulile existente rămân
  insert into category_legal(category_id,legal_key,institution_kind,sort) select k.id,v.l,'police',v.s from (values ('traffic_sign','oug195_5_1',20),('pothole','oug195_5_2',20),('manhole','oug195_5_2',20)) v(k,l,s) join categories k on k.key=v.k on conflict do nothing;
end $$;
