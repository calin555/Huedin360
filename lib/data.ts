import 'server-only';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { serverClient } from './supabase/server';
import type { Category, City } from './types';

export async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await (await serverClient()).rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data as T;
}
export const getCity = cache(async (slug: string): Promise<City> => {
  const c = await rpc<City | null>('get_city', { p_slug: slug });
  if (!c) notFound();
  return c;
});
export const getCities = cache(async () => {
  const { data, error } = await (await serverClient()).from('cities').select('id,slug,name,name_hu,county,color_primary').eq('is_active', true).order('name');
  if (error) throw error;
  return data as Pick<City, 'id' | 'slug' | 'name' | 'name_hu' | 'county' | 'color_primary'>[];
});
export const getCategories = cache(async () => {
  const { data, error } = await (await serverClient()).from('categories').select('*').eq('is_active', true).order('sort');
  if (error) throw error;
  return data as Category[];
});
export const getUser = cache(async () => (await (await serverClient()).auth.getUser()).data.user);
export interface RoleRow { role: 'moderator' | 'institution_rep' | 'city_admin' | 'super_admin'; city_id: string | null; institution_id: string | null }
export const getRoles = cache(async (): Promise<RoleRow[]> => {
  const user = await getUser();
  if (!user) return [];
  const { data } = await (await serverClient()).from('user_roles').select('role,city_id,institution_id').eq('user_id', user.id);
  return (data ?? []) as RoleRow[];
});
