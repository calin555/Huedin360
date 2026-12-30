-- Rolul de server (cheia secretă) are nevoie explicită de privilegii pe tabele; RLS nu i se aplică.
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
-- Cei care urmăresc o investiție află de fiecare actualizare publicată.
create function public.on_investment_update() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into notifications(user_id,kind,payload,url) select f.user_id,'investment',jsonb_build_object('title',i.title),'/'||c.slug||'/investitii/'||i.id
  from investment_follows f join investments i on i.id=f.investment_id and i.is_published join cities c on c.id=i.city_id where f.investment_id=new.investment_id; return null; end $$;
create trigger on_investment_update after insert on public.investment_updates for each row execute function public.on_investment_update();
revoke execute on function public.on_investment_update() from public, anon, authenticated;
