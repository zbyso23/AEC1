# AEC — Více než kodek

[English](README.md) · [Technická dokumentace](docs/TECHNICAL.cs.md) · [Technical documentation](docs/TECHNICAL.en.md)

**Výzkum efektivní audiovizuální komprese, úsporného přehrávání a samostatného mediálního studia.**

AEC propojuje experimentální predikci obrazu, kódování zvuku, výzkum entropického kódování a aplikaci orientovanou na prohlížeč. Nejde pouze o menší soubor: cílem je znát a ovládat cenu kódování, dekódování i prezentace na dostupném hardwaru.

## Laboratoř a studio

- **Výzkum videa:** experimenty YCL4 až YCLC, od oprav v uzavřené predikční smyčce přes pohybové predikce až po kompaktní hlavičky, více časových kotev a adaptivní prostorovou geometrii.
- **Výzkum zvuku:** ORC/ORC3, tracker a experimenty s nativním čtením včetně původních specifikací a testovacích vzorků.
- **Úsporný provoz:** Celeron Challenge zkoumá omezené dekódování a opakované využití bufferů. ECO má význam i na výkonných počítačích při souběhu s náročnou prací.
- **AEC Studio:** samostatná HTML aplikace s přímým AEC přehráváním, výběrem rozsahu, waveformem, fullscreenem, náhledem zdroje a experimentálním importem/exportem médií.
- **Akcelerace:** referenční JavaScript, prezentace přes WebGL2, experimentální WebGPU, WASM SIMD a měřená hybridní volba. Ruční nastavení má nadále přednost.
- **MAX ENCODE:** plánování nezávislých úloh s deterministickým sestavením výstupu, nikoliv další stupeň kvality komprese.

## Orientace

| Oblast | Vstup |
|---|---|
| Studio | [aec-studio/index.html](aec-studio/index.html) — stáhnout a otevřít lokálně |
| Původní dokumentace Studia | [aec-studio/README.md](aec-studio/README.md) |
| Celeron a nativní čtečka | [research/01-celeron/](research/01-celeron/) |
| Laboratoře | [research/](research/) |
| Handoff | [research/07-rust-handoff/START_HERE.md](research/07-rust-handoff/START_HERE.md) |

## Lokální spuštění

P17 je vývojová aplikace pro prohlížeč, nikoliv dokončený nativní Rust produkt. Otevři `aec-studio/index.html` v kompatibilním Chromium/Brave. Offline build lze znovu sestavit pomocí `cd aec-studio && python3 build.py`. Původní README uvádí volitelné testy pro Node a Python/Playwright. Nejprve vyzkoušej syntetický klip.

## Integrita výzkumu

Každá laboratoř zachovává vlastní baseline, testy, specifikace a výsledky. Historické výsledky komprese, parity a časování platí pro konkrétní nastavení a testovací data, nejsou univerzálním měřením výkonu. Reálné GPU, file://, fyzický zvukový výstup a výkon na slabém hardwaru vyžadují lokální ověření. Import není certifikací kodeku.

**Stav:** P17 MAX ENCODE, experimentální checkpoint. Před publikací celé historie je nutné prověřit patentový zápisník, původ médií, licenční povinnosti FFmpeg a dalších komponent. Existující LICENSE se automaticky nevztahuje na obsah třetích stran.
