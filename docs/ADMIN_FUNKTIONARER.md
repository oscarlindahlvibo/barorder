# Funktionärer och schema i admin-appen

Modulen finns i `src/admin/staff/StaffModule.tsx`. Den använder admin-skalets autentiserade klient och valt event. Alla UI-texter är svenska. Ingen demodata, äldre PIN-klient, extern tjänst eller riktig databas används.

## Inkoppling som återstår

**Modulen är ännu inte nåbar från admin-menyn.** `ModuleScreen.tsx` renderar alltid skalets platshållare och modulregistret har inget stöd för komponenter. Jobbets uttryckliga filgräns tillåter endast funktionärsraden i registret utanför den nya katalogen. Raden har uppdaterats med modulens ingångsbehörigheter, men den kan inte ensam koppla in en komponent.

En fråga om att få ändra två rader i `src/admin/ModuleScreen.tsx` har lämnats till beställaren. Ingen sådan ändring har gjorts. Den konkreta kopplingen är:

```tsx
import { StaffModule } from './staff/StaffModule';
```

Lägg följande efter befintliga hooks och före den nuvarande `return`-satsen i `ModuleScreen` (så att hookordningen behålls):

```tsx
if (module.id === 'funktionarer') return <StaffModule eventId={eventId} permissions={permissions} />;
```

Därefter ska typecheck, lint, test och build köras igen. Komponenttesterna importerar redan modulen direkt, men en vanlig build verifierar ännu inte att den bundlas via admin-skalet.

## Implementerade arbetsflöden

- Funktionärslista med namnsökning, nya och redigerbara profiler, antagningsstatus, kontaktuppgifter, födelsedatum, primärt lag, kontokoppling och administrativa anteckningar. Inbjudningar skickas inte från modulen.
- Skapa och redigera lag, positioner med minimiålder, kompetenser och arbetsplatser. Kompetensstatus och giltighet kan registreras per person. Arbetsplatsens id visas för den som behöver lämna ut det för stämpling.
- Passrutnät per position och veckodag, med arbetsplats, min/mål/max och bemanningsantal. Nattpass syns på båda berörda dagarna. Skapa och redigera pass, reservbehov, prioritet, kompetenskrav och motivering för underbemanning.
- Tilldelning av antagna funktionärer som ordinarie eller reserv. `staff.validate_assignment` körs före sparande. Svenska förklaringar visar regelkoder. Preferensvarningar kräver ett aktivt val. Administrativa hårda fel kräver motivering; `H_OVERLAP` och `H_TEAMREQ` blockeras alltid. Databasens trigger och publiceringskontroll är auktoritativa även vid samtidiga ändringar.
- Utkast hålls separata från publicerade versioner. `staff.publish_schedule` kontrollerar bemanning och kompetenser och skapar en ögonblicksbild. Publiceringsfel visas med regeltext när servern anger en känd kod.
- Tillgänglighetsmatris med svar och sena ändringar per tidsblock. Fria intervall visas separat. Admin kan skapa block och ange deadline, minsta vila och liggarens gallringsdatum.
- Mobilanpassat Mitt schema från `staff.my_schedule`, veckonavigation, arbetsplats/adress, reservmarkering och bekräftelse via `staff.confirm_assignment` för exakt publicerad version.
- Min tillgänglighet med fyra snabbval per block, egna fria intervall och borttagning av fria intervall. Ändringar ersätter inte ett publicerat pass; funktionären uppmanas kontakta ansvarig vid förhinder.
- Personalliggare med behörighetsstyrd stämpling via `staff.record_attendance`, öppna instämplingar, datumfiltrerad händelserapport och utskrift. Datumfiltret anges uttryckligen i UTC; tiderna visas i Europe/Stockholm. Inga ändrings- eller raderingsoperationer för liggaren finns. Arkivering utförs inte från denna modul.

## Datakontrakt och behörigheter

Kontraktet följer `aseda-wt-db/supabase/migrations/202612080200_staff_scheduling.sql` ovanpå foundation. Modulens kompletterande typer finns i `src/admin/staff/types.ts`; skalets gemensamma databastyper har inte ändrats. Typanpassningen återanvänder samma Supabase-instans och auth-session, utan ny anslutning.

`staff.manage` krävs för profiler, kataloger, arbetsutkast och tillgänglighetsöversikt. `staff.schedule.read` är en ingång till den personliga vyn; migrationen ger inte denna rättighet tillträde till arbetskopian. Personalliggaren kräver separata rättigheter:

| Funktion | Behörighet |
| --- | --- |
| Rapport och synlig närvaro | `staff.ledger.read` eller `staff.ledger.archive` |
| Stämpla andra | `staff.ledger.write` |
| Självstämpling | `staff.ledger.checkin`, verifierat eget profil-id och serverns kontroll av pågående pass |

Klientkontroller styr enbart gränssnittet. RLS och RPC använder `core.has_permission` och ägarskap i databasen. Inga anon-läsningar av verksamhetstabeller eller tilldelade service-nycklar används.

Alla listor eventfiltreras. Tabellistor sidindelas med stabil primärnyckelordning, inklusive sammansatta nycklar, för att undvika standardgränsens tysta trunkering. Den personliga schemavyn stoppar vid 1 000 rader och visar ett fel i stället för att hävda att schemat är fullständigt. Detta förutsätter PostgRESTs vanliga gräns på minst 1 000 rader; en lägre servergräns behöver motsvarande klientanpassning.

Skrivningar som returnerar tabellrader kräver en returnerad rad för att upptäcka RLS-filtrerade nolluppdateringar. Stämplingar använder klientgenererade UUID:n. Ett misslyckat försök med samma person/plats/typ återanvänder id:t så länge liggarvyn är monterad. Ingen offlinekö eller beständig återförsökslagring ingår. Gränssnittet väntar på servern innan det visar sparat. Sena lässvar efter byte av event/konto ignoreras; uppgifter lagras inte i localStorage.

## Kända integrationsbegränsningar

1. Migrationen ger inte egen SELECT på `staff_members` och saknar RPC för att hitta det egna profil-id:t. Funktionären anger därför det id som bemanningsansvarig lämnar ut. `staff.owns_staff` verifierar kontokopplingen innan svar kan skrivas. Profil-id:t hålls bara i minnet och behöver anges igen efter omladdning eller kontobyte. En säker RPC för det egna profil-id:t bör tillkomma i backend.
2. En liggaroperatör utan `staff.manage` kan inte läsa person- och platskatalogerna enligt denna migration. Vyn tar då profil-/arbetsplats-id som inmatning. En begränsad katalog-RPC behövs för namnval med minsta behörighet. Självstämpling behöver också arbetsplats-id från ansvarig.
3. Hela admin-skalet kräver fortfarande AAL2, även för funktionärer. En separat AAL1-ingång kräver ändringar i skalet/auth utanför detta jobb. Den äldre personalappens ingång har inte ändrats.
4. Grundschemat och staff-migrationen måste vara installerade och `staff` exponerat i en separat lokal Supabase innan integration kan provas. Inga nya migrationer ingår här.
5. Kataloger, profiler och pass kan skapas och redigeras. Borttagning är begränsad till tilldelningar och egna fria tillgänglighetsintervall. Kompetenskrav kan läggas till eller ändras men tas inte bort i gränssnittet. Automatisk optimering, dragning av pass, notifieringar, kalenderexport, passbyten och offlinefunktioner i proposal 04 ligger utanför detta jobb.
6. Rapporten är en operativ händelselista enligt det befintliga schemat. Modulen tillför inga identitetsuppgifter eller rättsliga garantier för en lagstadgad personalliggare; backendmodell och verksamhetskrav måste bedömas separat.

## Lokal verifiering

Kör från worktreens rot:

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

Senaste verifiering: typecheck, lint, samtliga 67 Vitest-tester och build passerade. Av dessa är 41 nya modultester: tidsregler, API-kontrakt och React-vyer. Tester omfattar nattpass, båda sommartidsbytena, överlapp, exakt vilogräns, sammanhängande tillgänglighetsfönster, ogiltiga tider, sidindelning, eventscope, RLS-filtrerad uppdatering, hårda/mjuka valideringsfel, versionsbunden bekräftelse, liggarrättigheter, eget profilägarskap och sena svar efter eventbyte.

Lint har en tidigare Fast Refresh-varning i `src/lib/store.tsx`. Build/test visar tidigare varning om gammal Browserslist-data. Inga paket har installerats och inga externa tjänster har kontaktats.

Inte verifierat: inkoppling i admin-skalet, verklig PostgREST/RLS/RPC-integration, auth/TOTP med funktionärskonto, visuell kontroll i webbläsare eller fysisk mobil/Capacitor. Tester använder mockade svar från det dokumenterade SQL-kontraktet. Ingen SQL har ändrats eller exekverats; PGlite har därför inte körts. Inga riktiga databaser eller hemligheter har lästs eller ändrats. Ändringarna är ocommittade och inget har pushats.
