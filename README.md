# Huedin360

Platformă civică multi-oraș: hartă de sesizări, confirmări, petiții oficiale, alerte, idei, sondaje, investiții și statistici publice. Orașul pilot este Huedin; celelalte se adaugă din administrare.

## Starea verificării

| Ce | Cum a fost verificat |
|---|---|
| Migrații, RLS, roluri, separarea orașelor | 108 teste, rulate în CI pe PostGIS real |
| PDF, CSV, Excel, curățarea MP4, URL-uri, traduceri | 18 teste unitare |
| Raportare, duplicate, comentarii, contestare, vot, abonare, administrare | rulate în Chromium peste baza locală, cu Next.js, clientul Supabase și Leaflet **înlocuite de imitații de test** |
| Autentificarea: PKCE, cererea către Google, linkul pe email, sesiunea, ștergerea contului | `e2e/auth.spec.ts`, în CI, cu Supabase real pornit local. Pasul din interiorul Google se verifică manual, după configurare |
| `npm install`, verificarea de tipuri, `next build` | trec în CI |
| Tile-uri și gruparea markerelor, email prin Resend, push, realtime, modulul AI, codul QR, imaginile Open Graph | integrate, **neverificate** cu serviciile reale |

## Feedback vizual

Un singur sistem, global. Un buton nou îl primește fără cod în plus.

- `components/Button.tsx`: butonul folosit peste tot. Se blochează și arată rotitorul cât timp operațiunea pornită din el este în curs. Linkurile cu aspect de buton folosesc `buttonVariants`, elementele apăsabile clasa `tap`.
- `useAction` din `components/client.ts`: `doing('op.x', 'ok.x')(async () => …)` afișează mesajul de așteptare, apoi confirmarea numai dacă funcția s-a încheiat, adică după răspunsul serverului. Eroarea apare ca mesaj clar. Mesajele `op.*` și `ok.*` sunt în `lib/i18n/messages.ts`, în ambele limbi.
- `components/Feedback.tsx`: apăsare, undă, vibrație, notificări, bara de progres și scheletul paginii următoare. `go(router, url)` înlocuiește `router.push`.
- Nu există fișiere `loading.tsx`: streamingul ar trimite HTTP 200 și pentru pagini inexistente. Scheletul se afișează din client.
- Animațiile durează 150–250 ms și se opresc la `prefers-reduced-motion`. Safari pe iPhone nu permite vibrația.
- Semnul din `components/Logo.tsx` este repetat în `public/icons`, `public/offline.html` și `lib/petitions/mark.ts` (pentru PDF).

## Pornire

Ai nevoie de Node 22+ și un proiect Supabase nou, separat de alte aplicații.

1. `npm install`, apoi păstrează `package-lock.json` în repository.
2. Copiază `.env.example` în `.env.local` și completează secțiunea „Obligatorii” din Supabase, Project Settings, API Keys.
3. Aplică migrațiile: `npx supabase link --project-ref <ref>` și `npx supabase db push`.
4. În Supabase, Authentication:
   - URL Configuration: Site URL = adresa aplicației; Redirect URLs = `<adresa>/auth/callback**`.
   - Email Templates, Magic Link: păstrează linkul și adaugă codul, `Codul tău: {{ .Token }}`. Codul e necesar celor care deschid emailul în alt browser.
   - SMTP propriu. Serverul implicit Supabase este limitat și nepotrivit pentru public.
5. `npm run dev`. Intră o dată în cont, apoi: `node --env-file=.env.local --import tsx scripts/make-admin.ts email@exemplu.ro`.
6. Limita administrativă: găsește relația orașului pe openstreetmap.org, verific-o, apoi `node --env-file=.env.local --import tsx scripts/import-boundary.ts huedin <id>`. Alternativ, lipește GeoJSON în Administrare, Limite și zone. Până atunci se acceptă sesizări pe o rază de 15 km.
7. Administrare: adaugă instituțiile cu emailurile lor publice, apoi regulile „Cine răspunde de ce”.

## Servicii externe

| Serviciu | Variabile | Fără el |
|---|---|---|
| Tile-uri de hartă | `NEXT_PUBLIC_TILE_URL`, `NEXT_PUBLIC_TILE_ATTRIBUTION` | se folosește serverul public OSM, acceptabil doar pentru dezvoltare |
| Căutare adrese | `GEOCODER_URL` | se folosește Nominatim public, cu trafic mic |
| Email pentru petiții | `RESEND_API_KEY`, `EMAIL_FROM` | petiția se poate previzualiza și salva, dar nu se trimite |
| Răspunsuri prin email | `INBOUND_DOMAIN`, `RESEND_WEBHOOK_SECRET` | cetățeanul încarcă manual răspunsul |
| Push | cheile VAPID, `CRON_SECRET` | notificările apar doar în Profil |
| AI | `AI_ENABLED=true`, `AI_API_KEY` | butonul de sugestie nu apare; petițiile se redactează din textele verificate, fără AI |

Coada de push se golește la `GET /api/cron/push`, cu antetul `Authorization: Bearer CRON_SECRET`. Cu Supabase (extensiile `pg_cron` și `pg_net`):

```sql
select cron.schedule('push', '* * * * *', $$ select net.http_get('https://DOMENIU/api/cron/push', headers := '{"Authorization":"Bearer SECRET"}'::jsonb) $$);
```

## Deployment

Vercel sau orice gazdă Node 22: variabilele din `.env.example`, `npm run build`, `npm start`. În spatele altui proxy decât Vercel, asigură-te că acesta suprascrie `x-real-ip`; de el depinde limitarea pe IP. Înainte de lansare, completează `NEXT_PUBLIC_OPERATOR_*` și cere unui jurist să verifice paginile legale.

**Backup:** planul Supabase Pro include copii zilnice; Point in Time Recovery este opțional. Copiile bazei nu includ fișierele din Storage, deci salvează separat bucket-ul `media`. Testează o restaurare într-un proiect separat înainte de lansare.

Producție: https://www.huedin360.ro (`huedin360.ro` redirecționează acolo; DNS la Vercel).

## Autentificare cu Google

Butonul apare singur, în cel mult un minut, după ce Google este activat în Supabase. Nu sunt necesare variabile noi pe server: Client Secret stă numai în Supabase.

1. **Google Cloud Console → Google Auth Platform**
   - Branding: numele aplicației, email de asistență, pagina principală, `/confidentialitate`, `/termeni`, domeniul autorizat.
   - Audience: External, apoi „Publish app” (în Testing intră numai utilizatorii adăugați manual).
   - Data Access: numai `openid`, `userinfo.email`, `userinfo.profile`.
   - Clients → Create client → Web application. Authorized JavaScript origins: `https://DOMENIU`. Authorized redirect URIs: `https://<ref>.supabase.co/auth/v1/callback`.
2. **Supabase → Authentication → Sign In / Providers → Google**: activează, lipește Client ID și Client Secret.
3. **Supabase → Authentication → URL Configuration**: Site URL `https://DOMENIU`, Redirect URLs `https://DOMENIU/auth/callback**`.
4. La schimbarea domeniului: actualizează `NEXT_PUBLIC_SITE_URL`, originile din Google și URL-urile din Supabase.

Decizii: numele din Google este privat și nu devine numele afișat; în petiție este doar o sugestie pe care cetățeanul o confirmă. Un cont creat prin email și unul Google cu aceeași adresă confirmată sunt unite de Supabase. Rolurile stau în `user_roles`, niciodată în metadatele contului. Cookie-urile sesiunii nu sunt HttpOnly, pentru că le folosește clientul Supabase din browser; protecția este CSP cu nonce, `Secure` și `SameSite=Lax`. Datele pentru petiții (`citizen_details`) sunt criptate și se citesc numai de titular.

## Petiții inteligente

Flux: sesizare → drumul din OpenStreetMap → reguli → „Generează petiție oficială” → document editabil pe fiecare instituție → previzualizare și PDF → aprobare → email → „Petițiile mele” → număr de înregistrare → termen → răspuns.

- **Generatorul** (`lib/petitions/knowledge.ts`, `content.ts`) are obiect, context, riscuri și solicitări pe categorie și tip de instituție. AI-ul (`ai.ts`) este opțional și rescrie numai situația, riscurile și solicitările. Nu primește date personale. Textul care conține legi, cifre, fapte sau acuzații fără acoperire este înlocuit cu varianta verificată.
- **Temeiul legal** vine numai din `legal_references`, prin `category_legal` și `routing_rules`. Articolul este citat doar dacă textul lui a fost găsit într-o sursă oficială; altfel se citează actul. Legea nr. 50/1991 (`l50_1`, `l50_27`) este inactivă până la confirmarea că este în vigoare: Administrare, Temeiuri.
- **Compartimentele** sunt propuneri pe baza organigramei publice, editabile în document și în Administrare, Reguli.
- **Statusuri.** Termenul pornește de la data înregistrării oficiale. „Nesoluționată” o poate marca numai petiționarul. Revenirea se pregătește singură după termen, dar pleacă doar la aprobarea petiționarului, o dată la 30 de zile.
- **Ciornele** (`petition_drafts`) nu conțin nume, adresă, email sau telefon.
- **Mod de test implicit.** Emailul ajunge numai la petiționar. Transmiterea reală cere două lucruri: Administrare, „Mod petiții” = real și `PETITIONS_LIVE_ALLOWED=true` pe server. O petiție creată în test nu devine niciodată reală.
- **Registrul** (`institutions`, `institution_contacts`) păstrează competențele, aria, sursa oficială și data verificării. Un email este folosit numai dacă este confirmat pentru petiții, verificat în ultimul an și nerespins de server. Un bounce real îl oprește automat și anunță administratorul; o nouă dată de verificare îl reactivează.
- **Instituții fără email confirmat.** Nu se inventează adrese. Documentul se generează cu loc de semnătură (`channel = 'self'`), petiționarul îl depune prin formularul oficial sau la registratură și notează data.
- **Modalități de depunere.** Fiecare instituție are trei comutatoare în Administrare: email (numai la adresa confirmată), formular oficial, PDF pentru depunere fizică. Petiționarul alege dintre cele disponibile. Deschiderea formularului nu schimbă statusul; numai confirmarea lui (`/api/petitions/[number]/filed`), cu număr și dovadă opționale.
- **Tipul documentului** (`institutions.regime`): `authority` = petiție, `consumer` = reclamație la ANPC, cere numele firmei, `operator` = reclamație la prestator, fără OG 27/2002 și fără termenul de 30 de zile.
- **Documente justificative** (`pending_attachments`): private, cel mult 5 fișiere și 8 MB, trec în petiție la aprobare; cele abandonate se șterg după 7 zile.
- **Matricea** (`routing_rules`) se editează din Administrare. Pentru fiecare categorie și administrator de drum: instituție, rol, certitudine, compartiment. Numai destinatarii principali siguri sunt bifați implicit. Drum necunoscut înseamnă alegere manuală.
- **Etape.** Aplicația nu deduce rezolvarea din răspuns: `answered` nu schimbă statusul sesizării. `fix_confirmed` și `reopened` aparțin numai petiționarului.
- **Transparență** (`/{oraș}/transparenta`). Intră numai petiții reale acceptate de furnizorul de email sau depuse de petiționar și înregistrate oficial.
- **Drumul:** `lib/petitions/road.ts` separă clasa de administrator. Pentru un municipiu, bifează „Este municipiu” la oraș.
- **Identitatea** este criptată cu o cheie din Supabase Vault și se șterge după `retention_days`.
- **Email:** în Resend verifică domeniul și adaugă înregistrările SPF, DKIM și DMARC afișate. Webhook: `/api/webhooks/resend`, evenimentele `email.delivered`, `email.bounced`, `email.received`. Pentru răspunsuri, un subdomeniu separat cu MX către Resend.
- **Termene:** 30 de zile calendaristice de la data înregistrării. Prelungirea și redirecționarea se introduc de cetățean sau instituție. Verificarea zilnică: `/api/cron/daily` (`vercel.json`).
- **Portalul primăriei:** creează contul, acordă rolul „Reprezentant instituție”, bifează instituția ca verificată. Se intră la `/institutie`.

Neimplementat: rescrierea textelor și rezumatul răspunsurilor cu AI, escaladarea la o instituție de control (temeiul trebuie stabilit de un jurist), API pentru registratura primăriei (nu există unul public), completarea automată a formularului primăriei (are CAPTCHA; textul se copiază).

## Teste

`npm test`, `npm run test:db` (cere PostgreSQL cu PostGIS și variabilele `PG*`), `npm run typecheck`, `npm run test:e2e` (după `npm run build`, cu o bază configurată).

## Decizii de arhitectură

- **Cetățenii scriu numai prin funcții SQL** (`create_report`, `toggle_vote`…), care validează, limitează ritmul și verifică orașul. Tabelele nu acceptă scrieri directe. Administrarea scrie în tabele sub RLS.
- **„Transmisă” este imposibilă fără dovadă.** Un trigger cere o transmitere reușită: ID-ul mesajului de la furnizorul de email sau o dovadă introdusă de administrator.
- **Petiția cere identitatea.** OG 27/2002, art. 7: petițiile fără date de identificare se clasează. Datele merg la instituție și sunt vizibile doar petiționarului și administratorului orașului.
- **`author_id` nu este citibil prin API**, nici pentru sesizările cu nume ascuns.
- **Fișierele:** imaginile sunt re-encodate pe server, fără EXIF. Videoclipurile trec printr-o carantină privată, unde se șterg cutiile de metadate. Se acceptă MP4 și MOV.
- **Fețe și numere de înmatriculare:** estompare manuală, pe telefon, înainte de încărcare.
- **Punctele** se acordă când o problemă este confirmată sau rezolvată, nu pentru numărul de sesizări. Se retrag la respingere.
- **Raportul săptămânal** se calculează la cerere, din date reale, la un link stabil.
- **Limbi:** `lib/i18n/messages.ts`. Traducerea maghiară trebuie revizuită de un vorbitor nativ.

## Neimplementat încă

- AI: estomparea automată, traducerea conținutului, moderarea automată, duplicate din imagini. Există sugestia de categorie și descriere.
- Configurarea notificărilor din panoul de administrare.
- Trimiterea automată a raportului săptămânal (pagina există și se poate distribui).
- Hartă separată pentru investiții (proiectele sunt în listă, cu coordonate în baza de date).
- Desenarea zonelor pe hartă în administrare; acum se lipește GeoJSON.
- Trimiterea sesizărilor fără conexiune. Drafturile se păstrează pe telefon.
