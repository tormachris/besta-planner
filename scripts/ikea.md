# IKEA Magyarország

A projekt gyökeréből, az `npm ci` és az `npx playwright install chromium` után futtatható.

- A `node scripts/ikea.mjs` az összes BESTÅ alkatrészt és IKEA-szőnyeget ellenőrzi írás nélkül.
- A `node scripts/ikea.mjs --write` a sikeres ellenőrzés után frissíti a két katalógust.
- A `--discover` kapcsoló a szőnyegkategóriákban talált új hivatkozásokat is kilistázza a jelentésben.

A rövid összesítés mellett a parancs kiírja az ideiglenes JSON-jelentés helyét. A `changes` a változásokat, a `failed` a hibás lekéréseket, a `candidates` az ellenőrzésre váró hivatkozásokat tartalmazza. A program hibás vagy hiányos lekérésnél, teljesen elfogyott alkatrész- vagy szőnyegkínálatnál és a teljes katalógus harmadát meghaladó készletkiesésnél érintetlenül hagyja az adatfájlokat.

A böngésző a magyar termékoldal által lekért készletet olvassa. Csak akkor igaz az `available`, ha az adott cikkszámból legalább egy magyar áruház helyben elvihető készletet és pozitív darabszámot jelez. Az ár a nyilvános, tagság nélkül elérhető bruttó forintár. A `priceDate` a sikeres árellenőrzés budapesti dátuma. A megszűnt cikkek a mentések miatt megmaradnak a katalógusban.

Új szőnyegnél ellenőrizd a termékoldalon a nappaliba illő mintát, színt, anyagot és pontos méretváltozatot. Hagyd ki a gyermek- és állatmintákat. A `src/stock/ikea.json` fájlban az új tételt kezdetben `available: false` értékkel rögzítsd, majd futtasd a frissítést. Az új tételt csak igazolt készlet esetén tartsd meg. A méretek milliméterben értendők. Kör esetén mindkét méret az átmérő. A megjelenítésnél a vastagság hiányában a szálhossz használható, ha ez sem ismert, a becsült vastagság síkszövött szőnyegnél 5, rövid szálúnál 10, hosszú szálúnál 20 mm. A színek és minták közelítőek.

Frissítés után futtasd az `npm test` parancsot. Ha a mintaszobában elfogyott egy alkatrész, válassz hozzá készleten lévő, azonos méretű változatot.
