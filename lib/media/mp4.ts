/**
 * Curăță metadatele (GPS, model telefon) dintr-un MP4/MOV fără re-encodare:
 * cutiile udta/meta/uuid devin „free” și conținutul lor se umple cu zero. Dimensiunile nu se schimbă, deci offseturile rămân valide.
 */
const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'moof', 'traf']);
const PRIVATE = new Set(['udta', 'meta', 'uuid', 'loci', '\u00a9xyz']);

export function isMp4(b: Uint8Array) {
  return b.length > 16 && String.fromCharCode(...b.subarray(4, 8)) === 'ftyp';
}
export function scrubMp4(input: Uint8Array): Uint8Array {
  if (!isMp4(input)) throw new Error('H360:FILE_TYPE');
  const b = new Uint8Array(input);
  const v = new DataView(b.buffer);
  const walk = (start: number, end: number) => {
    let p = start;
    while (p + 8 <= end) {
      let size = v.getUint32(p), head = 8;
      const type = String.fromCharCode(b[p + 4]!, b[p + 5]!, b[p + 6]!, b[p + 7]!);
      if (size === 1) { if (p + 16 > end) throw new Error('H360:FILE_TYPE'); size = Number(v.getBigUint64(p + 8)); head = 16; }
      else if (size === 0) size = end - p;
      if (size < head || p + size > end) throw new Error('H360:FILE_TYPE');
      if (PRIVATE.has(type)) { b.set([0x66, 0x72, 0x65, 0x65], p + 4); b.fill(0, p + head, p + size); }
      else if (CONTAINERS.has(type)) walk(p + head, p + size);
      p += size;
    }
  };
  walk(0, b.length);
  return b;
}
