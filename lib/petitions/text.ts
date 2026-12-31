import type { LegalRef } from './content';

export interface PlanRecipient { institution_id: string; name: string; kind: string; department: string | null; legals: LegalRef[]; role: 'primary' | 'secondary'; reason: string; certainty: 'high' | 'medium' | 'low'; legal: string | null; legal_summary: string | null; legal_url: string | null; address: string | null; email: string | null; email_source: string | null; email_verified_on: string | null; form: string | null; already: boolean; others: number }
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
export const PETITION_ADDRESS = /petitii\+(hd360-\d{6})-([a-f0-9]{10})@/i;
