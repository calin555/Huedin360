import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Pdf } from '../lib/docs/pdf';
import { toCsv, toXlsx } from '../lib/docs/tables';
import { count, errorKey, LOCALES, translator } from '../lib/i18n/messages';
import { scrubMp4 } from '../lib/media/mp4';
import { matchStreets, streetsFromWays } from '../lib/streets';
import { STATUS_STYLE } from '../lib/types';
import { daysSince, idFromSlug, isInAppBrowser, reportPath, safeNext, slugify } from '../lib/util';

test('URL-uri descriptive și reversibile', () => {
  const p = reportPath('huedin', { category_slug: 'gropi-in-asfalt', street: 'Strada Școlii', public_id: 'ab12cd34' });
  assert.equal(p, '/huedin/sesizari/gropi-in-asfalt-strada-scolii-ab12cd34');
  assert.equal(idFromSlug(p.split('/').pop()!), 'ab12cd34');
  assert.equal(slugify('Bánffyhunyad, Főtér'), 'banffyhunyad-foter');
});
test('browserele încorporate sunt recunoscute', () => {
  assert.ok(isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0) AppleWebKit/605.1.15 Mobile/15E148 [FBAN/FBIOS;FBAV/500.0]'));
  assert.ok(isInAppBrowser('Mozilla/5.0 (Linux; Android 15; Pixel 7; wv) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36'));
  assert.ok(!isInAppBrowser('Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36'));
  assert.ok(!isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1'));
});
test('redirecționare numai internă', () => {
  for (const bad of ['/\t/evil.ro', '/\n/evil.ro', '/a\\evil.ro', '//evil.ro', '/\\evil.ro', 'https://evil.ro', '', null]) assert.equal(safeNext(bad), '/');
  assert.equal(safeNext('/huedin?x=1'), '/huedin?x=1');
});
test('numărul de zile se oprește la rezolvare', () => assert.equal(daysSince('2026-01-01T00:00:00Z', '2026-01-11T00:00:00Z'), 10));
test('regula lui „de” în română', () => {
  assert.deepEqual([1, 19, 20, 101, 120, 200].map((n) => count('ro', n, 'day.one', 'day.many')), ['1 zi', '19 zile', '20 de zile', '101 zile', '120 de zile', '200 de zile']);
  assert.equal(count('hu', 20, 'day.one', 'day.many'), '20 nap');
});
test('erorile necunoscute nu expun detalii', () => { assert.equal(errorKey('relation "x" does not exist'), 'e.GENERIC'); assert.equal(errorKey('H360:RATE_LIMIT'), 'e.RATE_LIMIT'); });
test('fiecare status are etichetă în toate limbile și contrast de cel puțin 4,5:1', () => {
  const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
  for (const [k, s] of Object.entries(STATUS_STYLE)) {
    const [a, b] = [lum(s.bg), lum(s.on)].sort((x, y) => y - x);
    assert.ok((a! + 0.05) / (b! + 0.05) >= 4.5, k);
    for (const l of LOCALES) assert.ok(translator(l)(`status.${k}` as 'status.reported'));
  }
});
test('CSV: ghilimele, diacritice și formule neutralizate', () => {
  const s = toCsv([['a', 'b'], ['=HYPERLINK("x")', 'ș, "ț"'], [null, -3]]);
  assert.ok(s.startsWith('\ufeff')); assert.ok(s.includes(`"'=HYPERLINK(""x"")"`)); assert.ok(s.endsWith(',-3'));
});
test('XLSX este o arhivă ZIP cu foaia de calcul', () => { const b = toXlsx([['A'], ['ș & <']], 'Huedin'); assert.equal(b.readUInt32LE(0), 0x04034b50); assert.ok(b.includes('ș &amp; &lt;')); });
test('PDF cu font încorporat și paginare', () => {
  const f = (n: string) => readFileSync(new URL(`../assets/FiraSans-${n}.ttf`, import.meta.url));
  const d = new Pdf(f('Regular'), f('SemiBold'), 'Țest'); for (let i = 0; i < 80; i++) d.text(`Rândul ${i}: șțăîâ őű`);
  const s = d.build().toString('latin1'); assert.ok(s.startsWith('%PDF-1.7')); assert.match(s, /\/Count [2-9]/);
});
const box = (type: string, body: Buffer) => { const h = Buffer.alloc(8); h.writeUInt32BE(8 + body.length); h.write(type, 4, 'latin1'); return Buffer.concat([h, body]); };
test('MP4: coordonatele GPS dispar, dimensiunea și datele video rămân', () => {
  const gps = Buffer.from('+46.8667+023.0333/'), media = Buffer.from('DATE-VIDEO');
  const src = Buffer.concat([box('ftyp', Buffer.from('isom0000isom')), box('moov', Buffer.concat([box('mvhd', Buffer.alloc(20)), box('udta', box('\u00a9xyz', gps)), box('trak', box('meta', gps))])), box('mdat', media)]);
  const out = Buffer.from(scrubMp4(src));
  assert.equal(out.length, src.length); assert.ok(!out.includes('46.8667')); assert.ok(out.includes('DATE-VIDEO'));
});
test('MP4 corupt sau alt format este respins', () => { assert.throws(() => scrubMp4(Buffer.from('<html>nu este video</html>')), /FILE_TYPE/); assert.throws(() => scrubMp4(Buffer.concat([box('ftyp', Buffer.from('isom0000isom')), Buffer.from([255, 0, 0, 0, 109, 111, 111, 118])])), /FILE_TYPE/); });
test('străzi: sugestii fără diacritice, punct aflat pe stradă', () => {
  const way = (name: string, lat: number) => ({ tags: { name }, geometry: [{ lat, lon: 23.03 }, { lat: lat + 0.001, lon: 23.031 }, { lat: lat + 0.002, lon: 23.032 }] });
  const list = streetsFromWays([way('Strada Gării', 46.86), way('Strada Horea', 46.87), way('Strada Ecaterina Varga', 46.88), { tags: {}, geometry: [] }]);
  assert.equal(list.length, 3); assert.deepEqual(matchStreets(list, 'Garii').map((s) => s.name), ['Strada Gării']); assert.equal(matchStreets(list, 'str. hor')[0]?.lat, 46.871);
  assert.equal(matchStreets(list, 'varga')[0]?.name, 'Strada Ecaterina Varga'); assert.deepEqual(matchStreets(list, 'g'), []); assert.deepEqual(matchStreets(list, 'strada'), []);
});
