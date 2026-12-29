# Livet vid torget · Webbutgåva 30.0.0

[Spela på GitHub Pages](https://felixarvid2.github.io/Hearthside-life-2d/) · [Plan och spelprov](PLAN-18-30.md) · [Granskning](GRANSKNING-30.md) · [Tidigare steg](STATUS-24.md)

## Spela i webbläsaren

1. Öppna spelet på GitHub Pages eller ladda ner och öppna `Hearthside-Life.html`. Du kan också köra `npm ci`, `npm run build` och servera katalogen `docs` lokalt.
2. Välj ett nytt hushåll eller importera en exporterad kopia av en äldre värld. Använd en ny sparplats. Webbläsaren håller lokal lagring för olika adresser åtskild.
3. Öppna **Familjeboken → Livet vid torget**. Välj ett av sex områden och sedan kapitel. Bocken betyder att hushållet har gjort något i kapitlet. Den visar inte att du har spelat igenom hela kapitlet.
4. Välj en vuxen för hyresavtal och yrkesfall. Välj en yngre familjemedlem för barnens aktiviteter. För en aktivitet med klocksymbol behöver personen vara ledig och tiden gå. Du kan avbryta från handlingskön.
5. För generationsskiftet väljer du ett familjelöfte, bygger om hemma med hammaren och väljer en annan vuxen i hushållet, ett kafé och ett recept. Avsluta öppna notor och lämna över nycklarna hemma. Spara porträttet i albumet. Fantasi är ett separat val i Arvet.

Världsfilen innehåller hushållen och deras historia. Använd husdelning för att bara dela huset. [Lagringstjänsten](services/README.md) är frivillig och körs separat. Ingen gemensam server ingår i webbfilen.

## Kapitel för kapitel

| Steg | Spelbart | Avgränsning |
| --- | --- | --- |
| 24.1 | Inred åt en granne · Inred på plats med kundens budget, välj rum, möbler och färg och visa resultatet. Intervjua kunden och få bonus för rätt stil. | En visning per tomt och dag. Budgeten måste räcka till golvet. |
| 24.2 | En adress, flera hem · Lägg flera rum på samma avtal, dela övriga ytor och ge en gäst nyckel. Gångvägar och kafébesök tar hänsyn till privata ytor. Dela ut och återkalla nycklar även efter ombyggnad. | En tydlig rumsgräns krävs. Kontrollera indelningen vid sammanslagning av två lägenheter. |
| 24.3 | Min första hyresgäst · Flytta en granne till den hyrda adressen. Skick, hyra och eventuell skuld följer avtalet mellan två hushåll. Reglera skulder och följ hyresvärdens besked. | Tre hyresnivåer. För utflyttning behövs en tillgänglig bostad. |
| 24.4 | Ljud genom väggen · Anmäl fel, reparera, protestera mot lång väntan och säg upp kontraktet. Ljud på närliggande våningar kan väcka grannar. Klaga och få lugn. | Buller räknas upp till tre rutor bort. Höjdskillnad dämpar ljudet. |
| 24.5 | Gårdsfest · Dela mat och hemligheter med närvarande grannar. Barn kan leka tre lekar. Bjud in någon som bor i kvarteret. | Besöket kräver att den inbjudna kan lämna sitt jobb och komma dit. |
| 24.6 | Grannarnas beslut · Tillåt barn, adoption, husdjur, pension och risker per grannhushåll. Skydda en viss familj från risker. | Personliga regler styr bakgrundsbeslut och skydd. De garanterar ingen viss händelse. |
| 24.7 | Promenaden hemifrån · Ändra mål under promenaden. Se nästa ankomst och senaste stopp även efter omladdning. Välj riktning eller gå in genom en dörr längs gatan. | Styr vid adresser längs en gata. Gatan och varje inredd tomt ritas var för sig. |
| 24.8 | Det händer i kvarteret · Se skickliga invånare, besök dagens festival och välj radiokanal på tomten. Läs lokaltidningen och tävla på festivalplatsen. | Tre festivalteman. Tidningen har sju dagars historik. |
| 24.9 | Vår gemensamma samling · Donera fynd över hushållsgränser. Alla givare får en engångsbelöning när samlingen är komplett. Besök Torgets museum och se gåvorna. | Tre grundfynd utlöser priset. Specialfynd har separata montrar. |
| 25.0 | Staden förändras · Rösta om grönska eller återvinning. Återvinn möbler ur förrådet och bygg en stol billigare. Använd återvunnet material för att snygga upp området. | Två förslag per tomt. Utfallet räknas vid dygnsskiftet. |
| 25.1 | Två jobb, en kalender · Sök extrajobb, jämför scheman, byt pass, arbeta i kön och ta ledigt. Kontrollera även restid och kalender. | Fyra passfönster för extrajobb. Huvudyrket följer sitt eget schema. |
| 25.2 | Vägen genom yrket · Utvecklas genom betalda pass, mentor, karriärväg och förmåner. Missade pass ger varningar. Ha utvecklingssamtal efter en varning. | Yrken delar en modell för prestation och erfarenhet. |
| 25.3 | På mottagningen · Besök Torghuset, kalla in en patient, undersök tillsammans, ställ diagnos och slutför behandlingen. Följ patientens återhämtning efter hemkomsten. | Två diagnosgrupper. En pågående patient per behandlare. |
| 25.4 | Vem såg vad? · Säkra spår, analysera i labbet, hör vittnet, identifiera den misstänkta och lämna rapport. Besök platsen och jämför vittnesuppgifter med fynd. | Två typer av spår. Fallet har ett vittne och en misstänkt åt gången. |
| 25.5 | Verkstad och laboratorium · Bygg prototyper och en namngiven städrobot. Använd den, reparera den eller sälj den. Den söker väg mellan våningar och behåller serienumret efter försäljning. | En namngiven robot per hushåll. När ingen är på tomten beräknas städningen per dygn. |
| 25.6 | Egen studio · Rita ett motiv på 8 × 8 pixlar. Välj placering och fotografera ett porträtt till albumet. Boka en kund och leverera beställt motiv på rätt kroppsdel. | Motiv har ett rutnät på 8 × 8 och tre placeringar. |
| 25.7 | Ett ansikte på affischen · Provspela, spela in scener och få betalda erbjudanden efter framgångar. Välj själv när fans kan komma nära. | Erbjudanden och fans styrs av berömmelse och privatliv. |
| 25.8 | Skapa en fyrbent vän · Anpassa hund och katt med sex utseendeval. Mata hamstern och städa. Tilldela djuret en egen sovplats i hemmet. | En matta eller dyna kan bli sovplats. Stora djur behöver bredare plats. |
| 25.9 | Träna tillsammans · Träna djuret och låt det vila. Öva också vid klätterväggen. Bygg en hinderbana, byt ordning och fortsätt efter vila. | Banan följer valda möbler på en och samma tomt. |
| 26.0 | Grannens djurklinik · Remittera ett djur till ett annat hushåll. Ta emot det på kliniken, behandla och debitera ägaren en gång. Ta emot flera remisser, fyll på medicin och boka om återbesök. | En aktiv undersökning per veterinär. Remisser och återbesök sparas per djur. |
| 26.1 | Ägg till frukost · Sköt höns, kläck ägg, laga frukost och mata en vildkanin. Bygg en fålla och följ råvarans ursprung. | Höns i samma flock har gemensam skötsel. |
| 26.2 | Ull och mjölk · Samla mjölk och ull. Stick en halsduk som kan säljas eller värma en annan person. Ställ ut djur på mässan. | Halsduken ger värme. Fållan visas vid djuren och fungerar inte som byggvägg. |
| 26.3 | Från föl till mässa · Följ ett föl till vuxen häst, träna, delta i mässa och lagra nektar. Träna olika ryttare på samma häst. | Föl och ridning följer speltiden. Tävlingen avgörs genom träningsvärden. |
| 26.4 | Väder som känns · Anpassa termostat och klädsel till temperaturen. Värme kostar pengar och kyla påverkar orken. Styr temperatur och kostnad per rum. | En zon per slutet rum. Öppna ytor använder bostadens grundtemperatur. |
| 26.5 | Tvättdag · Klädbyten ger tvätt. Tvätta, torka och hantera vatten och damm per plan. Anlita hjälp. Fördela uppgifter och ge hemhjälpen ett rum. | Hemhjälp har dagpass eller övernattning med anvisad säng. Plagg tvättas i omgångar. |
| 26.6 | Saker värda att rädda · Renovera föremål, gör uppgraderingar och skriv livsmål. Ge bort en uppgraderad apparat med tillverkarens historia kvar. | Tekniska mål följs automatiskt. Egna fritextmål bekräftas av spelaren. |
| 26.7 | Vem tar över? · Välj familjevärdering, efterträdare, omsorgsansvarig och testamentstagare. Välj andel och ett föremål ur förrådet. | Ett föremål och en mottagare per testamente. Pengar fördelas i förvalda andelar. |
| 26.8 | När olyckan är framme · Slå på köksbrand, släck själv eller kalla på hjälp och ersätt skadad utrustning. Öva utrymning och se om elden kan spridas. | Frivillig risk. Spridning sker till högst tre ytterligare föremål. |
| 26.9 | Ett gemensamt farväl · Minns en avliden, tänd ljus, håll tal och ta begravningsuppdrag. Bjud in anhöriga och ge individuellt stöd. | Varje ceremoni gäller en vald avliden. |
| 27.0 | Nästa generation · Välj olycksrisker separat. Extremt låga behov kan få följder för vuxna och efterlevande. Utbilda en annan vuxen i första hjälpen eller gå i pension. | Sista vuxna vårdnadshavaren skyddas. Olyckor är valfria. |
| 27.1 | Barnens egen scen · Byt samlarkort, spela kortmatch, testa dockteater, origami, insekter och dykning. Spåra tidigare kortägare och ge fantasivännen en roll. | Fem kortmotiv. Kort överlämnas till närvarande familjemedlemmar. |
| 27.2 | En kväll i hallen · Spela tio bowlingrutor, välj riktning, jaga rekord, gör bus och gå med i spelturneringar. Boka en gruppserie i Tegelbruket med spärrar, strike och bonuskast. | Bokad gruppserie kräver en bowlingbana. Varje spelare har egen poängrad. |
| 27.3 | Det vi gör för hand · Skapa korsstygn, keramik och smycken och välj vad familjen ska behålla eller sälja. Följ material, plats och skapare när någon ger bort en skål. | Unika alster hanteras i boken. Hemmet har en gemensam utställningsplats. |
| 27.4 | Från övning till eget verk · Öva på tre instrument, döp egna verk och få royalty under en vecka. Spela duett och spara minnet av spelningen. | Verk sparas som repertoar med licens och intäkter. Egna ljudfiler ingår inte. |
| 27.5 | Öppen scen · Öva sång, komik, DJ och dans. Välj medspelare och uppträd. Boka en scen och ändra spelordning efter avhopp. | Scenordningen gäller de närvarande. Publiken måste vara på samma tomt. |
| 27.6 | Året på gården · Skapa pumpor och gör gemensamma säsongsaktiviteter. Byt automatiskt till badkläder även i en grupp. | Oväder kan stänga en aktivitet. Bubbelbadet bokas av en vuxen. |
| 27.7 | Under stjärnorna · Använd teleskopet, bygg en raket i steg och ge dig ut på uppdrag. Res till Stjärnberget för att bygga och skjuta upp raketen. | Raketen är ett hushållsprojekt. Resan är ett uppdrag med start och återkomst. |
| 27.8 | Vårt sommarläger · Planera ett återkommande läger med resa, aktiviteter, hänsyn till skola och arbete samt hemfärd. Boka tält, aktiviteter och tider. Bjud med en vän. | Två till fem dagar, två valbara pass per dag och ett resmål per bokning. |
| 27.9 | Utmaningen i skogen · Öva bågskytte, gör örtmedicin och tävla i lag. Fortsätt lagkampen när stormen lagt sig. | Tre tävlingsomgångar. Väderstopp bevarar resultatet. |
| 28.0 | Från fjäll till varm källa · Välj svårighet på snön, förbered en topptur och återhämta dig på spa. Res till Lindvallen med rep och hjälmar. | Tre svårighetsgrader med stationer i backen. Åkningen styrs via aktiviteter. |
| 28.1 | En ö i förändring · Styr båten på sjökortet och förbättra revets skick för djurlivet. Styr i vattnet utanför Solvik med pilknapparna. | Båten rör sig i ett område på 7 × 5 positioner. Storm stoppar färden. |
| 28.2 | Bakom den gamla stigen · Hitta templet, öppna porten, gräv och datera fynd. Hitta sidokammaren, lös sigillen och ta med redskap. | Ett tempel, en sidokammare och ett valv. Gåtorna sparas per hushåll. |
| 28.3 | Min värld på två enheter · Jämför lokal och extern värld. Välj riktning och upptäck konflikter vid samtidig skrivning. Behåll båda versionerna som lokala återställningspunkter. | De tio senaste kopiorna sparas i den här webbläsaren. Privat nätsynk behöver en HTTPS-tjänst. |
| 28.4 | Husbiblioteket · Granska, sök och dela ritningar och rum med miniatyrer. Jämför ersättningsmöbler, pris och placering före köp. | Fyra lokala exempel. Hämtning av granskade bidrag kräver nätåtkomst. |
| 28.5 | Dela bara det jag valt · Exportera familjemall eller motiv separat från världen. Läs in en mall i en annan värld. Välj ledig adress för familjen. | Familjemallar innehåller valda utseenden. Kontrollera namn före delning. |
| 28.6 | Skapa innehåll i spelet · Skapa datapaket och anpassa styrkan på en spelregel. Tillverka egna sittmöbler med vald färg och pris. | Möbler är varianter av fem grundmodeller. Tillägg består av data. |
| 28.7 | Skriv ett yrke · Skapa ett yrkesuppdrag med erfarenhetskrav, övning och ersättning. Ange arbetsdagar, åldersgrupp och karriärväg. | Arbetspassen använder spelets befintliga interaktioner. |
| 28.8 | Egna berättelser · Skapa en social handling eller daglig önskan som påverkar relationer och behov. Lägg till ett svar och välj vem handlingen passar. | Välj bland tillåtna relationseffekter och behov. Ingen extern kod körs. |
| 28.9 | Spela med tillägg · Installera, pausa, återuppta eller ta bort validerade tillägg per hushåll. Se saknade beroenden och gå tillbaka en version. | En tidigare revision per paket. Beroenden identifieras med namn. |
| 29.0 | Skaparnas marknad · Sök, granska, hämta och dela i en valfri gemensam katalog. Öppna galleriet eller anslut en egen gruppkatalog. | Offentliga förslag kräver GitHub-konto. Bara öppna ärenden märkta gallery visas. |
| 29.1 | Familjens rykte · Välj att avslöja en hemlighet, följ ryktet och fäktas om rang. Bjud till hovet, utse titelns arvtagare och be om ursäkt. | Hovlivet kan slås på oberoende av fantasi. |
| 29.2 | Huset som minns · Aktivera spöken och hemsökelse och genomför en seans tillsammans. Knyt en gestalt och en skyddskraft till familjehistorien. | En gestalt lånar den avlidnes krafter. Ägarskap följer inte med. |
| 29.3 | En sista önskan · Följ en avlidens ouppfyllda mål och låt en själ födas på nytt. Bevara enbart ett minne i den nya identiteten. | Minnet av föregående liv ger ingen vuxen relation eller titel. |
| 29.4 | Nattens invånare · Byt form, använd krafter och hantera nattliv och solljus. Bilda en krets och möts i månskenet. | Nattåterhämtning gäller vuxna. Barn behåller sin vanliga dygnsrytm. |
| 29.5 | I växthuset · Brygg elixir, lär dig förmågor och odla med växtfolkets krafter. Skörda blad och låt följeslagaren vattna växter. | Blad kan skördas eller köpas vid bryggning. Följeslagaren arbetar på morgonen. |
| 29.6 | En ovanlig släkt · Spela älva eller sjöjungfru och låt en nyfödd ärva en livsform. Återhämta dig genom simning eller dagsljus. | En aktiv form i taget. Havsformen syns under bad. |
| 29.7 | Mysteriet på ön · Följ spår på Solsund, använd museets fynd eller ett rykte från gårdsfesten och välj bort önskebrunnen om du vill. Följ det valda spåret efter omladdning. | Flera lösningar delar slutmål. Önskebrunnen är frivillig. |
| 29.8 | Främmande stjärnor · Rapportera en ny stjärna eller tyd signalerna och ge familjen Vela en egen adress. Barn kan ärva formen. Spela vidare med besökarnas familj. | Tre signalord. Familjen Vela behöver ett ledigt hem. |
| 29.9 | På andra sidan havet · Ta båten till Solsund, välj gille, kartlägg, handla och förhandla på plats. Återvänd senare med sparade handelsvillkor. Lojalitet påverkar pris och ersättning. | Två gillen och tre uppdragstyper i Solsund. |
| 30.0 | Huset vi lämnar efter oss · Renovera huset, fullfölj ett löfte och för över kaféansvar, husansvar, recept och djur. Bevara minnen och lägg till ett albumfoto. Se vem som ändrade huset och vem som fick nycklarna. | En vuxen i hushållet tar över ansvaret. En nära vän som kan flytta in får bli efterträdare. Fastigheten tillhör familjen. Huset behåller de 24 senaste ändringarna och generationsskiftena. |
