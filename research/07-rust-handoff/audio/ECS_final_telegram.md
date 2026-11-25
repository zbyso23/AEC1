# Telegram pro Sira Sherlocka Holmese — ECS Laboratory, závěrečný pass R7

**Stav: uzavření výzkumného cyklu, nikoli produkční certifikace.**

## Rozhodnutí
Doporučujeme integrovat R6 HUF Bridge jako experimentální entropický subsystém AEC, s původním HUF jako hlavním kandidátem, ZERO/RAW a prověřenými ECS alternativami. R7 poskytuje měřený ECO jako offline referenci. Gamma + hodnotový Huffman je volitelný kandidát pro malé checkpointy; ostatní R7 mechanismy ponechat v laboratoři. Nevytvářet další formát jen kvůli malému zisku. Žádná závislost produkčního návrhu na rANS; výzkumný zdroj však stále obsahuje původní referenční algoritmy a musí být fyzicky oddělen před distribucí.

## Metoda
Použit přesný korpus předaný AEC: 22 unikátních proudů, 1 970 176 INT16 koeficientů, 3 940 352 B, 88,38 % nul dle dodané forenzní zprávy. Vstupy jsou výstupy skutečných transformací na procedurálních médiích, nikoli reálné nahrávky. SHA-256 každého proudu ověřen. 22 celých proudů a 112 krátkých checkpointů (audio seskupené přibližně po 0,25 s na hranicích segmentů, video po snímku). Každá z osmi metod používá stejnou 32B vnější obálku ECA3, vnější CRC, plný dekódovací řetězec a transakční scratch. Vnitřní struktury, CRC a modelové hlavičky se liší a jsou započteny do velikosti. Původní AEC HUF 136 946 B bez vnější obálky není přímé srovnání.

Xeon Platinum 8370C, GCC C++20 -O3 bez -march=native pro závěrečný kompletní běh, jeden thread, teplé cache. Každý kandidát rekonstruován a porovnán s originálem před měřením; 9 kalibračních měření, poté 21 samostatných měření s rotací pořadí kandidátů. Časy zahrnují kontrolu CRC a kopii do výstupu, nikoli start procesu/počáteční tvorbu globálních LUT, alokaci volajících bufferů nebo transformaci AEC. Součet mediánů je laboratorní proxy, ne čas reálného přehrávání. p95 jednotlivých checkpointů je v CSV. ECO je offline selekce na stejném vstupu, nikoli prediktor generalizace; volba je časově závislá a nemusí být deterministická. SIZE je deterministické.

## Výsledky závěrečného přenositelného sestavení
| Metoda | Celé proudy B | Krátké B | Celé, součet p50 µs | Krátké, součet p50 µs |
|---|---:|---:|---:|---:|
| R6 AUTO |137614|149908|4741.40|4636.59|
| AEC HUF |137650|150638|4638.00|4408.27|
| VARINT split |328139|338175|4486.85|4324.83|
| GAMMA split |146146|156187|5840.14|5677.79|
| RICE split |213846|218003|6733.28|6394.50|
| FUSION |179667|187220|6203.48|5569.83|
| LAYOUT4 |166507|178859|7401.96|6894.13|
| LAYOUT16 |172196|179985|7210.77|6731.97|
| R7 SIZE |137509|149069|4859.75|4696.39|
| R7 ECO |137632|149515|4661.95|4367.99|

- SIZE proti R6: 105 B (0,076 %) na celých proudech a 839 B (0,56 %) na krátkých. Krátké checkpointy: R6 64, Gamma 44, Rice 3, Fusion 1. Celé: R6 18, Gamma 3, Layout16 1.
- ECO proti R6: krátké 393 B méně (0,26 %) a 5,79 % méně času součtu mediánů; proti samotnému AEC HUF se stejným obalem 1123 B méně (0,75 %) a 0,91 % méně času. Časový zisk tak malý, že bez opakování na cílovém HW nelze tvrdit stabilní převahu. Celé proudy ECO mírně zvětšil o 18 B vůči R6 a snížil součet časů asi o 1,68 %.
- Rice vybrán podle přesného počtu bitů ze všech k=0..17. Jeho slabinou jsou dlouhé běhy kombinované s krátkými; jediný globální k je nevhodný. Gamma vyhrává 45 krátkých checkpointů proti R6, 44 vybráno v SIZE. Rice vyhrál tři krátké checkpointy; FUSION jediný. Layout16 vyhrál jeden celý a jeden krátký checkpoint proti R6, ale při krátkém vyhrál Rice. Layout není univerzální náhrada; původní pořadí má silné lokální korelace.
- První ablace (split_aee7_*.csv a final_pre.cpp) používala AEE7 pro nenulové hodnoty. Její kontext podle nulového bajtu je u těchto hodnot degenerovaný. Finální verze používá předchozí continuation bit VarInt jako kontext, vybírá RAW/plain/context podle velikosti a dekóduje hodnoty přímo do scratch bez mezilehlého pole. Obě změny provedeny společně; rozdíl nelze připsat jen kontextu.

## Formát a rozhraní (výzkumné)
ECA3 v1 s novými dosud experimentálními outer kind 5 (split) a 6 (layout); staré kind 0/1/2/4 zůstávají nezměněné. Starý dekodér nové druhy odmítne. Split: uint8 mode, LE32 počet nenulových hodnot, LE32 délka pozičního proudu, pozice, hodnotový proud. Mode 0=VarInt gap, 1=Gamma(gap+1), 2..19=Rice k=0..17, 20=64bitová maska s pravděpodobnostně kódovanou četností a kombinatorickým rankem. Hodnoty: uint8 mode 0=RAW folded VarInt, 1=kanonický Huffman, 2=dva kanonické Huffmanovy modely podle continuation předchozího bajtu. Huffman modely jako v AEE7 (LE16 count + symbol,length), LE32 bit count, MSB-first. Počet hodnot plyne z hlavičky. Layout: LE32 width, uint8 rows, AEE7 data; reverzibilní transpozice úplných bloků width*rows, zbytek ponechán. Audio width=256, video width=48, rows 4/16. Jde o ploché okno, nemusí respektovat hranice všech audio kanálů/segmentů, ale je přesně invertibilní. Scratch 2*n B pro split, layout potřebuje druhý 2*n B buffer. Nové dekódovací masky bit 25/26, layout závisí i na AE7 bitu 24. CLI disable ECS_FINAL_DISABLE_SPLIT, ECS_FINAL_DISABLE_LAYOUT, ECS_DISABLE_AE7=1. Při vypnutí AE7 zůstává samostatný split Huffman, vypnout explicitně, pokud je sporný společný prefixový mechanismus. Jde o runtime izolaci, ne důkaz FTO.

## Ověření
Obě sestavení 675 hraničních/CRC/karanténních kontrol (celkem 1350), 110 dalších křížových/ECO/karanténních kontrol po poslední úpravě; kompletní portable benchmark 1072 kandidátních round-tripů (134 checkpointů × 8). Opakovaný native benchmark byl po poslední kontrole délky přerušen (partial CSV 80 řádků); nevyužit pro závěrečné součty. Starší ablace jsou samostatné a nemají se míchat s finálními časy. Nové druhy 5/6 neprošly samostatným sanitizovaným fuzzingem; původní R6 fuzz log nelze vztahovat na nový kód. N4020, reálné dlouhé audio/video, zatížení CPU, nový bezpečnostní audit a FTO zůstávají otevřené. AEC HTML ani jeho bitstream nebyly změněny.

## Instrukce pro Sherlocka
1. Integrovat experimentálně R6 HUF Bridge, s volitelnými ZERO/RAW/ECS. R7 GAMMA pouze pod experimentálním flagem; ECO nejprve offline kalibrace na N4020. Preferovat jednoduchost a zachování formátu. Nepřenášet všechny výzkumné módy do distribučního buildu.
2. Opravit INT16 -32768 v AEC JS dekodéru, ověřit bitovou shodu a CRC/limity/seek. Změřit p50, p95, CPU, paměť, skutečný playback s transformací, na dlouhých nahrávkách a rozmanitém videu. Srovnávat stejné hranice a ochrany; oddělit kvalitu (kvantizaci) od bezeztrátové entropie.
3. Uzavřít právní claim chart (regiony, status patentů, nezávislé nároky a ekvivalenty) a bezpečnostní audit před produkčním nasazením. Nepoužívat marketingové tvrzení patent-free bez podkladů. Výzkumné rANS odstranit z distribučního kódu.
4. Další základní entropické kodéry nyní nevyvíjet. Pokud na cílových datech nevznikne jasný důvod, ponechat R6 a uzavřít vývoj ECS jako samostatný projekt. R7 je zásobník ověřených výsledků, nikoli povinný upgrade.

**Verdikt laboratoře:** původní motivace (alternativa k rANS) splněna technicky, nikoli právně certifikována. Výzkumná práce odhalila, že správné pořadí, reprezentace nul, hodnotový kontext a jednoduchý dekodér jsou důležitější než vynucené vítězství jedné matematické metody. EOS — konec experimentální série.
