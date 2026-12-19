# eTicketo Skener (iOS a Android)

Mobilná aplikácia na kontrolu vstupeniek pri dverách. Expo SDK 58 (React Native),
jeden kód pre iOS aj Android.

- **Prihlásenie účtom organizátora** z eticketo.eu — skener ukáže len jeho podujatia
  (admin vidí všetky). Rola sa overuje na serveri (`/api/skener/*`).
- **QR aj čiarové kódy** — `MT2.…` vstupenky eTicketa, staršie číselné kódy aj
  vstupenky zo starého systému (OM) cez potvrdenú väzbu.
- **Vstup / Výstup (opakovaný vstup)** — pri odchode sa vstupenka „odpípne“ a držiteľ
  môže znova dnu. Druhý vstup bez odchodu neprejde. Rozhoduje databázová funkcia
  `skener_zapis` so zámkom na vstupenke, takže dvoje dvere nepustia toho istého dvakrát.
- **Online** — každý sken sa hneď zapíše do databázy; organizátor ho vidí v
  `/organizer/vstupy` (obnova každé 3 s).
- **Offline** — pri termíne „Stiahnuť“ uloží do zariadenia odtlačky (SHA-256) kódov
  všetkých predaných vstupeniek a ich stav vnútri/vonku. Bez internetu rozhoduje
  zariadenie samo; skeny, pri ktorých človek prešiel, čakajú vo fronte a odošlú sa,
  keď sa spojenie vráti (idempotentne podľa id skenu). Ak server rozhodne inak
  (vstupenka medzitým prešla na inom zariadení), sken sa označí ako **rozpor**.
  Odmietnuté offline skeny sa na server neposielajú.

Obmedzenie offline režimu: dve zariadenia bez internetu o sebe nevedia — tú istú
vstupenku môžu pustiť obe. Server to po synchronizácii ukáže ako rozpor.

## Vývoj

```bash
cd mobile/skener
npm install
npx expo start            # potrebuje development build (expo-camera, expo-sqlite…)
npx tsc --noEmit && npx expo lint && npx expo-doctor
```

Testy pravidiel offline režimu bežia z koreňa repa (`npx vitest run mobile`).
Protokol so serverom je v `src/lib/protokol.ts` — **kópia** `src/lib/skener/protokol.ts`
webu; pri zmene uprav obe.

Server sa dá prepnúť premennou `EXPO_PUBLIC_SERVER` (predvolene https://eticketo.eu).

## Build

Cez Expo (EAS) — treba Expo účet (`npx eas-cli@latest login`):

```bash
npx eas-cli@latest build -p android --profile preview   # APK na priame inštalovanie
npx eas-cli@latest build -p ios --profile preview       # potrebuje Apple Developer účet
npx eas-cli@latest build -p android --profile production   # AAB pre Google Play
```

### Lokálny Android build (na serveri, bez EAS)

JDK 17 a Android SDK sú v `~/android` (`jdk`, `sdk`: platform-tools, platforms;android-37.0,
build-tools;37.0.0, ndk;27.1.12297006). Build trvá ~15 min:

```bash
export JAVA_HOME=~/android/jdk ANDROID_HOME=~/android/sdk PATH=~/android/jdk/bin:$PATH
CI=1 npx expo prebuild -p android --no-install
sed -i 's/^reactNativeArchitectures=.*/reactNativeArchitectures=armeabi-v7a,arm64-v8a/' android/gradle.properties
(cd android && ./gradlew assembleRelease --no-daemon)
# šablóna podpisuje release verejne známym debug kľúčom → prepodpísať vlastným:
~/android/sdk/build-tools/37.0.0/apksigner sign \
  --ks ~/android/eticketo-skener.keystore --ks-key-alias eticketo-skener \
  --ks-pass file:$HOME/android/eticketo-skener.heslo \
  --out /opt/maxiticket/mobil/eticketo-skener-<verzia>.apk android/app/build/outputs/apk/release/app-release.apk
```

**Podpisový kľúč `~/android/eticketo-skener.keystore` nestratiť** — aktualizácia appky sa
dá nainštalovať len s APK podpísaným tým istým kľúčom. Pred novým vydaním zvýš
`expo.version` a `expo.android.versionCode` v `app.json`.
iOS sa dá postaviť len na Macu s Xcode alebo cez EAS.

Identifikátor aplikácie: `eu.eticketo.skener` (iOS aj Android).
