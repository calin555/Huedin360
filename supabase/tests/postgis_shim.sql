-- ATENȚIE: NU este PostGIS. Aproximare (jsonb + haversine) pentru mașini de test fără PostGIS. CI rulează pe PostGIS real.
set search_path=extensions;
create domain geometry as jsonb; create domain geography as jsonb;
create function st_makepoint(x float8,y float8) returns jsonb language sql immutable as $$ select jsonb_build_object('type','Point','coordinates',jsonb_build_array(x,y)) $$;
create function st_setsrid(g jsonb,int) returns jsonb language sql immutable as $$ select g $$;
create function st_distance(a jsonb,b jsonb) returns float8 language sql immutable as $$ select 2*6371008.8*asin(sqrt(
  sin(radians(((b#>>'{coordinates,1}')::float8-(a#>>'{coordinates,1}')::float8)/2))^2+cos(radians((a#>>'{coordinates,1}')::float8))*cos(radians((b#>>'{coordinates,1}')::float8))*sin(radians(((b#>>'{coordinates,0}')::float8-(a#>>'{coordinates,0}')::float8)/2))^2)) $$;
create function st_dwithin(a jsonb,b jsonb,d float8) returns boolean language sql immutable as $$ select extensions.st_distance(a,b)<=d $$;
create function st_multi(g jsonb) returns jsonb language sql immutable as $$ select case when g->>'type'='Polygon' then jsonb_build_object('type','MultiPolygon','coordinates',jsonb_build_array(g->'coordinates')) else g end $$;
create function st_asgeojson(g jsonb) returns text language sql immutable as $$ select g::text $$;
create function st_geomfromgeojson(t text) returns jsonb language sql immutable as $$ select t::jsonb $$;
create function st_covers(g jsonb,p jsonb) returns boolean language sql immutable as $$ select exists(select 1 from jsonb_array_elements(g->'coordinates') poly
  where (select polygon(string_agg(format('(%s,%s)',c->>0,c->>1),',')) from jsonb_array_elements(poly->0) c) @> point((p#>>'{coordinates,0}')::float8,(p#>>'{coordinates,1}')::float8)) $$;
