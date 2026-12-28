# Hearthside Life · Pixel Edition

En isometrisk webbutgåva av [Hearthside Life](https://github.com/felixarvid2/Hearthside_life/tree/06231e68e9b728bb48130959f7ae9b2caa653064) med grafik skapad med PixelForge.

**[Spela direkt i webbläsaren](https://felixarvid2.github.io/Hearthside-life-2d/)** · **[Ladda ner spelet](https://github.com/felixarvid2/Hearthside-life-2d/raw/refs/heads/main/Hearthside-Life.html)** · [Garderoben](screenshots/wardrobe.png) · [Poolen](screenshots/pool.png)

![Hearthside Life med isometrisk vy över starthuset och poolen](screenshots/menu.png)

## Nytt i 2.0.0

- Välj **Nytt spel → Tre generationer**. Maj, Alva och Nils i familjen Ek har sex gemensamma mål i **Familjeboken → Generationer**. Barn och tonåringar växer upp efter tre speldagar i den här starten.
- Fotografera familjen, dela småbarnsomsorg, gå på fritidsgrupp, ta ett extrajobb och skapa en återkommande högtid.
- Hjälp ett vuxet barn att flytta, välj vilka möbler som följer med och växla mellan släktens hem. Ge vidare en klenod och se tidigare ägare, adresser och minnen.
- Välj **Offline** i huvudmenyn för installationshjälp. Vänta på bekräftelsen av offlinekopian innan du stänger av nätet. Använd **Hämta sparfil** för att flytta mellan app och webbläsare. De har separata sparplatser.
- [Bygg Android-appen](platform/android/README.md) med samma HTML och Androids filväljare. Den behöver ingen nätverksbehörighet.

## Nytt i 1.0.0

- Välj **Nytt spel → Skapa ett hushåll** eller spela familjen Berg. I garderoben kan du spara en favorit med frisyr och kläder.
- Öppna den gröna boken bredvid porträtten. På mobil visar **Sidor** innehållsförteckningen. **Vårt år** samlar dagens tider och familjens årstider.
- Lägg morgonrutiner och sysslor i kalendern, välj kock till familjemiddagen och planera utflykter med hemresa. Klockan pausar medan boken är öppen.
- **Jobb och fritid** ger en person ett sjudagarsmål. **En vecka i huset** utmanar hela familjen att betala räkningar, umgås och må bra.
- **Vårt år → Hämta sparfil** laddar ned världen som JSON. På den andra enheten väljer du **Ladda spel → Importera en värld**.

## Nytt i 0.2.1

I stående läge finns två knappar nere till höger. När båda är stängda är rutan 100 × 56 pixlar vid normal textstorlek.

- **Hjärtat** fäster den valda personens sex behov i hörnet. Tryck igen för att lossa dem. Webbläsaren minns ditt val. Ett utropstecken varnar om något behov är akut även när mätarna är dolda.
- **Mätarna** öppnar personens behov i detalj. Tryck på **namnet eller aktiviteten** under mätarna för att se kön. Väljer du ett annat porträtt följer mätarna med.
- **Kameran** visar knappar för att vrida, zooma, ändra väggar och tak eller centrera på personen. Tryck utanför för att stänga kameran. Behoven kan vara kvar. I liggande läge sitter kameraknapparna i nederkanten.

[Liten ruta](screenshots/mobile.png) · [Fästa behov vid poolen](screenshots/mobile-needs.png) · [Kamera och behov tillsammans](screenshots/mobile-camera.png)

## Nytt i 0.2.0

- Välj **SV** eller **EN** i huvudmenyn eller inställningarna. Språkvalet sparas på enheten. Svenskan är preliminär. Delar av katalogen och spelets meddelanden är maskinöversatta med Argos Translate och vissa texter är fortfarande på engelska. Språkbytet fungerar offline.
- **Nytt spel → Skapa ett hushåll → Identitet** har Man och Kvinna på svenska och Man och Woman på engelska. Pronomen och romantiska intressen väljs separat. De interna värdena i äldre sparfiler är oförändrade.
- **Nytt spel → Familjen Berg** låter dig spela Lo och hans dotter Liv med jobb, skola och en gemensam budget. Klicka på ett porträtt för att välja person. Tryck på hjärtat för att visa behov och aktiviteter. Tryck på aktiviteterna för att hantera kön.
- **Bygg → Rum → Rumsstilar** sparar dörrar, fönster, vägghöjd och valda ytskikt lokalt på enheten. Använd en sparad stil i ett annat hus och rita själv rummets mått. Möbler och ritningar ingår inte i stilen. Rumsstilar följer inte med vid världsexport.
- **Guidad start** innehåller nu garderoben och bad. Nya sparfiler visar hushållets förnamn.

[Utvecklingsplan fram till 3.0.0](ROADMAP.md) · [Karaktärsskaparen](screenshots/creator.png) · [Familjen Berg](screenshots/family.png)

## Spela

Välj **Spela direkt i webbläsaren** ovan eller ladda ner Hearthside-Life.html för att spela offline. Instruktionerna nedan använder de engelska knappnamnen. Alla resurser som behövs under spelet finns i HTML-filen.

- **Quick Play** startar med Maren i ett möblerat hus med pool. Välj **New Game → Create a Household** för att skapa ett eget hushåll.
- Klicka på golvet för att gå. Klicka på en person eller möbel för att se aktiviteter. Dra i världen för att flytta kameran, använd mushjulet för att zooma och välj **Turn left** eller **Turn right** för att vrida kameran.
- Välj **Wardrobe** eller tröjan på mobil. Välj kategori, plagg, färger och tillbehör. Välj **Wear now → Save outfits** för att byta direkt. Du kan spara upp till fem alternativ per kategori.
- **Swimwear** visar badkläderna. Det första alternativet används automatiskt. Om du har skapat flera kan du välja ett annat och trycka **Use for baths and swimming → Save outfits**. En person som redan har badkläder på behåller dem.
- Klicka på vattnet och välj **Swim in the Pool** eller **Relax in the Pool**. Starta tiden med spela-knappen om spelet är pausat. Personen tar också på sig badkläder i dusch och badkar. Efteråt byter personen tillbaka. Duschen finns i starthuset. Ett badkar kan köpas via **Buy**.
- **Build** öppnar byggverktygen. **Map** visar andra platser i grannskapet.

## Jobb och karriärer

Klicka på den valda personens porträtt och välj **Career**. En arbetslös person kan välja **Take job**. Den som redan är anställd behöver lämna sitt nuvarande jobb först. Arbetspass sker utanför tomten. Du kan välja arbetsinsats och följa lön, schema, prestation och befordringskrav.

- **13 vuxenkarriärer med tio nivåer var** omfattar matlagning, journalistik, mjukvaruutveckling, medicin, musik, näringsliv, trädgårdsanläggning, utbildning, bildkonst, vetenskap, idrott, design och arkitektur samt hotell och service.
- **Fyra tonårsjobb med tre nivåer var** finns på kaféet, i matbutiken, på badet och hos hundrastningsföretaget. Passen ligger efter skolan eller på helgen.

## Spara

Pixelutgåvan lagrar sparfiler och inställningar separat från originalet. Lokal lagring beror på webbläsarens inställningar och kan vara begränsad för lokala HTML-filer. Exportera viktiga världar som säkerhetskopia. För att prova en äldre värld kan du exportera den från originalspelet och välja **Load Game → Import a world file** här. Spara alltid en kopia av originalet. Alla äldre versioner har inte kompatibilitetstestats. Startpoolen läggs till när starthuset skapas och byggs inte in i befintliga sparfiler.

## Bygg webbutgåvan

Kör följande i projektmappen med Node.js 20 eller senare.

```sh
npm install
npm test
npm run build
```

Bygget skapar Hearthside-Life.html och en identisk kopia i docs/index.html. GitHub Pages publicerar rotmappen på grenen `gh-pages`. När spelet uppdateras behöver innehållet i docs, inklusive .nojekyll, läggas i roten på den grenen. För att köra via en lokal webbserver kan du använda `python -m http.server 8000 --bind 127.0.0.1` och öppna http://127.0.0.1:8000/Hearthside-Life.html. Testerna täcker köp av badkar, ångra och gör om, bad, dusch, simning, avbrott, återställning av kläder samt export och import. För varje jobb kontrolleras även anställning, ett arbetspass på första nivån, hemkomst, lön och uppsägning.

### Testa mobilvyn

Med Python och Playwright kan du köra `python tests/mobile_hud.py` efter bygget. Installera vid behov med `python -m pip install playwright` och `python -m playwright install chromium`. Testet öppnar en egen webbläsarprofil och kontrollerar bland annat personbyte, alla sju kameraknappar, skärmrotation, byggläge och att hjärtats inställning finns kvar efter omladdning.

## Grafik och kod

Hearthside Lifes simulering, värld, hushåll, byggsystem, katalog och gränssnitt finns i src. Pixelversionen använder en isometrisk Canvas 2D-vy i pixel/view.js, figur- och porträttlager i pixel/figures.js och menytemat i pixel/ui.css. Endast moduler som behövs av src/main.ts ingår i webbygget. Äldre utvecklingsvyer och 3D-kod i källträdet används inte av pixelvyn.

Utseendet är förenklat i pixelstorlek. Flera frisyrer och plagg delar grundform. Alla reglage för ansikte och kropp ger inte en unik synlig ändring. Animationer, ytmönster, tak och en del byggförhandsvisningar är förenklade. Katalogen använder 577 modeller i fyra riktningar, fyra handritade pixelobjekt och två närliggande modeller för den enkla trappan och solstolen.

### Återskapa pixelgrafiken vid behov

Bygget använder de färdiga bilderna i pixel. För att generera dem på nytt används Python 3.10+ med [PixelForge](https://github.com/saldestechnology/pixelforge/tree/f364063ab3a1ae4415d39cfa142e5118648d0c02). Kör i en Python-miljö med pip. Möblerna i pixel/furniture kommer från originalspelets public/assets/furniture.

```sh
python -m pip install git+https://github.com/saldestechnology/pixelforge.git@f364063ab3a1ae4415d39cfa142e5118648d0c02
cd pixel
python forge.py
python land.py
python props.py
../node_modules/.bin/esbuild ../src/content/index.ts --bundle --platform=node --outfile=catalog.cjs
node bake.cjs furniture
python atlas.py
cd ..
npm run build
```

PixelForge används för paletter, pixelritning, konturer och rendering. bake.cjs projicerar möbelgeometrin i fyra riktningar. atlas.py sammanställer material och ljus så att möblernas färger kan ändras i spelet.

Se pixel/LICENSES.md för originalspelets källor och licenser. Pixelify Sans distribueras enligt SIL Open Font License i pixel/OFL.txt.
