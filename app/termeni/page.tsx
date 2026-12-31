import type { Metadata } from 'next';
import { Legal, operator } from '@/components/Legal';

export const metadata: Metadata = { title: 'Termeni și condiții' };
export default function Terms() {
  return <Legal title="Termeni și condiții"><p>Platforma este administrată de {operator.name ?? '[nume operator]'}. Este independentă și nu este un serviciu al primăriei, dacă nu se precizează altfel.</p>
    <h2>Nu este un serviciu de urgență</h2><p>Pentru pericole imediate sună la 112.</p>
    <h2>Ce poți publica</h2><ul><li>Probleme reale, din spațiul public, descrise factual.</li><li>Fotografii făcute de tine sau pe care ai dreptul să le folosești.</li></ul>
    <h2>Ce nu este permis</h2><ul><li>Acuzații nefondate, insulte, hărțuire sau amenințări.</li><li>Nume de persoane private, telefoane, adrese de domiciliu, numere de înmatriculare.</li><li>Sesizări false, publicitate, conturi multiple pentru voturi.</li></ul>
    <h2>Transmiterea către instituții</h2><p>Publicarea unei sesizări nu înseamnă depunerea unei petiții. Petiția se transmite numai când completezi datele tale și confirmi trimiterea. Statusul „Transmisă” apare doar cu o dovadă de transmitere. Platforma nu garantează un răspuns sau o intervenție.</p>
    <h2>Voturi și sondaje</h2><p>Au caracter consultativ, dacă nu este anunțat un parteneriat oficial.</p>
    <h2>Moderare</h2><p>Conținutul care încalcă regulile poate fi ascuns, iar contul suspendat. Poți raporta orice conținut și poți contesta o decizie scriind la {operator.email || 'adresa de contact, care va fi afișată aici după activare'}.</p></Legal>;
}
