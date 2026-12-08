# Biljetter och truckprofiler i admin

Modulerna ligger på `/#/admin/biljetter` respektive `/#/admin/truckar`. De följer admin-skalets Supabase Auth, TOTP, eventval, behörighetsuppdatering och RLS. Inga nya beroenden, databasmigrationer, klientinstanser eller hemligheter har införts.

## Underlag och avgränsning

Läst: fallback-repots `AGENTS.md`, `docs/proposals/00-oversikt.md`, `03-pretix-synk.md`, detta repos `docs/ADMIN_SKAL.md` samt `aseda-wt-db/supabase/migrations/202612080300_ticketing_pretix.sql`.

Pretix är sanningen för biljetter, betalning och incheckning. Admin läser de separata schemana `ticketing` och `truck`. Frontend uppdaterar aldrig order-/betalnings-/incheckningsfakta direkt. Skrivåtgärder använder endast befintliga auktoriserade RPC:er. Anonyma besökare ska fortfarande bara läsa `pub`-vyer. Ingen tjänsteroll används i webbläsaren.

Jobbets detaljerade beställning och filgränser omfattar biljetter och truckprofiler. Den befintliga CMS-modulen har inte ändrats; allmän innehållsredigering behöver en separat beställning om rubrikens ”innehåll” även avsåg detta.

## Biljettöversikt

- Kräver `ticketing.read`. Modulen hämtar inga data när rättigheten saknas eller inte är färdigkontrollerad. `*` följer skalets befintliga modell.
- Först hämtas `pretix_events` filtrerat på valt `core.events.id`. Om flera Pretix-event är kopplade finns separat väljare. Live väljs först och testevent markeras tydligt. Arbetsytan återställs vid eventbyte.
- Produkter, pris, aktivitet, produkt-ID och direkt kopplade kvoter visas. Även variationskvoternas ID:n visas i kvotkorten. Variationernas namn redigeras inte här.
- Kvoter visar betalda positioner, reserverade positioner, kvarvarande antal, kapacitet, stängd status och mättid. Kvar visas som okänt om underlaget saknas eller är äldre än två minuter. Åldersmarkeringarna uppdateras var 15:e sekund. Inga uppskattningar av kvarvarande kapacitet görs från ordertabellen.
- Delade produkt-/variationskvoter summeras inte. Sålda, reserverade och kvar är separata Pretix-räknare; deras summa behöver inte motsvara kvotstorleken, exempelvis på grund av varukorgar och vouchers.
- Nyckeltal visar antal produkter, kvoter och misslyckade jobb. Incheckningsräknare visas per lista eftersom samma biljett kan ingå i flera listor. Ingen dubbelräknande totalsumma presenteras. Statistik äldre än 90 sekunder markeras.
- Synkstatus hämtas via `ticketing.get_integration_health(p_event)`: väntande/misslyckade jobb, senaste webhook, orderpollning, kvotsynk, avstämning och autentiseringsfel.

Ordrar söks på servern på ordernummer, namn eller e-post, med filter för status och ordinarie/test/alla. Standard är ordinarie ordrar. Rader borttagna i Pretix exkluderas. Filtervärden citeras före PostgREST:s OR-uttryck. Sökning görs vid formulärinskickning. Listan har sidor om 40 rader och hämtar en extra för att upptäcka nästa sida. Serverns maxgräns för svar måste vara minst 41 rader. Ingen ofullständig lista anges som ett totalantal. Orderdetaljen visar biljettpositioner och senaste incheckningssynk.

Övriga listor pagineras till slutet, även om servern svarar med färre rader än den begärda sidstorleken. Ordning är stabil inom en läsning, men ändringar under pågående sidläsning kan påverka resultatet; läs in igen vid behov. Listläsningarna är inte en gemensam databasögonblicksbild.

### Synk och felkö

`ticketing.write` krävs för knappar som anropar `integration_request_sync` med `sync_catalog`, `backfill_orders`, `reconcile` eller `sync_order` för en vald order. Knappar spärras vid avstängd synk och under pågående anrop. Svaret betyder att begäran har köats, inte att Pretix redan har synkats. En separat worker måste behandla kön.

**Backendlucka:** migrationen ger inte `authenticated` SELECT-grant eller läspolicy för `integration_webhook_events` och `integration_jobs`. Ingen RPC ger en säker listvy av dessa. Därför kan admin inte visa webhook-inkorgens rader, felmeddelanden eller radvisa återförsök. UI visar detta uttryckligen i stället för en tom inkorg eller ett falskt resultat. Den försöker inte läsa skyddade råpayloads och använder ingen tjänsteroll som genväg.

Befintlig `integration_requeue_dead(p_id)` kan användas med ett känt jobb-UUID från driftansvarig. Databasen kontrollerar att jobbet är misslyckat, att dess event har aktiverad synk och att användaren har `ticketing.write` för jobbets event. Omkörningen är idempotent enligt SQL-funktionen. **Eventet härleds från jobb-ID:t av RPC:n**, inte från eventväljaren; användaren kan alltså köa ett känt jobb från ett annat event där hen också har behörighet. UI beskriver serverkontrollen. Full inkorg kräver ett backendkontrakt med explicit eventscope och paginering, redigerade felmeddelanden och inga payloads/QR-/tokenhemligheter. Ingen sådan migration ingår i detta jobbs tillåtna filer.

## Incheckningsunderlag för mobilen

- Sök på exakt ordernummer eller numeriskt Pretix-positions-ID. Textskanner fungerar via vanlig inmatning och Enter.
- Kamera aktiveras först vid klick och använder webbläsarens `BarcodeDetector` för QR/Code 128 samt `getUserMedia`. Inga extra paket används. Saknat stöd eller nekat kameratillstånd ger textalternativ. Kameraspår stoppas vid avläst kod, stängning, fel och avmontering, även om tillståndsfrågan besvaras sent.
- Läsvyn visar orderstatus, testmarkering, godkännandekrav, spärr/avbokning, senaste incheckningsstatus, tidsstämpel och giltighetsintervall. Den ger inget lokalt giltighetsbeslut vid grinden.
- Godtyckliga QR-URL:er skickas inte vidare och öppnas inte. Biljettens QR-hemlighet finns inte i läsmodellen, så Pretix-biljettens vanliga QR kan inte matchas här. Kameraläsning fungerar endast för de nummerformat som stöds.

**Backendlucka:** inget klient-API för att lösa QR-hemligheter eller registrera in-/utpassage finns i den angivna migrationen eller funktionerna i databas-worktreen. Faktisk incheckning ska enligt proposal 03 ske i **pretixSCAN**. Ingen ”Checka in”-knapp med simulerat resultat har lagts till. Om riktig incheckning ska byggas in i admin behövs ett serverkontrakt som verifierar behörighet, event, lista, biljett och dubblettskydd mot Pretix. Därefter kan UI anslutas.

## Truckprofiler

`truck.moderate` krävs för meny, direktlänk och datahämtning. Vyn hämtar profiler för valt core-event, visar antal väntande/godkända/avslagna och filtrerar på profilstatus samt företag, förare, registreringsnummer, trucknummer, märke eller modell. Samtyckeshistorik och bilder hämtas för vald profil efter ytterligare kontroll av profilens eventscope.

Förhandsvisningen återger fälturvalet i `pub.trucks`, inklusive endast samtyckt registreringsnummer och huvudbild (huvudmarkering, tid, ID avgör ordningen). Endast HTTPS-länkar utan inbäddade användaruppgifter används. React återger profiltext som text. Förhandsvisningen publicerar inte något och är inte ett bevis för att raden ingår i pub-vyn: eventets synlighet och aktuellt biljettunderlag kontrolleras av databasen vid publik läsning.

Samtycke för publik profil och registreringsnummer visas tillsammans med version/tid/återkallelse. Historiken visar även bildsamtycke. Administratören kan inte lämna samtycke åt ägaren.

- Godkännande och avslag erbjuds endast när profilen väntar på granskning.
- Godkännande spärras i UI om samtycke, biljettbehörighet eller profilunderlag saknas eller profilen är anonymiserad. Databasen kontrollerar dessutom fullständighet och de aktuella publiceringsvillkoren.
- Avslag och döljning kräver en anledning, max 500 tecken.
- Känd ägare (`owner_id`) får inga modereringsknappar. Repositoryt avvisar också egenmoderering och fel core-event.
- **Den slutliga kontrollen ligger i `truck.moderate_truck`**: `core.has_permission('truck.moderate', event_id)`, ägar-ID, köparens verifierade e-post och godkända statusövergångar kontrolleras där. Köparen kan nekas av servern även om `owner_id` ännu inte är kopplat. Det blir ett synligt fel, aldrig ett lokalt godkännande.
- Godkännande publicerar profilen enligt befintlig RPC. Döljning avpublicerar. Varje lyckad ändring läser om listan. Modereringsloggen skrivs av databasen.

## Fel, mobil och typer

Begäranden avbryts vid byte/avmontering och sena svar ignoreras. Tidigare events data döljs under ny läsning. Saknade rättigheter ger ingen fallback till anon, gammalt schema eller demodata. Fel visas med återförsök; backendens råa feltext skrivs inte ut. Mutationer skyddas mot samtidiga dubbelklick.

Vyerna använder skalets mörka stil, etiketter, fokusmarkeringar och knapphöjd samt flexibla kort och formulär. Kameran är frivillig. Testerna kör komponenterna i jsdom; fysisk mobil och full visuell/tillgänglighetsgranskning återstår.

Det lokala typkontraktet i `src/admin/tickets/types.ts` beskriver använda läsfält och RPC-signaturer från migrationen. En avgränsad typanpassning återanvänder skalets befintliga Supabase-klient, eftersom dess gemensamma genererade typer inte omfattar de nya schemana. Inga gemensamma typer ändrades utanför filgränserna.

## Verifiering

Kört lokalt utan kontakt med externa tjänster eller riktiga databaser:

- `npm run typecheck` – passerar.
- `npm run lint` – passerar med endast befintlig Fast Refresh-varning i `src/lib/store.tsx`.
- `npm test` – 72 tester passerar, varav 29 nya för biljett-/truckkontrakt, komponenter, behörigheter, filter, eventbyte, sena svar, mutationsfel, samtycke, egenmoderering och kamerans livscykel.
- `npm run build` – passerar. Även konfigurerad admin-bundle verifieras med uttryckligen fiktiv lokal Supabase-adress och anon-nyckel. Builden anropar inte backend. Befintlig Browserslist-varning kvarstår.

Inga SQL-filer har skapats eller ändrats; PGlite behövs därför inte för ny databaskod i detta jobb. RLS/RPC-grants, PostgREST-exponering, verklig Pretix-worker, Auth, verklig QR/incheckning och kamera på mobil har **inte integrationstestats**. Vitest använder mockad Supabase och mockad kamera och bevisar inte serverns RLS. Det krävs en isolerad lokal backend med foundation + Pretix-migrationen och testkonton för dessa kontroller före driftsättning.

Ändringarna lämnas ocommittade. Inga pushar, externa tjänster eller riktiga databaser har använts.

## Öppna frågor

1. Backendägaren behöver tillföra ett behörighetskontrollerat läskontrakt för webhook-inkorg och felkö för att slutföra den delen av beställningen.
2. Ska faktisk skanning/incheckning fortsatt ske i pretixSCAN enligt proposal 03, eller ska ett nytt Pretix-baserat server-API byggas för admin?
3. Avsåg rubriken även ett nytt generellt CMS-flöde? Det finns inte med i jobbets funktionslista eller tillåtna modulmappar.
