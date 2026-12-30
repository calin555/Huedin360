import type { Metadata } from 'next';
import { Legal, operator } from '@/components/Legal';

export const metadata: Metadata = { title: 'Politica de confidențialitate' };
export default function Privacy() {
  return <Legal title="Politica de confidențialitate"><p>Operatorul datelor este {operator.name ?? '[nume operator]'}, {operator.address ?? '[adresă]'}, {operator.email ?? '[email]'}.</p>
    <h2>Ce date folosim și de ce</h2><ul><li>Emailul: pentru autentificare. Nu este afișat public.</li><li>Numele afișat: îl alegi tu și poate fi un pseudonim. Îl poți ascunde la fiecare sesizare.</li><li>Sesizări, fotografii, comentarii, voturi: pentru funcționarea platformei. Sesizările și comentariile sunt publice, voturile apar doar ca număr.</li><li>Locația: numai cu permisiunea ta, ca să plasezi sesizarea sau alerta. Nu urmărim deplasările.</li><li>Numele, adresa și emailul din petiție: numai dacă ceri transmiterea oficială. Sunt păstrate criptat, ajung numai la instituțiile alese de tine și se șterg după cel mult 3 ani. La o petiție comună, lista semnatarilor este trimisă instituției, dar nu este publicată.</li><li>Un cod derivat din adresa IP: păstrat cel mult câteva zile, contra abuzurilor.</li></ul>
    <h2>Temeiul legal</h2><p>Executarea serviciului cerut de tine, consimțământul pentru locație, notificări și petiții, respectiv interesul legitim pentru securitate și moderare.</p>
    <h2>Fotografiile</h2><p>Ștergem automat coordonatele și datele telefonului din fișiere. Estompează fețele și numerele de înmatriculare înainte de publicare. Poți cere oricând retragerea unei imagini în care apari.</p>
    <h2>Cine primește datele</h2><p>Furnizorii tehnici care găzduiesc baza de date, aplicația, emailul și harta, precum și instituția căreia îi trimiți o petiție. Dacă modulul AI este pornit, fotografia este trimisă furnizorului AI doar când apeși butonul de sugestie.</p>
    <h2>Cât timp le păstrăm</h2><p>Datele contului, până îl ștergi. Sesizările publicate rămân după ștergerea contului, fără legătură cu tine, pentru că documentează o problemă publică.</p>
    <h2>Drepturile tale</h2><p>Din Profil îți poți descărca datele și șterge contul. Ai și drept la rectificare, restricționare și opoziție, precum și dreptul de a depune plângere la Autoritatea Națională de Supraveghere a Prelucrării Datelor cu Caracter Personal.</p>
    <h2>Cookie-uri</h2><p>Folosim numai cookie-uri necesare: sesiunea și limba aleasă. Nu folosim publicitate și nici urmărire.</p></Legal>;
}
