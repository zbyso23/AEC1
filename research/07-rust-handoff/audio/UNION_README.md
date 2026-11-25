# AEC 2.11 – The Union (research integration)

## Co je hotovo
Původní samostatné HTML 2.10.5 zachováno, přidán panel The Union. AUN1 je dočasný laboratorní transport pro existující BTI1, nikoli finální AV formát. Na straně prohlížeče vznikají samostatné ECA3 v1 segmenty kind 0 ZERO, 1 RAW16, 4 AEE7 (R6 HUF Bridge). Nativní nástroj používá přímo dodané R6 `ecs6_decode` a `encode_seg` z ECS Final R7 archivu, bez změn jeho zdrojů. R7 kind 5/6, Gamma experiment a ECO selekce se nepřebírají. ECS AUTO v nativním nástroji je SIZE (R6 policy=2, generické rozložení, vnitřní chunk 65536). Není měřený ECO. HUF baseline zahrnuje ZERO a RAW, aby výběr nebyl vynucený. Nativní výběr použije ECS pouze při striktně menším segmentu. V HTML není implementován dekodér ECA2 (ECA3 kind 2); převod `portable` nebo `restore` vyžaduje nativní CLI. Nepoužívá server ani síť.

## Použití
Otevřít HTML (testováno Chromium set_content, nikoli file://), v Confidence Engine vytvořit výsledek nebo v The Union importovat starší BTI1, zvolit AUTO SIZE a exportovat AUN1. Poté Linux / GCC C++20:

```sh
cd native
make
./union repack ../input.aun1 ../output.aun1
./union restore ../output.aun1 ../restored.bti1
./union portable ../output.aun1 ../browser.aun1
# kontrola shody s původním BTI1
cmp ../original.bti1 ../restored.bti1
# samostatné INT16LE segmenty (nejvýše 262144 koeficientů)
./union coeff-basic input.i16le out.eca
./union coeff-auto input.i16le out.eca
./union coeff-decode out.eca restored.i16le
```

`repack` používá výzkumné režimy R6; `portable` vybere ZERO/RAW/HUF. `restore` rekonstruuje původní BTI1 bajtově, tedy i původní AEE7 entropické streamy. Nejde o přímý dekodér médií! Zpětné kódování AEE7 je pro laboratorní ověření, nikoli přehrávání. V budoucím nativním AEC půjde výstup `ecs6_decode` přímo do inverzní transformace; tady jsou buffery alokované pro každé volání a R6 používá transakční scratch. Žádné tvrzení o výkonu ECO, spotřebě ani zero-copy.

## AUN1 v1 (little endian)
- 4 B `AUN1`, u32 původní délka BTI1, u32 CRC32 celého původního BTI1, u32 počet záznamů.
- type 0: u8 typ, u32 délka, doslovné bajty (včetně původních hlaviček, délek a kontrolních součtů BTI1/ORC3/AP91).
- type 1: u8 typ, u32 celkový počet INT16, u32 počet ECA3 segmentů; pro každý u32 délka a celý ECA3 segment. Segmenty po nejvýše 262144 koeficientech; nezávislé entropické stavy.
- závěrečný u32 CRC32 předchozích bajtů AUN1. ECA3 má vlastní CRC, AEE7 vlastní CRC.
- Typ 1 se při restore vrací na původní AEE7 `e7encode(cPack(z))`; konverze při exportu odmítne nekanonický původní stream, který nelze přesně reprodukovat. Původní délka a CRC znovu kontrolovány před výstupem. Podpora obrazových BTI1 koeficientů a AP91 main uvnitř ORC3 BASE-only BTI1. Kvantizační mapy a oscilátorová metadata zůstávají doslovné. Nejde o univerzální konverzi všech historických AEC formátů ani ULTRA ORC3. Výstupní hranice zatím podle limitu počtu koeficientů, nikoliv AV timeline; seek přichází v 2.11.1.
- Limity: 40 MB AUN1 a původní BTI1, 10000 záznamů, 4M koeficientů na záznam a 16M celkem, 262144/ECA3, max 1 MiB/ECA3. CRC není kryptografická autentizace. Limity neprokazují bezpečnost.

## Testy
`media_results.csv`: 10 testů existujících a nových BTI1 (9 unikátních, `testbti.bti1` je totožný s coffee). Nové procedurální fixtures jsou přiloženy, ostatní dřívější testovací materiály nejsou přibaleny. Čtyři kontroly přesné obnovy na soubor (JS, native restore, native repack/restore, native portable/JS), 4 poškození na soubor, 5 INT16 případů oběma směry, UI import/export. `corpus_results.csv`: 22 unikátních streamů z ECS telegramu (deduplikace SHA-256), basic vs R6 AUTO, 44 přesných nativních roundtripů. Žádné nové časové měření. Soubor build.log zachovává varování původních přejmenovaných laboratorních main funkcí.

Reprodukce (Python 3 + Playwright + Chromium, bez síťových požadavků při běhu; instalace závislostí není součástí):
```sh
make -C native
python tests/smoke.py
python tests/corpus.py "$PWD/native/union" /path/to/ECS_R7/corpus/data "$PWD/repeated.csv"
```

## Bezpečnost, licence a roadmapa
Výzkumné zdroje ECS jsou přeneseny z dodaného archivu. Obsahují historické referenční implementace včetně rANS (zejména `lecture.cpp` a související výzkumné funkce), které před distribucí musí být fyzicky odděleny. Runtime karanténa není odstranění kódu ani právní prověrka; tento balík je pouze pro interní výzkum. Žádná nová licence k původním zdrojům se neuděluje. Nepoužívat na nedůvěryhodné vstupy v produkci. Následuje 2.11.1 časová osa, skutečné nezávislé AV checkpointy a seek, 2.11.2 nativní transformace a N4020 / under-load měření, 2.11.3 fuzzing a fyzická izolace výzkumného kódu, FTO před distribucí, 2.12 reálné dlouhé přehrávání a poslechové/vizuální hodnocení. Subjektivní fine-tuning až poté.
