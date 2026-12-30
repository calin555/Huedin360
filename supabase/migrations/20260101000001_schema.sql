-- Huedin360: schema de bază. Niciun oraș nu este hardcodat; toate rândurile operaționale au city_id.
create schema if not exists extensions;
create extension if not exists postgis with schema extensions;
create extension if not exists pg_trgm with schema extensions;
set search_path = public, extensions;

create type app_role as enum ('moderator','institution_rep','city_admin','super_admin');
create type report_status as enum ('reported','confirmed','submitted','in_review','in_progress','resolved','reopened','duplicate','rejected');
create type vote_kind as enum ('confirm','affected','verified_fixed');
create type media_phase as enum ('before','after','extra');
create type proposal_status as enum ('open','under_review','planned','done','declined');

create table cities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    and slug not in ('admin','api','profil','autentificare','auth','confidentialitate','termeni','offline')),
  name text not null, name_hu text, county text not null,
  center_lat double precision not null check (center_lat between 43 and 49),
  center_lng double precision not null check (center_lng between 20 and 30),
  default_zoom int not null default 14 check (default_zoom between 8 and 19),
  boundary geometry(MultiPolygon,4326), boundary_source text,
  max_radius_m int not null default 15000,           -- folosit doar cât timp nu există limită administrativă
  logo_url text check (logo_url is null or logo_url ~ '^https://'),
  color_primary text not null default '#0b5563' check (color_primary ~ '^#[0-9a-fA-F]{6}$'),
  slogan_ro text, slogan_hu text,
  confirm_threshold int not null default 3 check (confirm_threshold between 1 and 50),
  official_partnership boolean not null default false,
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Cetățean' check (char_length(display_name) between 2 and 40),
  locale text not null default 'ro', home_city_id uuid references cities(id) on delete set null,
  is_banned boolean not null default false, created_at timestamptz not null default now()
);

create table institutions (
  id uuid primary key default gen_random_uuid(), city_id uuid not null references cities(id) on delete cascade,
  kind text not null check (kind in ('city_hall','local_police','water','sanitation','roads','lighting','other')),
  name text not null, email text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text, website text check (website is null or website ~ '^https?://'),
  is_verified boolean not null default false, is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table user_roles (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade,
  role app_role not null, city_id uuid references cities(id) on delete cascade,
  institution_id uuid references institutions(id) on delete cascade, created_at timestamptz not null default now(),
  check ((role = 'super_admin') = (city_id is null)),
  check ((role = 'institution_rep') = (institution_id is not null)),
  unique nulls not distinct (user_id, role, city_id, institution_id)
);

create table categories (
  id uuid primary key default gen_random_uuid(), key text not null unique, slug text not null unique,
  name_ro text not null, name_hu text not null, icon text not null default 'warning',
  sort int not null default 100, dup_radius_m int not null default 50, dup_days int not null default 90,
  is_danger boolean not null default false, is_proposal boolean not null default false,
  is_active boolean not null default true
);

create table category_routing (
  id uuid primary key default gen_random_uuid(), city_id uuid not null references cities(id) on delete cascade,
  category_id uuid not null references categories(id) on delete cascade,
  institution_id uuid not null references institutions(id) on delete cascade,
  zone geometry(MultiPolygon,4326), priority int not null default 0
);

create table investments (
  id uuid primary key default gen_random_uuid(), city_id uuid not null references cities(id) on delete cascade,
  title text not null, description text, lat double precision, lng double precision,
  contract_value numeric(14,2) check (contract_value >= 0), currency text not null default 'RON',
  funding_source text, contractor text, starts_on date, due_on date,
  progress int check (progress between 0 and 100), delay_note text,
  source_url text not null check (source_url ~ '^https?://'),  -- nicio investiție fără sursă oficială
  document_urls text[] not null default '{}', is_published boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table investment_updates (
  id uuid primary key default gen_random_uuid(), city_id uuid not null references cities(id) on delete cascade,
  investment_id uuid not null references investments(id) on delete cascade,
  note text not null, progress int check (progress between 0 and 100), image_path text, source_url text,
  created_at timestamptz not null default now()
);

create table reports (
  id uuid primary key default gen_random_uuid(),
  public_id text not null unique default substr(md5(gen_random_uuid()::text),1,8),
  city_id uuid not null references cities(id) on delete restrict,
  category_id uuid not null references categories(id) on delete restrict,
  author_id uuid references profiles(id) on delete set null,
  is_anonymous boolean not null default false,
  description text not null check (char_length(description) between 5 and 1000),
  severity int not null default 2 check (severity between 1 and 3),
  status report_status not null default 'reported',
  lat double precision not null, lng double precision not null,
  geog geography(Point,4326) generated always as (ST_SetSRID(ST_MakePoint(lng,lat),4326)::geography) stored,
  street text check (char_length(street) <= 120),
  institution_id uuid references institutions(id) on delete set null,
  investment_id uuid references investments(id) on delete set null,
  duplicate_of uuid references reports(id) on delete set null,
  registration_no text, submitted_at timestamptz, resolved_at timestamptz,
  rejection_reason text, institution_response text, institution_response_at timestamptz,
  confirm_count int not null default 0, affected_count int not null default 0,
  verified_fixed_count int not null default 0, comment_count int not null default 0,
  cover_path text, is_hidden boolean not null default false,
  client_id uuid,                                      -- idempotență la retrimitere de pe conexiuni slabe
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check ((status = 'duplicate') = (duplicate_of is not null)),
  check (status <> 'rejected' or rejection_reason is not null),
  unique (author_id, client_id)
);
create index reports_geog_idx on reports using gist (geog);
create index reports_city_idx on reports (city_id, status, created_at desc);
create index reports_cat_idx on reports (city_id, category_id);

create table report_media (
  id uuid primary key default gen_random_uuid(), report_id uuid not null references reports(id) on delete cascade,
  uploader_id uuid references profiles(id) on delete set null,
  path text not null unique, kind text not null check (kind in ('image','video')),
  phase media_phase not null default 'before', is_hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create table report_votes (
  report_id uuid not null references reports(id) on delete cascade, user_id uuid not null references profiles(id) on delete cascade,
  kind vote_kind not null, created_at timestamptz not null default now(), primary key (report_id,user_id,kind)
);
create table report_follows (
  report_id uuid not null references reports(id) on delete cascade, user_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (report_id,user_id)
);
create table investment_follows (
  investment_id uuid not null references investments(id) on delete cascade, user_id uuid not null references profiles(id) on delete cascade,
  primary key (investment_id,user_id)
);
create table report_history (
  id bigint generated always as identity primary key, report_id uuid not null references reports(id) on delete cascade,
  from_status report_status, to_status report_status not null, note text,
  actor_id uuid references profiles(id) on delete set null,
  actor_kind text not null default 'system', created_at timestamptz not null default now()
);
create table official_submissions (                    -- date private: identitatea petiționarului
  id uuid primary key default gen_random_uuid(), report_id uuid not null references reports(id) on delete cascade,
  institution_id uuid not null references institutions(id) on delete restrict,
  requested_by uuid references profiles(id) on delete set null,
  channel text not null check (channel in ('email','manual')),
  petitioner_name text, petitioner_address text, petitioner_email text, to_email text,
  state text not null default 'pending' check (state in ('pending','sent','failed')),
  provider_message_id text, proof_note text, error text,
  sent_at timestamptz, created_at timestamptz not null default now(),
  check (state <> 'sent' or (sent_at is not null and (provider_message_id is not null or proof_note is not null)))
);
create table reopen_requests (
  id uuid primary key default gen_random_uuid(), report_id uuid not null references reports(id) on delete cascade,
  user_id uuid references profiles(id) on delete set null, reason text not null check (char_length(reason) between 10 and 600),
  state text not null default 'open' check (state in ('open','accepted','declined')), created_at timestamptz not null default now()
);

create table proposals (
  id uuid primary key default gen_random_uuid(), public_id text not null unique default substr(md5(gen_random_uuid()::text),1,8),
  city_id uuid not null references cities(id) on delete restrict, author_id uuid references profiles(id) on delete set null,
  kind text not null check (kind in ('park','playground','bike','parking','street','investment','event','other')),
  title text not null check (char_length(title) between 5 and 120),
  description text not null check (char_length(description) between 20 and 4000),
  lat double precision, lng double precision, estimated_cost numeric(14,2) check (estimated_cost >= 0),
  image_paths text[] not null default '{}', status proposal_status not null default 'open', status_note text,
  vote_count int not null default 0, comment_count int not null default 0,
  is_hidden boolean not null default false, created_at timestamptz not null default now()
);
create table proposal_votes (
  proposal_id uuid not null references proposals(id) on delete cascade, user_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (proposal_id,user_id)
);

create table comments (
  id uuid primary key default gen_random_uuid(), city_id uuid not null references cities(id) on delete cascade,
  report_id uuid references reports(id) on delete cascade, proposal_id uuid references proposals(id) on delete cascade,
  parent_id uuid references comments(id) on delete cascade, author_id uuid references profiles(id) on delete set null,
  institution_id uuid references institutions(id) on delete set null,
  body text not null check (char_length(body) between 2 and 1000),
  is_hidden boolean not null default false, created_at timestamptz not null default now(),
  check (num_nonnulls(report_id, proposal_id) = 1)
);
create index comments_report_idx on comments(report_id, created_at);

create table polls (
  id uuid primary key default gen_random_uuid(), city_id uuid not null references cities(id) on delete cascade,
  question_ro text not null, question_hu text, description text,
  starts_at timestamptz not null default now(), ends_at timestamptz not null,
  is_published boolean not null default false, created_at timestamptz not null default now(), check (ends_at > starts_at)
);
create table poll_options (
  id uuid primary key default gen_random_uuid(), city_id uuid not null references cities(id) on delete cascade,
  poll_id uuid not null references polls(id) on delete cascade, label_ro text not null, label_hu text, sort int not null default 0
);
create table poll_votes (
  poll_id uuid not null references polls(id) on delete cascade, option_id uuid not null references poll_options(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade, created_at timestamptz not null default now(),
  primary key (poll_id,user_id)
);

create table alerts (
  id uuid primary key default gen_random_uuid(), city_id uuid not null references cities(id) on delete cascade,
  type text not null check (type in ('dogs','road_blocked','accident','flood','water_outage','power_outage','roadworks','weather','other')),
  title text not null check (char_length(title) between 5 and 120), body text check (char_length(body) <= 1000),
  lat double precision, lng double precision, radius_m int not null default 500 check (radius_m between 50 and 30000),
  is_official boolean not null default false, source_url text check (source_url is null or source_url ~ '^https?://'),
  author_id uuid references profiles(id) on delete set null,
  starts_at timestamptz not null default now(), ends_at timestamptz not null default now() + interval '24 hours',
  is_hidden boolean not null default false, created_at timestamptz not null default now(), check (ends_at > starts_at)
);
create table alert_subscriptions (
  user_id uuid not null references profiles(id) on delete cascade, city_id uuid not null references cities(id) on delete cascade,
  types text[] not null default '{}', lat double precision, lng double precision,
  radius_m int not null default 5000 check (radius_m between 200 and 50000), primary key (user_id, city_id)
);
create table push_subscriptions (
  endpoint text primary key check (endpoint ~ '^https://'), user_id uuid not null default auth.uid() references profiles(id) on delete cascade,
  p256dh text not null, auth text not null, created_at timestamptz not null default now()
);
create table notifications (
  id bigint generated always as identity primary key, user_id uuid not null references profiles(id) on delete cascade,
  kind text not null, payload jsonb not null default '{}', url text not null,
  read_at timestamptz, pushed_at timestamptz, created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications(user_id, created_at desc);
create index notifications_outbox_idx on notifications(id) where pushed_at is null;

create table abuse_flags (
  id uuid primary key default gen_random_uuid(), city_id uuid not null references cities(id) on delete cascade,
  target_type text not null check (target_type in ('report','comment','proposal','alert')), target_id uuid not null,
  reporter_id uuid references profiles(id) on delete set null,
  reason text not null check (reason in ('false','abusive','personal_data','spam','other')), details text check (char_length(details) <= 500),
  state text not null default 'open' check (state in ('open','upheld','dismissed')), created_at timestamptz not null default now(),
  unique (target_type,target_id,reporter_id)
);
create table point_events (
  user_id uuid not null references profiles(id) on delete cascade, city_id uuid not null references cities(id) on delete cascade,
  kind text not null, report_id uuid not null references reports(id) on delete cascade, points int not null,
  created_at timestamptz not null default now(), primary key (user_id,kind,report_id)
);
create table audit_log (
  id bigint generated always as identity primary key, actor_id uuid, city_id uuid, action text not null, table_name text not null,
  row_id text, before jsonb, after jsonb, created_at timestamptz not null default now()
);
create index audit_city_idx on audit_log(city_id, created_at desc);
create table rate_limits (
  bucket text not null, window_start timestamptz not null, hits int not null default 1, primary key (bucket, window_start)
);
