# AEC — technický přehled checkpointu P17

[Produktové README](../README.cs.md) · [English](TECHNICAL.en.md)

Retrospektivní navigace rekonstruovanou historií. Pro jednotlivé experimenty mají přednost původní specifikace a reporty. Tento přehled nepřináší nové výsledky kompatibility ani výkonu kodeku.

## Výzkumné linie a formáty

| Oblast | Zachovaný výzkum | Omezení |
|---|---|---|
| Celeron | ATM1, indexovaná C++20 čtečka, Rust Read+Seek parser | Rust původně nezkompilovaný a netestovaný; omezené pokrytí paketů a audia |
| YCL4 | Kandidáti oprav, chroma/temporal guard | Experimentální ochrana, nikoliv důkaz subjektivní kvality |
| YCL7 | GLOBAL/LOCAL/COMBINED/HOLD/INTRA, fixed-point 4:2:0 | Baseline soutěží s novými kandidáty; bez sémantické segmentace |
| YCL9 | Kompaktní hlavičky a tabulky | Porovnání bajtově shodné rekonstrukce na dokumentovaných vzorcích |
| YCLB | Omezený počet nezávislých časových kotev a prediktorů | Bez univerzální záruky kvality či výkonu |
| YCLC | Adaptivní geometrie, INTRA a raster DPCM | LPC/Rice a překryvný pohyb testovány také izolovaně |
| Handoff | Audio, ECS výzkum, benchmark a specifikace nativní aplikace | Výzkumný základ, nikoliv hotový Rust produkt |

Adresáře `research/` jsou samostatné snapshoty, ne zaměnitelné moduly. Mezilehlé specifikace zůstávají v baseline a handoffu. Pro nezávislou implementaci použij přesné wire specifikace. Studio obsahuje AECV1 a YCL, ORC audio a kontejner AEC1; z toho nevyplývá kompatibilita se všemi historickými formáty.

## Architektura Studia

```mermaid
flowchart TD
  UI[Studio a náhled zdroje] --> Media[Import a plánování rozsahu]
  Media --> Worker[Codec workers a Swarm]
  Worker --> Video[AECV1 nebo YCL video]
  Worker --> Audio[Audio a ORC tracker]
  Video --> Container[AEC kontejner]
  Audio --> Container
  Container --> Player[Indexovaný přehrávač]
  Player --> CPU[CPU prezentace]
  Player --> GL[WebGL2 prezentace]
  Policy[Manual / Hybrid / MAX] --> Worker
  Policy --> Player
```

Klíčové moduly v `aec-studio/src/`: `10_rc.js`, `20_video.js`, `30_audio.js`, `40_container.js`, `ycl_bridge.js`, `orc_reference.js`, `worker.js`, `infra.js`, `media-worker.js`, `media-codec.js`, `swarm.js`, `player.js`, `gl-preview.js`, `gpu-forge.js`, `simd.js`, `hybrid-policy.js`, `hybrid-bench.js`. Build vkládá zdroje workerů a podklady do `index.html`. Nativní směr je zachován v historickém handoffu, nikoliv vydáván za aktuální runtime.

## Výkonové politiky a limity

- P12 předává YUV420 přímo do WebGL2 prezentace; CPU cesta zůstává. Nemění kodek.
- P13 experimentální WebGPU počítá SAD tabulku AECV1, rozhodnutí vyhledávání zůstává CPU. YCL má fallback. Původní dokumentace neprokázala reálné GPU zrychlení.
- P14 volitelný SIMD pro vybrané pohybové a WHT/rekonstrukční kernely. Referenční JS a fallback zůstávají. Pořadí koeficientů obou WHT není zaměnitelné.
- P16 kalibrace skutečných backendů, ověření parity, pouze způsobilá měření; ruční volba má přednost. Bez měřeného zrychlení zůstává referenční cesta.
- P17 MAX používá nejvýše osm workerů podle logických jader a nezávislých úloh. AECV1 video zůstává jedním závislým řetězcem, YCL zachovává hranice segmentů. Výstup se sestavuje v logickém pořadí. MAX není nový kompresní profil.

P11D a pozdější reporty stanovují stropy 3 GiB pro vstup, kombinovaná raw RGB/PCM data a MP4 export. Nejde o celkovou RAM procesu ani záruku alokace. PCM waveform 512 MiB, kódovaný rozsah 30 s, rozlišení 1280×720 a rozpočet kopírování slice 64 MiB (s dokumentovanou výjimkou osamocené velké úlohy). FFmpeg WASM má vlastní limit lineární paměti. Podrobnosti viz původní dokumentace.

## Reprodukce

```sh
cd aec-studio
python3 build.py
node tests/t26_max.js
node tests/t27_max_ycl.js
node tests/t28_max_swarm.js
python3 tests/browser_max.py
```

Kompletní suite, závislosti a parametry uvádí původní README. `wasm/build_simd.py` je volitelné sestavení kernelu s Clang/wasm-ld; běžný build používá dodanou binárku. Lokálně ověř skutečný GPU, playback, seek, zvuk a DEBUG JSON. Historické testy někdy využívaly in-memory obsah kvůli blokovanému file://. Nejsou důkazem lokálního file:// provozu. Při rekonstrukci nebyly spuštěny skutečné testy kodeku.

## Podmínky publikace

Prověř původní patentový zápisník, licenční povinnosti, FFmpeg JS/WASM a původ všech mediálních vzorků. Původní podklady právní otázky výslovně nechávají otevřené. Open-source záměr neznamená automatickou patentovou bezpečnost. Importer nic nepublikuje ani nespouští zdrojový kód z archivů.
