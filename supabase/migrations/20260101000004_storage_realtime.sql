-- media: citire publică, scriere EXCLUSIV de server (după re-encodare și ștergerea metadatelor).
-- quarantine: privat; încărcare numai prin URL semnat de server, pentru videoclipuri neprocesate.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values
 ('media','media',true,31457280,array['image/webp','video/mp4']),
 ('quarantine','quarantine',false,31457280,array['video/mp4','video/quicktime'])
on conflict (id) do nothing;
do $$ begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime') then
    alter publication supabase_realtime add table public.alerts, public.report_history; end if;
end $$;
