-- Logica de business: toate scrierile cetățenilor trec prin aceste funcții validate pe server.
set search_path = public, extensions;

create function rate_limit(p_bucket text, p_max int, p_window interval) returns void
language plpgsql security definer set search_path = public as $$
declare w timestamptz := to_timestamp(floor(extract(epoch from now()) / extract(epoch from p_window)) * extract(epoch from p_window)); h int;
begin
  insert into rate_limits(bucket,window_start) values (p_bucket,w)
  on conflict (bucket,window_start) do update set hits = rate_limits.hits + 1 returning hits into h;
  if h > p_max then raise exception 'H360:RATE_LIMIT'; end if;
  if random() < 0.01 then delete from rate_limits where window_start < now() - interval '2 days'; end if;
end $$;

create function require_user() returns uuid language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid(); begin
  if u is null then raise exception 'H360:AUTH'; end if;
  if (select is_banned from profiles where id=u) is distinct from false then raise exception 'H360:BANNED'; end if;
  return u; end $$;

-- Blochează CNP, telefon, email și numere de înmatriculare în texte publice.
create function assert_public_text(p text) returns void language plpgsql immutable set search_path = public as $$
begin
  if p ~ '\m[1-9]\d{12}\M' or p ~ '(\+?40|\m0)[ .-]?7\d{2}[ .-]?\d{3}[ .-]?\d{3}\M' or p ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
     or upper(p) ~ '\m(B[ -]?\d{2,3}|[A-Z]{2}[ -]?\d{2})[ -]?[A-Z]{3}\M' then raise exception 'H360:PERSONAL_DATA'; end if;
end $$;

create function assert_in_city(p_city uuid, p_lat float8, p_lng float8) returns void
language plpgsql stable security definer set search_path = public, extensions as $$
declare c cities; pt geometry := ST_SetSRID(ST_MakePoint(p_lng,p_lat),4326); begin
  select * into c from cities where id=p_city and is_active; if not found then raise exception 'H360:CITY'; end if;
  if p_lat is null or p_lng is null then raise exception 'H360:LOCATION'; end if;
  if c.boundary is not null then
    if not ST_Covers(c.boundary, pt) then raise exception 'H360:OUTSIDE_CITY'; end if;
  elsif not ST_DWithin(pt::geography, ST_SetSRID(ST_MakePoint(c.center_lng,c.center_lat),4326)::geography, c.max_radius_m) then
    raise exception 'H360:OUTSIDE_CITY'; end if;
end $$;

-- Fișierele trebuie să existe în bucket-ul „media”, unde scrie numai serverul după curățarea EXIF.
create function assert_media(p_user uuid, p_paths text[], p_max int) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(cardinality(p_paths),0) > p_max then raise exception 'H360:TOO_MANY_FILES'; end if;
  if exists (select 1 from unnest(p_paths) x where x not like p_user||'/%'
     or not exists (select 1 from storage.objects o where o.bucket_id='media' and o.name=x)) then raise exception 'H360:MEDIA'; end if;
end $$;

create function route_institution(p_city uuid, p_category uuid, p_lat float8, p_lng float8) returns uuid
language sql stable security definer set search_path = public, extensions as $$
  select r.institution_id from category_routing r join institutions i on i.id=r.institution_id and i.is_active
  where r.city_id=p_city and r.category_id=p_category
    and (r.zone is null or ST_Covers(r.zone, ST_SetSRID(ST_MakePoint(p_lng,p_lat),4326)))
  order by (r.zone is not null) desc, r.priority desc limit 1
$$;

create function report_json(r reports) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id',r.id,'public_id',r.public_id,'city_id',r.city_id,'category',c.key,'category_slug',c.slug,'category_ro',c.name_ro,'category_hu',c.name_hu,'icon',c.icon,
    'description',r.description,'severity',r.severity,'status',r.status,'lat',r.lat,'lng',r.lng,'street',r.street,
    'institution',i.name,'institution_id',r.institution_id,'created_at',r.created_at,'submitted_at',r.submitted_at,'resolved_at',r.resolved_at,'registration_no',r.registration_no,
    'confirm_count',r.confirm_count,'affected_count',r.affected_count,'comment_count',r.comment_count,'cover_path',r.cover_path,'is_hidden',r.is_hidden)
  from categories c left join institutions i on i.id=r.institution_id where c.id=r.category_id
$$;

create function get_city(p_slug text) returns jsonb language sql stable security invoker set search_path = public, extensions as $$
  select (to_jsonb(c) - 'boundary') || jsonb_build_object('boundary', ST_AsGeoJSON(c.boundary)::jsonb) from cities c where slug=p_slug
$$;

create function list_reports(p_city uuid, p_categories text[] default null, p_statuses text[] default null, p_severity int default null,
  p_since timestamptz default null, p_sort text default 'recent', p_lat float8 default null, p_lng float8 default null, p_radius int default null,
  p_search text default null, p_limit int default 30, p_offset int default 0, p_hidden boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare res jsonb; begin
  if p_hidden and not is_staff(p_city) then raise exception 'H360:FORBIDDEN'; end if;
  if not exists (select 1 from cities where id=p_city and (is_active or is_admin(id))) then return '[]'; end if;
  select coalesce(jsonb_agg(j order by n),'[]') into res from (
    select report_json(r) || case when p_lat is null then '{}'::jsonb else jsonb_build_object('distance_m', round(ST_Distance(r.geog, ST_SetSRID(ST_MakePoint(p_lng,p_lat),4326)::geography))) end j,
      row_number() over (order by
        case when p_sort='near' and p_lat is not null then ST_Distance(r.geog, ST_SetSRID(ST_MakePoint(p_lng,p_lat),4326)::geography) end asc nulls last,
        case when p_sort='confirmed' then r.confirm_count + r.affected_count end desc nulls last,
        case when p_sort='urgent' then r.severity*1000 + r.affected_count end desc nulls last,
        case when p_sort='oldest' then r.created_at end asc nulls last,
        case when p_sort='resolved' then r.resolved_at end desc nulls last,
        r.created_at desc, r.id) n
    from reports r join categories c on c.id=r.category_id
    where r.city_id=p_city and r.is_hidden = p_hidden
      and (p_categories is null or c.key = any(p_categories))
      and (case when p_statuses is not null then r.status::text = any(p_statuses) else r.status <> 'duplicate' end)
      and (p_sort not in ('urgent','oldest','confirmed') or p_statuses is not null or r.status not in ('resolved','rejected'))
      and (p_sort <> 'resolved' or r.status='resolved')
      and (p_severity is null or r.severity >= p_severity) and (p_since is null or r.created_at >= p_since)
      and (p_search is null or r.description ilike '%'||p_search||'%' or r.street ilike '%'||p_search||'%' or r.public_id = p_search)
      and (p_radius is null or p_lat is null or ST_DWithin(r.geog, ST_SetSRID(ST_MakePoint(p_lng,p_lat),4326)::geography, p_radius))
    order by n limit least(greatest(p_limit,1),3000) offset greatest(p_offset,0)) q;
  return res;
end $$;

create function comments_json(p_report uuid, p_proposal uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'parent_id',m.parent_id,'body',m.body,'created_at',m.created_at,
    'author',case when i.id is not null then i.name else p.display_name end,'official',i.id is not null,'mine',m.author_id=auth.uid()) order by m.created_at),'[]')
  from comments m left join profiles p on p.id=m.author_id left join institutions i on i.id=m.institution_id
  where not m.is_hidden and (m.report_id=p_report or m.proposal_id=p_proposal)
$$;

create function get_report(p_public_id text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r reports; u uuid := auth.uid(); begin
  select * into r from reports where public_id=p_public_id;
  if not found or (r.is_hidden and not is_staff(r.city_id)) then return null; end if;
  return report_json(r) || jsonb_build_object(
    'rejection_reason',r.rejection_reason,'institution_response',r.institution_response,'institution_response_at',r.institution_response_at,
    'verified_fixed_count',r.verified_fixed_count,
    'institution_has_email',(select email is not null from institutions where id=r.institution_id),
    'author',case when r.is_anonymous then null else (select display_name from profiles where id=r.author_id) end, 'is_anonymous',r.is_anonymous,
    'duplicate_of',(select public_id from reports where id=r.duplicate_of),
    'media',(select coalesce(jsonb_agg(jsonb_build_object('path',path,'kind',kind,'phase',phase,'created_at',created_at) order by created_at),'[]') from report_media where report_id=r.id and not is_hidden),
    'history',(select coalesce(jsonb_agg(jsonb_build_object('from',from_status,'to',to_status,'note',note,'actor',actor_kind,'at',created_at) order by id),'[]') from report_history where report_id=r.id),
    'comments',comments_json(r.id,null),
    'mine',coalesce(r.author_id=u,false),'following',exists(select 1 from report_follows where report_id=r.id and user_id=u),
    'my_votes',(select coalesce(jsonb_agg(kind),'[]') from report_votes where report_id=r.id and user_id=u),
    'can_manage',is_staff(r.city_id),'can_respond',my_institution(r.institution_id),
    'contested',exists(select 1 from reopen_requests where report_id=r.id and state='open'));
end $$;

create function find_duplicates(p_city uuid, p_category text, p_lat float8, p_lng float8) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(jsonb_agg(j),'[]') from (
    select report_json(r) || jsonb_build_object('distance_m',round(ST_Distance(r.geog,ST_SetSRID(ST_MakePoint(p_lng,p_lat),4326)::geography))) j
    from reports r join categories c on c.id=r.category_id
    where r.city_id=p_city and c.key=p_category and not r.is_hidden and r.status not in ('resolved','rejected','duplicate')
      and r.created_at > now() - make_interval(days=>c.dup_days)
      and ST_DWithin(r.geog, ST_SetSRID(ST_MakePoint(p_lng,p_lat),4326)::geography, c.dup_radius_m)
    order by ST_Distance(r.geog,ST_SetSRID(ST_MakePoint(p_lng,p_lat),4326)::geography) limit 3) q
$$;

create function award(p_user uuid, p_city uuid, p_kind text, p_report uuid, p_points int) returns void
language sql security definer set search_path = public as $$
  insert into point_events(user_id,city_id,kind,report_id,points) select p_user,p_city,p_kind,p_report,p_points where p_user is not null on conflict do nothing $$;

-- Istoric + reguli de status, impuse la nivel de tabel (niciun drum din aplicație nu le ocolește).
create function on_report_status() returns trigger language plpgsql security definer set search_path = public as $$
declare note text := nullif(current_setting('h360.note', true),''); kind text; begin
  new.updated_at := now();
  if tg_op='UPDATE' and new.status is distinct from old.status then
    if new.status='submitted' then
      if not exists (select 1 from official_submissions where report_id=new.id and state='sent') then raise exception 'H360:NOT_SUBMITTED'; end if;
      new.submitted_at := coalesce(new.submitted_at, now());
    end if;
    if new.status='resolved' then new.resolved_at := now(); elsif old.status='resolved' then new.resolved_at := null; end if;
    if new.status <> 'rejected' then new.rejection_reason := null; end if;
    kind := case when auth.uid() is null then 'system' when current_setting('h360.actor',true)='system' then 'system' when current_setting('h360.actor',true)='citizen' then 'citizen'
      when my_institution(new.institution_id) then 'institution' when is_staff(new.city_id) then 'staff' else 'citizen' end;
    insert into report_history(report_id,from_status,to_status,note,actor_id,actor_kind) values (new.id,old.status,new.status,note,auth.uid(),kind);
    insert into notifications(user_id,kind,payload,url)
      select f.user_id,'status',jsonb_build_object('status',new.status,'category_ro',c.name_ro,'category_hu',c.name_hu,'street',new.street),
        '/'||ci.slug||'/sesizari/'||c.slug||'-'||new.public_id
      from report_follows f, categories c, cities ci where f.report_id=new.id and c.id=new.category_id and ci.id=new.city_id and f.user_id is distinct from auth.uid();
    if new.status='confirmed' then
      perform award(new.author_id,new.city_id,'report_confirmed',new.id,10);
      insert into point_events(user_id,city_id,kind,report_id,points) select user_id,new.city_id,'confirm',new.id,2 from report_votes where report_id=new.id and report_votes.kind='confirm' on conflict do nothing;
    elsif new.status='resolved' and old.status not in ('reported') then perform award(new.author_id,new.city_id,'report_resolved',new.id,10);
    elsif new.status='rejected' then delete from point_events where report_id=new.id; end if;
  end if;
  return new; end $$;
create trigger on_report_status before update on reports for each row execute function on_report_status();

create function create_report(p_city uuid, p_category text, p_description text, p_lat float8, p_lng float8, p_street text default null,
  p_severity int default 2, p_anonymous boolean default false, p_images text[] default '{}', p_videos text[] default '{}',
  p_client_id uuid default null, p_investment uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); c categories; r reports; begin
  if p_client_id is not null then select * into r from reports where author_id=u and client_id=p_client_id;
    if found then return report_json(r); end if; end if;
  perform rate_limit('report:'||u, 8, interval '1 hour'); perform rate_limit('report-day:'||u, 20, interval '1 day');
  select * into c from categories where key=p_category and is_active and not is_proposal; if not found then raise exception 'H360:CATEGORY'; end if;
  if char_length(trim(coalesce(p_description,''))) < 5 then raise exception 'H360:DESCRIPTION'; end if;
  perform assert_public_text(p_description); perform assert_public_text(coalesce(p_street,''));
  perform assert_in_city(p_city,p_lat,p_lng);
  perform assert_media(u,p_images,6); perform assert_media(u,p_videos,1);
  if p_investment is not null and not exists (select 1 from investments where id=p_investment and city_id=p_city and is_published) then raise exception 'H360:CROSS_CITY'; end if;
  insert into reports(city_id,category_id,author_id,is_anonymous,description,severity,lat,lng,street,institution_id,investment_id,cover_path,client_id)
  values (p_city,c.id,u,p_anonymous,trim(p_description),least(greatest(p_severity,1),3),p_lat,p_lng,nullif(trim(p_street),''),route_institution(p_city,c.id,p_lat,p_lng),p_investment,p_images[1],p_client_id)
  returning * into r;
  insert into report_media(report_id,uploader_id,path,kind) select r.id,u,x,'image' from unnest(p_images) x union all select r.id,u,x,'video' from unnest(p_videos) x;
  insert into report_history(report_id,to_status,actor_id,actor_kind) values (r.id,'reported',u,'citizen');
  insert into report_follows values (r.id,u,now());
  return report_json(r);
end $$;

create function toggle_vote(p_report uuid, p_kind vote_kind) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); r reports; col text; begin
  perform rate_limit('vote:'||u, 60, interval '10 minutes');
  select * into r from reports where id=p_report and not is_hidden for update; if not found then raise exception 'H360:NOT_FOUND'; end if;
  if p_kind in ('confirm','verified_fixed') and r.author_id=u then raise exception 'H360:OWN_REPORT'; end if;
  if p_kind='verified_fixed' and r.status<>'resolved' then raise exception 'H360:STATE'; end if;
  if p_kind<>'verified_fixed' and r.status in ('resolved','rejected','duplicate') then raise exception 'H360:STATE'; end if;
  delete from report_votes where report_id=p_report and user_id=u and kind=p_kind;
  if not found then insert into report_votes(report_id,user_id,kind) values (p_report,u,p_kind);
    insert into report_follows values (p_report,u,now()) on conflict do nothing;
    if p_kind='verified_fixed' then perform award(u,r.city_id,'verified_fixed',r.id,3);
    elsif p_kind='confirm' and r.status<>'reported' then perform award(u,r.city_id,'confirm',r.id,2); end if;
  else delete from point_events where user_id=u and report_id=p_report and kind=p_kind::text; end if;
  select * into r from reports where id=p_report;
  if r.status='reported' and r.confirm_count >= (select confirm_threshold from cities where id=r.city_id) then
    perform set_config('h360.actor','system',true); perform set_config('h360.note','',true);
    update reports set status='confirmed' where id=r.id returning * into r; perform set_config('h360.actor','',true); end if;
  return jsonb_build_object('confirm_count',r.confirm_count,'affected_count',r.affected_count,'verified_fixed_count',r.verified_fixed_count,'status',r.status,
    'my_votes',(select coalesce(jsonb_agg(kind),'[]') from report_votes where report_id=r.id and user_id=u));
end $$;
-- Contoarele rămân corecte și când un cont este șters în cascadă.
create function sync_counts() returns trigger language plpgsql security definer set search_path = public as $$
declare x jsonb := to_jsonb(coalesce(new,old)); rid uuid := (x->>'report_id')::uuid; pid uuid := (x->>'proposal_id')::uuid; begin
  if tg_table_name='report_votes' then
    update reports set confirm_count=(select count(*) from report_votes where report_id=rid and kind='confirm'),
      affected_count=(select count(*) from report_votes where report_id=rid and kind='affected'),
      verified_fixed_count=(select count(*) from report_votes where report_id=rid and kind='verified_fixed') where id=rid;
  elsif tg_table_name='proposal_votes' then update proposals set vote_count=(select count(*) from proposal_votes where proposal_id=pid) where id=pid;
  elsif rid is not null then update reports set comment_count=(select count(*) from comments where report_id=rid and not is_hidden) where id=rid;
  else update proposals set comment_count=(select count(*) from comments where proposal_id=pid and not is_hidden) where id=pid; end if;
  return null; end $$;
create trigger sync_counts after insert or delete on report_votes for each row execute function sync_counts();
create trigger sync_counts after insert or delete on proposal_votes for each row execute function sync_counts();
create trigger sync_counts after insert or delete or update of is_hidden on comments for each row execute function sync_counts();

create function toggle_follow(p_report uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); begin
  delete from report_follows where report_id=p_report and user_id=u; if found then return false; end if;
  if not exists (select 1 from reports where id=p_report and not is_hidden) then raise exception 'H360:NOT_FOUND'; end if;
  insert into report_follows values (p_report,u,now()); return true; end $$;

create function add_comment(p_report uuid, p_proposal uuid, p_body text, p_parent uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); c uuid; inst uuid; begin
  perform rate_limit('comment:'||u, 15, interval '10 minutes'); perform assert_public_text(p_body);
  if char_length(trim(coalesce(p_body,''))) < 2 then raise exception 'H360:DESCRIPTION'; end if;
  if p_report is not null then select city_id, case when my_institution(institution_id) then institution_id end into c,inst from reports where id=p_report and not is_hidden;
  else select city_id into c from proposals where id=p_proposal and not is_hidden; end if;
  if c is null then raise exception 'H360:NOT_FOUND'; end if;
  if p_parent is not null and not exists (select 1 from comments where id=p_parent and parent_id is null and report_id is not distinct from p_report and proposal_id is not distinct from p_proposal) then raise exception 'H360:NOT_FOUND'; end if;
  insert into comments(city_id,report_id,proposal_id,parent_id,author_id,institution_id,body) values (c,p_report,p_proposal,p_parent,u,inst,trim(p_body));
  return comments_json(p_report,p_proposal); end $$;

create function add_report_media(p_report uuid, p_path text, p_phase media_phase) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); r reports; begin
  perform rate_limit('media:'||u, 20, interval '1 hour'); perform assert_media(u,array[p_path],1);
  select * into r from reports where id=p_report and not is_hidden; if not found then raise exception 'H360:NOT_FOUND'; end if;
  if p_phase='after' and not (is_staff(r.city_id) or my_institution(r.institution_id)) then p_phase := 'extra'; end if;
  if (select count(*) from report_media where report_id=p_report) >= 20 then raise exception 'H360:TOO_MANY_FILES'; end if;
  insert into report_media(report_id,uploader_id,path,kind,phase) values (p_report,u,p_path,'image',p_phase);
  if r.cover_path is null then update reports set cover_path=p_path where id=p_report; end if; end $$;

create function contest_resolution(p_report uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); r reports; begin
  perform rate_limit('contest:'||u, 5, interval '1 day'); perform assert_public_text(p_reason);
  if char_length(trim(coalesce(p_reason,''))) < 10 then raise exception 'H360:DESCRIPTION'; end if;
  select * into r from reports where id=p_report and not is_hidden; if not found then raise exception 'H360:NOT_FOUND'; end if;
  if r.status not in ('resolved','rejected') then raise exception 'H360:STATE'; end if;
  if exists (select 1 from reopen_requests where report_id=p_report and user_id=u and state='open') then raise exception 'H360:ALREADY'; end if;
  insert into reopen_requests(report_id,user_id,reason) values (p_report,u,trim(p_reason));
  -- autorul inițial redeschide direct; ceilalți, prin moderator sau la 3 contestații
  if r.status='resolved' and (r.author_id=u or (select count(*) from reopen_requests where report_id=p_report and state='open') >= 3) then
    perform set_config('h360.note',trim(p_reason),true); perform set_config('h360.actor','citizen',true);
    update reports set status='reopened' where id=p_report; update reopen_requests set state='accepted' where report_id=p_report and state='open';
    perform set_config('h360.actor','',true); end if; end $$;

create function change_status(p_report uuid, p_status report_status, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); r reports; inst boolean; begin
  select * into r from reports where id=p_report for update; if not found then raise exception 'H360:NOT_FOUND'; end if;
  inst := my_institution(r.institution_id);
  if not is_staff(r.city_id) and not inst then raise exception 'H360:FORBIDDEN'; end if;
  if inst and not is_staff(r.city_id) and p_status not in ('in_review','in_progress','resolved','rejected') then raise exception 'H360:FORBIDDEN'; end if;
  if p_status='duplicate' then raise exception 'H360:USE_MERGE'; end if;
  if p_status='rejected' and char_length(trim(coalesce(p_note,'')))<10 then raise exception 'H360:REASON_REQUIRED'; end if;
  if p_status=r.status then return; end if;
  perform assert_public_text(coalesce(p_note,'')); perform set_config('h360.note',coalesce(trim(p_note),''),true);
  update reports set status=p_status, duplicate_of=null, rejection_reason=case when p_status='rejected' then trim(p_note) end where id=p_report;
  if p_status='reopened' then update reopen_requests set state='accepted' where report_id=p_report and state='open'; end if;
  perform set_config('h360.note','',true); end $$;

create function respond_official(p_report uuid, p_response text, p_registration text default null) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); r reports; begin
  select * into r from reports where id=p_report for update; if not found then raise exception 'H360:NOT_FOUND'; end if;
  if not (my_institution(r.institution_id) or is_admin(r.city_id)) then raise exception 'H360:FORBIDDEN'; end if;
  perform assert_public_text(coalesce(p_response,''));
  update reports set institution_response=coalesce(nullif(trim(p_response),''),institution_response),
    institution_response_at=case when nullif(trim(p_response),'') is null then institution_response_at else now() end,
    registration_no=coalesce(nullif(trim(p_registration),''),registration_no) where id=p_report; end $$;

create function assign_institution(p_report uuid, p_institution uuid) returns void language plpgsql security definer set search_path = public as $$
declare c uuid; begin perform require_user(); select city_id into c from reports where id=p_report; if c is null or not is_staff(c) then raise exception 'H360:FORBIDDEN'; end if;
  if p_institution is not null and not exists (select 1 from institutions where id=p_institution and city_id=c) then raise exception 'H360:CROSS_CITY'; end if;
  update reports set institution_id=p_institution where id=p_report; end $$;

create function merge_reports(p_duplicate uuid, p_target uuid) returns void language plpgsql security definer set search_path = public as $$
declare a reports; b reports; begin perform require_user();
  select * into a from reports where id=p_duplicate for update; select * into b from reports where id=p_target for update;
  if a.id is null or b.id is null or a.id=b.id then raise exception 'H360:NOT_FOUND'; end if;
  if a.city_id<>b.city_id then raise exception 'H360:CROSS_CITY'; end if; if not is_staff(a.city_id) then raise exception 'H360:FORBIDDEN'; end if;
  if b.status='duplicate' then raise exception 'H360:STATE'; end if;
  insert into report_votes(report_id,user_id,kind) select b.id,user_id,kind from report_votes where report_id=a.id and not (kind='confirm' and user_id is not distinct from b.author_id) on conflict do nothing;
  if a.author_id is not null and a.author_id is distinct from b.author_id then insert into report_votes(report_id,user_id,kind) values (b.id,a.author_id,'confirm') on conflict do nothing; end if;
  insert into report_follows select b.id,user_id,now() from report_follows where report_id=a.id on conflict do nothing;
  perform set_config('h360.note','#'||b.public_id,true);
  update reports set status='duplicate', duplicate_of=b.id where id=a.id;
  update reports set duplicate_of=b.id where duplicate_of=a.id; perform set_config('h360.note','',true); end $$;

-- Transmitere oficială. Emailul este trimis de server; statusul se schimbă numai după acceptul furnizorului.
create function begin_submission(p_report uuid, p_name text, p_address text, p_email text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); r reports; i institutions; s uuid; begin
  perform rate_limit('submit:'||u, 5, interval '1 day');
  select * into r from reports where id=p_report and not is_hidden for update; if not found then raise exception 'H360:NOT_FOUND'; end if;
  if r.author_id is distinct from u and not is_staff(r.city_id) then raise exception 'H360:FORBIDDEN'; end if;
  if r.status in ('resolved','rejected','duplicate') then raise exception 'H360:STATE'; end if;
  if char_length(trim(coalesce(p_name,'')))<5 or char_length(trim(coalesce(p_address,'')))<8 or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'H360:PETITIONER'; end if;
  select * into i from institutions where id=r.institution_id and is_active; if i.id is null or i.email is null then raise exception 'H360:NO_INSTITUTION_EMAIL'; end if;
  if exists (select 1 from official_submissions where report_id=r.id and institution_id=i.id and (state='sent' or (state='pending' and created_at>now()-interval '10 minutes'))) then raise exception 'H360:ALREADY'; end if;
  insert into official_submissions(report_id,institution_id,requested_by,channel,petitioner_name,petitioner_address,petitioner_email,to_email)
  values (r.id,i.id,u,'email',trim(p_name),trim(p_address),trim(p_email),i.email) returning id into s;
  return jsonb_build_object('submission_id',s,'to_email',i.email,'institution',i.name); end $$;
create function finish_submission(p_submission uuid, p_ok boolean, p_message_id text, p_error text) returns void language plpgsql security definer set search_path = public as $$
declare s official_submissions; r reports; begin
  update official_submissions set state=case when p_ok then 'sent' else 'failed' end, sent_at=case when p_ok then now() end, provider_message_id=p_message_id, error=left(p_error,500)
    where id=p_submission and state='pending' returning * into s; if not found then raise exception 'H360:NOT_FOUND'; end if;
  if p_ok then select * into r from reports where id=s.report_id;
    if r.status in ('reported','confirmed','reopened') then update reports set status='submitted' where id=r.id;
    else update reports set submitted_at=coalesce(submitted_at,now()) where id=r.id; end if; end if; end $$;
create function record_manual_submission(p_report uuid, p_proof text, p_registration text default null, p_sent_at timestamptz default now()) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); r reports; begin
  select * into r from reports where id=p_report for update; if r.id is null or not is_admin(r.city_id) then raise exception 'H360:FORBIDDEN'; end if;
  if r.institution_id is null then raise exception 'H360:NO_INSTITUTION'; end if;
  if char_length(trim(coalesce(p_proof,'')))<10 or p_sent_at>now() then raise exception 'H360:PROOF_REQUIRED'; end if;
  insert into official_submissions(report_id,institution_id,requested_by,channel,state,sent_at,proof_note) values (r.id,r.institution_id,u,'manual','sent',p_sent_at,trim(p_proof));
  update reports set submitted_at=p_sent_at, registration_no=coalesce(nullif(trim(p_registration),''),registration_no),
    status=case when status in ('reported','confirmed','reopened') then 'submitted'::report_status else status end where id=r.id; end $$;

create function flag_content(p_type text, p_id uuid, p_reason text, p_details text default null) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); c uuid; begin
  perform rate_limit('flag:'||u, 20, interval '1 day');
  c := case p_type when 'report' then (select city_id from reports where id=p_id) when 'comment' then (select city_id from comments where id=p_id)
    when 'proposal' then (select city_id from proposals where id=p_id) when 'alert' then (select city_id from alerts where id=p_id) end;
  if c is null then raise exception 'H360:NOT_FOUND'; end if;
  insert into abuse_flags(city_id,target_type,target_id,reporter_id,reason,details) values (c,p_type,p_id,u,p_reason,left(p_details,500)) on conflict do nothing; end $$;
create function set_hidden(p_type text, p_id uuid, p_hidden boolean) returns void language plpgsql security definer set search_path = public as $$
declare c uuid; t text := case p_type when 'report' then 'reports' when 'comment' then 'comments' when 'proposal' then 'proposals' when 'alert' then 'alerts' end; begin
  perform require_user(); if t is null then raise exception 'H360:NOT_FOUND'; end if;
  execute format('select city_id from %I where id=$1',t) into c using p_id;
  if c is null or not is_staff(c) then raise exception 'H360:FORBIDDEN'; end if;
  execute format('update %I set is_hidden=$2 where id=$1',t) using p_id,p_hidden;
  update abuse_flags set state=case when p_hidden then 'upheld' else 'dismissed' end where target_type=p_type and target_id=p_id and state='open'; end $$;
create function moderation_queue(p_city uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin if not is_staff(p_city) then raise exception 'H360:FORBIDDEN'; end if;
  return jsonb_build_object('flags',(select coalesce(jsonb_agg(jsonb_build_object('type',f.target_type,'id',f.target_id,'count',f.n,'reasons',f.reasons,'text',coalesce(r.description,c.body,p.title,a.title),
      'public_id',coalesce(r.public_id,(select public_id from reports where id=c.report_id)),'hidden',coalesce(r.is_hidden,c.is_hidden,p.is_hidden,a.is_hidden))),'[]') from
      (select target_type,target_id,count(*) n,jsonb_agg(distinct reason) reasons from abuse_flags where city_id=p_city and state='open' group by 1,2) f
      left join reports r on f.target_type='report' and r.id=f.target_id left join comments c on f.target_type='comment' and c.id=f.target_id
      left join proposals p on f.target_type='proposal' and p.id=f.target_id left join alerts a on f.target_type='alert' and a.id=f.target_id),
    'reopen',(select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'reason',q.reason,'report_id',r.id,'public_id',r.public_id,'description',r.description,'created_at',q.created_at)),'[]')
      from reopen_requests q join reports r on r.id=q.report_id where r.city_id=p_city and q.state='open')); end $$;
create function decline_reopen(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin perform require_user(); if not exists (select 1 from reopen_requests q join reports r on r.id=q.report_id where q.id=p_id and is_staff(r.city_id)) then raise exception 'H360:FORBIDDEN'; end if;
  update reopen_requests set state='declined' where id=p_id; end $$;

-- Idei și sondaje
create function create_proposal(p_city uuid, p_kind text, p_title text, p_description text, p_lat float8 default null, p_lng float8 default null, p_cost numeric default null, p_images text[] default '{}') returns text
language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); pid text; begin
  perform rate_limit('proposal:'||u, 5, interval '1 day'); perform assert_public_text(p_title||' '||p_description); perform assert_media(u,p_images,6);
  if not exists (select 1 from cities where id=p_city and is_active) then raise exception 'H360:CITY'; end if;
  if char_length(trim(coalesce(p_title,'')))<5 or char_length(trim(coalesce(p_description,'')))<20 then raise exception 'H360:DESCRIPTION'; end if;
  if p_lat is not null then perform assert_in_city(p_city,p_lat,p_lng); end if;
  insert into proposals(city_id,author_id,kind,title,description,lat,lng,estimated_cost,image_paths) values (p_city,u,p_kind,trim(p_title),trim(p_description),p_lat,p_lng,p_cost,coalesce(p_images,'{}')) returning public_id into pid;
  return pid; end $$;
create function proposal_json(p proposals) returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(p) - 'author_id' || jsonb_build_object('author',(select display_name from profiles where id=p.author_id),'voted',exists(select 1 from proposal_votes where proposal_id=p.id and user_id=auth.uid())) $$;
create function list_proposals(p_city uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(proposal_json(p) order by p.vote_count desc, p.created_at desc),'[]') from proposals p where p.city_id=p_city and not p.is_hidden $$;
create function get_proposal(p_public_id text) returns jsonb language sql stable security definer set search_path = public as $$
  select proposal_json(p) || jsonb_build_object('comments',comments_json(null,p.id)) from proposals p where public_id=p_public_id and (not is_hidden or is_staff(city_id)) $$;
create function toggle_proposal_vote(p_proposal uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); v boolean := false; begin perform rate_limit('vote:'||u, 60, interval '10 minutes');
  if not exists (select 1 from proposals where id=p_proposal and not is_hidden and status in ('open','under_review')) then raise exception 'H360:STATE'; end if;
  delete from proposal_votes where proposal_id=p_proposal and user_id=u; if not found then insert into proposal_votes values (p_proposal,u,now()); v := true; end if;
  return jsonb_build_object('voted',v,'vote_count',(select vote_count from proposals where id=p_proposal)); end $$;
create function set_proposal_status(p_proposal uuid, p_status proposal_status, p_note text) returns void language plpgsql security definer set search_path = public as $$
begin perform require_user(); if not is_admin((select city_id from proposals where id=p_proposal)) then raise exception 'H360:FORBIDDEN'; end if;
  update proposals set status=p_status, status_note=nullif(trim(p_note),'') where id=p_proposal; end $$;
create function list_polls(p_city uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'question_ro',p.question_ro,'question_hu',p.question_hu,'description',p.description,'ends_at',p.ends_at,'open',now() between p.starts_at and p.ends_at,
    'my_option',(select option_id from poll_votes where poll_id=p.id and user_id=auth.uid()),
    'options',(select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'label_ro',o.label_ro,'label_hu',o.label_hu,'votes',(select count(*) from poll_votes v where v.option_id=o.id)) order by o.sort),'[]') from poll_options o where o.poll_id=p.id)) order by p.ends_at desc),'[]')
  from polls p where p.city_id=p_city and p.is_published and p.starts_at<=now() $$;
create function vote_poll(p_poll uuid, p_option uuid) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); begin
  if not exists (select 1 from polls p join poll_options o on o.poll_id=p.id where p.id=p_poll and o.id=p_option and p.is_published and now() between p.starts_at and p.ends_at) then raise exception 'H360:STATE'; end if;
  insert into poll_votes(poll_id,option_id,user_id) values (p_poll,p_option,u) on conflict (poll_id,user_id) do nothing; if not found then raise exception 'H360:ALREADY'; end if; end $$;

-- Alerte
create function create_alert(p_city uuid, p_type text, p_title text, p_body text, p_lat float8, p_lng float8, p_radius int default 500, p_hours int default 24) returns uuid
language plpgsql security definer set search_path = public as $$
declare u uuid := require_user(); a uuid; begin
  perform rate_limit('alert:'||u, 3, interval '1 day'); perform assert_public_text(p_title||' '||coalesce(p_body,'')); perform assert_in_city(p_city,p_lat,p_lng);
  if char_length(trim(coalesce(p_title,'')))<5 then raise exception 'H360:DESCRIPTION'; end if;
  insert into alerts(city_id,type,title,body,lat,lng,radius_m,author_id,ends_at) values (p_city,p_type,trim(p_title),nullif(trim(p_body),''),p_lat,p_lng,least(greatest(p_radius,50),2000),u,now()+make_interval(hours=>least(greatest(p_hours,1),72))) returning id into a;
  return a; end $$;
create function on_alert() returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin insert into notifications(user_id,kind,payload,url)
  select s.user_id,'alert',jsonb_build_object('type',new.type,'title',new.title,'official',new.is_official),'/'||c.slug||'/alerte' from alert_subscriptions s join cities c on c.id=s.city_id
  where s.city_id=new.city_id and new.type=any(s.types) and s.user_id is distinct from new.author_id
    and (new.lat is null or s.lat is null or ST_DWithin(ST_SetSRID(ST_MakePoint(new.lng,new.lat),4326)::geography,ST_SetSRID(ST_MakePoint(s.lng,s.lat),4326)::geography,s.radius_m+new.radius_m));
  return null; end $$;
create trigger on_alert after insert on alerts for each row execute function on_alert();

-- Statistici: exclusiv din rândurile reale. Exclude conținutul ascuns și duplicatele.
create function city_stats(p_city uuid, p_from timestamptz default null, p_to timestamptz default null, p_bucket text default 'week') returns jsonb
language sql stable security definer set search_path = public as $$
  with r as (select r.*, c.key ckey, c.name_ro, c.name_hu, i.name iname from reports r join categories c on c.id=r.category_id left join institutions i on i.id=r.institution_id
      where r.city_id=p_city and exists (select 1 from cities where id=p_city and is_active) and not r.is_hidden and r.status<>'duplicate' and (p_from is null or r.created_at>=p_from) and (p_to is null or r.created_at<p_to)),
  open as (select * from r where status not in ('resolved','rejected')),
  b as (select case when p_bucket in ('week','month','year') then p_bucket else 'week' end u)
  select jsonb_build_object('total',(select count(*) from r),'active',(select count(*) from open),'resolved',(select count(*) from r where status='resolved'),'rejected',(select count(*) from r where status='rejected'),
    'over30',(select count(*) from open where created_at<now()-interval '30 days'),'over60',(select count(*) from open where created_at<now()-interval '60 days'),'over90',(select count(*) from open where created_at<now()-interval '90 days'),
    'resolution_rate',(select round(100.0*count(*) filter (where status='resolved')/nullif(count(*) filter (where status<>'rejected'),0),1) from r),
    'avg_days',(select round((avg(extract(epoch from resolved_at-created_at))/86400)::numeric,1) from r where status='resolved'),
    'by_category',(select coalesce(jsonb_agg(x order by (x->>'total')::int desc),'[]') from (select jsonb_build_object('key',ckey,'name_ro',name_ro,'name_hu',name_hu,'total',count(*),'resolved',count(*) filter (where status='resolved')) x from r group by ckey,name_ro,name_hu) q),
    'by_street',(select coalesce(jsonb_agg(x order by (x->>'total')::int desc),'[]') from (select jsonb_build_object('street',street,'total',count(*),'resolved',count(*) filter (where status='resolved')) x from r where street is not null group by street order by count(*) desc limit 15) q),
    'by_institution',(select coalesce(jsonb_agg(x order by (x->>'total')::int desc),'[]') from (select jsonb_build_object('name',iname,'total',count(*),'resolved',count(*) filter (where status='resolved'),'submitted',count(*) filter (where submitted_at is not null),
        'avg_days',round((avg(extract(epoch from resolved_at-created_at)) filter (where status='resolved')/86400)::numeric,1)) x from r where iname is not null group by iname) q),
    'series',(select coalesce(jsonb_agg(jsonb_build_object('at',t,'reported',n,'resolved',m) order by t),'[]') from (select t,sum(a) n,sum(z) m from (
        select date_trunc((select u from b),created_at) t,1 a,0 z from r union all select date_trunc((select u from b),resolved_at),0,1 from r where status='resolved') y group by t order by t desc limit 53) q)) $$;
create function weekly_report(p_city uuid, p_week date) returns jsonb language sql stable security definer set search_path = public as $$
  with w as (select date_trunc('week',p_week::timestamp) at time zone 'Europe/Bucharest' a), z as (select a, a+interval '7 days' b from w),
  r as (select * from reports where city_id=p_city and not is_hidden and status<>'duplicate')
  select jsonb_build_object('from',(select a from z),'to',(select b from z),'new',(select count(*) from r,z where created_at>=a and created_at<b),
    'resolved',(select count(*) from r,z where status='resolved' and resolved_at>=a and resolved_at<b),
    'submitted',(select count(*) from r,z where submitted_at>=a and submitted_at<b),
    'confirmations',(select count(*) from report_votes v join r on r.id=v.report_id, z where v.kind='confirm' and v.created_at>=a and v.created_at<b),
    'open',(select count(*) from r where status not in ('resolved','rejected')),
    'top',(select coalesce(jsonb_agg(report_json(q::reports)),'[]') from (select r.* from r where status not in ('resolved','rejected') order by confirm_count+affected_count desc, created_at limit 3) q)) $$;

create function my_civic(p_user uuid default auth.uid()) returns jsonb language sql stable security definer set search_path = public as $$
  with p as (select coalesce(sum(points),0) pts, count(*) filter (where kind='report_confirmed') ok from point_events where user_id=auth.uid()),
  x as (select count(*) filter (where status='rejected' or is_hidden) bad from reports where author_id=auth.uid())
  select jsonb_build_object('points',pts,'confirmed',ok,'badges',(select coalesce(jsonb_agg(b),'[]') from unnest(array[
    case when pts>=10 then 'active' end, case when (select count(*) from point_events where user_id=auth.uid() and kind in ('confirm','verified_fixed'))>=10 then 'observer' end,
    case when ok>=5 and bad=0 then 'verified' end, case when pts>=200 then 'ambassador' end]) b where b is not null)) from p,x $$;
create function my_reports() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(report_json(r) || jsonb_build_object('city_slug',c.slug,'city_name',c.name) order by r.created_at desc),'[]') from reports r join cities c on c.id=r.city_id where r.author_id=auth.uid() $$;

-- GDPR
create function export_my_data() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := require_user(); begin return jsonb_build_object('profile',(select to_jsonb(p) from profiles p where id=u),
  'reports',(select jsonb_agg(to_jsonb(r)-'geog') from reports r where author_id=u),'comments',(select jsonb_agg(to_jsonb(c)) from comments c where author_id=u),
  'media',(select jsonb_agg(to_jsonb(c)) from report_media c where uploader_id=u),'submissions',(select jsonb_agg(to_jsonb(c)) from official_submissions c where requested_by=u),
  'votes',(select jsonb_agg(to_jsonb(c)) from report_votes c where user_id=u),'proposals',(select jsonb_agg(to_jsonb(c)) from proposals c where author_id=u),
  'proposal_votes',(select jsonb_agg(to_jsonb(c)) from proposal_votes c where user_id=u),'poll_votes',(select jsonb_agg(to_jsonb(c)) from poll_votes c where user_id=u),
  'alerts',(select jsonb_agg(to_jsonb(c)) from alerts c where author_id=u),'subscriptions',(select jsonb_agg(to_jsonb(c)) from alert_subscriptions c where user_id=u),
  'flags',(select jsonb_agg(to_jsonb(c)) from abuse_flags c where reporter_id=u),'points',(select jsonb_agg(to_jsonb(c)) from point_events c where user_id=u)); end $$;
create function on_profile_delete() returns trigger language plpgsql security definer set search_path = public as $$
begin update official_submissions set petitioner_name=null,petitioner_address=null,petitioner_email=null where requested_by=old.id; return old; end $$;
create trigger on_profile_delete before delete on profiles for each row execute function on_profile_delete();

-- Administrare utilizatori (emailul este vizibil numai aici, administratorilor)
create function admin_users(p_city uuid, p_search text default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin if not is_admin(p_city) then raise exception 'H360:FORBIDDEN'; end if;
  return (select coalesce(jsonb_agg(x),'[]') from (select jsonb_build_object('id',p.id,'display_name',p.display_name,'email',case when is_super() then u.email end,'is_banned',p.is_banned,'created_at',p.created_at,
      'roles',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'role',r.role,'city_id',r.city_id,'institution_id',r.institution_id)),'[]') from user_roles r where r.user_id=p.id and (r.city_id=p_city or is_super()))) x
    from profiles p join auth.users u on u.id=p.id
    where (is_super() or p.home_city_id=p_city or exists(select 1 from user_roles r where r.user_id=p.id and r.city_id=p_city) or exists(select 1 from reports r where r.author_id=p.id and r.city_id=p_city) or lower(u.email)=lower(p_search))
      and (p_search is null or p.display_name ilike '%'||p_search||'%' or lower(u.email)=lower(p_search)) order by p.created_at desc limit 100) q); end $$;
create function grant_role(p_user uuid, p_role app_role, p_city uuid, p_institution uuid default null) returns void language plpgsql security definer set search_path = public as $$
begin perform require_user(); if not (is_super() or (p_role in ('moderator','institution_rep') and is_admin(p_city))) then raise exception 'H360:FORBIDDEN'; end if;
  insert into user_roles(user_id,role,city_id,institution_id) values (p_user,p_role,case when p_role='super_admin' then null else p_city end,case when p_role='institution_rep' then p_institution end) on conflict do nothing; end $$;
create function revoke_role(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare r user_roles; begin perform require_user(); select * into r from user_roles where id=p_id;
  if r.id is null or not (is_super() or (r.role in ('moderator','institution_rep') and is_admin(r.city_id))) then raise exception 'H360:FORBIDDEN'; end if;
  if r.role='super_admin' and (select count(*) from user_roles where role='super_admin')=1 then raise exception 'H360:LAST_ADMIN'; end if;
  delete from user_roles where id=p_id; end $$;
create function set_banned(p_user uuid, p_banned boolean, p_reason text) returns void language plpgsql security definer set search_path = public as $$
begin perform require_user(); if not is_super() or p_user=auth.uid() then raise exception 'H360:FORBIDDEN'; end if; update profiles set is_banned=p_banned where id=p_user;
  insert into audit_log(actor_id,action,table_name,row_id,after) values (auth.uid(),case when p_banned then 'BAN' else 'UNBAN' end,'profiles',p_user,jsonb_build_object('reason',p_reason)); end $$;
create function set_city_boundary(p_city uuid, p_geojson jsonb, p_source text) returns void language plpgsql security definer set search_path = public, extensions as $$
begin if auth.uid() is not null and not is_admin(p_city) then raise exception 'H360:FORBIDDEN'; end if;
  if coalesce(p_geojson->>'type','') not in ('Polygon','MultiPolygon') or char_length(trim(coalesce(p_source,'')))<3 then raise exception 'H360:GEOJSON'; end if;
  update cities set boundary=ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(p_geojson::text),4326)), boundary_source=p_source where id=p_city; end $$;
create function set_routing_zone(p_id uuid, p_geojson jsonb) returns void language plpgsql security definer set search_path = public, extensions as $$
begin perform require_user(); if not is_admin((select city_id from category_routing where id=p_id)) then raise exception 'H360:FORBIDDEN'; end if;
  update category_routing set zone=case when p_geojson is null then null else ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(p_geojson::text),4326)) end where id=p_id; end $$;

-- ---------- Privilegii de execuție: implicit nimic, apoi explicit ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure s from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
      and not exists (select 1 from pg_depend d where d.objid=p.oid and d.deptype='e') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.s); end loop;
  for f in select p.oid::regprocedure s, p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
      and p.proname in ('has_role','is_super','is_admin','is_staff','my_institution','get_city','list_reports','get_report','find_duplicates','list_proposals','get_proposal','list_polls','city_stats','weekly_report') loop
    execute format('grant execute on function %s to anon, authenticated, service_role', f.s); end loop;
  for f in select p.oid::regprocedure s from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
      and p.proname in ('create_report','toggle_vote','toggle_follow','add_comment','add_report_media','contest_resolution','change_status','respond_official','assign_institution','merge_reports','begin_submission','record_manual_submission',
        'flag_content','set_hidden','moderation_queue','decline_reopen','create_proposal','toggle_proposal_vote','set_proposal_status','vote_poll','create_alert','my_civic','my_reports','export_my_data','admin_users','grant_role','revoke_role','set_banned','set_city_boundary','set_routing_zone') loop
    execute format('grant execute on function %s to authenticated', f.s); end loop;
  for f in select p.oid::regprocedure s from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('finish_submission','rate_limit','set_city_boundary') loop
    execute format('grant execute on function %s to service_role', f.s); end loop;
end $$;
