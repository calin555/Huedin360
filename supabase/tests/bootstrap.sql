-- Imitația minimă a obiectelor furnizate de Supabase, doar pentru testele pe PostgreSQL simplu.
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
create schema auth; create schema storage; create schema extensions;
create table auth.users(id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text);
create schema vault; create table vault.secrets(name text unique, secret text); create view vault.decrypted_secrets as select name, secret decrypted_secret from vault.secrets;
create function vault.create_secret(s text,n text,d text) returns void language sql as $$ insert into vault.secrets values (n,s) $$;
grant usage on schema public,auth,extensions to anon,authenticated,service_role;
alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
alter default privileges in schema public grant all on functions to anon,authenticated,service_role;
create publication supabase_realtime;
