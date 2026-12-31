import type { Report, ReportDetail } from '../types';
import { fmtDate } from '../util';
import { topicOf, type InstitutionKind } from './knowledge';

export interface LegalRef { key: string; citation: string; summary: string; url: string }
/** Conținutul pe care îl poate modifica cetățeanul. Temeiurile sunt chei din registru, niciodată text liber. */
export interface PetitionContent { object: string; department: string; situation: string; risks: string[]; legal: string[]; requests: string[]; ai?: boolean }
export interface OriginalPetition { number: string; registration_no: string; registered_on: string; due_on: string; sent_on: string | null; object: string; body: string }
/** Forma salvată: temeiurile sunt rezolvate din registru la data redactării. */
export type StoredDoc = Omit<PetitionContent, 'legal'> & { legal: LegalRef[]; original?: OriginalPetition };
export interface DocRecipient { name: string; kind?: string; department?: string | null; reason: string; legals?: LegalRef[] }

export const DEFAULT_DEPARTMENT = 'Registratură, pentru repartizare la compartimentul competent';
const sentence = (s: string) => { const t = s.trim().replace(/\s+/g, ' '); return t && !/[.!?…]$/.test(t) ? `${t}.` : t; };
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1), cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Explicațiile de rutare sunt scrise pentru cetățean; în document rămân numai afirmațiile certe, fără sfaturi și presupuneri. */
const formalReason = (s: string) => { const kept = s.split(/(?<=\.)\s+/).filter((x) => !/^(alege|dacă)\b|nu a putut|probabil|aparențe|\bpoate\b|\bpot\b/i.test(x)).map(sentence).join(' '); return kept && `${kept} `; };
export const placeOf = (r: Pick<Report, 'street'>, city: { name: string; county: string }) => `${r.street ? `${r.street}, ` : ''}${city.name}, județul ${city.county}`;
/** Solicitările prezente în orice petiție; se adaugă după cele specifice problemei. */
export const COMMON_REQUESTS = ['comunicarea numărului și a datei de înregistrare a prezentei petiții', 'comunicarea măsurilor dispuse, a compartimentului responsabil și a termenului estimat de soluționare', 'transmiterea unui răspuns scris și motivat, cu indicarea temeiului legal al soluției adoptate'];

export function draftContent(r: Report & Partial<Pick<ReportDetail, 'media'>>, x: DocRecipient, city: { name: string; county: string }, details = ''): PetitionContent {
  const t = topicOf(r.category), photos = r.media?.filter((m) => m.kind === 'image').length ?? 0, kind = (x.kind ?? 'other') as InstitutionKind;
  const said = r.description.trim().replace(/\s+/g, ' ').replace(/[„”"]/g, ''), extra = details.trim();
  const facts = [
    `Prin prezenta vă aduc la cunoștință o situație constatată la locația ${placeOf(r, city)}, privind ${t.object}. Descrierea petiționarului este următoarea: „${said.replace(/[.\s]+$/, '')}”.`,
    ...(extra ? [`Petiționarul face următoarele precizări suplimentare: ${sentence(extra)}`] : []),
    `${t.context} Amploarea situației, cauzele și măsurile potrivite pot fi stabilite numai prin constatare directă, de către personalul de specialitate, motiv pentru care verificarea la fața locului este necesară înainte de formularea unui răspuns.`,
    [`Situația a fost semnalată pe platforma civică Huedin360 la data de ${fmtDate(r.created_at, 'ro')}, în categoria „${r.category_ro}”.`,
      r.confirm_count > 0 ? (r.confirm_count === 1 ? 'Până la data redactării, existența ei a fost confirmată de încă o persoană.' : `Până la data redactării, existența ei a fost confirmată de alte ${r.confirm_count} persoane.`) : '',
      photos ? (photos === 1 ? 'Fotografia atașată sesizării este prezentată în anexă.' : `Cele ${photos} fotografii atașate sesizării sunt prezentate în anexă.`) : ''].filter(Boolean).join(' '),
    `Mă adresez instituției dumneavoastră în considerarea atribuțiilor care îi revin. ${formalReason(x.reason)}Solicit ca prezenta petiție să fie analizată pe fond, iar măsurile dispuse să îmi fie comunicate în scris.`,
  ];
  return { object: `${cap(t.object)}${r.street ? `, ${r.street}` : ''}, ${city.name}`.slice(0, 180), department: x.department || DEFAULT_DEPARTMENT, situation: facts.join('\n\n'), risks: [...t.risks], legal: (x.legals ?? []).map((l) => l.key), requests: [...(t.ask[kind] ?? t.ask.any), ...COMMON_REQUESTS] };
}
export function followupContent(o: OriginalPetition, department?: string | null): PetitionContent {
  return { object: `Revenire la petiția înregistrată cu nr. ${o.registration_no} din ${o.registered_on}`, department: department || DEFAULT_DEPARTMENT,
    situation: `Revin la petiția înregistrată la instituția dumneavoastră cu nr. ${o.registration_no} din ${o.registered_on}, având referința ${o.number} și obiectul: ${low(sentence(o.object))}\n\nTermenul legal de răspuns, calculat de la data înregistrării oficiale, s-a împlinit la ${o.due_on}. Până la data redactării prezentei nu am primit răspunsul instituției dumneavoastră.\n\nTextul integral al petiției inițiale este reprodus în anexă.`,
    risks: [], legal: [], requests: ['comunicarea de îndată a răspunsului la petiția inițială', 'comunicarea stadiului de soluționare și a măsurilor dispuse', 'comunicarea motivelor pentru care răspunsul nu a fost transmis în termen', 'dacă termenul a fost prelungit sau petiția a fost redirecționată, comunicarea actului, a datei și a instituției competente', 'retransmiterea răspunsului, dacă acesta a fost deja comunicat', 'transmiterea unui răspuns scris și motivat, cu indicarea temeiului legal al soluției adoptate'] };
}
export const DEADLINE_TEXT = 'Potrivit art. 8 din Ordonanța Guvernului nr. 27/2002 privind reglementarea activității de soluționare a petițiilor, răspunsul se comunică în termen de 30 de zile de la data înregistrării petiției. Termenul curge de la înregistrarea oficială, motiv pentru care solicit comunicarea numărului și a datei de înregistrare.';
export const REDIRECT_TEXT = 'Dacă soluționarea nu intră în competența instituției dumneavoastră, vă rog să trimiteți petiția autorității competente și să mă înștiințați, potrivit art. 6^1 din același act normativ.';
export const subjectOf = (d: { object: string }, followup: boolean) => (followup ? d.object : `Petiție privind ${low(d.object)}`).slice(0, 200);
/** Varianta text a documentului: apare în contul petiționarului și în portalul instituției. */
export function plainText(d: StoredDoc, place: string, gps: string): string {
  const list = (a: string[]) => a.map((s, i) => `${i + 1}. ${s.replace(/[.;\s]+$/, '')}${i === a.length - 1 ? '.' : ';'}`).join('\n'); let n = 0;
  const part = (title: string, body: string) => (body ? `${++n}. ${title.toUpperCase()}\n${body}` : '');
  return [`În atenția: ${d.department}`, part('Obiectul petiției', sentence(d.object)), part('Situația de fapt', d.situation), part('Localizarea', `${place}. Coordonate GPS: ${gps}.`), part('Riscuri potențiale', d.risks.length ? `În lipsa unei intervenții, situația poate conduce la:\n${list(d.risks)}` : ''),
    part('Temeiul legal', d.legal.map((l) => `${l.citation}: ${low(l.summary)}`).join('\n')), part('Solicitări', `Vă solicit:\n${list(d.requests)}`), part('Termenul de răspuns', `${DEADLINE_TEXT} ${REDIRECT_TEXT}`)].filter(Boolean).join('\n\n');
}

// ---------- Verificarea textelor propuse de AI ----------
const LAW = /\b(art\.?|articol\w*|alin\.?|alineat\w*|lit\.|lege[ai]?|legii|legilor|legislați\w*|o\.?u\.?g|o\.?g|h\.?g|ordonanț\w*|hotărâr\w*|cod(ul|ului)?\s+(penal|civil|rutier|administrativ|fiscal)|ordin(ul)?\s+nr|constituți\w*|directiv\w*|regulament\w*)(?![\p{L}])/iu;
/** Trimiterile generale, fără act normativ, sunt permise. */
const GENERIC_LAW = /(în condițiile legii|prevăzut\w* de lege)(?=\s*([,.;]|$))/giu;
const ACCUSE = /(neglijen|culp[aă]|vinov|infracți|corup|incompet|abuz|rea-credință|refuz|ignor|nepăsar|indiferen|complic)/iu;
const FACTS = /(a fost rănit|au fost răni|a murit|deces|victim|a fost mușcat|au fost mușca|accidentat\b|s-a produs un accident|au avut loc|a avut loc|de luni de zile|de ani de zile|de săptămâni|în repetate rânduri|de mai multe ori|martor)/iu;
const nums = (s: string) => s.match(/\d+(?:[.,]\d+)?/g) ?? [];
/** Întoarce motivul respingerii sau null. `source` conține tot ce știm sigur; cifrele și faptele care nu apar acolo sunt considerate inventate. */
export function aiProblem(text: string, source: string): string | null {
  if (LAW.test(text.replace(GENERIC_LAW, ''))) return 'lege'; if (ACCUSE.test(text) && !ACCUSE.test(source)) return 'acuzație'; if (FACTS.test(text) && !FACTS.test(source)) return 'fapt';
  const known = new Set(nums(source)); if (nums(text).some((n) => !known.has(n))) return 'cifră';
  return /https?:|@|<[a-z]/i.test(text) ? 'link' : null;
}
