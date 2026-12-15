# Konfiguratorn

Webbapp där man bygger objekt av platta delar i 3D och får ett tillverkningsunderlag: ritning i skala 1:1, packning, materialåtgång och byggordning. Första domänen är pepparkakshus. Hela kravbilden står i `docs/SPEC.md`; läs den innan större ändringar.

## Kommandon

- `npm run dev` startar utvecklingsservern.
- `npm test` kör Vitest (geometri, domänlogik, export).
- `npm run e2e` bygger appen och kör Playwright-flödena, även axe mot WCAG 2.2 AA. I molnet: använd den förinstallerade Chromium och installera inte Playwright igen.
- `npm run typecheck` och `npm run lint` ska gå igenom utan fel före varje PR. `lint` kör ESLint och kontrollerar formateringen med Prettier; `npm run format` formaterar.
- `npm run build` bygger den statiska webbplatsen till `dist/`.

## Principer

1. **Allt man ser i 3D går att tillverka.** 3D-vyn och exporten läser bara `Part[]` från flödet `Design → delar`. De räknar aldrig egna mått.
2. **Millimeter överallt internt.** Typen `Mm` är ett tal i millimeter. Andra enheter finns bara i gränssnittet och vid export (PDF räknar om mm till sina egna enheter på ett ställe).
3. **Kärnan är generell.** `src/core` innehåller inga domänord (inte "deg", "glasyr", "pepparkaka", "gingerbread"). Bygg pepparkaksdomänen först och flytta bara upp det som uppenbart är generellt. Inga abstraktioner för domäner som inte finns.
4. **Beroenderegeln:** `core` importerar varken från `domains`, `app`, React eller three.js. `domains` importerar bara från `core`. ESLint kontrollerar det.
5. **Kärnans geometri är ren TypeScript** och testas fristående med Vitest. Logik skrivs som rena funktioner; React-komponenterna bara visar.
6. **Parametrar beskrivs med Zod.** Samma schema ger typer, validering och formulär, så att en ny objekttyp inte kräver ny UI-kod.
7. **Regler är data i domänpaketet**, inte kod i gränssnittet.
8. **Sparade designer har en schemaversion** (`Design.version`). Ändras formatet skrivs en migrering och ett test för den.
9. **Lätt DDD.** Koden använder samma begrepp som begreppstabellen i `docs/SPEC.md` avsnitt 3 (`Domain`, `ObjectType`, `Instance`, `Socket`, `Part` …), så att specen och koden talar samma språk. Kärnan och varje domänpaket är skilda kontexter som bara möts via kärnans typer. Domänlogiken är ren kod utan React och three.js. Inga tunga mönster: inga aggregat, domänhändelser eller servicelager. `ProjectStore` är det enda repositoryt.
10. **Huvudtråden räknar inte tungt.** Delar, regler och kristyr räknas i `designViewWorker`, fältens gränser i `rangeWorker` och knapparnas förslag i `proposalWorker`. Huvudtråden placerar bara objekten (`placeInstances`, som minns det objekttyperna byggde). Något nytt som kan ta mer än några millisekunder i ett stort hus räknas också vid sidan av.
11. **Delar känns igen på sin sort, inte sitt id.** Samverkan läser `Part.role` (domänens `PART_ROLE`), aldrig början på id:t.
12. **Svenska i gränssnittet.** Texter kommer från domänens `strings.sv.ts` och kärnans textfil, aldrig hårdkodade i komponenter. Kod, typnamn och identifierare är på engelska; kommentarer och dokumentation på svenska.

## Beslut

Ägarens val och beslut om hur appen beter sig (kopplingar, tak, fönster, ritningen, gränssnittet, prestanda och mycket mer) står i `docs/beslut.md`, ordnade efter område. Läs avsnittet för det du ändrar innan du ändrar det, och skriv nya beslut där i samma PR. Ett val som ägaren har gjort ändras inte utan att fråga.

## Mappar

Se `docs/SPEC.md` avsnitt 14. Kort:

- `src/core/` modell, geometri, flöde (Design → delar), layout och export.
- `src/domains/gingerbread/` objekttyper, material, texter.
- `src/app/` tillstånd, React-komponenter och 3D-vy.
- `tests/` Vitest-tester, speglar mappstrukturen i `src/`.

## Gränssnitt i mobilen

- Dator: 3D-vyn i mitten, inställningspanel till höger. Mobil och iPad: 3D-vyn i helskärm, panelen nerifrån. Tryckytor minst 44 × 44 pt.
- Knappar längst ner följer mönstret med `--bottom-gap` (`max(1rem, env(safe-area-inset-bottom))`, och bara `env(safe-area-inset-bottom)` i Safari på stående iPhone där Safari själv lämnar cirka 17 px). Skriv `env(safe-area-inset-bottom)` bara i `--bottom-gap`. Placera mot `100dvh`, aldrig `100vh`. Ingen `position: fixed` för huvudknappar.
- Sidans bakgrund (`:root`, `body`) har arkets och verktygsfältets färg (`--color-surface`) i mobilen, eftersom Safari visar den bakom statusraden och sitt verktygsfält (ägarens önskan). `theme-color` i `index.html` har samma färger.
- Uppmätt på iPhone 14, iOS 26, Safari: innerHeight = dvh = 699, vh = lvh = 739 på 390 × 844. Gissa inte; mät på riktig iPhone innan avstånd ändras.
- Kontrollerat i appen 2026-11-24 med `?matt` (iPhone, Safari, stående, verktygsfältet nertill): `--bottom-gap` = 0, sista knappen slutar vid 699 = innerHeight, och avståndet till verktygsfältet är cirka 18 px (Safaris eget mellanrum). Det ligger inom målet 16–18 px, så ingen ändring behövdes.

## Texter i gränssnittet (felmeddelanden och hjälptexter)

Alla texter följer samma standard (ägarens önskan). `tests/domains/messages.test.ts` kontrollerar det som går att mäta.

- **Felmeddelanden** (`rule.*`, `cannotAdd.*`, kärnans fel): visas som "Fönster 1: …", så de börjar med objektet i bestämd form. Högst tre meningar och 45 ord, i den här ordningen:
  1. Vad som är fel, i presens: "Fönstret står för nära väggens kant …".
  2. Vid behov kravet, med mått: "Det behövs 5 mm hel vägg runt det."
  3. Vad man kan göra, med verb i imperativ och det enklaste först: "Flytta det eller gör det mindre."
- Mått står i mm, även plåten (400 × 300 mm). Inga semikolon eller parenteser, och inga ord från koden (kopplingspunkt, objekt, del); använd gränssnittets ord (vägg, takfall, takfot, nock, golvet). Texterna säger golvet och aldrig fatet, och Shift och aldrig Skift (ägarens val), även om koden och den här filen säger fat och Skift.
- **Hjälptexter** (`hint.*`, fältets `hintKey`, även på väggens fält i `PartParam`): en eller två korta meningar som säger det etiketten inte säger, t.ex. hur måttet mäts, vad 0 betyder eller vad mer som ändras. De svävar under fältet när pekaren eller fokus är där. Etiketten är bara ett namn; förklaringar som "(0 = mitten)" står i hjälptexten. Ett fält som är självklart får ingen hjälptext.
- **Notiser efter en handling**: vad som hände ("Länken är kopierad."), och när det inte gick, vad man kan göra ("… Markera den i fältet och kopiera den själv.").
- **Frågor före något som inte går att ångra**: vad som händer, sedan knapparna "Ja, <verb>" och Avbryt.
- **När en text syns** (ägarens önskan, en regel för varje sort):
  - **Tips om hur man gör** står nertill i 3D-vyn, ett i taget, och försvinner för gott när man har gjort det en gång (`app/state/seenHints.ts`, `viewportHint.ts`): först "Dra för att vrida …", sedan "Tryck på vägg eller tak för att lägga till något." tills man har tryckt på en del i 3D-vyn (ägarens önskan, även på pekskärm). Med mus och tangentbord går "Tryck på piltangenterna för att flytta." före det när något som går att flytta är markerat, t.ex. från panelen, och sist "Håll ned Shift …" när något som går att ändra storlek på är markerat. Sektionen som bara står öppen i panelen, t.ex. när sidan laddas, är inte markerad i 3D-vyn och ger inget tips (ägarens önskan). På pekskärm visas inga tips om tangenter. När en vägg eller ett takfall är valt och snabbmenyn har knappar för att lägga till visas först "Välj i snabbmenyn ovanför vad du vill lägga till.", tills man har lagt till något med snabbmenyn (ägarens önskan, även i mobilen). I mobilen, där panelen är ett ark (högst 48rem bred), visas i stället "Tryck på Visa konfiguration för att ändra läge eller storlek." när något som går att flytta eller ändra storlek på är markerat, tills man har fällt upp arket en gång (ägarens önskan).
  - **Notiser efter en handling** (huset från länken, kopierat, ryms inte vid Klistra in) försvinner efter 8 s (`NOTICE_VISIBLE_MS` i `noticeTiming.ts`, samma för alla).
  - **Fel som hindrar bygget** står kvar tills de är rättade, och ett fel som inte går att rätta (länken gick inte att öppna) tills man stänger det.
  - **Hjälptexter för fält och knappar som inte går** syns när pekaren eller fokus är där.
  - **Beskrivningar av en vy** står alltid kvar. Ritning har ingen (ägarens val).
  - **Julhälsningen** (ägarens önskan, `ChristmasGreeting.tsx`, `state/christmasGreeting.ts`): "God Jul" i julröd skrivstil med vit kant (Great Vibes, OFL, licensen i `public/licenses/great-vibes.txt`), 9° snett mitt över huset under Bygg. Den visas första gången sidan laddas 1–26 december, en gång per år, när kameran står still på huset: direkt när huset visas med en sparad vinkel och annars direkt när glidningen in ser klar ut, det vill säga när kameran har bromsat in till 5 % av sin högsta fart, cirka 0,6 s in i glidningen på 1 s (ägarens önskan, `isStartViewShown`, `startViewSettle.ts`; 2 s väntan prövades och var för länge, och att vänta tills kameran stod helt still gav en märkbar fördröjning), tonas in och växer lite på 0,9 s, står kvar och tonas ut efter cirka 5 s. Bara opacitet och transform animeras, så att det går jämnt medan 3D-vyn ritas; att skriva fram texten med clip-path hackade (ägarens erfarenhet). Texten har luft runt sig, eftersom Safari annars klipper svansarna på G och J vid rutans kant. Den tar inga tryck och skärmläsaren hoppar över den. Ingen förskjuten skugga, som gjorde texten dubbel och suddig (ägarens val); vit text och texten vid nocken prövades och valdes bort.

## Kodstil

- Namn säger vad saken är eller gör; funktioner börjar med ett verb, sanningsvärden med `is`, `has` eller `can`.
- Tal med betydelse får namngivna konstanter med enhet, t.ex. `PRINT_OVERLAP_MM = 10`.
- Filer under cirka 400 rader, en uppgift per fil, mappar efter vad de gör (inga `utils/`).
- Varje ny regel och varje rättad bugg får ett test.
- Leverera via PR mot `main`. Skriv "ägaren" i stället för namn i PR-texter, commits och kommentarer.
