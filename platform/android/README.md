# Android

Appen kör den självständiga spelfilen med Android System WebView. Paketet `com.hearthside.pixel` har egna sparplatser. Android 8 eller senare med uppdaterad WebView behövs. Appen läser och skriver filer genom systemets filväljare.

Om Android stänger WebView kan du försöka igen eller öppna GitHub Pages i en separat webbläsare. Webbversionen har egna sparplatser. En exporterad värld behövs för att fortsätta där. Appen har ingen egen nätverksbehörighet.

### Uppdatera 3.0.0

[Hämta Android-paketet](https://felixarvid2.github.io/Hearthside-life-2d/downloads/Hearthside-Life-3.0.0.apk) och välj **Uppdatera**. Behåll den installerade appen så att dina sparplatser följer med. Den första APK:n för 3.0.0 kunde fastna vid en andra export i äldre WebView. Den nya APK:n har samma signatur och spelversion men ett högre internt versionsnummer (3000002). Den första exporterade filen går att använda även om bekräftelsen saknades. Bygget innehåller också en rättelse för lokala kontrollsummor på äldre Android. Om en gammal sparplats redan har skadats, prova säkerhetskopian eller en exporterad värld.

I en Android 10-emulator med WebView 74 har vi testat att starta spelet, öppna Sommarängen från Hämtade filer och flytta en sparfil till GitHub Pages på dator. På de mjukvaruemulerade Android 12L- och 15-systemen i byggmiljön stängdes WebView även för en separat minimal testapp. Det gick därför inte att verifiera spelvyn på de två systemen. Testa installation från Chrome om du har problem med APK:n.

## Bygg ditt eget paket

Använd Linux, Node, en JDK med Java 17 eller senare, zip, unzip, Android SDK Platform 35 och Build Tools 35. Håll signeringsnyckeln och lösenordsfilen utanför Git. Nyckeln måste vara densamma för varje appuppdatering.

```bash
npm ci
export ANDROID_TOOLS="$ANDROID_HOME/build-tools/35.0.0"
export ANDROID_JAR="$ANDROID_HOME/platforms/android-35/android.jar"
export ANDROID_KEYSTORE="$HOME/private/Hearthside.p12"
export ANDROID_PASS_FILE="$HOME/private/sign.pass"
bash platform/android/build.sh
```

Byggskriptet förväntar sig en signeringsnyckel i nyckelbehållaren och samma lösenord för nyckel och behållare. Det kontrollerar signaturen, paketets justering och att HTML-filen i paketet är identisk med webbversionen. Använd en egen nyckel för egna byggen. Exportera dina världar före byte av signeringsnyckel eller avinstallation.

De två sista siffrorna i `versionCode` anger Android-revisionen. Höj `revision` i byggskriptet för en ny APK av samma spelversion. Kör `python tests/android_files.py Hearthside-Life-3.0.0.apk` med Playwright och Chromium för att testa sparbekräftelsen i paketet, avbruten export, skrivfel och nytt försök.
