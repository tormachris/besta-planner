# Magyarországi mömax és XXXLutz szőnyegek

A kínálatban minden kiválasztott szőnyeg szerepel, amelynek van magyar termékoldala (`listed: true`). A készlet ettől független. Az `available: true` jelzéshez kifejezett áruházi készletjelzés szükséges. Ha a készlet nem állapítható meg, a sorban az `available: false` mellett `stockUnknown: true` szerepel.

## Frissítés

1. A projekt gyökeréből futtasd a `node scripts/lutz.mjs` parancsot a projekt függőségeinek és a Playwright Chromium telepítése után. A `--store lutz` vagy `--store moemax` kapcsolóval csak a kiválasztott áruházat ellenőrzöd. Ha az oldal felajánlja a helyválasztást, a program Budapestet választja.
2. Ellenőrizd az árak és a kínálat változásait az összesítésben. A `--write` kapcsolóval megismételt parancs frissíti a `src/stock/<áruház>.json` fájlt.
3. Futtasd az `npm test -- tests/lutz.test.ts` parancsot.

A `scripts/lutz-candidates.json` az ellenőrzendő termékek jegyzéke. Az alkalmazás ezt nem tölti be. Csak az egyedi magyar termékoldal linkjét add meg. Az utolsó tíz számjegy a cikkszám. A méretek milliméterben értendők. A vastagsághoz a megadott szálmagasságot használd, ha ismert. A Linea Natura jutából készült kerek szőnyegnél és a Geri kézi szövésű szőnyegnél 5 mm-es becsült vastagsággal számolunk. A színek és a minták közelítőek.

## Ellenőrzés mentett termékadatokkal

Ha kézzel kell kiválasztani az áruházat, a nyilvános magyar termékoldalon válassz egy magyarországi üzletet. Másold ki a látható szöveget a cikkszámtól a szállítási és elviteli adatok végéig. Őrizd meg a sortöréseket. Termékenként készíts UTF-8 kódolású fájlt a projekten kívül, `<áruház>-<cikkszám>.txt` néven. Az első sorba a mai budapesti dátumot írd `ÉÉÉÉ-HH-NN` formában, a másodikba a termék pontos hivatkozását, a harmadiktól kezdve pedig a kimásolt szöveget. A fájlba ne kerüljön fiókadat, cím vagy munkamenet-azonosító. Az ellenőrzést a `node scripts/lutz.mjs --store lutz --pages <könyvtár>` paranccsal indíthatod.

Ha egy termékoldal igazoltan megszűnt, a harmadik sorba csak a kapott HTTP-státuszkódot (`404` vagy `410`) írd. Az ilyen szőnyeg `listed: false` jelöléssel megmarad a mentett tervekhez.

A program érintetlenül hagyja az áruház fájlját, ha egy korábban aktív tétel ellenőrzése kimarad, egy oldal átmenetileg nem érhető el, eltér a cikkszám, a méret vagy a szín, illetve hiányzik a bruttó forintár. Ugyanez történik, ha egyetlen cikk sem igazolható, vagy a kínálat a korábbi felénél kisebb lenne.
