# Cserepes műnövények

A `src/stock/plants.json` az IKEA, a mömax és az XXXLutz magyar kínálatából válogat. A `source` mező a magyar termékoldalra mutat. A cikkszámot az oldalon látható formában, a kezdő nullákkal és az esetleges betűkkel együtt tárold. Az IKEA cikkszámai pontokat is tartalmaznak.

## Ár és készlet frissítése

Telepítsd a projekt függőségeit és a Playwright Chromiumot. A projekt gyökeréből indítsd el a kívánt áruház ellenőrzését.

```sh
node scripts/plants.mjs --store ikea
node scripts/plants.mjs --store moemax
node scripts/plants.mjs --store lutz
```

Nézd át az összesítést, majd a mentéshez ismételd meg a parancsot a `--write` kapcsolóval. Ellenőrizd a `src/stock/plants.json` változásait. A `priceHuf` az ellenőrzéskor talált nyilvános, bruttó darabár forintban, a `priceDate` az ellenőrzés budapesti dátuma. Az első válogatás IKEA-árai az élő oldalakról, a mömax és az XXXLutz árai az indexelt magyar termékoldalakról származnak. Az indexelt árak időközben változhattak.

A mömax és az XXXLutz esetében mentett oldalszöveggel is dolgozhatsz. A projekten kívül hozz létre termékenként egy UTF-8 fájlt `moemax-42975218.txt` vagy `lutz-4536097502.txt` mintára. Az első sorba a mai budapesti dátumot írd `ÉÉÉÉ-HH-NN` formában, a másodikba a pontos `source` értéket. A harmadik sortól a magyar termékoldal szövegét másold be a cikkszámtól a szállítási és elviteli adatok végéig. Tartsd meg a sortöréseket. Csak nyilvános termékadatot ments. Igazoltan megszűnt oldalnál a szöveg helyére `404` vagy `410` kerülhet.

```sh
node scripts/plants.mjs --store moemax --pages ../termekoldalak
node scripts/plants.mjs --store lutz --pages ../termekoldalak
```

A `--pages` csak a megadott fájlokat ellenőrzi. Az összesítés átnézése után itt is a `--write` kapcsolóval menthetsz.

- A magyar termékoldallal rendelkező növényt `listed: true` jelöli. Készlethiány esetén is a választékban marad.
- Igazolt áruházi készletnél állítsd az `available` értékét `true`-ra, igazolt készlethiánynál `false`-ra. Mindkét esetben hagyd el a `stockUnknown` mezőt.
- Ha a helyi készlet nem ismert, használd együtt az `available: false` és a `stockUnknown: true` jelölést.
- Ha a magyar kínálatból kikerült a cikk, a mentett tervek miatt őrizd meg a rekordját `listed: false` és `available: false` értékkel. Töröld a `stockUnknown` mezőt. Az átmeneti oldalhiba önmagában nem igazolja a kivezetést.

## Méretek és megjelenés

Minden méret milliméterben értendő. A `h` a teljes magasság a cseréppel együtt. A `w` és a `d` a növény teljes szélessége és mélysége. A `potMm` a cserép átmérője, a `potH` a magassága. Az IKEA terméknevében megadott méret a cserép átmérője. Ha a termékoldal nem közli a lombkorona kiterjedését vagy a cserép egyes méreteit, a modell ezekhez becsült értékeket használ. A `plant` a megjelenítéshez választott növényforma. A levélzet, a cserép alakja és a színek közelítőek.
