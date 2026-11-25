# AEC — Sherlockův patentový a licenční zápisník
Datum zápisu: 2026-11-25. Stav: OTEVŘENO; řešit před veřejným vydáním ve fázi The Fortress.

## Záměr projektu
Otevřená specifikace a open-source implementace AEC, bez vybírání licenčních poplatků od výrobců, uživatelů ani integrátorů ze strany projektu. Vlastní mechanismy neplánujeme patentovat. Kandidát licence: Apache-2.0 (zatím nikoliv definitivní licenční rozhodnutí). Nezaručujeme bezpatentovost ani bezplatnost vůči třetím stranám. Bezplatný software a nezávislé napsání kódu samy o sobě nezajišťují freedom to operate (FTO).

## Položky k pozdějšímu prověření
| Oblast | Důvod / historické vodítko | Stav |
|---|---|---|
| YCbCr 4:2:0, WHT, DCT-II, MDCT, DC predikce, skalární kvantizace | Starší matematické a kompresní základy; konkrétní fixed-point implementace a kombinace prověřit | Otevřeno |
| Adaptivní dělení 32/16/8/4, horizontální/vertikální/DC/gradientová predikce | Historické blokové a prostorové predikce; přesná syntaxe YCLC, rozhodování o dělení, raster DPCM a gradientové omezení | Otevřeno |
| Lokální a subpixelová predikce, obrazový slovník, více referencí | MPEG-1/2/4 Visual a další prior art; pozdější varianty a kombinace mohou být chráněny | Otevřeno |
| OBMC | Historické překrývající se bloky, Dirac jako vodítko; konkrétní váhy a provedení | Jen výzkumné jádro |
| LPC, Rice, pevné prediktory | Historické principy; výběr řádu, kvantizace vah a konkrétní bitstream LPR1 | Jen izolovaný experiment |
| ECS/Huffman, sdílené tabulky, přeuspořádání koeficientů | Prověřit jednotlivé režimy a kombinace; fyzicky oddělit historické ANS pokusy | Otevřeno |
| CDEF, CfL, ADST, PVQ, rANS/tANS, multi-symbol range coding | Nepřebírat z telegramu na základě tvrzení o čistotě; nejprve konkrétní patentové nároky a licence | Odloženo |
| DWT, XYB, Matroska/Ogg | Vlastní potřeba, licence, kompatibilita; kontejnerová licence není licencí kodeku | Odloženo |
| Matematické programy, ORC3, obrazová paměť, budoucí SMART | Inventář vlastních řešení, dohledání prior art, data zveřejnění | Otevřeno |

## Úkoly Fortress
1. Zmrazit seznam normativních algoritmů a variant; odlišit výzkumný kód od veřejné implementace. Odstranit/izolovat experimentální rANS a nepřevzatelný kód.
2. Dohledat datované primární publikace, patentové rodiny, nároky, území, právní stav a případné prodloužení; ověřit licence zdrojových knihoven a jejich přesný rozsah. Zvlášť přezkoumat tvrzení telegramu o AV1, Opus, MPEG-4 Visual a ANS. Výsledky předchozích rozhovorů jsou vodítka, nikoli FTO.
3. Posoudit konkrétní implementace, včetně nezbytných kombinací a profilu ECO; řešit případné náhrady. Zvážit odborný právní posudek pro zamýšlené distribuční země.
4. Vyřešit původ a licenci každé závislosti, příspěvku a zkušebního média. Testovací RGB data z dřívější laboratoře jsou zde pouze pro reprodukci interního výzkumu; tento balík není určen k veřejné redistribuci bez prověrky zdrojů.
5. Připravit LICENSE, THIRD_PARTY_NOTICES, PATENTS, PRIOR_ART, ALGORITHMS a veřejnou SPECIFICATION. Rozhodnout, zda zvolit Apache-2.0 a jak dokumentovat příspěvky. Oddělit autorskou licenci od patentových práv třetích stran.
6. Po prověrce zveřejnit datovanou specifikaci, referenční implementaci a reprodukovatelné vektory (defensive publication; nikoli garance proti starším právům).

Tento zápis není právní stanovisko. Nebyla provedena nová rešerše patentových nároků; právní otázky byly na výslovné přání odloženy. Zápis zachycuje otevřený inventář, nikoliv certifikaci.
