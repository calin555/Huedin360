import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { classify, pickRoad } from '../lib/petitions/road';
import { aiProblem, draftContent, followupContent, plainText, subjectOf } from '../lib/petitions/content';
import { TOPICS } from '../lib/petitions/knowledge';
import { extractRegistration, PETITION_ADDRESS } from '../lib/petitions/text';
import { verifySvix } from '../lib/petitions/webhook';
import type { Report } from '../lib/types';

test('clasa drumului nu este confundată cu administratorul', () => {
  const dn = { highway: 'primary', ref: 'DN1' };
  assert.equal(classify(dn, 1, false).administrator, 'national');              // oraș
  assert.equal(classify(dn, 1, true).administrator, 'unknown');                // municipiu: depinde de intravilan
  assert.equal(classify({ highway: 'primary', ref: 'DN 1R;DN 1' }, 1, false).road_class, 'national');
  assert.equal(classify({ highway: 'secondary', ref: 'DJ103K' }, 1, false).certainty, 'medium');
  assert.equal(classify({ highway: 'tertiary', ref: 'DC 5' }, 1, false).administrator, 'local');
  assert.equal(classify({ highway: 'residential', name: 'Strada Câmpului' }, 1, false).administrator, 'local');
  assert.equal(classify({ highway: 'service', access: 'private' }, 1, false).administrator, 'private');
  assert.equal(classify({ highway: 'primary' }, 1, false).administrator, 'unknown');
  assert.equal(classify(null, null, false).administrator, 'unknown');
});
test('cel mai apropiat drum câștigă, iar intersecțiile scad certitudinea', () => {
  const line = (id: number, lat: number, tags: object) => ({ id, tags, geometry: [{ lat, lon: 23.03 }, { lat, lon: 23.04 }] });
  const dn = line(1, 46.8667, { highway: 'primary', ref: 'DN1' });
  assert.equal(pickRoad([line(2, 46.8669, { highway: 'residential' }), dn], 46.86671, 23.035, false).osm_way, 1);
  assert.equal(pickRoad([dn, line(3, 46.86672, { highway: 'residential' })], 46.8667, 23.035, false).certainty, 'medium');
  assert.equal(pickRoad([line(4, 46.8667, { highway: 'footway' }), line(5, 46.86675, { highway: 'residential' })], 46.8667, 23.035, false).osm_way, 5);
});
test('numărul și data de înregistrare din răspunsuri', () => {
  assert.deepEqual(extractRegistration('Petiția a fost înregistrată cu nr. 1234/30.12.2026.'), { no: '1234', date: '2026-12-30' });
  assert.deepEqual(extractRegistration('Număr de înregistrare: 9478/2026 din data de 5.01.2026'), { no: '9478/2026', date: '2026-01-05' });
  assert.deepEqual(extractRegistration('Vă mulțumim pentru mesaj.'), { no: null, date: null });
});
const city = { name: 'Huedin', county: 'Cluj' }, report = (category: string, description: string) => ({ category, category_ro: 'Categorie', street: 'Strada Horea', description, created_at: '2026-12-30T10:00:00Z', confirm_count: 0 }) as Report;
test('petiția este detaliată, distinctă pe instituție și nu inventează', () => {
  const r = report('dumping', 'Moloz lăsat lângă pod'), a = draftContent(r, { name: 'A', kind: 'city_hall', reason: 'Asigură salubrizarea.' }, city), b = draftContent(r, { name: 'B', kind: 'environment', reason: 'Controlează gestionarea deșeurilor.' }, city);
  assert.ok(a.situation.includes('„Moloz lăsat lângă pod”') && a.situation.length > 500); assert.notDeepEqual(a.requests, b.requests); assert.notEqual(a.situation, b.situation);
  const text = plainText({ ...a, legal: [] }, 'Strada Horea, Huedin', '46.1, 23.1');
  for (const w of ['SITUAȚIA DE FAPT', 'SOLICITĂRI', 'numărului și a datei de înregistrare', 'temeiului legal', '30 de zile']) assert.ok(text.includes(w), w);
  assert.ok(!text.includes('TEMEIUL LEGAL'));                                                    // fără temei confirmat, secțiunea lipsește
});
test('textele de bază respectă aceleași reguli ca textele AI', () => {
  for (const [k, t] of Object.entries(TOPICS)) for (const s of [t.context, ...t.risks, ...Object.values(t.ask).flat()]) { const why = aiProblem(s, s.replace(/\D+/g, ' ')); assert.ok(why === null || (why === 'lege' && !/\d/.test(s)), `${k}: ${why}: ${s}`); }
});
test('AI: legile, cifrele, faptele și acuzațiile fără acoperire sunt respinse', () => {
  const src = '10 câini fără stăpân pe Strada Horea';
  assert.equal(aiProblem('Pe Strada Horea se află 10 câini fără stăpân.', src), null);
  assert.equal(aiProblem('Potrivit art. 5, instituția trebuie să intervină.', src), 'lege'); assert.equal(aiProblem('Conform Legii protecției animalelor.', src), 'lege');
  assert.equal(aiProblem('Se află 15 câini.', src), 'cifră'); assert.equal(aiProblem('O persoană a fost mușcată.', src), 'fapt'); assert.equal(aiProblem('Din neglijența autorităților.', src), 'acuzație');
});
test('revenirea citează petiția, numărul și termenul', () => {
  const f = followupContent({ number: 'HD360-000001', registration_no: '412', registered_on: '1 nov. 2026', due_on: '1 dec. 2026', sent_on: null, object: 'Groapă', body: 'x' });
  for (const w of ['412', '1 nov. 2026', '1 dec. 2026', 'HD360-000001']) assert.ok(f.situation.includes(w), w);
  assert.ok(subjectOf(f, true).startsWith('Revenire la petiția'));
});
test('webhook: semnătură, falsificare și vechime', () => {
  const secret = 'whsec_' + Buffer.from('cheie').toString('base64'), body = '{"a":1}', now = 1_800_000_000_000, ts = String(now / 1000);
  const signature = 'v1,' + createHmac('sha256', 'cheie').update(`id.${ts}.${body}`).digest('base64');
  assert.ok(verifySvix(body, { id: 'id', timestamp: ts, signature }, secret, now));
  assert.ok(!verifySvix(body + ' ', { id: 'id', timestamp: ts, signature }, secret, now));
  assert.ok(!verifySvix(body, { id: 'id', timestamp: ts, signature }, secret, now + 600_000));
  assert.ok(!verifySvix(body, { id: 'id', timestamp: null, signature }, secret, now));
});
test('adresa de răspuns a petiției', () => assert.equal(PETITION_ADDRESS.exec('<petitii+hd360-000123-0a1b2c3d4e@x.ro>')?.[1], 'hd360-000123'));
