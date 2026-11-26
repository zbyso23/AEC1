# AEC technical overview — P17 checkpoint

[Product README](../README.md) · [Česky](TECHNICAL.cs.md)

This is a retrospective navigation guide to the reconstructed development history. The upstream specifications and test reports remain authoritative for their particular experiments. No new codec compatibility or performance result is asserted here.

## Research tracks and formats

| Area | Preserved work | Boundary |
|---|---|---|
| Celeron | ATM1, C++20 indexed reader and Rust Read+Seek parser | Rust was uncompiled/untested in the original environment; limited packet and audio coverage |
| YCL4 | Repair candidates, chroma and temporal guard | Experimental guard, not perceptual quality proof |
| YCL7 | Global/local/combined/hold/intra block prediction, fixed-point 4:2:0 | Baseline competes with new candidates; no semantic segmentation |
| YCL9 | Header/table repacking | Byte-identical reconstruction comparison in documented fixtures |
| YCLB | Bounded independent temporal anchors and multi-predictor candidates | No general quality or runtime guarantee |
| YCLC | Adaptive geometry, INTRA, raster DPCM candidates | LPC/Rice and overlapped motion separately investigated |
| Handoff | Audio, ECS research, benchmark and native application specification | Research input, not a completed Rust application |

The `research/` directories are separate snapshots, not interchangeable modules. Intermediate specs are preserved in baselines and handoff references where supplied. Use exact wire specifications for any independent implementation, not a guessed common format. The Studio includes AECV1 and YCL paths, ORC audio and its AEC1 container; do not assume interchangeability with all historical lab formats.

## Studio architecture

```mermaid
flowchart TD
  UI[Studio UI and source preview] --> Media[Media import and range planning]
  Media --> Worker[Codec workers and Swarm]
  Worker --> Video[AECV1 or YCL video]
  Worker --> Audio[Audio and ORC tracker paths]
  Video --> Container[AEC container]
  Audio --> Container
  Container --> Player[Indexed AEC player]
  Player --> CPU[CPU presentation]
  Player --> GL[WebGL2 presentation]
  Policy[Manual / Hybrid / MAX policy] --> Worker
  Policy --> Player
```

Key modules in `aec-studio/src/`: `10_rc.js` (entropy/range coding), `20_video.js`, `30_audio.js`, `40_container.js`, `ycl_bridge.js`, `orc_reference.js`, `worker.js`, `infra.js`, `media-worker.js`, `media-codec.js`, `swarm.js`, `player.js`, `gl-preview.js`, `gpu-forge.js`, `simd.js`, `hybrid-policy.js` and `hybrid-bench.js`. The build embeds assets and worker sources into `index.html`. The research handoff retains the earlier native direction without representing it as the current browser runtime.

## Performance policies and limits

- P12 planar YUV420 presentation avoids the RGB transfer on the GL route; the reference CPU route remains available. WebGL is a presentation backend, not a different codec.
- P13 WebGPU experimental path accelerates the AECV1 SAD table with CPU-owned search decisions; YCL falls back. Original documentation did not establish real GPU speedup.
- P14 optional SIMD covers selected motion and WHT/reconstruction kernels. Reference JS remains available; failures fall back. The two WHT coefficient orders are not interchangeable.
- P16 calibration measures actual backends, checks parity and retains eligible results only. Manual choices override session-local policy; no measured acceleration means reference path.
- P17 MAX schedules up to eight workers, constrained by logical cores, independent tasks and copy budget. AECV1 remains one dependent video chain; YCL independent segments keep existing boundaries. Completion order must not alter logical assembly. MAX is an execution policy, not a quality profile.

P11D and later reports specify 3 GiB ceilings for input, combined raw RGB/PCM and MP4 export, not process RSS or a guarantee of successful allocation. The waveform PCM cap remains 512 MiB, encoded range 30 s, resolution cap 1280×720 and in-flight slice-copy cap 64 MiB with the documented oversized-job exception. FFmpeg WASM retains its separate linear-memory limit. See upstream notes for exceptions and exact stage-specific semantics.

## Reproduction

```sh
cd aec-studio
python3 build.py
node tests/t26_max.js
node tests/t27_max_ycl.js
node tests/t28_max_swarm.js
python3 tests/browser_max.py
```

Use the exact original README for the full suite, optional dependencies, arguments and test media. The optional `wasm/build_simd.py` rebuild uses Clang/wasm-ld; ordinary build uses the supplied binary. Open `index.html` locally and inspect DEBUG JSON; run physical GPU, playback, seek and audio tests on the target device. Historical browser tests sometimes used in-memory content because direct file navigation was restricted. They are not evidence of local file:// compatibility. No tests were rerun against actual codec sources during history reconstruction.

## Publication gate

Review the original patent notebook, candidate licensing and distribution obligations, third-party FFmpeg JavaScript/WASM and sample-media provenance. The source notes explicitly leave legal questions open. Do not equate open-source intent with patent clearance. The importer does not publish or execute archived source code. Historical logs and media are preserved for review.
