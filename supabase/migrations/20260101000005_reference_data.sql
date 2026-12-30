-- Date de referință, nu date fictive: categorii și orașul pilot. Instituțiile și limitele se adaugă din administrare.
insert into public.categories(key,slug,name_ro,name_hu,icon,sort,dup_radius_m,dup_days,is_danger,is_proposal) values
('pothole','gropi-in-asfalt','Gropi în asfalt','Kátyúk','barricade',10,25,120,false,false),
('road_damage','drumuri-degradate','Drumuri degradate','Rossz állapotú utak','road-horizon',90,80,180,false,false),
('sidewalk','trotuare-deteriorate','Trotuare deteriorate','Sérült járdák','person-simple-walk',60,40,180,false,false),
('manhole','capace-de-canal','Capace de canal ridicate sau lipsă','Hiányzó vagy kiemelkedő csatornafedelek','warning-circle',70,15,60,true,false),
('stray_dogs','caini-fara-stapan','Câini fără stăpân','Kóbor kutyák','dog',40,200,14,false,false),
('dangerous_animals','animale-periculoase','Animale periculoase','Veszélyes állatok','paw-print',100,300,7,true,false),
('lighting','iluminat-public-defect','Iluminat public defect','Hibás közvilágítás','lightbulb',20,40,60,false,false),
('dumping','gunoi-abandonat','Gunoi abandonat','Illegális hulladék','trash',30,50,45,false,false),
('full_bins','containere-pline','Containere pline','Megtelt konténerek','trash-simple',110,30,7,false,false),
('water_leak','pierderi-de-apa','Pierderi de apă','Vízszivárgás','drop',50,40,30,false,false),
('sewer','canalizare-infundata','Canalizare înfundată','Eldugult csatorna','pipe',120,40,30,false,false),
('flood','inundatii','Inundații','Árvíz, belvíz','waves',130,150,5,true,false),
('dangerous_tree','copaci-periculosi','Copaci periculoși','Veszélyes fák','tree',80,20,60,true,false),
('parking','parcari-neregulamentare','Parcări neregulamentare','Szabálytalan parkolás','car',140,30,2,false,false),
('abandoned_car','masini-abandonate','Mașini abandonate','Elhagyott autók','car-profile',150,20,180,false,false),
('traffic_sign','semne-de-circulatie','Semne de circulație deteriorate','Sérült közlekedési táblák','traffic-sign',160,20,120,false,false),
('crosswalk','treceri-de-pietoni','Treceri de pietoni periculoase','Veszélyes gyalogátkelők','traffic-signal',170,30,180,true,false),
('snow','deszapezire','Deszăpezire','Hóeltakarítás','snowflake',180,100,3,false,false),
('noise','poluare-fonica','Poluare fonică','Zajszennyezés','speaker-high',190,60,14,false,false),
('building','cladiri-degradate','Clădiri degradate','Leromlott épületek','building',200,25,365,true,false),
('playground','locuri-de-joaca-deteriorate','Locuri de joacă deteriorate','Sérült játszóterek','baby-carriage',210,60,120,false,false),
('green_space','spatii-verzi-neingrijite','Spații verzi neîngrijite','Elhanyagolt zöldterületek','plant',220,60,45,false,false),
('accessibility','probleme-de-accesibilitate','Probleme de accesibilitate','Akadálymentességi problémák','wheelchair',230,25,365,false,false),
('other','alte-probleme','Alte probleme','Egyéb problémák','warning',800,20,30,false,false),
('proposal','propuneri-de-dezvoltare','Propuneri de dezvoltare','Fejlesztési javaslatok','megaphone',900,20,30,false,true)
on conflict (key) do nothing;
-- Coordonatele reprezintă doar centrul inițial al hărții; limita administrativă se importă din OSM/ANCPI (vezi README).
insert into public.cities(slug,name,name_hu,county,center_lat,center_lng,default_zoom,slogan_ro,slogan_hu,is_active)
values ('huedin','Huedin','Bánffyhunyad','Cluj',46.8667,23.0333,15,'Orașul nostru. Responsabilitatea noastră.','A mi városunk. A mi felelősségünk.',true) on conflict (slug) do nothing;
