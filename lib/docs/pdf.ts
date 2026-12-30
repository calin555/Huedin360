/** Generator PDF minimal, fără dependențe: text Unicode (font TrueType încorporat), imagini JPEG, A4, paginare automată. */
interface Font { data: Buffer; upm: number; ascent: number; descent: number; gid: (cp: number) => number; adv: (gid: number) => number }

export function parseTtf(data: Buffer): Font {
  const tables: Record<string, number> = {};
  for (let i = 0; i < data.readUInt16BE(4); i++) tables[data.toString('latin1', 12 + i * 16, 16 + i * 16)] = data.readUInt32BE(12 + i * 16 + 8);
  const head = tables.head!, hhea = tables.hhea!, hmtx = tables.hmtx!, cmap = tables.cmap!;
  const nh = data.readUInt16BE(hhea + 34);
  let sub = 0;
  for (let i = 0; i < data.readUInt16BE(cmap + 2); i++) {
    const o = cmap + data.readUInt32BE(cmap + 4 + i * 8 + 4);
    if (data.readUInt16BE(o) === 4) sub = o;
  }
  if (!sub) throw new Error('cmap format 4 lipsă');
  const seg = data.readUInt16BE(sub + 6) / 2;
  const gid = (cp: number) => {
    for (let i = 0; i < seg; i++) {
      if (cp > data.readUInt16BE(sub + 14 + i * 2)) continue;
      const start = data.readUInt16BE(sub + 16 + seg * 2 + i * 2);
      if (cp < start) return 0;
      const delta = data.readUInt16BE(sub + 16 + seg * 4 + i * 2), roPos = sub + 16 + seg * 6 + i * 2, ro = data.readUInt16BE(roPos);
      if (!ro) return (cp + delta) & 0xffff;
      const g = data.readUInt16BE(roPos + ro + (cp - start) * 2);
      return g ? (g + delta) & 0xffff : 0;
    }
    return 0;
  };
  return { data, upm: data.readUInt16BE(head + 18), ascent: data.readInt16BE(hhea + 4), descent: data.readInt16BE(hhea + 6), gid, adv: (g) => data.readUInt16BE(hmtx + Math.min(g, nh - 1) * 4) };
}

const W = 595.28, H = 841.89, M = 56;
export class Pdf {
  private fonts: Font[]; private pages: string[][] = []; private images: { data: Buffer; w: number; h: number }[] = [];
  private used = [new Map<number, number>(), new Map<number, number>()];
  y = 0;
  constructor(regular: Buffer, bold: Buffer, private title: string) { this.fonts = [parseTtf(regular), parseTtf(bold)]; this.addPage(); }
  addPage() { this.pages.push([]); this.y = H - M; }
  private width(s: string, size: number, f: 0 | 1) { let w = 0; for (const c of s) w += this.fonts[f]!.adv(this.fonts[f]!.gid(c.codePointAt(0)!)); return (w / this.fonts[f]!.upm) * size; }
  private hex(s: string, f: 0 | 1) {
    let o = '';
    for (const c of s) { const cp = c.codePointAt(0)!; const g = this.fonts[f]!.gid(cp); this.used[f]!.set(g, cp); o += g.toString(16).padStart(4, '0'); }
    return o;
  }
  text(s: string, { size = 11, bold = false, gap = 6, x = 0, width = W - 2 * M } = {}) {
    const f = bold ? 1 : 0, lh = size * 1.4;
    for (const para of s.split(/\r?\n/)) {
      let line = '';
      const flush = () => {
        if (this.y - lh < M) this.addPage();
        this.y -= lh;
        this.pages.at(-1)!.push(`BT /F${f} ${size} Tf ${(M + x).toFixed(2)} ${this.y.toFixed(2)} Td <${this.hex(line, f)}> Tj ET`);
        line = '';
      };
      for (let word of para.split(/\s+/)) {
        while (this.width(word, size, f) > width) { let n = word.length; while (this.width(word.slice(0, n), size, f) > width) n--; if (line) flush(); line = word.slice(0, n); flush(); word = word.slice(n); }
        const next = line ? `${line} ${word}` : word;
        if (this.width(next, size, f) > width) { flush(); line = word; } else line = next;
      }
      flush();
    }
    this.y -= gap;
  }
  rule() { this.y -= 4; this.pages.at(-1)!.push(`0.7 G 0.6 w ${M} ${this.y} m ${W - M} ${this.y} l S`); this.y -= 8; }
  jpeg(data: Buffer, w: number, h: number, maxW = 230, maxH = 230) {
    const k = Math.min(maxW / w, maxH / h), dw = w * k, dh = h * k;
    if (this.y - dh < M) this.addPage();
    let n = this.images.findIndex((x) => x.data === data);   // aceeași poză în mai multe petiții se include o singură dată
    if (n < 0) n = this.images.push({ data, w, h }) - 1;
    this.y -= dh;
    this.pages.at(-1)!.push(`q ${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${M} ${this.y.toFixed(2)} cm /I${n} Do Q`); this.y -= 10;
  }
  build(): Buffer {
    const objs: Buffer[] = []; const add = (b: Buffer | string) => objs.push(Buffer.isBuffer(b) ? b : Buffer.from(b, 'latin1'));
    const stream = (dict: string, d: Buffer) => Buffer.concat([Buffer.from(`<< ${dict} /Length ${d.length} >>\nstream\n`, 'latin1'), d, Buffer.from('\nendstream', 'latin1')]);
    const nImg = this.images.length, fontBase = 4, imgBase = fontBase + 10, pageBase = imgBase + nImg;
    add('<< /Type /Catalog /Pages 2 0 R /Lang (ro-RO) >>');
    add(`<< /Type /Pages /Count ${this.pages.length} /Kids [${this.pages.map((_, i) => `${pageBase + i * 2} 0 R`).join(' ')}] >>`);
    const u16 = (s: string) => Buffer.from('\ufeff' + s, 'utf16le').swap16().toString('hex');
    add(`<< /Title <${u16(this.title)}> /Producer (Huedin360) >>`);
    this.fonts.forEach((f, i) => {
      const b = fontBase + i * 5, name = i ? 'FiraSans-SemiBold' : 'FiraSans-Regular', s = 1000 / f.upm, u = this.used[i]!;
      add(`<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${b + 1} 0 R] /ToUnicode ${b + 4} 0 R >>`);
      add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${b + 2} 0 R /CIDToGIDMap /Identity /DW 500 /W [${[...u.keys()].map((g) => `${g} [${Math.round(f.adv(g) * s)}]`).join(' ')}] >>`);
      add(`<< /Type /FontDescriptor /FontName /${name} /Flags 4 /FontBBox [-500 -300 1500 1100] /ItalicAngle 0 /Ascent ${Math.round(f.ascent * s)} /Descent ${Math.round(f.descent * s)} /CapHeight 700 /StemV 80 /FontFile2 ${b + 3} 0 R >>`);
      add(stream(`/Length1 ${f.data.length}`, f.data));
      const e = [...u].map(([g, cp]) => `<${g.toString(16).padStart(4, '0')}> <${cp.toString(16).padStart(4, '0')}>`), chunks: string[] = [];
      for (let k = 0; k < e.length; k += 100) chunks.push(`${Math.min(100, e.length - k)} beginbfchar\n${e.slice(k, k + 100).join('\n')}\nendbfchar`);
      add(stream('', Buffer.from(`/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /U def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange\n${chunks.join('\n')}\nendcmap end end`, 'latin1')));
    });
    this.images.forEach((im) => add(stream(`/Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, im.data)));
    this.pages.forEach((ops, i) => {
      add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${pageBase + i * 2 + 1} 0 R /Resources << /Font << /F0 ${fontBase} 0 R /F1 ${fontBase + 5} 0 R >> /XObject << ${this.images.map((_, k) => `/I${k} ${imgBase + k} 0 R`).join(' ')} >> >> >>`);
      add(stream('', Buffer.from(ops.join('\n'), 'latin1')));
    });
    const parts: Buffer[] = [Buffer.from('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n', 'latin1')]; let pos = parts[0]!.length; const xref: number[] = [];
    objs.forEach((o, i) => { xref.push(pos); const b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), o, Buffer.from('\nendobj\n')]); parts.push(b); pos += b.length; });
    parts.push(Buffer.from(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${xref.map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${pos}\n%%EOF`));
    return Buffer.concat(parts);
  }
}
