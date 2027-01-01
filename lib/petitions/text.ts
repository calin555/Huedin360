import type { LegalRef, Regime } from './content';

export type Method = 'email' | 'form' | 'pdf';

export interface PlanRecipient { institution_id: string; name: string; kind: string; department: string | null; legals: LegalRef[]; role: 'primary' | 'secondary'; reason: string; certainty: 'high' | 'medium' | 'low'; legal: string | null; legal_summary: string | null; legal_url: string | null; address: string | null; email: string | null; email_source: string | null; email_verified_on: string | null; form: string | null; regime: Regime; methods: Method[]; filing_note: string | null; filing_note_hu: string | null; phone: string | null; website: string | null; competences: string | null; already: boolean; others: number }
export interface Plan { recipients: PlanRecipient[]; road_dependent: boolean; road: { ref: string | null; name: string | null; road_class: string; administrator: string; certainty: string; explanation: string } | null; needs_verification: boolean; mode: 'sandbox' | 'live'; ai?: boolean }

/** Caută numărul și data de înregistrare într-un răspuns. Rezultatul este doar o sugestie pe care o confirmă cetățeanul. */
export function extractRegistration(text: string): { no: string | null; date: string | null } {
  const m = /(?:nr\.?|num[aă]r(?:ul)?)\s*(?:de\s+)?(?:[iî]nreg(?:istrare|istrat[aă])?\.?)?\s*:?\s*([A-Z]{0,4}[-/ ]?\d{1,7}(?:\s?\/\s?[A-Z0-9.]{1,10})?)/i.exec(text);
  const tail = m ? text.slice(m.index, m.index + 120) : text;
  const d = /(\d{1,2})[./-](\d{1,2})[./-](20\d{2})/.exec(tail);
  const iso = d ? `${d[3]}-${d[2]!.padStart(2, '0')}-${d[1]!.padStart(2, '0')}` : null;
  // „1234/30.12.2026”: după bară este data, nu o parte din număr.
  const no = m?.[1]?.replace(/\s/g, '').replace(/\/\d{1,2}\.(\d.*)?$/, '').replace(/[.,]$/, '') || null;
  return { no, date: iso && !Number.isNaN(Date.parse(iso)) ? iso : null };
}
const MONTHS = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
/** Termenul până la care instituția spune că remediază problema. Doar o sugestie, confirmată de cetățean. */
export function extractFixDate(text: string, today = new Date().toISOString().slice(0, 10)): string | null {
  for (const m of text.matchAll(/(?:p[âa]n[ăa]\s+(?:la|[îi]n)(?:\s+data\s+de)?|termen(?:ul)?(?:\s+(?:de|estimat|limit[ăa])[\p{L}\s]{0,30})?\s*:?|(?:finaliza|remedia|executa|repara)[\p{L}\s]{0,40}?(?:la|[îi]n)(?:\s+data\s+de)?)\s*(\d{1,2})(?:[./-](\d{1,2})[./-]|\s+(\p{L}+)\s+)(20\d{2})/giu)) {
    const month = m[2] ? +m[2] : MONTHS.indexOf(m[3]!.toLowerCase()) + 1; if (month < 1 || month > 12) continue;
    const iso = `${m[4]}-${String(month).padStart(2, '0')}-${m[1]!.padStart(2, '0')}`; if (!Number.isNaN(Date.parse(iso)) && iso >= today) return iso;
  }
  return null;
}
/** Ascunde datele personale înainte ca cetățeanul să verifice textul pe care vrea să îl publice. Baza de date repetă verificarea. */
export function redact(text: string, who: { name?: string; address?: string; email?: string; phone?: string | null }): string {
  const X = '[eliminat]', esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); let s = text;
  if (who.address) s = s.replace(new RegExp(esc(who.address), 'gi'), X);
  for (const w of (who.name ?? '').split(/[\s-]+/).filter((n) => n.length >= 3)) s = s.replace(new RegExp(`(?<![\\p{L}])${esc(w)}\\p{L}{0,3}(?![\\p{L}])`, 'giu'), X);
  return s.replace(/[\w.%+-]+@[\w.-]+\.[a-z]{2,}/gi, X).replace(/(?<!\d)[1-9]\d{12}(?!\d)/g, X).replace(/(?<!\d)(?:\+?40|0)[\s.\-/]?\d(?:[\s.\-/]?\d){8}(?!\d)/g, X)
    .replace(/\b(?:B[ -]?\d{2,3}|[A-Z]{2}[ -]?\d{2})[ -]?[A-Z]{3}\b/g, X).replace(/\b(dl|dna|d-na|dnei|dlui|domnul(?:ui)?|doamn[aăe]i?)\.?[ \t]+\p{Lu}[\p{L}-]+(?:[ \t]+\p{Lu}[\p{L}-]+){0,2}/gu, (_m, t: string) => `${t} ${X}`).replace(/\[eliminat\](?:[ \t,]*\[eliminat\])+/g, X).trim();
}
export const PETITION_ADDRESS = /petitii\+(hd360-\d{6})-([a-f0-9]{10})@/i;
