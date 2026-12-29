# Valfri privat lagring

Spelet fungerar lokalt också utan denna tjänst. GitHub Pages kan leverera spelet, men kan inte köra servern. Ingen serveradress eller åtkomstnyckel levereras med spelet.

En process hanterar en privat värld och en delad katalog med högst 100 poster för en betrodd grupp. Vid uppdatering sparar tjänsten den föregående världen i `/world-previous.json` med samma krav på privat nyckel. Servern saknar separata användarkonton och moderering. De tio senaste lokala kopiorna i webbläsaren är separata från serverns historik. Den lagrar filerna som klartext. Säkerhetskopiera katalogen och begränsa åtkomst på servern.

## Drift

Använd Node.js 22 eller senare. Sätt följande miljövariabler i driftmiljön. Lägg aldrig nycklar i spelbygget, källkoden eller URL:en.

| Variabel | Värde |
| --- | --- |
| SQUARE_FOLDER | Absolut sökväg till en privat katalog utanför webbrot och Git |
| SQUARE_ORIGIN | Exakt ursprung för spelservern, exempelvis `https://spel.example.org`, utan sökväg |
| SQUARE_WORLD_KEY | Slumpmässig privat nyckel med 32–128 tecken ur A–Z, a–z, 0–9, bindestreck och understreck |
| SQUARE_MARKET_KEY | En annan slumpmässig nyckel med samma format för katalogens deltagare |
| PORT | Lokal port, normalt 8787 |

Starta med `node services/square.mjs`. Kör bara en process per katalog. Tjänsten lyssnar på 127.0.0.1. Använd en omvänd proxy med HTTPS och begränsning av anropsfrekvens och storlek (högst 25 MiB). Vidarebefordra Origin, Authorization, If-Match, If-None-Match, ETag samt CORS-rubriker oförändrade. Tillåt GET, PUT och OPTIONS. Stäng av mellanlagring och loggning av nycklar och innehåll.

## Spela

Öppna spelet från det angivna ursprunget. Under kapitel 28.3 anger du tjänstens HTTPS-adress följd av `/world.json` och världens nyckel. Välj **Läs och jämför** innan du väljer riktning. En värld innehåller även persondata och album i spelet. Om en annan enhet hunnit skriva, läs om och jämför innan du ersätter en kopia. Ta en lokal säkerhetskopia först.

Kapitel 29.0 använder i stället `/market.json` och katalognyckeln. Befintliga poster kan inte skrivas över via klienten. Dela bara material som hela gruppen får läsa. Den separata tjänsten kan provas lokalt med `node tests/square-service.mjs`.
