# BESTÅ Tervező

Magyar nyelvű, böngészőben futó tervező IKEA BESTÅ bútorokhoz. A szobát, a kanapét és a bútorokat ugyanabban a tervben lehet megnézni felülről, falanként és 3D-ben. Az alkalmazás statikus fájlokból áll. A tervek a böngészőben maradnak.

## Tervezés

Első indításkor egy berendezett mintaszoba látható. A **Projekt → Új projekt** menüponttal üres szobából lehet indulni. A **Nappali** felirat melletti ceruza a meglévő szoba méreteit nyitja meg.

1. Add meg a belmagasságot és az óramutató járása szerint sorban a falak hosszát centiméterben. Négy falhoz egy belső szöget kell megadni. További falanként még egy szög szükséges. A három üresen hagyott szöget a tervező számítja ki. A mentés akkor válik elérhetővé, amikor a méretekből konvex alaprajz szerkeszthető.
2. Az **Alaprajz** nézetben húzd a kanapét a helyére. A kijelölt kanapét a kerek fogantyúval szabadon, a gombbal 90 fokonként forgathatod. A **Balos** és **Jobbos** gomb a kanapéval szemben álló néző szerint értendő. Érints meg egy falat a szerkesztéshez.
3. A **Falnézet** katalógusából válassz vázat, TV-állványt vagy felső panelt. Húzással helyezd el. A fali vázat függőlegesen is mozgathatod. Az illesztéshez mindkét elemnél be kell kapcsolni az **Illesztés** kapcsolót. A felső panel az alatta lévő legmagasabb álló vázra kerül.
4. A kijelölt váz oszlopait külön állíthatod be. Az előlapok sorrendje alulról felfelé halad. A balra mutató nyíl visszavisz a katalógushoz. A **Másolat** a jobb oldalra kerül, a **Törlés** azonnali.
5. A **3D** nézetben egy ujjal forgathatod, kettővel mozgathatod és nagyíthatod a képet. Egérrel a bal gomb forgat, a jobb mozgat, a görgő nagyít. A megjelenítéshez WebGL 2 szükséges.
6. Az ütköző elemek pirosak maradnak, amíg át nem helyezed őket. Az **Anyaglista** minden tervezett elemet tartalmaz, az ütközőket is. A cikkszám érintésre másolható, a teljes lista CSV-ként letölthető.

A böngésző minden módosítást automatikusan ment az adott webhely helyi tárhelyére. Új terv létrehozása és másik terv megnyitása felülírja az aktuális mentést. A **Projekt → Projekt mentése** JSON-fájlt készít. iPaden a megosztási lapról a Fájlokba is menthető. A fájl a **Projekt megnyitása** menüponttal tölthető be.

## Méretek és adatok

A mentett fájlban a hosszúságok egész milliméterek, a szögek fokban szerepelnek. Az oldalfalak betűje és a bal szélüktől mért távolság rögzíti a bútorok helyét. A szoba átméretezésekor ezek megmaradnak. Bútorral rendelkező falat csak a bútorok eltávolítása után lehet elhagyni.

Az [InStyle Apollo L sarokkanapé](https://instylebutor.hu/termek/apollo-l-sarokkanape/) névleges befoglaló mérete 296 × 201 cm. Az ülés 60 cm mély és 46 cm magas, a láb 12,5 cm. A termékfotók alapján becsült méretek a 102 cm-es teljes ülőrészi mélység, a 123 cm-es hosszított rész, a 90 cm-es háttámla, a 156 cm-es oldaltámla és a 27 cm széles, 57,5 cm magas karfa. A kanapé ülőhelyzetben látható és kimarad az anyaglistából.

A [katalógus leírása](CATALOG.md) tartalmazza a termékek forrásait, az árak dátumát, a mennyiségi szabályokat és a kézi frissítés módját. A tervező független az IKEA-tól és az InStyle-tól.

## Fejlesztés

A Node.js verzióját a `.nvmrc`, az npm verzióját a `package.json` rögzíti.

```sh
nvm install
nvm use
npm install --global "$(node -p 'require("./package.json").packageManager')"
npm ci
npm run dev
```

A teljes ellenőrzés egységteszteket, típusellenőrzést, éles buildet, valamint Chromium és WebKit böngészőteszteket futtat.

```sh
npx playwright install --with-deps chromium webkit
npm run check
```

Az `npm run build` a `dist/` mappába ír. A böngészőtesztek alapértelmezésben a Vite előnézeti szerverét indítják el. A `PLAYWRIGHT_BASE_URL` környezeti változóval már futó kiszolgáló is megadható.

## Konténer

```sh
npm run build
docker build -t besta-planner .
docker run --rm --read-only --tmpfs /tmp --cap-drop ALL \
  --security-opt no-new-privileges -p 127.0.0.1:8080:8080 besta-planner
```

Az nginx a 8080-as porton, 101-es felhasználóként indul. Helyben a [127.0.0.1:8080](http://127.0.0.1:8080/) címen érhető el. Távoli használathoz a vágólap és a megosztási lap miatt HTTPS ajánlott.

A GitHub Actions minden pull requestnél, a `main` ágra küldött változtatásoknál és a `v` kezdetű verziócímkéknél a konténerből kiszolgált alkalmazást teszteli. Sikeres ellenőrzés után a `main` ágról és verziócímkékről származó képek a GitHub Container Registrybe kerülnek. A képek a teljes commitazonosítóval, továbbá az alapértelmezett ágon `latest`, verziókiadáskor a Git-címke nevével érhetők el.
