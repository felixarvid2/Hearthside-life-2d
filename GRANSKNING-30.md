# Granskning av Hearthside Life 30.0.0 för webben

[Spela](https://felixarvid2.github.io/Hearthside-life-2d/) · [Plan](PLAN-18-30.md) · [Guide 18.3–24.0](STATUS-24.md) · [Guide 24.1–30.0](STATUS-30.md)

## Så läser du resultatet

Gränsen för version 30 i planen är en granskning av 322 inventeringspunkter, 118 versionsprov och tolv milstolpsprov med synliga avvikelser. Varje rad nedan hör till en version. Följ länken i första kolumnen för att läsa de ursprungliga kraven. Sista kolumnen beskriver begränsningar eller provfall som behöver mer manuell kontroll. En rad innebär ingen certifiering av varje kombination.

De första sex etapperna bygger på 24.0.1. Avgränsningarna från den utgåvan ligger kvar där inget senare prov ändrar bedömningen. Webbutgåvan har varken en ny installerare eller en centralt driftad kontotjänst. Den är spelbar utan nät efter första hämtning och lokal lagring. Galleriet öppnar bara offentliga data när spelaren ber om dem. Vid delning får spelaren själv godkänna och skicka sitt förslag på GitHub. Granskaren lägger etiketten `gallery` på godkända bidrag och kan ta bort ett bidrag genom att stänga ärendet. Privat lagring har [separata instruktioner](services/README.md).

### Kontroller och avgränsningar

- Bygge med `npm run build`, typkontroll med `npm run typecheck`, grundprov med `node test.mjs` och separata skript i `tests/*.mjs`.
- [Spelprov](tests/square.mjs) omfattar bland annat kö, avbrott, tillstånd i andra hushåll, resor, vård, åldersgränser, arbetspass över midnatt, återgång till äldre tillägg och arv. [Serverprov](tests/square-service.mjs) provar samtidiga skrivningar och återställning.
- [Mobilvy](tests/square.py) öppnar alla 60 kapitel vid 360 × 694, ritar motiv, styr båten, sparar en kopia, söker i galleriet och skapar ett tillägg. [Resor](tests/square_view.py) besöker sju spelbara platser. Testets externa katalog använder ett simulerat HTTPS-svar.
- [Äldre världar](tests/arc.py), [mobilmenyer](tests/android_viewport.py), [kafé](tests/cafe24.py), [skola och bygge](tests/release24.py), [24-timmarstid](tests/time24.py), [skärmar](tests/screens.py), [tak](tests/roof24.py), [kontroller](tests/controls24.py) och [offlineuppgradering](tests/offline.py) körs i Chromium. Mobilproven använder emulerade mått. Fysisk Samsung Internet, Vivaldi och Safari har inte verifierats här.
- Slutscenariot har provats i delar. I samma automatiserade generationsprov startas kaféet, ett barn åldras, huset ändras och nycklarna lämnas över. Världen laddas om mitt i överlämningen. Testet kontrollerar ansvarig, receptval, löfte och varaktig huslogg, läser ritningen i en annan värld och öppnar den ursprungliga världen igen. Det körs både med och utan fantasi. En enda obruten manuell genomspelning från nyfödd till barnbarn är inte verifierad.

## Tolv gemensamma prov

### 19.0

Ladda ett hem från 18.2.0. Två personer lagar mat, en gäst kommer sent och ett barn lämnar bordet. Kontrollera efter omladdning att varje portion räknats en gång och att samtalet fortsätter.

Äldre värld, gemensam måltid och återupptaget samtal provas separat. Samtidiga sena gäster i ett fullsatt kök har begränsad täckning.

Proven finns i [arc](tests/arc.mjs), [finish24](tests/finish24.mjs).

### 20.0

Bygg ett litet sluttningshus med vinklat kök, sovalkov och källare. Vrid en möblerad del, ladda om och följ en person från ytterdörren till sängen. Ångra ombyggnaden.

Väggformer, höjd, källare, tak och ångra har separata kontroller. Gångvägar och möbelplatser är knutna till rutnätet.

Proven finns i [arc](tests/arc.mjs), [finish24](tests/finish24.mjs), [release24](tests/release24.mjs).

### 21.0

Skapa två syskon med olika längd och intressen. Spela samma konflikt från bådas perspektiv. Kontrollera att önskningar, kroppsspråk och senare val skiljer sig.

Utseende, rörelser, personliga mål och sparning har separata prov. Samtliga längdpar och kontaktpunkter är inte genomgångna.

Proven finns i [finish24](tests/finish24.mjs), [generations](tests/generations.mjs).

### 22.0

Följ ett barn från nyfödd till tonåring. Låt en förälskelse förbli obesvarad, spela vidare som vänner och testa sedan ett ömsesidigt par där den ena fyller år före den andra.

Tonåringar kan uttrycka eller avstå från ömsesidigt intresse. Födelsedagar och nej ingår. Barn har egna aktiviteter.

Proven finns i [arc](tests/arc.mjs), [finish24](tests/finish24.mjs).

### 23.0

Två vuxna planerar ett bröllop med en egen meny. Följ ett äpple från trädet till festen. Sälj det som blir över utan att råvaran kan användas två gånger.

Beställd mat skyddas vid försäljning. Flerstegsceremoni med regn, full gästlista och lokalbyte har begränsad täckning.

Proven finns i [arc](tests/arc.mjs), [finish24](tests/finish24.mjs).

### 24.0

Låt en elev starta med ett skolprojekt, utbilda sig och öppna ett biljardkafé. Ta timpris av två sällskap och sälj familjens paj utan att släppa in gästerna i bostaden.

Skola, tentamen, prissättning, samtidiga biljardpartier och trappköer provas. Gästbesök på en obevakad tomt pausas.

Proven finns i [cafe24](tests/cafe24.mjs), [release24](tests/release24.mjs), [finish24](tests/finish24.mjs).

### 25.0

Bygg om en villa till två lägenheter. Följ en granne till kaféet och byt hushåll. Jämför samma vecka på en enklare telefon och en dator. Händelser och pengar ska stämma i båda lägena.

Hyra, nycklar, reparation och hushållsbyte provas. Promenaden är styrbar längs en gata. Varje interiör har en egen tomt. Ingen parallell veckokörning på fysisk telefon.

Proven finns i [square](tests/square.mjs), [cafe24](tests/cafe24.mjs).

### 26.0

Byt ett arbetspass för att följa en sjuk hund till grannens klinik. Spela därefter som veterinär. Följ samma patient, behandling, arbetstid och betalning från båda hushållen.

Varningar, avbrutna pass, remiss, avgift, omladdning och ombokat återbesök ingår. Klinikens kö gäller ett djur per remiss.

Proven finns i [square](tests/square.mjs).

### 27.0

Spela två generationer under olika årstider. Låt gården byta ägare med barn, anställda och djur kvar. Upprepa med olyckor avstängda så att spelaren också kan genomföra ett frivilligt generationsskifte.

Testamente, arv av pengar och föremål, ledarskap samt frivillig överlämning prövas. Sista vuxna skyddas.

Proven finns i [square](tests/square.mjs), [generations](tests/generations.mjs).

### 28.0

Två vänner möts på läger, bildar en musikgrupp och spelar på ett annat hushålls fest. Följ deras verk från första övning till framförande och ett bevarat minne.

Läger med aktivitet och automatisk hemresa testas tillsammans. Duetter, publik och turneringar använder bokade aktiviteter. En hel sommar med samma grupp har inte körts manuellt.

Proven finns i [square](tests/square.mjs).

### 29.0

Bygg ett vandrarhem vid vattnet och dela bara byggnaden. Låt en annan spelare förhandsgranska, placera och ångra den på telefon. Kontrollera att inga privata namn, foton eller dagböcker följde med.

Husfil, versionsbyte, konflikter och avstängda beroenden kontrolleras. Riktig överföring mellan två separata telefoner bakom nätfilter har inte provats.

Proven finns i [square](tests/square.mjs), [square-service](tests/square-service.mjs).

### 30.0

Öppna två kopior av samma familj. Låt ett barnbarn slutföra en dröm via ett arvegods i den ena och låt en avliden släkting hjälpa till i den andra. Jämför album, arv och släktträd efter återkomst till hemmet.

Generationsprovet körs i två varianter. Själsresa, nyfödd identitet, arv och fristående husfil kontrolleras även separat. Huset stannar i samma hushåll.

Proven finns i [square](tests/square.mjs).

## Versionsprov och inventeringspunkter

### Fram till 19.0

Kod i [arcLife](src/life/arcLife.ts), [home](src/life/home.ts), [routines](src/life/routines.ts).

| Version | Inventering | Planens spelprov | Avgränsning eller kontrollpunkt |
| --- | --- | --- | --- |
| [18.3](PLAN-18-30.md#v1830) | HL-01.01, HL-21.01 | Återställ gårdagens middag och kontrollera att övriga världar är orörda. | Återställning av andra tomter. En upptagen bostad eller oförenlig sparning kan inte återställas separat. |
| [18.4](PLAN-18-30.md#v1840) | HL-01.02 | Avbryt för hjälparen. Kocken gör klart en rätt utan dubbla inköp. | Prova trånga kök där flera behöver nå samma bänk. |
| [18.5](PLAN-18-30.md#v1850) | HL-01.03, HL-08.07 | Låt en gäst komma sist. En hel lagad portion fyller hungern till 100. | Alla kombinationer med en full bänk och sena besökare. |
| [18.6](PLAN-18-30.md#v1860) | HL-01.04 | Byt samtalspartner två gånger. Ingen ställer sig eller börjar om med maten. | Separata gester för tal och händer vid varje aktivitet. |
| [18.7](PLAN-18-30.md#v1870) | HL-01.06, HL-01.08 | Byt hem över helgen och återvänd. Båda hittar rätt sida. | Längre prov med två sovande personer över flera flyttar. |
| [18.8](PLAN-18-30.md#v1880) | HL-01.05, HL-01.09 | Jämför två lika utsövda personer under en dag. En normal natt på 7–8 timmar räcker även utan kaffe. | Passet med två deltagare klarar omladdning. Kontrollera större grupper vid flera skärmar. |
| [18.9](PLAN-18-30.md#v1890) | HL-01.07, HL-06.01 | Byt ut en gäst mitt i samtalet. Den nya gästen känner inte till det tidigare samtalet. | Prova samtal i större sällskap som lämnar och ansluter under samtalet. |
| [19.0](PLAN-18-30.md#v1900) | HL-18.29, HL-08.05 | Spara mitt i serveringen och fortsätt med samma gäster, tallrikar och mat. | Gästen föreslår inte själv ett nytt datum. Fler prov vid flytt under middagen. |
### Fram till 20.0

Kod i [studio/build](src/life/studio/build.ts), [studio/district](src/life/studio/district.ts), [studio/storeys](src/life/studio/storeys.ts).

| Version | Inventering | Planens spelprov | Avgränsning eller kontrollpunkt |
| --- | --- | --- | --- |
| [19.1](PLAN-18-30.md#v1910) | HL-02.01, HL-02.02, HL-02.09, HL-21.03 | Placera en sned stol med fingret och provsitt den. | Gångvägar och möbelns reserverade golvyta följer grundplaceringen. |
| [19.2](PLAN-18-30.md#v1920) | HL-02.03, HL-02.04, HL-02.05 | Ändra en soffas bredd och prova varje sittplats från fyra kameravinklar. | Skalning av övriga bruksmöbler och prov av alla sitsar med olika kroppslängder. |
| [19.3](PLAN-18-30.md#v1930) | HL-02.06, HL-02.07, HL-02.08 | Öppna ritningen utan originalbilden. Möblerna fungerar med ett reservmönster. | Bildmaterial för andra möbeltyper. |
| [19.4](PLAN-18-30.md#v1940) | HL-02.10 | Bygg ett triangulärt rum. En person tar dörren och går aldrig genom hörnet. | Rum och gångvägar följer fortfarande rutor vid linjens skärningar. |
| [19.5](PLAN-18-30.md#v1950) | HL-02.11 | Gå runt bågen och kontrollera alla fyra vyer efter omladdning. | Kontinuerlig kollision och ljus efter kurvan. |
| [19.6](PLAN-18-30.md#v1960) | HL-02.13, HL-02.14 | Bär en tallrik mellan kök och vardagsrum utan hopp i höjd. | Utdragbara trappor och fullständiga halvplan med egen våningslogik. |
| [19.7](PLAN-18-30.md#v1970) | HL-02.15, HL-02.16 | Flytta trappan. Markera en oåtkomlig källare innan bygget godkänns. | Källaren tar det femte planet. Äldre fristående källare ligger kvar på egna tomter. |
| [19.8](PLAN-18-30.md#v1980) | HL-02.12, HL-02.17, HL-21.06 | Radera en kopierad säng. Originalets ägare och säng finns kvar. | Fler trappmodeller. Takfot påverkar utseendet, inte den bärande ytan. |
| [19.9](PLAN-18-30.md#v1990) | HL-02.18, HL-02.19 | Ställ en fåtölj i vägen. Visa hindret och låt spelaren flytta den. | Prova ytgränser vid ombyggnad av möblerade hus. |
| [20.0](PLAN-18-30.md#v2000) | HL-02.20, HL-21.05, HL-21.07 | Provbo, reparera en blockerad passage och flytta in utan dubbla byggkostnader. | Provboende med flytt mellan tomter där flera egenskaper förändras samtidigt. |
### Fram till 21.0

Kod i [looks](src/life/looks.ts), [arcLife](src/life/arcLife.ts), [generations](src/life/generations.ts).

| Version | Inventering | Planens spelprov | Avgränsning eller kontrollpunkt |
| --- | --- | --- | --- |
| [20.1](PLAN-18-30.md#v2010) | HL-03.01, HL-03.03 | En trött men glad person visar båda tillstånden. | Fler uttryck i kroppsspråket. Äldre sparningar kan sakna orsak. |
| [20.2](PLAN-18-30.md#v2020) | HL-03.02, HL-03.04, HL-03.05 | En inspirerad gäst vill måla. En ledsen gäst söker tröst i samma rum. | Fler mål som beror på en specifik relation. |
| [20.3](PLAN-18-30.md#v2030) | HL-03.06, HL-03.07, HL-03.08 | En person väljer bort en aktivitet, får stöd och återvänder på eget initiativ. | Fler rädslor med egna lösningar. |
| [20.4](PLAN-18-30.md#v2040) | HL-03.09, HL-03.10, HL-03.11 | Två syskon med samma ursprung får olika vanor efter flera veckor. | Fler prov med oförenliga personlighetsdrag. |
| [20.5](PLAN-18-30.md#v2050) | HL-03.12, HL-03.13 | Ladda om vid målgång. Belöningen ges exakt en gång. | Fler förgreningar efter varje mål. |
| [20.6](PLAN-18-30.md#v2060) | HL-03.14, HL-03.15, HL-03.16, HL-21.04 | Prova samma sparning med och utan förslag. Nattsömnen ska aldrig behöva avbrytas. | Berättelser med följder för flera hushåll. |
| [20.7](PLAN-18-30.md#v2070) | HL-07.03, HL-07.04, HL-07.06, HL-07.07 | Jämför porträttet med figuren efter klädbyte och födelsedag. | Utökade formverktyg och bredare provning med olika frisyrer. |
| [20.8](PLAN-18-30.md#v2080) | HL-07.05, HL-07.10, HL-07.11, HL-07.12, HL-07.13, HL-07.14 | Byt till badkläder, bada och gå hem. Vardagsstilen återställs. | Prova varje kombination av ålder, kläder och vinkel. |
| [20.9](PLAN-18-30.md#v2090) | HL-07.01, HL-07.02 | Två olika långa personer sitter i soffan, reser sig och kramas utan att skära genom möbeln. | Anpassa alla kontaktpunkter till varje längdkombination. |
| [21.0](PLAN-18-30.md#v2100) | HL-04.14, HL-04.15, HL-04.16, HL-04.17, HL-07.15 | Färga håret före en födsel. Kontrollera grundfärg, dold ärftlighet och igenkännbara röster över tre generationer. | Prova fler generationer i samma sparning. |
### Fram till 22.0

Kod i [nursery](src/life/nursery.ts), [kinship](src/life/kinship.ts), [firstLove](src/life/firstLove.ts).

| Version | Inventering | Planens spelprov | Avgränsning eller kontrollpunkt |
| --- | --- | --- | --- |
| [21.1](PLAN-18-30.md#v2110) | HL-04.01, HL-04.02, HL-04.05, HL-04.06 | Prova en ensamstående förälder och en bonusfamilj. Kontrollera vårdnad och släktträd. | Separata vårdbesök och fler föräldraöverenskommelser. |
| [21.2](PLAN-18-30.md#v2120) | HL-04.03, HL-04.04, HL-04.07 | Ladda om vid en trillingfödsel. Tre namn, tre individer och ett födelsetillfälle finns kvar. | Födelseplats, fler förberedelser och animerade förlopp. |
| [21.3](PLAN-18-30.md#v2130) | HL-04.08, HL-04.09, HL-05.01 | Barnet kan nå sin leksak men inte ta sig genom en barnsäkrad dörr. | Nyfödd och spädbarn använder samma grundålder i gamla sparningar. Prova fler kombinationer av dörrlås. |
| [21.4](PLAN-18-30.md#v2140) | HL-04.10, HL-04.11, HL-05.11 | Två barn från olika hem minns samma lek när de möts igen. | Fler lekar och prov av sena ankomster. |
| [21.5](PLAN-18-30.md#v2150) | HL-05.02, HL-05.03, HL-05.04, HL-05.12 | Syskon som väljer olika lösningar utvecklar olika vanor. | Fler dilemman kopplade till vardagshändelser. |
| [21.6](PLAN-18-30.md#v2160) | HL-05.05, HL-05.06, HL-05.07, HL-05.13 | Låt ett syskon förlåta först. En ursäkt återställer inte automatiskt allas tillit. | Fler gemensamma beslut mellan olika släktingar. |
| [21.7](PLAN-18-30.md#v2170) | HL-04.12, HL-04.13, HL-05.08, HL-05.09, HL-05.10 | Jämför två barn i samma ålder före och efter tillväxt. Kontrollera även att mellanåldern saknar romantiska val. | Äldre barn delar fortfarande skolålder med barn. Egna rörelser finns för alla nio åldersfaser. Separata röster återstår. |
| [21.8](PLAN-18-30.md#v2180) | HL-06.02, HL-06.03, HL-06.05 | Växla person. Den andra vet inget om förälskelsen förrän någon berättar. | Fler reaktioner på olika kombinationer av intressen. |
| [21.9](PLAN-18-30.md#v2190) | HL-06.04, HL-06.06 | Testa ett ja, ett nej, ett ändrat svar och en födelsedag medan dejten står i kön. | Kontroll av kontaktpunkter för alla längder vid handhållning, kram, puss och dans. |
| [22.0](PLAN-18-30.md#v2200) | HL-09.05, HL-18.10 | Gå som vänner utan romantisk förändring. Spela även ett par genom första födelsedagen och läs deras minnen. | Prova större sällskap från flera hushåll och sena avhopp. |
### Fram till 23.0

Kod i [produce](src/life/produce.ts), [traditions](src/life/traditions.ts), [arcLife](src/life/arcLife.ts).

| Version | Inventering | Planens spelprov | Avgränsning eller kontrollpunkt |
| --- | --- | --- | --- |
| [22.1](PLAN-18-30.md#v2210) | HL-06.07, HL-06.08, HL-06.09 | Samma händelse tas emot olika av två personer med olika överenskommelser. | Fler typer av överenskommelser. |
| [22.2](PLAN-18-30.md#v2220) | HL-06.12, HL-06.13 | En stängd restaurang går att ersätta med en promenad. Inga minderåriga visas i appen. | Flera stopp med en gäst från ett annat hushåll och egna öppettider för varje besöksmål. |
| [22.3](PLAN-18-30.md#v2230) | HL-06.10, HL-06.11, HL-06.17 | Spela ett sambopar där bara en vill förändra relationen. Kontrollera bådas perspektiv. | Fler samtalsval och inflyttning som vänner. |
| [22.4](PLAN-18-30.md#v2240) | HL-06.14, HL-06.15 | Byt lokal efter inbjudan och kontrollera att beställningen följer med en gång. | Ombokning och fullständig hantering av gästernas svar. |
| [22.5](PLAN-18-30.md#v2250) | HL-08.01, HL-08.02 | Plocka tre äpplen. Sälj ett och baka med två. Inget finns kvar. | Äldre och köpta råvaror delar en generell pott. Separata fysiska lagerplatser saknas. |
| [22.6](PLAN-18-30.md#v2260) | HL-08.03, HL-08.04, HL-08.13 | Jämför två plantor från samma dag med olika skötsel. | Nya korsningar med egna egenskaper. |
| [22.7](PLAN-18-30.md#v2270) | HL-08.06, HL-08.08, HL-08.12 | En gäst lär sig en rätt och lagar den i sitt eget kök. | Fler upptäckbara recept och redskap som placeras i världen. |
| [22.8](PLAN-18-30.md#v2280) | HL-08.09, HL-08.10, HL-18.16 | Två kockar arbetar samtidigt. Avbryt en maskin. Oanvända ingredienser finns kvar. | Unika handrörelser för varje maskin. |
| [22.9](PLAN-18-30.md#v2290) | HL-08.11, HL-18.18 | Sälj sista lediga pajen. Bröllopsbeställningen ligger fortfarande kvar. | Försäljning med fysisk kö, skyltar och val mellan kunder. |
| [23.0](PLAN-18-30.md#v2300) | HL-06.16, HL-18.30 | Avbryt ett tal för regn och fortsätt inne. Paret gifter sig en gång och bilderna sparas. | Flytt inomhus vid regn, fullständigt fotoalbum och prov av hela ceremonin med gäster. |
### Fram till 24.0

Kod i [schoolDay](src/life/schoolDay.ts), [clubs](src/life/clubs.ts), [cafe](src/life/cafe.ts).

| Version | Inventering | Planens spelprov | Avgränsning eller kontrollpunkt |
| --- | --- | --- | --- |
| [23.1](PLAN-18-30.md#v2310) | HL-09.01, HL-09.02, HL-09.03 | Byt till föräldern under lunch och tillbaka. Eleven är på rätt plats utan dubbel frånvaro. | Fri förflyttning utanför aktiviteterna och fler klassrumsinteraktioner. |
| [23.2](PLAN-18-30.md#v2320) | HL-09.04, HL-09.13, HL-09.14, HL-09.16 | En sjukdag utlöser inget ingripande. Upprepad frånvaro leder till kontakt med hemmet. | Längre prov där eleven byter skola under uppföljningen. |
| [23.3](PLAN-18-30.md#v2330) | HL-09.07, HL-13.07, HL-13.08, HL-13.09 | Håll en träff utan grundaren och kontrollera vem som tjänar poäng och pengar. | Rivalitet mellan klubbar. |
| [23.4](PLAN-18-30.md#v2340) | HL-09.06, HL-09.08, HL-09.15 | Två vänner väljer olika vägar. De kan fortfarande mötas efter skolan. | Fler universitet med olika antagningskrav. |
| [23.5](PLAN-18-30.md#v2350) | HL-09.09, HL-09.10, HL-09.11, HL-09.12 | Spara före sista tentan och följ första anställningen utan dubbla meriter. | Permanent boende på campus och längre prov av skift som krockar med studier. |
| [23.6](PLAN-18-30.md#v2360) | HL-10.01, HL-10.02, HL-10.05 | Öppna två olika verksamheter och kontrollera att kassorna hålls isär. | Fler verksamhetskombinationer och intressen utan färdighetskrav. |
| [23.7](PLAN-18-30.md#v2370) | HL-10.03, HL-10.04 | Två gäster kommer olika tider. Den ena går ut en stund och får korrekt nota. | Dörrbiljetter för övriga personer i världen. |
| [23.8](PLAN-18-30.md#v2380) | HL-10.06, HL-10.07, HL-14.12 | Avbryt halva lektionen. Kunden får rätt pris och en rimlig färdighetsökning. | Flera skyltade varor åt gången och fler kundpreferenser. |
| [23.9](PLAN-18-30.md#v2390) | HL-10.08, HL-10.09, HL-10.15, HL-10.16 | När en servitör slutar går det att lämna över ett pågående bord. | Kontrollera sittställning för alla justerade stolar. |
| [24.0](PLAN-18-30.md#v2400) | HL-10.10, HL-10.17, HL-10.18, HL-10.19 | En stamkund märker en prisändring och återkommer med en vän. Båda får egna omdömen och notor. | Besök pausas fortfarande om du lämnar själva tomten. |
### Fram till 25.0

Kod i [square/design](src/life/square/design.ts), [square/town](src/life/square/town.ts), [square/district](src/life/square/district.ts), [square/street](src/life/square/street.ts).

| Version | Inventering | Planens spelprov | Avgränsning eller kontrollpunkt |
| --- | --- | --- | --- |
| [24.1](PLAN-18-30.md#v2410) | HL-10.11, HL-10.12, HL-10.13 | Gör om ett barnrum. Övriga rum och familjens eget konto är opåverkade. | En visning per tomt och dag. Budgeten måste räcka till golvet. |
| [24.2](PLAN-18-30.md#v2420) | HL-11.01, HL-11.02 | Mormor hämtar barnbarnet en trappa upp. Grannen når tvättstugan men saknar nyckel till hemmen. | En tydlig rumsgräns krävs. Kontrollera indelningen vid sammanslagning av två lägenheter. |
| [24.3](PLAN-18-30.md#v2430) | HL-11.03, HL-11.09, HL-11.10 | Renovera en enhet. Den andra familjens hyra ändras inte av misstag. | Tre hyresnivåer. För utflyttning behövs en tillgänglig bostad. |
| [24.4](PLAN-18-30.md#v2440) | HL-11.04, HL-11.05, HL-11.06 | Laga samma läcka från två hushåll. En reparation och en nota skapas. | Buller räknas upp till tre rutor bort. Höjdskillnad dämpar ljudet. |
| [24.5](PLAN-18-30.md#v2450) | HL-11.07, HL-11.08, HL-18.04 | Ett barn träffar en granne på gården och känner igen personen nästa dag. | Besöket kräver att den inbjudna kan lämna sitt jobb och komma dit. |
| [24.6](PLAN-18-30.md#v2460) | HL-13.01, HL-13.02, HL-13.03, HL-13.04, HL-13.05 | Skydda ett hushåll och låt ett annat adoptera. Växla hushåll och följ nästa dag. | Personliga regler styr bakgrundsbeslut och skydd. De garanterar ingen viss händelse. |
| [24.7](PLAN-18-30.md#v2470) | HL-12.01, HL-12.02 | Vänd halvvägs, följ med in och ladda om vid tomtgränsen. Ingen person dubbleras. | Styr vid adresser längs en gata. Gatan och varje inredd tomt ritas var för sig. |
| [24.8](PLAN-18-30.md#v2480) | HL-12.03, HL-12.06, HL-12.07, HL-12.11 | Slå ett rekord och kontrollera att rätt namn dyker upp i nästa nummer. | Tre festivalteman. Tidningen har sju dagars historik. |
| [24.9](PLAN-18-30.md#v2490) | HL-12.04, HL-12.05, HL-12.10 | Lämna två likadana fynd. Ett samlingsmål nås en gång och båda givarna syns. | Tre grundfynd utlöser priset. Specialfynd har separata montrar. |
| [25.0](PLAN-18-30.md#v2500) | HL-12.08, HL-12.09, HL-18.15 | Följ ett beslut till förändrad gata och jämför med ett kvarter som röstade annorlunda. | Två förslag per tomt. Utfallet räknas vid dygnsskiftet. |
### Fram till 26.0

Kod i [square/work](src/life/square/work.ts), [square/profession](src/life/square/profession.ts).

| Version | Inventering | Planens spelprov | Avgränsning eller kontrollpunkt |
| --- | --- | --- | --- |
| [25.1](PLAN-18-30.md#v2510) | HL-14.01, HL-14.02, HL-14.03, HL-14.08 | Ta ett kvällsjobb och upptäck en krock innan det första passet. Ingen dubbel lön. | Fyra passfönster för extrajobb. Huvudyrket följer sitt eget schema. |
| [25.2](PLAN-18-30.md#v2520) | HL-14.04, HL-14.05, HL-14.06, HL-14.07, HL-14.17 | En erfaren sökande kvalar in utan examen och kan rädda ett jobb efter en svår vecka. | Yrken delar en modell för prestation och erfarenhet. |
| [25.3](PLAN-18-30.md#v2530) | HL-14.09 | Byt till patientens familj efter besöket. Behandlingen finns kvar. | Två diagnosgrupper. En pågående patient per behandlare. |
| [25.4](PLAN-18-30.md#v2540) | HL-14.10 | Återvänd nästa dag med ny information. Ett obekräftat rykte räcker inte för att avgöra fallet. | Två typer av spår. Fallet har ett vittne och en misstänkt åt gången. |
| [25.5](PLAN-18-30.md#v2550) | HL-14.11, HL-14.13, HL-18.19 | Sälj en robot, byt hushåll och prova att reparera samma exemplar. | En namngiven robot per hushåll. När ingen är på tomten beräknas städningen per dygn. |
| [25.6](PLAN-18-30.md#v2560) | HL-07.08, HL-07.09, HL-10.14, HL-14.14 | Byt kläder efter uppdraget. Motivet sitter kvar på rätt kroppsdel. | Motiv har ett rutnät på 8 × 8 och tre placeringar. |
| [25.7](PLAN-18-30.md#v2570) | HL-14.15, HL-14.16 | En framgång ger ett nytt erbjudande. Ett nej avslutar inte karriären. | Erbjudanden och fans styrs av berömmelse och privatliv. |
| [25.8](PLAN-18-30.md#v2580) | HL-15.01, HL-15.02, HL-15.06 | Flytta med djuret. Det känner igen sin ägare och hittar sin nya sovplats. | En matta eller dyna kan bli sovplats. Stora djur behöver bredare plats. |
| [25.9](PLAN-18-30.md#v2590) | HL-15.03, HL-18.05 | Samma trick fungerar i parken efter träning hemma. Ett trött djur får vila. | Banan följer valda möbler på en och samma tomt. |
| [26.0](PLAN-18-30.md#v2600) | HL-15.04, HL-15.05 | Boka om ett återbesök. Kontrollera patient, betalning och omdöme efter hushållsbyte. | En aktiv undersökning per veterinär. Remisser och återbesök sparas per djur. |
### Fram till 27.0

Kod i [square/farm](src/life/square/farm.ts), [square/homeLife](src/life/square/homeLife.ts), [square/events](src/life/square/events.ts).

| Version | Inventering | Planens spelprov | Avgränsning eller kontrollpunkt |
| --- | --- | --- | --- |
| [26.1](PLAN-18-30.md#v2610) | HL-15.10, HL-15.13 | Använd sista ägget till pannkakor. Det kan inte säljas samtidigt. | Höns i samma flock har gemensam skötsel. |
| [26.2](PLAN-18-30.md#v2620) | HL-15.11, HL-15.12, HL-18.11 | Stick av egen ull och ge bort plagget. Mottagaren kan bära det. | Halsduken ger värme. Fållan visas vid djuren och fungerar inte som byggvägg. |
| [26.3](PLAN-18-30.md#v2630) | HL-15.07, HL-15.08, HL-15.09, HL-15.14, HL-18.17 | Byt ryttare före tävlingen. Hästen behåller träningen medan ekipagets resultat förändras. | Föl och ridning följer speltiden. Tävlingen avgörs genom träningsvärden. |
| [26.4](PLAN-18-30.md#v2640) | HL-16.01, HL-16.02, HL-16.03, HL-16.04 | Gå in från kylan. Personen återhämtar sig och mätaren visar vad värmen kostar. | En zon per slutet rum. Öppna ytor använder bostadens grundtemperatur. |
| [26.5](PLAN-18-30.md#v2650) | HL-16.05, HL-16.06, HL-16.07, HL-16.08, HL-16.11 | Regn avbryter torkningen. Tvätten kan tas in utan att kläder eller pengar fördubblas. | Hemhjälp har dagpass eller övernattning med anvisad säng. Plagg tvättas i omgångar. |
| [26.6](PLAN-18-30.md#v2660) | HL-16.09, HL-16.10, HL-17.01 | Uppfyll målet och ge bort apparaten med historik och funktion kvar. | Tekniska mål följs automatiskt. Egna fritextmål bekräftas av spelaren. |
| [26.7](PLAN-18-30.md#v2670) | HL-17.02, HL-17.03, HL-17.08, HL-17.09 | Flytta arvtagaren före överlåtelsen. Ingen blir utan omsorg eller får samma företag två gånger. | Ett föremål och en mottagare per testamente. Pengar fördelas i förvalda andelar. |
| [26.8](PLAN-18-30.md#v2680) | HL-16.12, HL-16.15 | Starta en brand i testhuset med låsta dörrar. Kontrollera räddning, utväg och ersättningskostnad. | Frivillig risk. Spridning sker till högst tre ytterligare föremål. |
| [26.9](PLAN-18-30.md#v2690) | HL-17.04, HL-17.05, HL-17.06, HL-17.07 | Håll ett avsked för två hushåll. Olika sorgereaktioner kvarstår efter laddning. | Varje ceremoni gäller en vald avliden. |
| [27.0](PLAN-18-30.md#v2700) | HL-13.06, HL-16.13, HL-16.14 | Prova frivillig pension och ett simulerat dödsfall i varsin kopia. Kontrollera att alla barn och djur har ett hem. | Sista vuxna vårdnadshavaren skyddas. Olyckor är valfria. |
### Fram till 28.0

Kod i [square/leisure](src/life/square/leisure.ts), [square/outings](src/life/square/outings.ts).

| Version | Inventering | Planens spelprov | Avgränsning eller kontrollpunkt |
| --- | --- | --- | --- |
| [27.1](PLAN-18-30.md#v2710) | HL-18.02, HL-18.03, HL-18.08 | Byt ett kort och bjud in tidigare ägaren till föreställningen. Kortet finns på en plats. | Fem kortmotiv. Kort överlämnas till närvarande familjemedlemmar. |
| [27.2](PLAN-18-30.md#v2720) | HL-18.01, HL-18.26, HL-18.27 | En deltagare lämnar mitt i serien. Övriga avslutar med rätt resultat. | Bokad gruppserie kräver en bowlingbana. Varje spelare har egen poängrad. |
| [27.3](PLAN-18-30.md#v2730) | HL-18.12, HL-18.13, HL-18.14 | Servera mat ur den egentillverkade skålen i ett annat hem. | Unika alster hanteras i boken. Hemmet har en gemensam utställningsplats. |
| [27.4](PLAN-18-30.md#v2740) | HL-18.21, HL-18.22 | Publicera en gång och kontrollera utbetalningen efter ett hushållsbyte. | Verk sparas som repertoar med licens och intäkter. Egna ljudfiler ingår inte. |
| [27.5](PLAN-18-30.md#v2750) | HL-18.23, HL-18.24, HL-18.25 | En artist uteblir. Värden ändrar ordningen utan att hela kvällen ställs in. | Scenordningen gäller de närvarande. Publiken måste vara på samma tomt. |
| [27.6](PLAN-18-30.md#v2760) | HL-18.06, HL-18.09, HL-18.28, HL-18.31 | Byt om före bad och återgå till rätt kläder. En upptagen plats kan inte dubbelbokas. | Oväder kan stänga en aktivitet. Bubbelbadet bokas av en vuxen. |
| [27.7](PLAN-18-30.md#v2770) | HL-18.20, HL-18.32 | Spara ett halvfärdigt projekt och slutför det med en annan vuxen. | Raketen är ett hushållsprojekt. Resan är ett uppdrag med start och återkomst. |
| [27.8](PLAN-18-30.md#v2780) | HL-19.01, HL-19.02, HL-19.04, HL-19.14 | Återvänd nästa sommar med samma grupp. Kontrollera gamla vänskaper och nya åldrar. | Två till fem dagar, två valbara pass per dag och ett resmål per bokning. |
| [27.9](PLAN-18-30.md#v2790) | HL-19.03, HL-19.11, HL-18.07 | Avbryt ett moment vid oväder och återuppta poängräkningen senare. | Tre tävlingsomgångar. Väderstopp bevarar resultatet. |
| [28.0](PLAN-18-30.md#v2800) | HL-19.05, HL-19.06, HL-19.07, HL-19.12 | Vänd med en trött deltagare. Hela gruppen ska gå att få hem även efter en missad avgång. | Tre svårighetsgrader med stationer i backen. Åkningen styrs via aktiviteter. |
### Fram till 29.0

Kod i [square/outings](src/life/square/outings.ts), [square/studio](src/life/square/studio.ts), [studio/share](src/life/studio/share.ts).

| Version | Inventering | Planens spelprov | Avgränsning eller kontrollpunkt |
| --- | --- | --- | --- |
| [28.1](PLAN-18-30.md#v2810) | HL-19.08, HL-19.09 | Byt hushåll mitt under resan. Båten finns på rätt plats när resan återupptas. | Båten rör sig i ett område på 7 × 5 positioner. Storm stoppar färden. |
| [28.2](PLAN-18-30.md#v2820) | HL-19.10, HL-19.13 | Återvänd med rätt redskap. Det första fyndet ligger kvar på museet. | Ett tempel, en sidokammare och ett valv. Gåtorna sparas per hushåll. |
| [28.3](PLAN-18-30.md#v2830) | HL-21.02 | Spela offline på två enheter. Behåll båda ändringarna som skilda kopior. | De tio senaste kopiorna sparas i den här webbläsaren. Privat nätsynk behöver en HTTPS-tjänst. |
| [28.4](PLAN-18-30.md#v2840) | HL-20.01, HL-20.03 | Hämta ett rum med en saknad möbel. Visa vad som ersätts innan placering. | Fyra lokala exempel. Hämtning av granskade bidrag kräver nätåtkomst. |
| [28.5](PLAN-18-30.md#v2850) | HL-20.02, HL-20.04 | Importera samma familj två gånger. Inga band till originalvärlden eller en privat bild följer med. | Familjemallar innehåller valda utseenden. Kontrollera namn före delning. |
| [28.6](PLAN-18-30.md#v2860) | HL-20.05, HL-20.06 | Öppna en skapelse på mobil och dator och prova att använda den. | Möbler är varianter av fem grundmodeller. Tillägg består av data. |
| [28.7](PLAN-18-30.md#v2870) | HL-20.10 | Ett importerat heltidspass för vuxna erbjuds inte en tonåring. | Arbetspassen använder spelets befintliga interaktioner. |
| [28.8](PLAN-18-30.md#v2880) | HL-20.11 | En otillåten handling blockeras även om den kommer från ett importerat paket. | Välj bland tillåtna relationseffekter och behov. Ingen extern kod körs. |
| [28.9](PLAN-18-30.md#v2890) | HL-20.07, HL-20.08 | Stäng av ett paket, spara i en kopia och aktivera det igen utan förlust. | En tidigare revision per paket. Beroenden identifieras med namn. |
| [29.0](PLAN-18-30.md#v2900) | HL-20.09 | Hämta en uppdatering som inte passar. Backa utan att förlora den byggda tomten. | Offentliga förslag kräver GitHub-konto. Bara öppna ärenden märkta gallery visas. |
### Fram till 30.0

Kod i [square/legacy](src/life/square/legacy.ts), [square/harbour](src/life/square/harbour.ts), [square/signals](src/life/square/signals.ts).

| Version | Inventering | Planens spelprov | Avgränsning eller kontrollpunkt |
| --- | --- | --- | --- |
| [29.1](PLAN-18-30.md#v2910) | HL-17.10, HL-17.11 | Ett privat samtal blir inte offentligt utan att någon för det vidare. | Hovlivet kan slås på oberoende av fantasi. |
| [29.2](PLAN-18-30.md#v2920) | HL-22.01, HL-22.09 | Besök ett nytt hushåll utan att den avlidne återfår ett redan överlåtet företag. | En gestalt lånar den avlidnes krafter. Ägarskap följer inte med. |
| [29.3](PLAN-18-30.md#v2930) | HL-22.02, HL-22.03 | Kontrollera ursprungligt släktträd och att en nyfödd bara har åldersriktiga val. | Minnet av föregående liv ger ingen vuxen relation eller titel. |
| [29.4](PLAN-18-30.md#v2940) | HL-22.04, HL-22.05 | En nattaktiv förälder kan sköta sitt arbete och ordna hämtning utan att barnets dygn vänds. | Nattåterhämtning gäller vuxna. Barn behåller sin vanliga dygnsrytm. |
| [29.5](PLAN-18-30.md#v2950) | HL-22.06, HL-22.08, HL-22.13 | Återgå till vardagsform med samma familj, kläder och inventarier. | Blad kan skördas eller köpas vid bryggning. Följeslagaren arbetar på morgonen. |
| [29.6](PLAN-18-30.md#v2960) | HL-22.07, HL-22.14, HL-22.15 | Byt form i vatten och åldras på land. Föräldrar och relationer förblir korrekta. | En aktiv form i taget. Havsformen syns under bad. |
| [29.7](PLAN-18-30.md#v2970) | HL-22.10, HL-22.12 | Avstå från önskningen. Historien kan ändå avslutas. | Flera lösningar delar slutmål. Önskebrunnen är frivillig. |
| [29.8](PLAN-18-30.md#v2980) | HL-22.16 | I en vanlig värld leder samma observation till ett vetenskapligt fynd. | Tre signalord. Familjen Vela behöver ett ledigt hem. |
| [29.9](PLAN-18-30.md#v2990) | HL-22.11 | Res tillbaka mitt i ett uppdrag. Återvänd senare med rätt relationer och ett fungerande hem. | Två gillen och tre uppdragstyper i Solsund. |
| [30.0](PLAN-18-30.md#v3000) | Generationsscenario | Spela samma generationsskifte med och utan fantasi, dela enbart huset och öppna sparningen på nytt. | En vuxen i hushållet tar över ansvaret. En nära vän som kan flytta in får bli efterträdare. Fastigheten tillhör familjen. Huset behåller de 24 senaste ändringarna och generationsskiftena. |
