# Szobarista termékkatalógus

A [BESTÅ alkatrészek](src/catalog.json), az [egyenes gardróbok](src/straightWardrobes.ts), a [sarokszekrények](src/wardrobes.ts), a [kész TV-állványok, komódok és könyvespolcok](src/tvStands.ts), a [lámpák](src/stock/lamps.json), a [műnövények](src/stock/plants.json) és a [lakástextilek](src/stock) adatai a build részei. Az alkalmazás tervezéskor nem kér le adatokat az áruházaktól.

## Árak és készlet frissítése

A projekt gyökeréből futtasd az érintett áruház parancsát. Az első futtatás csak összesítést készít. Ellenőrizd a változásokat, majd ismételd meg a parancsot a `--write` kapcsolóval. A frissítéshez Node.js, a telepített projektfüggőségek, Playwright Chromium és a HuppanjBele esetében curl szükséges.

| Adatok | Ellenőrzés | Feltétel |
| --- | --- | --- |
| [IKEA Magyarország](scripts/ikea.md) | `node scripts/ikea.mjs` | A BESTÅ elemeinél a készlet tájékoztató jellegű. Az IKEA-szőnyegekhez és lámpákhoz legalább egy magyar áruházban helyben elvihető, pozitív készlet szükséges. |
| [HuppanjBele](https://huppanjbele.hu/collections/raktaron) | `node scripts/huppanj.mjs` | Belső huzatos felnőtt modell, pozitív készlet és egyező termékadatok. |
| [XXXLutz és mömax szőnyegek](scripts/lutz.md) | `node scripts/lutz.mjs` | Magyar termékoldal egyező cikkszámmal, mérettel, színnel és forintárral. |
| [Műnövények](scripts/plants.md) | `node scripts/plants.mjs --store ikea` (vagy `moemax`, `lutz`) | Magyar termékoldal egyező cikkszámmal és forintárral. |

A kész gardróbokat az anyaglista egy cikkszámon tartalmazza. A [PAX / FORSAND](https://www.ikea.com/hu/hu/p/pax-forsand-gardrob-komb-szuerke-bezs-szuerke-bezs-toelgyfa-hatasu-s39607333/) és a PAX / MEHAMN magassága a részletes méretrajz szerint 236,4 cm. A kész összeállítások ára a külön árult fogantyúkat és a feltételes kuponkedvezményeket nem tartalmazza. A szekrények és TV-állványok kártyáján a méretsorrend szélesség, magasság, mélység.

Az [IKEA magyar PAX kínálata](https://www.ikea.com/hu/hu/cat/pax-rendszer-19086/) külön töltődik be. A PAX vázakhoz választott ajtók, belső elemek, fogantyúk és egyéb kiegészítők saját cikkszámon, azonos termékenként összesítve szerepelnek az anyaglistán. A szűrés a névleges vázméretet veszi alapul. A belső elemek helye és a felületek megjelenítése tájékoztató jellegű. Az apró szerelvények egy része csak az anyaglistában látható. A katalógus nem jelzi a készletet. A becsült méretek és a frissítés menete az [IKEA útmutatóban](scripts/ikea.md) található.

A [Butor1](https://www.butor1.hu/) magyar termékoldalain a `Termékkód` mezőt, a kiválasztott változat színét, méreteit és az árat ellenőrizd. Az oldal strukturált termékadatainál az `offers` tömbben találod a forintárat és az `InStock` készletjelzést. A [babzsákok](src/stock/butor1.json) és az [egyenes gardróbok](src/butorWardrobes.ts) mellett a [TV-állványoknál és tárolóknál](src/tvStands.ts) és a [sarokszekrényeknél](src/wardrobes.ts) is szerepelnek Butor1-cikkek. A Maravio 103 komód és a 105 könyvespolc adatait a `cabinets` tömbben találod. A Novduni és a Veldalo szekrénysorok külön rendelhető részekből állnak. A Veldalo 59,5 cm mély sarokeleme mellett a 109-es elemek 58,8 cm mélyek. A tervező a teljes sorhoz a nagyobb mélységgel számol.

A [függönyök és sínek](src/curtainCatalog.ts) frissítésekor a magyar termékoldalon ellenőrizd a cikkszámot, a színt, a fényáteresztést, a sínre rögzíthető behúzószalagot és a csomagárat. A szélesség és a magasság egy szárny mérete mm-ben, a `panelsPerPack` a szárnyak száma csomagonként. Őrizd meg a mentett tervekben használt cikkszámokat. Az ismeretlen helyi készletet a `stockUnknown` jelöli. A dekorfüggönynek nincs igazolt fényzáró besorolása.

Az L alakú sarokszekrényeknél a [termékadatok](src/wardrobes.ts) `source` hivatkozásán ellenőrizd a cikkszámot, a színt és az árat. Az ár egy áruházi cikkre vonatkozik. Az összetett szekrénysorok árát és méretét a `run` függvény számítja a sarokelemből és a két szárhoz adott cikkekből. Az ismétlődő cikkek mindegyikét vedd fel az adott szár listájába. A mentett tervek miatt az összeállítások azonosítóját őrizd meg. A `leftMm` és a `rightMm` a szemből nézett bal és jobb falon szükséges hely, a mélység az ajtóval együtt értendő. A PAX / GRIMO esetében a [méretrajz](https://www.ikea.com/hu/hu/images/products/pax-grimo-sarok-gardrob-feher-feher__0646436_pe704193_s5.jpg?f=m) nagyobb méretét használjuk. Az ALABAMA szárhosszai a [gyártó rajzán](https://www.rauchmoebel.co.uk/fileadmin/user_upload/UK-Website/Typenlisten_uk/UK_rauchORANGE_2026/Alabama_AL.pdf#page=8) szerepelnek.

A [kész TV-állványoknál](src/tvStands.ts) a magyar termékoldalon ellenőrizd a szélességet, a magasságot és a mélységet milliméterben, valamint az árat. A [Stylife](https://www.xxxlutz.hu/p/stylife-tv-elem-210-56-44-cm-002737047210) 109 900 Ft-os akciós ára 2027. január 20-ig érvényes. A frontok aránya és a lábak formája a termékfotókat követi. A Leonardo fénycsíkja látványelem. A kész TV-állványoknál és a sarokszekrényeknél az ismeretlen készletet az `available` értékének elhagyása jelzi. Frissítés után ellenőrizd az adatokat az `npm test` paranccsal.

A 2026. december 21-i ellenőrzéskor 199 BESTÅ cikkből 188 volt készleten. A kínálatban 135 [IKEA-szőnyeg](https://www.ikea.com/hu/hu/cat/szonyegek-10653/) és 48 HuppanjBele-változat szerepelt.

A [mömax](src/stock/moemax.json) és az [XXXLutz](src/stock/lutz.json) magyar kínálatából válogatott 13-13 szőnyeget a [termékjegyzék](scripts/lutz-candidates.json) alapján frissítheted. A [műnövények](src/stock/plants.json) között 7 IKEA, 6 mömax és 6 XXXLutz termék szerepel.

A [lámpakínálatban](src/stock/lamps.json) 7 álló- és 8 asztali lámpa szerepel. A 2026. december 22-i ellenőrzéskor mind a 15 elérhető volt. Külön is frissíthetők a `node scripts/ikea.mjs --lamps` paranccsal. A mennyezeti modellek méretei a [Philips Hue Centris](https://www.philips-hue.com/en-gb/p/hue-white-and-colour-ambience-centris-3-spot-ceiling-light/8720169318434) és az [EGLO PARANDAY-Z](https://store.eglo.com/en-int/products/ceiling-light-black-paranday-z-900316) termékoldaláról származnak.

Az elfogyott tételeket őrizd meg `available: false` jelzéssel, az eredeti cikkszámmal és méretekkel, hogy a korábbi tervek és megosztások is megnyíljanak.

- A BESTÅ elemeinél a készlet tájékoztató jellegű. Minden kompatibilis alkatrész használható, az automatikusan hozzáadott szerelvények is. A készlethiányos tételeknél az utolsó ellenőrzött ár szerepel a becslésben.
- A mömax és az XXXLutz szőnyegeinél, valamint mindhárom áruház műnövényeinél a `listed: true` jelzi a magyar kínálatban szereplő, tervezhető cikkeket. A becslés a feltüntetett árukat tartalmazza. A `stockUnknown: true` ismeretlen helyi készletet jelöl. A kivezetett cikkeket `listed: false` és `available: false` értékkel őrizd meg. Ezek ára kimarad az összegekből.
- Az IKEA-szőnyegek, babzsákfotelek és IKEA-lámpák közül csak az `available: true` jelzésű változatokat lehet hozzáadni és másolni. A korábbi tervben szereplő, azóta elfogyott termék mennyisége megmarad, de az ára kimarad az összegekből.
- Ha valamelyik tétel elfogyott vagy a készlete ismeretlen, az anyaglista és a CSV az érintett áruháznál és a teljes tervnél is külön mutatja a készleten lévő tételek összegét és a becsült költséget. A CSV-ben az ár ellenőrzését és a készletállapotot külön oszlop jelzi.

Ellenőrizd a módosított adatfájlokat és futtasd az `npm run check` parancsot. A frissítés az alkalmazás következő közzétételével jelenik meg.

## BESTÅ források és lefedettség

Az egyes cikkek `source` mezője az IKEA magyar termékoldalára mutat. A `verified: true` jelzi, hogy a cikkszámot, a változatot és a forintárat a magyar oldalon ellenőriztük. Az első kiadásban mind a 199 tételnél egyezett az oldalon a termékhez rendelt ár és a strukturált áradat. Az ár tartalmazza az áfát, és az ellenőrzés napjára vonatkozik. Akciók, kifutó változatok és az áruházi készlet miatt vásárlás előtt érdemes újra ellenőrizni.

| Az IKEA magyar termékcsoportja | A katalógusban szereplő cikkek |
| --- | --- |
| [Vázak](https://www.ikea.com/hu/hu/cat/besta-vazak-12151/) | 24 váz és 12 TV-állvány fehér, fehérre pácolt tölgy hatású vagy sötétszürke kivitelben |
| [Ajtók és fiókelőlapok](https://www.ikea.com/hu/hu/cat/besta-ajtok-es-fiokelolapok-12152/) | 95 előlap 17 termékcsaládból, köztük üvegajtók és a teljes magasságú LAPPVIKEN ajtó |
| [Felső panelek](https://www.ikea.com/hu/hu/cat/besta-panelek-15908/) | 6 panel, 120 és 180 cm szélességben, a kábelkivezetéses TV-változatokkal együtt |
| [Lábak](https://www.ikea.com/hu/hu/cat/besta-labak-55032/) | 7 választható láb és 1 automatikusan hozzáadott támasztóláb |
| [Belső kiegészítők](https://www.ikea.com/hu/hu/cat/besta-belso-kiegeszitok-12158/) | 8 polc, 6 fiókkeret, 2 fióksínpár, 1 pántcsomag és 1 felfüggesztő sín |
| [Gombok és fogantyúk](https://www.ikea.com/hu/hu/cat/gombok-fogantyuk-16298/) | 36 fogantyú a BAGGANÄS, BILLSBRO, ENERYDA és KALLRÖR kínálatából |

A kiindulópontot a magyar BESTÅ-alkatrészkategóriák és az egyes termékoldalakon elérhető méret- és színváltozatok adták. A 60 cm-es felső panel, a fekete-barna váz és a HJORTVIKEN előlap nem szerepelt az ellenőrzött magyar kínálatban. A fogantyúk az IKEA általános választékából származnak. A katalógus a tervezhető alkatrészekre terjed ki. A kész bútorkombinációk, rendszerezők, szállítás és a fal anyagától függő rögzítőelemek kimaradnak az árból.

## Hogyan készül az anyaglista?

- A [kétsínes mennyezeti karnis](https://www.moemax.hu/p/modern-living-fueggoenysin-2-sines-180cm-006935009302) 120, 180 és 250 cm-es szálakban kapható. A tervező ablakonként a legkevesebb toldással megoldható változatok közül a legolcsóbbat választja. A kész függöny hossza a mennyezet alatt 3 cm-rel kezdődik. Mindkét oldalra a sín hosszának legalább 75%-át lefedő, azonos számú függönyszárnyat számolunk, egész csomagokra kerekítve. A költség a méretre vágás, a varrás és a szerelés díját nem tartalmazza.
- Az IKEA álló- és asztali lámpái cikkszámonként összesítve jelennek meg, a kapcsoló állásától függetlenül. A mennyezeti lámpák, a konyhasarok és a pultvilágítás csak a látványtervben szerepelnek.
- A vázakhoz külön kell polcot venni. A [128 cm-es vázhoz](https://www.ikea.com/hu/hu/p/besta-vaz-feher-40245840/) legalább egy, a [192 cm-eshez](https://www.ikea.com/hu/hu/p/besta-vaz-feher-00245842/) legalább két polc tartozik a tervbe. A magas vázaknál a tervező a [merevítéshez javasolt bútorlapot](https://www.ikea.com/gb/en/p/besta-frame-white-00245842/) használja.
- A [felfüggesztő sínből](https://www.ikea.com/hu/hu/p/besta-felfueggeszto-sin-ezuestszinu-70488318/) 60 centiméterenként egy kell. A TV-állványok mindkét magasságban csak a padlóra helyezhetők a tervezőben.
- Láb választásakor négy lábat számolunk vázanként. A 120 cm széles vázhoz még egy, a 180 cm széleshez két [támasztóláb](https://www.ikea.com/hu/hu/p/besta-tamasztolab-szuerke-50293604/) kerül. A csomagok számát az azonos cikkszámok összesítése után kerekítjük felfelé.
- Egy ajtóhoz egy csomag [kétféle üzemmódban használható pánt](https://www.ikea.com/hu/hu/p/besta-puhan-zaro-erintesre-ny-sarokpant-80261258/) kell. A [192 cm-es LAPPVIKEN ajtó](https://www.ikea.com/hu/hu/p/lappviken-ajto-feher-20468431/) két csomagot igényel. A beépített vagy mellékelt fogantyús előlapokhoz a tervező nem számol külön fogantyút.
- A [26 cm-es fiókelőlaphoz](https://www.ikea.com/hu/hu/p/lappviken-fiokelolap-feher-10291678/) 15 cm magas fiókkeret, a [38 cm-eshez](https://www.ikea.com/hu/hu/p/lappviken-ajto-fiokelolap-feher-00291674/) 25 cm magas fiókkeret tartozik. Mindkettőhöz egy pár sín kell. A 38 cm-es kettős rendeltetésű előlap ajtóként is használható, ilyenkor pántot kap.

A [094.892.32-es fali összeállítás](https://www.ikea.com/hu/hu/p/besta-falra-szerelheto-szekrenykombinacio-feher-glassvik-feher-vzoeld-atlatszo-ueveg-s09489232/) ellenőrző példaként szerepel a [tesztekben](tests/catalog.test.ts). Egy váz, két GLASSVIK ajtó, két üvegpolc, két pántcsomag és két felfüggesztő sín ára 2026. december 21-én összesen 59 800 Ft volt. Árfrissítéskor ellenőrizd a példa végösszegét is.

## Kézi frissítés

1. A `src/catalog.json` fájlban keresd meg a cikkszámot. Új cikknél másolj egy hasonló bejegyzést a megfelelő tömbbe. A `category` értéke a tömb neve. Az `articleNumber` egyedi, pontokkal tagolt szöveg, például `002.458.42`. A mentett tervek ezekkel az azonosítókkal hivatkoznak a cikkekre.
2. Ellenőrizd a `source` hivatkozást, a méretet, a színt, a csomag tartalmát és az árat. A `priceHuf` az egész csomag ára forintban, a `priceDate` az ellenőrzés napja. Ha nincs magyar megerősítés, állítsd a `verified` és az `available` mezőt `false` értékre.
3. A méretek egész milliméterben értendők. Az előlapok szélessége és magassága a névleges modulméret, így a hézagok nem változtatják meg az oszlop összmagasságát. A `d` az előlap vastagsága. Az üvegajtók 20 mm-es vastagsága, egyes polcok, lábak és fogantyúk hiányzó keresztmetszeti méretei, a színminták és a felületi profilok látványtervezési közelítések. A nem ábrázolt vasalatoknál a 0 hiányzó méretet jelent. A polcok közötti 100 mm-es tervezési érték a választható darabszámot korlátozza.
4. Új színhez bővítsd a `finishes`, új előlapcsaládhoz a `frontLines` tömböt. A `types` a használati módokat, a `frameDepth` és a `frontHeight` a kompatibilitást, a `packSize` a csomagonkénti darabszámot jelöli. A közös mennyiségi szabályok a `rules` mezőben találhatók.
5. Frissítsd a `catalogVersion` értékét, majd futtasd az `npm test` és az `npm run build` parancsot. A közzétett alkalmazás az új builddel kapja meg a változásokat.
