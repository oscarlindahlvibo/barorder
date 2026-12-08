# Sponsor-CRM i adminappen

Öppna `/#/admin/sponsorer` och välj event i admin-skalets sidhuvud. Modulen använder den gemensamma Supabase-klienten och migrationerna `202612080000_core_foundation.sql` och `202612080100_sponsor_crm.sql`. Behörighet kontrolleras av `core.has_permission` i databasen.

## Arbeta med sponsorer

- **Pipeline** visar de åtta CRM-stadierna. Dra kortet i handtaget med mus eller finger. Det går också att välja ett nytt stadium på kortet och trycka på **Flytta**. Bekräftelsen samlar upp nästa steg och förfallotid, förlustorsak eller återupptagningsdatum när stadiet kräver det. Databasen kontrollerar bland annat ansvarig, kontaktlogg, skickad offert och avtalsbevis.
- **Företag** går att söka på namn, organisationsnummer och webbplats. Filtrera på stadium och paket. Skapa ett företag och öppna detaljen för att skapa en affär. I detaljen finns kontaktuppgifter med rättslig grund och kontaktspärr, kontaktlogg, uppföljningar, avtal, paket och leveransstatus. **Registrera skickad offert** sparar referens och belopp för en offert som redan har skickats.
- **Idag** visar försenade och dagens öppna uppföljningar, nästa steg och vilande affärer som ska återupptas. Indelningen följer svensk kalenderdag och respekterar parkerade uppgifter. Klockslag visas i svensk tid. Datumfält med klockslag anger enhetens tidszon och sparas som absoluta tider.
- **Markera avtal klart** använder godkänd offert, signerat avtal eller angiven referens till ett manuellt avtalsbevis. Stadiebytet kör onboarding atomärt via databasens trigger och klienten anropar även den idempotenta funktionen `sponsor.on_deal_won`. Onboarding skapar sponsorskap, webbutkast och tillhörande poster. Funktionen kan anropas igen om svaret uteblir efter genomfört stadiebyte.

## Logotyper och webbpublicering

1. Ladda upp ett original med alt-text. Appen använder Storage-API:t för den privata bucketen `sponsor-originals` under `events/<event-id>/sponsors/<sponsorskap-id>/<logotypversion-id>.<filändelse>` och registrerar en logotypversion. Formuläret behåller samma version för omförsök om registreringen avbryts efter uppladdningen.
2. En serverprocess med tjänsteroll behöver validera originalet, skapa PNG eller WebP i `sponsor-public` och skriva metadata enligt migrationen. Tryck på **Läs in igen** för att hämta aktuell status. Godkänn logotypen när bearbetningen är färdig.
3. Välj logotyp och eventuell variant för mörk bakgrund i webbutkastet. Förhandsvisningen återger paketets webbplaceringar, logotypstorlek, namn, text och länk enligt placeringens inställningar. Den visas i admin.
4. Skicka versionen till granskning. Publiceringspanelen visar blockerande krav från `sponsor.sponsorship_readiness`. En granskare godkänner med datum och tid via `sponsor.approve_version`, som sätter `go_live_at`. Med fyra ögon aktiverat krävs en annan granskare än den som skapade eller skickade in versionen. För att ändra en granskad version kopieras den till ett nytt utkast.
5. Hemsidans publika vyer visar senast godkända version vars publiceringstid har passerat och vars sponsorskap och event är synliga. De bearbetade filernas direkta Storage-URL:er är publika enligt migrationens bucket-konfiguration.

| Åtgärd | Behörighet inom eventet |
| --- | --- |
| Öppna CRM och läsa | `sponsor.read` |
| Företag, affärer, kontaktlogg, uppföljningar och leveranser | `sponsor.write` |
| Ladda upp och redigera webbutkast, skicka till granskning | `sponsor.write` eller `cms.write` |
| Godkänna logotyp eller avvisa webbversion via tabelluppdatering | `sponsor.publish` samt `sponsor.write` eller `cms.write` |
| Godkänna och schemalägga en webbversion via RPC | `sponsor.publish` |

## Verifiering

Kör `npm run typecheck`, `npm run lint`, `npm test` och `npm run build` från appens rot. Vitest provar bland annat stadiebyte med pekare och knapp, företagssökning, Idag, behörigheter och publicering. API-testerna använder den riktiga Supabase-klienten med mockad HTTP-transport för PostgREST och Storage. De befintliga databassviterna i databasarbetsträdet kördes offline i PGlite. Alla fyra sviter passerade med 309 kontroller.

Serverbearbetning av logotyper behöver tillhandahållas vid integrationen. End-to-end mot en lokal Supabase med Auth, PostgREST och Storage, den publika hemsidans återgivning och drag på fysisk mobil har ännu inte verifierats. Sponsor-CRM läser publiceringskrav ur migrationskontraktet och förhandsvisar med adminappens egen presentation.
