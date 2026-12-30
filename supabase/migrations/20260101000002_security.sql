-- Roluri, RLS, privilegii pe coloane, audit.
set search_path = public, extensions;

create function has_role(p_city uuid, variadic p_roles app_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_roles r join profiles p on p.id = r.user_id
    where r.user_id = auth.uid() and not p.is_banned
      and (r.role = 'super_admin' or (r.city_id = p_city and r.role = any(p_roles))))
$$;
create function is_super() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_roles r join profiles p on p.id=r.user_id where r.user_id = auth.uid() and r.role = 'super_admin' and not p.is_banned)
$$;
create function is_admin(p_city uuid) returns boolean language sql stable security definer set search_path = public as $$ select has_role(p_city,'city_admin') $$;
create function is_staff(p_city uuid) returns boolean language sql stable security definer set search_path = public as $$ select has_role(p_city,'city_admin','moderator') $$;
create function my_institution(p_institution uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_roles r join institutions i on i.id=r.institution_id join profiles p on p.id=r.user_id
    where r.user_id = auth.uid() and r.role='institution_rep' and r.institution_id = p_institution and i.is_verified and not p.is_banned)
$$;

create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into profiles(id) values (new.id) on conflict do nothing; return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- ---------- RLS ----------
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname='public' and tablename not in ('spatial_ref_sys') loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
  end loop;
end $$;

grant select on cities, categories, institutions, category_routing, investments, investment_updates, polls, poll_options, alerts to anon, authenticated;
grant insert, update, delete on cities, categories, institutions, category_routing, investments, investment_updates, polls, poll_options, alerts to authenticated;
-- telefonul/emailul instituției sunt date publice ale instituției, nu ale cetățenilor

create policy cities_read on cities for select using (is_active or is_admin(id));
create policy cities_ins on cities for insert with check (is_super());
create policy cities_upd on cities for update using (is_admin(id)) with check (is_admin(id));
create policy cities_del on cities for delete using (is_super());
create policy cat_read on categories for select using (true);
create policy cat_all on categories for all using (is_super()) with check (is_super());

do $$ declare t text; begin
  foreach t in array array['institutions','category_routing','investment_updates','poll_options'] loop
    execute format('create policy %I on %I for select using (true)', t||'_read', t);
  end loop;
  foreach t in array array['institutions','category_routing','investments','investment_updates','polls','poll_options'] loop
    execute format('create policy %I on %I for insert with check (is_admin(city_id))', t||'_ins', t);
    execute format('create policy %I on %I for update using (is_admin(city_id)) with check (is_admin(city_id))', t||'_upd', t);
    execute format('create policy %I on %I for delete using (is_admin(city_id))', t||'_del', t);
  end loop;
end $$;
create policy investments_read on investments for select using (is_published or is_admin(city_id));
create policy polls_read on polls for select using (is_published or is_admin(city_id));
create policy alerts_read on alerts for select using (not is_hidden or is_staff(city_id));
create policy alerts_ins on alerts for insert with check (is_staff(city_id) and author_id = auth.uid());
create policy alerts_upd on alerts for update using (is_staff(city_id)) with check (is_staff(city_id));
create policy alerts_del on alerts for delete using (is_admin(city_id));

-- Partenerele din același oraș: rândurile-copil nu pot trimite spre alt oraș.
create function same_city() returns trigger language plpgsql security definer set search_path = public as $$
declare c uuid; begin
  if tg_table_name='category_routing' then select city_id into c from institutions where id=new.institution_id;
  elsif tg_table_name='poll_options' then select city_id into c from polls where id=new.poll_id;
  elsif tg_table_name='investment_updates' then select city_id into c from investments where id=new.investment_id;
  elsif tg_table_name='user_roles' then if new.institution_id is null then return new; end if; select city_id into c from institutions where id=new.institution_id; end if;
  if c is distinct from new.city_id then raise exception 'H360:CROSS_CITY'; end if; return new; end $$;
create trigger same_city before insert or update on category_routing for each row execute function same_city();
create trigger same_city before insert or update on poll_options for each row execute function same_city();
create trigger same_city before insert or update on investment_updates for each row execute function same_city();
create trigger same_city before insert or update on user_roles for each row execute function same_city();

-- Doar superadministratorul schimbă ce ține de platformă.
create function guard_city() returns trigger language plpgsql security definer set search_path = public as $$
begin if auth.uid() is not null and not is_super() and (new.slug, new.is_active, new.official_partnership) is distinct from (old.slug, old.is_active, old.official_partnership)
  then raise exception 'H360:FORBIDDEN'; end if; return new; end $$;
create trigger guard_city before update on cities for each row execute function guard_city();

-- Alertele: marcajul „oficial” doar pentru administratori.
create function guard_alert() returns trigger language plpgsql security definer set search_path = public as $$
begin if auth.uid() is not null and new.is_official and (tg_op='INSERT' or not old.is_official) and not is_admin(new.city_id)
  then raise exception 'H360:FORBIDDEN'; end if; return new; end $$;
create trigger guard_alert before insert or update on alerts for each row execute function guard_alert();

-- Sesizări: autorul NU este citibil direct (nici de administratori prin tabel); scrierea doar prin funcții.
grant select (id,public_id,city_id,category_id,is_anonymous,description,severity,status,lat,lng,geog,street,institution_id,investment_id,duplicate_of,
  registration_no,submitted_at,resolved_at,rejection_reason,institution_response,institution_response_at,confirm_count,affected_count,
  verified_fixed_count,comment_count,cover_path,is_hidden,created_at,updated_at) on reports to anon, authenticated;
create policy reports_read on reports for select using (not is_hidden or is_staff(city_id));
grant select (id,report_id,path,kind,phase,is_hidden,created_at) on report_media to anon, authenticated;
create policy media_read on report_media for select using (not is_hidden and exists (select 1 from reports r where r.id=report_id));
grant select (id,report_id,from_status,to_status,note,actor_kind,created_at) on report_history to anon, authenticated;
create policy history_read on report_history for select using (exists (select 1 from reports r where r.id=report_id));
grant select (id,public_id,city_id,kind,title,description,lat,lng,estimated_cost,image_paths,status,status_note,vote_count,comment_count,is_hidden,created_at) on proposals to anon, authenticated;
create policy proposals_read on proposals for select using (not is_hidden or is_staff(city_id));
grant select (id,city_id,report_id,proposal_id,parent_id,institution_id,body,is_hidden,created_at) on comments to anon, authenticated;
create policy comments_read on comments for select using (not is_hidden or is_staff(city_id));

-- Date proprii
grant select on profiles, user_roles, report_votes, report_follows, investment_follows, proposal_votes, poll_votes, alert_subscriptions, push_subscriptions, notifications, point_events, official_submissions, reopen_requests, abuse_flags, audit_log to authenticated;
grant update (display_name, locale, home_city_id) on profiles to authenticated;
create policy profiles_own on profiles for select using (id = auth.uid() or is_super());
create policy profiles_upd on profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy roles_read on user_roles for select using (user_id = auth.uid() or (city_id is not null and is_admin(city_id)) or is_super());
do $$ declare t text; begin
  foreach t in array array['report_votes','report_follows','investment_follows','proposal_votes','poll_votes','point_events'] loop
    execute format('create policy %I on %I for select using (user_id = auth.uid())', t||'_own', t); end loop;
  foreach t in array array['alert_subscriptions','push_subscriptions','investment_follows'] loop
    execute format('grant insert, update, delete on %I to authenticated', t);
    execute format('create policy %I on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t||'_self', t); end loop;
end $$;
create policy notif_own on notifications for select using (user_id = auth.uid());
grant update (read_at) on notifications to authenticated;
create policy notif_upd on notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Datele petiționarului: numai el însuși și administratorul orașului.
create policy subm_read on official_submissions for select using (requested_by = auth.uid()
  or exists (select 1 from reports r where r.id = report_id and is_admin(r.city_id)));
create policy reopen_read on reopen_requests for select using (user_id = auth.uid()
  or exists (select 1 from reports r where r.id = report_id and is_staff(r.city_id)));
create policy flags_read on abuse_flags for select using (reporter_id = auth.uid() or is_staff(city_id));
create policy audit_read on audit_log for select using ((city_id is not null and is_admin(city_id)) or is_super());

-- ---------- Audit ----------
create function audit_row() returns trigger language plpgsql security definer set search_path = public as $$
declare o jsonb; n jsonb; c uuid; private text[] := array['petitioner_name','petitioner_address','petitioner_email','author_id','geog','boundary','zone','updated_at','confirm_count','affected_count','verified_fixed_count','comment_count','vote_count'];
begin
  if tg_op <> 'INSERT' then o := to_jsonb(old) - private; end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new) - private; end if;
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(key,value) into n from jsonb_each(n) where o->key is distinct from value;
    if n is null then return null; end if;
    select jsonb_object_agg(key,value) into o from jsonb_each(o) where n ? key;
  end if;
  c := case when tg_table_name='cities' then coalesce((to_jsonb(new)->>'id'),(to_jsonb(old)->>'id'))::uuid
            else coalesce(to_jsonb(new)->>'city_id', to_jsonb(old)->>'city_id')::uuid end;
  insert into audit_log(actor_id,city_id,action,table_name,row_id,before,after)
  values (auth.uid(), c, tg_op, tg_table_name, coalesce(to_jsonb(new)->>'id', to_jsonb(old)->>'id'), o, n);
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['cities','categories','institutions','category_routing','investments','polls','alerts','user_roles','proposals','comments'] loop
    execute format('create trigger audit after insert or update or delete on %I for each row execute function audit_row()', t); end loop;
end $$;
create trigger audit after update or delete on reports for each row execute function audit_row();
