-- Cine a făcut sesizările: numai pentru administratori. Emailul îl vede doar superadministratorul, ca în lista de utilizatori. Consultarea rămâne în jurnal, cel mult o dată pe oră.
create function public.report_authors(p_city uuid, p_reports uuid[]) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin(p_city) then raise exception 'H360:FORBIDDEN'; end if;
  if not exists (select 1 from audit_log where actor_id=auth.uid() and city_id=p_city and action='VIEW' and table_name='report_authors' and created_at>now()-interval '1 hour') then
    insert into audit_log(actor_id,city_id,action,table_name) values (auth.uid(),p_city,'VIEW','report_authors'); end if;
  return (select coalesce(jsonb_object_agg(r.id,jsonb_build_object('name',p.display_name,'email',case when is_super() then u.email end,'hidden',r.is_anonymous)),'{}')
    from reports r left join profiles p on p.id=r.author_id left join auth.users u on u.id=p.id where r.city_id=p_city and r.id=any(p_reports[1:200])); end $$;
revoke execute on function public.report_authors(uuid,uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.report_authors(uuid,uuid[]) to authenticated;
