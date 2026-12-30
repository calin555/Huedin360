import type { Report } from '../types';

export interface PlanRecipient { institution_id: string; name: string; role: 'primary' | 'secondary'; reason: string; certainty: 'high' | 'medium' | 'low'; legal: string | null; legal_summary: string | null; legal_url: string | null; address: string | null; email: string | null; email_source: string | null; email_verified_on: string | null; form: string | null; already: boolean; others: number }
export interface Plan { recipients: PlanRecipient[]; road_dependent: boolean; road: { ref: string | null; name: string | null; road_class: string; administrator: string; certainty: string; explanation: string } | null; needs_verification: boolean; mode: 'sandbox' | 'live' }

/** Solicitări concrete pe categorii. Text neutru, fără acuzații și fără articole de lege care nu sunt în registru. */
const REQUESTS: Record<string, string> = {
  pothole: 'repararea carosabilului și semnalizarea pericolului până la remediere', road_damage: 'verificarea stării drumului și includerea lui în programul de reparații', sidewalk: 'repararea trotuarului',
  manhole: 'asigurarea de urgență a locului și montarea sau repararea capacului', stray_dogs: 'preluarea câinilor de către serviciul specializat și comunicarea măsurilor luate', dangerous_animals: 'verificarea situației și luarea măsurilor de siguranță',
  lighting: 'repararea iluminatului public', dumping: 'ridicarea deșeurilor și verificarea locului', full_bins: 'golirea containerelor și verificarea programului de colectare', water_leak: 'localizarea și repararea pierderii de apă', sewer: 'desfundarea și verificarea rețelei de canalizare',
  flood: 'evacuarea apei și identificarea cauzei', dangerous_tree: 'evaluarea arborelui și înlăturarea pericolului', parking: 'verificarea situației și aplicarea măsurilor legale', abandoned_car: 'identificarea situației vehiculului și ridicarea lui, dacă sunt îndeplinite condițiile legale',
  traffic_sign: 'înlocuirea sau repararea indicatorului', crosswalk: 'verificarea trecerii de pietoni și refacerea marcajelor, a semnalizării și a iluminatului, după caz', snow: 'deszăpezirea și tratarea antiderapantă', noise: 'verificarea sursei de zgomot', building: 'verificarea clădirii și asigurarea zonei',
  playground: 'repararea sau închiderea temporară a echipamentelor periculoase', green_space: 'întreținerea spațiului verde', accessibility: 'eliminarea obstacolului și asigurarea accesului', other: 'verificarea și remedierea situației',
};
export function compose(r: Report, x: Pick<PlanRecipient, 'reason' | 'legal' | 'role'>, followup?: { registration_no: string; registered_on: string; due_on: string }) {
  const place = [r.street, r.category_ro.toLowerCase()].filter(Boolean).join(', ');
  const ask = REQUESTS[r.category] ?? REQUESTS.other!;
  if (followup) return {
    subject: `Revenire la petiția nr. ${followup.registration_no}: ${place}`.slice(0, 200),
    body: `Revin la petiția înregistrată la instituția dumneavoastră cu nr. ${followup.registration_no} din ${followup.registered_on}, privind: ${r.description}\n\nPotrivit OG nr. 27/2002, art. 8, răspunsul se comunică în 30 de zile de la înregistrare. Termenul calculat de mine a expirat la ${followup.due_on}, iar până la data prezentei nu am primit răspunsul.\n\nVă rog să îmi comunicați:\n1. stadiul de soluționare a petiției;\n2. răspunsul scris, cu temeiul legal al soluției;\n3. dacă termenul a fost prelungit sau petiția a fost redirecționată, data și instituția competentă.\n\nDacă răspunsul a fost deja trimis, vă rog să îl retransmiteți.`,
  };
  return {
    subject: `Petiție: ${place}`.slice(0, 200),
    body: `Vă aduc la cunoștință următoarea problemă:\n\n${r.description}\n\nMă adresez instituției dumneavoastră din următorul motiv: ${x.reason}${x.legal ? ` Temei: ${x.legal}.` : ''}\n\nVă solicit:\n1. ${ask};\n2. comunicarea numărului și a datei de înregistrare a petiției;\n3. un răspuns scris în termenul prevăzut de OG nr. 27/2002, cu măsurile luate și termenul estimat de remediere.\n\nDacă soluționarea nu intră în competența dumneavoastră, vă rog să trimiteți petiția instituției competente și să mă înștiințați, potrivit art. 6^1 din OG nr. 27/2002.`,
  };
}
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
