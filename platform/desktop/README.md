# Datorpaket för Hearthside Life

Kör från projektets rot på Linux med Node.js 20 eller senare, ImageMagick, dpkg-deb och NSIS 3.11 eller senare med stöd för amd64.

```sh
npm ci
npm run build
bash platform/desktop/build.sh ../desktop
```

Skriptet skapar ett Debianpaket och ett osignerat installationsprogram för Windows 64-bit i katalogen `../desktop`. Båda använder den färdigbyggda HTML-filen och en redan installerad webbläsare. Det behövs ingen lokal server.

Windows installerar för den inloggade användaren. På Debian och Ubuntu installeras startprogrammet `hearthside-life` och en genväg i programmenyn. Startprogrammet försöker öppna ett eget fönster i en Chromium-baserad webbläsare och använder annars systemets standardprogram för HTML.

Speldata finns i webbläsarprofilen. Behåll installationssökvägen vid uppdateringar och exportera världen innan du flyttar spelet. Om en hanterad dator spärrar lokala HTML-filer kan du spela via GitHub Pages.
