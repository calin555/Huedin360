-- Registru inițial, exclusiv din surse oficiale consultate la 30.12.2026. Unde o adresă pentru petiții nu a putut fi confirmată, nu există email.
insert into legal_references(key,citation,summary,source_url,verified_on) values
('og27_7','OG nr. 27/2002, art. 7','Petițiile anonime sau fără date de identificare nu se iau în considerare și se clasează.','https://legislatie.just.ro/Public/DetaliiDocument/33817','2026-12-30'),
('og27_61','OG nr. 27/2002, art. 6^1','Petițiile greșit îndreptate se trimit instituției competente în 5 zile de la înregistrare.','https://legislatie.just.ro/Public/DetaliiDocument/33817','2026-12-30'),
('og27_8','OG nr. 27/2002, art. 8','Răspunsul se comunică în 30 de zile de la înregistrare; la redirecționare, de la înregistrarea la instituția competentă.','https://www.bcub.ro/wp-content/uploads/2025/10/Ordonanta-nr-27-pe-2002-privind-reglementarea-activitatii-de-solutionare-a-petitiilor.pdf','2026-12-30'),
('og27_9','OG nr. 27/2002, art. 9','Termenul poate fi prelungit cu cel mult 15 zile; în energie și gaze naturale, cu cel mult 30 de zile, cu înștiințarea petiționarului.','https://www.bcub.ro/wp-content/uploads/2025/10/Ordonanta-nr-27-pe-2002-privind-reglementarea-activitatii-de-solutionare-a-petitiilor.pdf','2026-12-30'),
('og27_10','OG nr. 27/2002, art. 10','Mai multe petiții ale aceluiași petiționar pentru aceeași problemă se conexează.','https://legislatie.just.ro/Public/DetaliiDocument/33817','2026-12-30'),
('og43_21','OG nr. 43/1997, art. 21','Drumurile naționale sunt administrate la nivel național; numai sectoarele din intravilanul municipiilor trec la consiliile locale.','https://legislatie.just.ro/Public/DetaliiDocument/11269','2026-12-30'),
('og43_22','OG nr. 43/1997, art. 22','Drumurile județene sunt administrate de consiliile județene, iar drumurile de interes local de consiliile locale.','https://legislatie.just.ro/Public/DetaliiDocument/11269','2026-12-30'),
('l230','Legea nr. 230/2006 a serviciului de iluminat public','Organizarea și exploatarea iluminatului public sunt în competența exclusivă a administrației publice locale.','https://prevenire.gov.ro/wp-content/uploads/2018/04/LEGEA-230-DIN-2006.pdf','2026-12-30'),
('oug155_1','OUG nr. 155/2001, art. 1','Consiliile locale au obligația de a înființa servicii specializate pentru gestionarea câinilor fără stăpân.','https://legislatie.just.ro/Public/DetaliiDocument/32682','2026-12-30'),
('l155','Legea nr. 155/2010 a poliției locale','Poliția locală are atribuții în ordine publică, circulație, mediu, comerț și disciplina în construcții.','https://politialocala.primariahuedin.ro/','2026-12-30');

do $$ declare c uuid := (select id from cities where slug='huedin'); x record; begin
  if c is null then return; end if;
  create temp table _i(k text, kind text, scope text, parent text, name text, address text, src text, notes text) on commit drop;
  insert into _i values
  ('ph','city_hall','local',null,'Primăria Orașului Huedin','Str. Horea nr. 1, Huedin, jud. Cluj','https://primariahuedin.ro/contact/',null),
  ('pl','local_police','local',null,'Poliția Locală Huedin','Str. Horea nr. 1, Huedin, jud. Cluj','https://politialocala.primariahuedin.ro/contact/','Serviciu în aparatul de specialitate al primarului (HCL 13/2011).'),
  ('cas','water','local',null,'Compania de Apă Someș SA, Sucursala Huedin','Str. Budai Nagy Antal nr. 85, Huedin, jud. Cluj','https://casomes.ro/contact/',null),
  ('drdp','roads','national',null,'CNAIR SA, Direcția Regională de Drumuri și Poduri Cluj','Str. Decebal nr. 128, Cluj-Napoca','http://cluj.cnadnr.ro/contact',null),
  ('cnair','roads','national',null,'CNAIR SA','Bd. Dinicu Golescu nr. 38, București','https://cnadnr.ro/en/content/drdp-cluj',null),
  ('cj','other','county',null,'Consiliul Județean Cluj',null,'https://www.cjcluj.ro/contact/','Adresa pentru petiții nu este afișată în pagina de contact; de confirmat cu registratura.'),
  ('gnm','other','county',null,'Garda Națională de Mediu, Comisariatul Județean Cluj','Str. G-ral Traian Moșoiu nr. 49, Cluj-Napoca','https://www.gnm.ro/en/contact/',null),
  ('dsv','other','county',null,'Direcția Sanitară Veterinară și pentru Siguranța Alimentelor Cluj','P-ța Mărăști nr. 1, Cluj-Napoca','https://cluj.dsvsa.ro/contact/solicitari-si-reclamatii/',null),
  ('po','other','local',null,'Poliția Orașului Huedin','Str. Avram Iancu nr. 9-11, Huedin','https://cj.politiaromana.ro/ro/organizare-si-functionare/structuri-teritoriale-urbane/politia-orasului-huedin','Petițiile se depun prin formularul IPJ Cluj, care dă automat număr de înregistrare.'),
  ('ipj','other','county',null,'Inspectoratul de Poliție Județean Cluj','Str. Traian nr. 27, Cluj-Napoca','https://cj.politiaromana.ro/ro/contact','Pentru petiții, instituția cere folosirea formularului online.'),
  ('dsp','other','county',null,'Direcția de Sănătate Publică Cluj',null,'https://vechi.dspcluj.ro/HTML/desprenoi/contact.htm','Sursa găsită este o pagină veche; contactul trebuie verificat.'),
  ('sup','sanitation','local',null,'Supercom, operator de salubritate',null,'https://primariahuedin.ro/informare-pentru-cetatenii-orasului-huedin/','Punct de lucru: Str. Horea nr. 22. Nu am găsit un email oficial.');
  insert into _i values ('d1','city_hall','local','ph','Serviciul Amenajarea Teritoriului, Urbanism și Protecție Civilă',null,'https://primariahuedin.ro/directory/',null),('d2','city_hall','local','ph','Compartiment Tehnic Administrativ',null,'https://primariahuedin.ro/directory/',null),
  ('d3','city_hall','local','ph','Administrarea Domeniului Public și Privat',null,'https://primariahuedin.ro/directory/',null),('d4','city_hall','local','ph','Compartiment Asistență Socială',null,'https://primariahuedin.ro/directory/',null);
  insert into institutions(city_id,kind,scope,name,address,source_url,notes) select c,_i.kind,_i.scope,_i.name,_i.address,_i.src,_i.notes from _i where not exists (select 1 from institutions z where z.city_id=c and z.name=_i.name);
  update institutions i set parent_id=(select id from institutions where city_id=c and name='Primăria Orașului Huedin') from _i where i.city_id=c and i.name=_i.name and _i.parent='ph';
  insert into institution_contacts(city_id,institution_id,kind,value,purpose,for_petitions,source_url,verified_on)
    select c,i.id,v.kind,v.value,v.purpose,v.p,v.src,'2026-12-30' from (values
    ('ph','email','registratura@primariahuedin.ro','Registratura',true,'https://primariahuedin.ro/contact/'),('ph','email','secretariat@primariahuedin.ro','Secretariat general',false,'https://primariahuedin.ro/contact/'),
    ('ph','form','https://primariahuedin.ro/sesizari-online/','Formular oficial de sesizări, cu verificare CAPTCHA',false,'https://primariahuedin.ro/sesizari-online/'),('ph','phone','+40 264 351 349','Registratura',false,'https://primariahuedin.ro/contact/'),
    ('pl','email','politialocala@primariahuedin.ro','Email publicat de serviciu',true,'https://politialocala.primariahuedin.ro/contact/'),('pl','form','https://politialocala.primariahuedin.ro/sesizare/','Sesizări online',false,'https://politialocala.primariahuedin.ro/'),
    ('cas','email','cassa.huedin@casomes.ro','Email publicat pentru Sucursala Huedin',true,'https://casomes.ro/contact/'),('cas','phone','0264 596 302','Dispecerat',false,'https://casomes.ro/contact/'),
    ('drdp','email','drdpcluj@drdpcluj.ro','Secretariat',true,'http://cluj.cnadnr.ro/contact'),('drdp','phone','0264 432 434','Dispecerat drumuri naționale',false,'http://cluj.cnadnr.ro/contact'),
    ('cnair','email','registraturacnair@andnet.ro','Registratura, depunere documente',true,'https://cnadnr.ro/en/content/drdp-cluj'),
    ('cj','email','infopublic@cjcluj.ro','Email general; nu este confirmat pentru petiții',false,'https://www.cjcluj.ro/contact/'),('cj','phone','0800 410 999','Telefonul cetățeanului',false,'https://www.cjcluj.ro/contact/'),
    ('gnm','email','cjcluj@gnm.ro','Comisariatul Județean Cluj',true,'https://www.gnm.ro/en/contact/'),
    ('dsv','email','office-cluj@ansvsa.ro','Email publicat pentru solicitări și reclamații',true,'https://cluj.dsvsa.ro/contact/solicitari-si-reclamatii/'),
    ('po','form','https://cj.politiaromana.ro/ro/contact','Formular de petiții IPJ Cluj',false,'https://cj.politiaromana.ro/ro/contact'),('po','phone','0264 351 538','Telefon',false,'https://politiaromana.ro/ro/politia-romana/unitati-teritoriale/cluj'),
    ('ipj','form','https://cj.politiaromana.ro/ro/contact','Formular de petiții',false,'https://cj.politiaromana.ro/ro/contact')) v(k,kind,value,purpose,p,src) join _i on _i.k=v.k join institutions i on i.city_id=c and i.name=_i.name on conflict do nothing;

  create temp table _r(cats text[], road text, k text, role text, certainty text, legal text, reason text) on commit drop;
  insert into _r values
  (array['pothole','road_damage','traffic_sign','crosswalk','snow'],'national','drdp','primary','high','og43_21','Problema este pe un drum național. Huedin este oraș, nu municipiu, deci drumul rămâne în administrare națională și în interiorul localității.'),
  (array['pothole','road_damage','traffic_sign','crosswalk','snow'],'county','cj','primary','medium','og43_22','Problema este pe un drum județean. În intravilan, sectorul poate fi administrat de oraș.'),
  (array['pothole','road_damage','traffic_sign','crosswalk','snow'],'county','ph','secondary','medium','og43_22','În intravilanul localităților urbane, sectorul de drum județean poate fi administrat de consiliul local.'),
  (array['pothole','road_damage','traffic_sign','crosswalk','snow'],'local','ph','primary','high','og43_22','Problema este pe o stradă sau pe un drum de interes local, administrat de oraș.'),
  (array['pothole','road_damage','traffic_sign','crosswalk','snow'],'unknown','ph','primary','low','og27_61','Administratorul drumului nu a putut fi stabilit. Dacă nu este competentă, Primăria are obligația legală de a redirecționa petiția.'),
  (array['lighting'],null,'ph','primary','high','l230','Iluminatul public este în competența exclusivă a administrației locale.'),
  (array['sidewalk','green_space','playground','accessibility','dangerous_tree','building','other'],null,'ph','primary','medium',null,'Problema se află, după toate aparențele, pe domeniul public al orașului.'),
  (array['stray_dogs'],null,'ph','primary','high','oug155_1','Gestionarea câinilor fără stăpân este obligația consiliului local.'),
  (array['dangerous_animals'],null,'ph','primary','medium',null,'Administrația locală răspunde de siguranța spațiului public.'),
  (array['dangerous_animals'],null,'dsv','secondary','low',null,'Autoritatea sanitar-veterinară poate fi competentă, în funcție de animal și de situație.'),
  (array['dumping'],null,'ph','primary','medium',null,'Salubrizarea spațiului public este organizată de administrația locală.'),
  (array['dumping'],null,'pl','secondary','medium','l155','Poliția Locală are atribuții în protecția mediului.'),
  (array['dumping'],null,'gnm','secondary','low',null,'Garda de Mediu poate controla abandonul de deșeuri. Alege-o pentru depozitări mari sau repetate.'),
  (array['full_bins'],null,'ph','primary','medium',null,'Primăria urmărește serviciul de salubritate delegat operatorului.'),
  (array['full_bins'],null,'sup','secondary','medium',null,'Supercom este operatorul de salubritate indicat de Primărie.'),
  (array['water_leak','sewer'],null,'cas','primary','high',null,'Compania de Apă Someș operează rețelele de apă și canalizare din Huedin.'),
  (array['manhole'],null,'cas','primary','medium',null,'Capacul aparține probabil rețelei de apă și canalizare. Unele capace sunt ale operatorilor de telecomunicații sau energie.'),
  (array['manhole'],null,'ph','secondary','medium',null,'Primăria poate semnaliza pericolul și poate identifica proprietarul rețelei.'),
  (array['flood'],null,'ph','primary','medium',null,'Primăria coordonează intervențiile locale pentru inundații.'),
  (array['flood'],null,'cas','secondary','medium',null,'Inundația poate proveni din rețeaua de canalizare operată de Compania de Apă Someș.'),
  (array['parking','abandoned_car','noise'],null,'pl','primary','medium','l155','Poliția Locală are atribuții în circulație și în ordinea și liniștea publică.');
  insert into routing_rules(city_id,category_id,road,institution_id,role,reason,legal_key,certainty)
    select c,cat.id,_r.road,i.id,_r.role,_r.reason,_r.legal,_r.certainty from _r join categories cat on cat.key=any(_r.cats) join _i on _i.k=_r.k join institutions i on i.city_id=c and i.name=_i.name on conflict do nothing;
  -- instituția afișată pe sesizări; pentru drumuri se completează după identificarea administratorului
  insert into category_routing(city_id,category_id,institution_id) select c,category_id,institution_id from routing_rules q where city_id=c and road is null and role='primary' and not exists (select 1 from category_routing w where w.city_id=c and w.category_id=q.category_id);
end $$;
