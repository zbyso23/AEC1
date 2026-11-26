# P10 — JS TURBO (first optimization checkpoint)

## Changes
- YCL WHT4 forward transform uses separable butterfly with the original coefficient order; clTransform reuses a 16-element scratch buffer across tiles.
- YCL RGB→YUV420 computes chroma directly in 2×2 cells without two full-size temporary planes or per-pixel arrays, retaining per-pixel rounding before averaging. Output planes require 1.5 bytes/pixel instead of 3.5 bytes/pixel for full-size planes plus downsampled planes at peak (excluding input and object overhead).
- YCL YUV420→RGB uses paired pixels sharing chroma, integer fixed-point rounding and direct byte writes. Other color modes retain original path.
- Fractional motion prediction hoists constant offsets, weights and row indices; original six-tap filter path retained. Integer search candidates avoid invoking sample closure at every point; same candidate order, cost, tie handling.
- Indexed equality checks replace callback overhead. No change to stream syntax, candidate policy or quality. AECV1, audio, container and player engine unchanged. An attempted AECV1 row-copy change was not retained, as no isolated benefit was measured.
- P09 originals (from checkpoint ZIP) in reference/p09_baseline; not embedded into runtime. No new backend selector yet. Debug report includes P10 kernel identification.

## Verification
`node tests/t14_turbo.js`: 2304 motion cases, 1016 WHT cases, 12 color cases, 16 search cases, 42 fixtures / 1089 RGB frames match independent P09 baseline exactly. `tests/turbo_bench.js`: packet and reconstruction parity in 9 combinations of downsampled sources and profiles. Regression T01–T14 pass; T10 only quick and YCL variants. Browser player and studio in-memory pass; direct file navigation blocked by administrator. See logs. No physical audio/video timing or N4020 measurements.

## Benchmark
`node tests/turbo_bench.js` compares P09 and P10 in one Node process, with warm-up and alternating order, 5 timed repeats per microkernel/decode and 3 repeats per encode. Source scenes downsampled to at most 48×32 (two frames) for complete pipeline, Q32. 720p microkernels use seeded random data, motion search compares identical random source/reference. Timings include returned output allocation and not source generation or assertion. Raw timing samples in benchmark.json; stdout equivalent. Earlier longer benchmark was interrupted and preserved separately; not used for final ratios. No browser throughput or total process memory/energy claim. Shared Xeon / Node v22.16.0; repeated measurements still subject to system/JIT/GC variability. Use P11+ to benchmark production-sized jobs.

Reproduce: `python3 build.py`; `node tests/t14_turbo.js`; `node tests/turbo_bench.js`; `python tests/browser_player.py --in-memory`; `python tests/browser_studio.py --in-memory`.

P10 is a tested first JS optimization checkpoint, not proof that all kernels are optimal. P11 worker pool next; larger throughput and browser timing remain to verify.
