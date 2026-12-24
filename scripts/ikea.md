# IKEA Magyarország

A projekt gyökeréből, az `npm ci` és az `npx playwright install chromium` után futtatható.

- A `node scripts/ikea.mjs` az összes BESTÅ alkatrészt, IKEA-szőnyeget és IKEA-lámpát ellenőrzi írás nélkül.
- A `node scripts/ikea.mjs --write` a sikeres ellenőrzés után frissíti a három katalógust.
- A `--lamps` kapcsolóval csak a lámpákat ellenőrizheted. A `node scripts/ikea.mjs --lamps --write` kizárólag a `src/stock/lamps.json` fájlt frissíti.
- A `--discover` kapcsoló a szőnyegkategóriákban talált új hivatkozásokat is kilistázza a jelentésben.

A rövid összesítés mellett a parancs kiírja az ideiglenes JSON-jelentés helyét. A `changes` a változásokat, a `failed` a hibás lekéréseket, a `candidates` az ellenőrzésre váró hivatkozásokat tartalmazza. A program hibás vagy hiányos lekérésnél, bármelyik ellenőrzött katalógus teljes készlethiányánál és az ellenőrzött cikkek harmadát meghaladó készletkiesésnél érintetlenül hagyja az adatfájlokat.

A böngésző a magyar termékoldal által lekért készletet olvassa. Csak akkor igaz az `available`, ha az adott cikkszámból legalább egy magyar áruház helyben elvihető készletet és pozitív darabszámot jelez. Az ár a nyilvános, tagság nélkül elérhető bruttó forintár. A `priceDate` a sikeres árellenőrzés budapesti dátuma. A megszűnt cikkek a mentések miatt megmaradnak a katalógusban.

Új szőnyegnél ellenőrizd a termékoldalon a nappaliba illő mintát, színt, anyagot és pontos méretváltozatot. Hagyd ki a gyermek- és állatmintákat. A `src/stock/ikea.json` fájlban az új tételt kezdetben `available: false` értékkel rögzítsd, majd futtasd a frissítést. Az új tételt csak igazolt készlet esetén tartsd meg. A méretek milliméterben értendők. Kör esetén mindkét méret az átmérő. A megjelenítésnél a vastagság hiányában a szálhossz használható, ha ez sem ismert, a becsült vastagság síkszövött szőnyegnél 5, rövid szálúnál 10, hosszú szálúnál 20 mm. A színek és minták közelítőek.

Új lámpánál a `src/stock/lamps.json` fájlban rögzítsd a cikkszámot és a magyar termékoldalt. A `mount` értéke állólámpánál `floor`, asztali lámpánál `table`. Csak ellenőrzött, készleten lévő új lámpát vegyél fel. Az IKEA által megadott méretek mellett a mozgatható kar kinyúlása és a talp helye az ábrázolt beállítás közelítő értéke. A `baseMm` a talp átmérője, a `baseZ` a talpközép eltolása, az `emitterY` a fényforrás magassága. Mindhárom milliméterben értendő. A `lumens` és a `kelvin` a látványtervhez választott fényáram és színhőmérséklet. A külön megvásárolható izzó ára nincs benne a lámpa árában. Új formához a `src/lamps3d.ts` fájlban kell elkészíteni a modellt.

Frissítés után futtasd az `npm test` parancsot. Az elfogyott BESTÅ alkatrészek továbbra is használhatók, a mintaszobában sem kell lecserélni őket. A szőnyegek és a lámpák hozzáadásához viszont igazolt készlet kell.

## PAX

A [PAX rendszer magyar kínálatát](https://www.ikea.com/hu/hu/cat/pax-rendszer-19086/) a `node scripts/pax.mjs` ellenőrzi. Az ellenőrzés több percig tarthat. A `--write` kapcsolóval a teljes ellenőrzés után írja ki a [bútorokat](../src/stock/pax.json) és a [kiegészítőket](../src/stock/paxExtras.json). A katalógus a feltüntetett árakat tartalmazza, áruházi készletet nem jelez.

- A kategória összes oldalát töltsd be. A szín- és méretválasztóban szereplő cikkszámok közül csak az első néhány látszik a termékkártyán. A program a további változatokat a saját magyar termékoldaluk alapján ellenőrzi.
- A kész szekrényeknél az összeszerelt méretet, a kiegészítők illesztéséhez a névleges vázméretet használjuk. Ha az IKEA csak a csomag tartalmát adja meg, a befoglaló méretet az elemekből becsüljük. A 996.074.67 és 196.000.35 sarokszekrény két szárnyának hosszát az azonos alaprajzú 196.074.71 és 996.000.36 méretei adják. Az extra sorvégi elem a szekrénysor szélességéhez 20 cm-t ad.
- A SKATVAL és a STRAUMEN 60 cm-es ajtói a PLATSA rendszerhez tartoznak, ezért kimaradnak. Új ajtótípusnál ellenőrizd a vázméretet és a sarokpántot is.
- Ha egy korábbi cikkszám eltűnik, a program érintetlenül hagyja a fájlokat. Ellenőrizd a magyar termékoldalt és a mentett tervek visszaolvashatóságát, mielőtt módosítanád az érintett tételeket. Frissítés után futtasd az `npm test` parancsot.
