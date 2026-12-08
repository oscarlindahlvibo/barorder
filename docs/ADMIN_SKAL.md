# Admin-skal i personalappen

Admin-skalet öppnas på `#/admin` (exempelvis `/#/admin/sponsorer`). Det är grunden för appens gemensamma administration av eventet och hemsidan. Befintliga skärmar finns kvar på den vanliga ingången. Endast monteringen i `src/main.tsx` har ändrats utanför den nya admin-koden.

## Inloggning och session

- Separat, typad Supabase-klient i `src/admin/data/client.ts`. Befintliga `VITE_SUPABASE_URL` och `VITE_SUPABASE_ANON_KEY` används. Endast publik anon-nyckel får finnas i frontend. Saknad konfiguration ger ett tydligt meddelande; admin har inget demoläge.
- E-post och lösenord via Supabase Auth. Ingen registrering eller automatisk rolltilldelning.
- Hela admin-skalet kräver AAL2. Detta är ett avsiktligt striktare UI-krav än foundation, där exempelvis planerarrollen tillåts på AAL1. Personalappens nuvarande ingång påverkas inte.
- Befintlig verifierad TOTP-faktor används. Om den saknas kan användaren aktivera en autentiseringsapp med QR-kod eller manuell nyckel och verifiera en sexsiffrig kod. Övergivna, overifierade TOTP-faktorer rensas när aktivering uttryckligen startas igen. Verifierade faktorer tas aldrig bort av skalet.
- Session sparas under `truckmeet-admin-auth`, återställs vid start och förnyas av Supabase SDK. Auth-händelser kontrollerar AAL igen. Kontobyte, MFA-kontroll, utloggning och tokenbyte stänger den skyddade arbetsytan under kontrollen.
- Utloggning avslutar den lokala sessionen. Saknad autentiseringsapp återställs av operatör efter identitetskontroll; skalet har ingen återställningsgenväg.
- `EntryRouter` laddar admin och den äldre appen separat. Den äldre appens provider, PIN-inloggning, demoklient och push-registrering monteras inte när admin öppnas direkt.

## Behörigheter och event

`usePermissions(eventId)` anropar `client.schema('core').rpc('my_permissions', { p_event_id: eventId })`. Utan event skickas inga parametrar, vilket betyder endast globala tilldelningar. Funktionen finns i `202612080000_core_foundation.sql`; ingen ny SQL eller migration behövs.

Foundation filtrerar efter aktiv profil, giltighetstid, återkallad tilldelning, event och JWT:s AAL. `*` ger tillträde till alla moduler. Övriga nycklar matchas exakt. Tom lista, laddning och fel ger inget tillträde. Föråldrade svar från tidigare konto/event ignoreras. Behörigheter läses om efter tokenbyte, fönsterfokus, manuellt återförsök och var 60:e sekund. Databasens RLS gäller omedelbart även mellan UI-kontrollerna.

Event hämtas från `core.events` med dess RLS. Aktuellt synligt event väljs först, annars det senaste. Användaren kan byta event i sidhuvudet. Om inga event är synliga visas en tomvy. Ett dolt utkast kan bara visas om RLS ger användaren åtkomst till just det eventet.

Menyn och direktlänkarnas `RouteGuard` använder samma moduldefinitioner:

| Menypost | Minst en av följande behörigheter |
| --- | --- |
| Översikt | Någon av de övriga modulernas ingångsbehörigheter |
| Sponsorer | `sponsor.read` |
| Program | `planning.read`, `event.manage` |
| Funktionärer & schema | `staff.schedule.read`, `staff.ledger.read` |
| Biljetter | `ticketing.read` |
| Innehåll/hemsida | `cms.read` |
| Bar & kök | `bar.request.read`, `bar.request.create`, `bar.kitchen.read`, `bar.kitchen.write`, `bar.products.write` |
| Inställningar | `event.manage`, `users.read`, `users.manage`, `roles.manage`, `devices.manage` |

Klientens meny och route-skydd är UI-logik. Läsningar och ändringar auktoriseras genom `core.has_permission` i RLS. Anonyma besökare ska bara läsa `pub`-vyer. Inga verksamhetsdata hämtas innan sessionen är verifierad.

## Modulvyer och datalager

[Sponsor-CRM](ADMIN_SPONSORER.md) är anslutet på `/#/admin/sponsorer` och använder sponsor-CRM-migrationen ovanpå foundation. Pipeline, företagsregister, uppföljningar och webbpublicering följer det valda eventet. Okända adresser får en sida med länk till översikten.

Innehåll/hemsida och köksdelen av Bar & kök visar ett begränsat underlag från `cms.news_articles` respektive `bar.kitchen_orders`. För köksunderlaget krävs `bar.kitchen.read`. Antalet gäller valt event, inkluderar inte globala nyheter och är begränsat till 50 med en extra rad för att upptäcka fler. Övriga arbetsvyer visar vänteläge tills de har anslutits.

`repository(client, schema).list(table, options)` i `src/admin/data/` är ett generiskt läsgränssnitt med schema- och tabellkontroll och typade rader. Det stödjer eventfilter, gräns och avbrytning med `AbortSignal`.

```ts
const articles = await repository(client, 'cms').list('news_articles', {
  eventId,
  signal: controller.signal,
  limit: 51,
});
```

`sponsorRepository(client, eventId)` hanterar sponsormodulens eventbundna läsningar, skrivningar, RPC-anrop och Storage. `database.types.ts` beskriver använda tabeller och RPC-signaturer i foundation och sponsor-CRM. Typerna är framtagna från migrationerna utan Supabase CLI. RLS och kolumngrants styrs i databasen. Heltal av typen bigint representeras som number enligt klientens JSON-avkodning.

## Mobil och utseende

Egen mörk CSS, flexibel layout och utfällbar mobilmeny under 760 px. Formulär har etiketter, status/fel annonseras, aktiv meny markeras och knappar har minst 44 px höjd. Fokusmarkering, hopplänk och safe-area-marginaler ingår för Capacitor. Inga nya runtime-beroenden har införts.

## Verifiering

Kör från repots rot:

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

Vitest och jsdom är enbart utvecklingsberoenden och installerades från lokal npm-cache utan nätverkskontakt. Testerna kör riktiga React-hooks och komponenter i jsdom med mockad Supabase-klient. Skalets 26 testfall omfattar exakta rättigheter/wildcard, eventscope, tomma svar, nätverks-/RPC-fel, återförsök, konto-/tokenbyte, utloggning, MFA, sena svar, periodisk omläsning, direktlänkar och sessionsåterställning.

Verifierat lokalt:

- Typecheck, lint, Vitest och produktionsbuild passerar. Se även [verifieringen för Sponsor-CRM](ADMIN_SPONSORER.md#verifiering).
- Lint har en befintlig Fast Refresh-varning i `src/lib/store.tsx`.
- Build ger en befintlig varning om gammal Browserslist-data. Build har även provats med en uttryckligen fiktiv lokal Supabase-adress/anon-nyckel, så att den konfigurerade Auth-koden bundlas. Själva builden anropar ingen backend.
- Inga ändringar i `supabase/`, inga databaser eller hemligheter har lästs/ändrats och inga externa tjänster har kontaktats. Ingen ny databaskod behöver PGlite-valideras i detta jobb.

Inte verifierat: riktig e-post/lösenordsinloggning, TOTP-registrering/verifiering mot en lokal Auth-server, faktisk RLS/PostgREST-integration, fullständig visuell/tillgänglighetsgranskning och körning på fysisk Capacitor-enhet. Docker saknas. Inga tester mot riktig databas har gjorts.

## Återstående integration

Operatören behöver en separat lokal Supabase med foundation och tillämpliga modulmigrationer, exponerade adminscheman i Data API, aktiverad TOTP och ett tilldelat testkonto. Där ska hela inloggningsflödet, eventscope och RLS verifieras före driftsättning. Migreringen av det gamla systemets PIN-flöde ingår i en separat etapp.

Öppna frågor för nästa etapp: om även planerare/personal ska använda admin-skalet på AAL1, hur den gamla personalinloggningen migreras och i vilken ordning de återstående modulvyerna kopplas in. Inget av detta blockerar det isolerade skalet.
