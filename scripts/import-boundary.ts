/** Importă limita administrativă din OpenStreetMap. Exemplu: npm run boundary -- huedin 1234567 (ID-ul relației, verificat de tine pe openstreetmap.org). */
import { createClient } from '@supabase/supabase-js';

const [slug, relation] = process.argv.slice(2);
if (!slug || !/^\d+$/.test(relation ?? '')) throw new Error('Folosire: npm run boundary -- <slug> <id-relație-OSM>');
const res = await fetch(`https://nominatim.openstreetmap.org/lookup?osm_ids=R${relation}&format=geojson&polygon_geojson=1`, { headers: { 'User-Agent': 'Huedin360 boundary import' } });
const f = ((await res.json()) as { features: { geometry: { type: string }; properties: { display_name: string; type: string } }[] }).features[0];
if (!f || !/Polygon/.test(f.geometry.type)) throw new Error('Relația nu are un poligon valid');
console.log(`Găsit: ${f.properties.display_name} (${f.properties.type})`);
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!);
const { data: city } = await db.from('cities').select('id').eq('slug', slug).single();
if (!city) throw new Error('Orașul nu există');
const { error } = await db.rpc('set_city_boundary', { p_city: city.id, p_geojson: f.geometry, p_source: `OpenStreetMap, relația ${relation} (ODbL)` });
if (error) throw error;
console.log('Limita a fost salvată.');
