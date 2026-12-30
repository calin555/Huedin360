/** Primul superadministrator: npm run make-admin -- email@exemplu.ro (după prima autentificare în aplicație). */
import { createClient } from '@supabase/supabase-js';

const email = process.argv[2]?.toLowerCase();
if (!email) throw new Error('Folosire: npm run make-admin -- email');
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!);
let id: string | undefined;
for (let page = 1; !id; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw error;
  id = data.users.find((u) => u.email?.toLowerCase() === email)?.id;
  if (data.users.length < 1000) break;
}
if (!id) throw new Error('Utilizatorul nu există. Intră întâi o dată în aplicație.');
const { error } = await db.from('user_roles').insert({ user_id: id, role: 'super_admin' });
if (error) throw error;
console.log('Rol acordat.');
