# AE 2.11.2A.4g.7 — The Geometry of Motion

A compact follow-up to The Old Masters, inspired by the incoming architecture telegram. Existing YCLB HTML preserved. Integrated candidate: spatial INTRA and bounded adaptive geometry, fixed-point reconstruction, optional exact raster DPCM. Independently tested LPC/Rice and overlapped motion. All new mechanisms compete with the previous stream; minimum final saving 32 B and 0.5%. No NN, new entropy family or native integration.

## Try
Open lab.html locally and scroll to The Geometry of Motion. Import an existing YCL9/YCLA/YCLB stream. Optionally provide its matching RGB24 input to allow guarded lossy trials. Choose ECO or BALANCED, click Try geometry, use seek slider, export. Open YCLC through the same panel. Existing panels remain intact. `baseline.html` is the unmodified HTML from Final Verdict. `python build.py` reconstructs the new HTML.

## Reproduce (Python, numpy, Playwright, Chromium)
```
python tests/benchmark.py
python tests/core.py
python tests/overlap.py
python tests/audio.py
# Optional same speech fixture if locally available: python tests/audio.py /path/to/bti_speech_active.wav
```
Input RGB and reference streams are copied from Final Verdict (private research fixture provenance, verify rights before public release). The pre-existing speech WAV is not redistributed; its previously measured result is retained in results/audio.json. Synthetic audio cases are generated deterministically. Benchmarks are not a new comparison with MPEG-1. `results/prethreshold` holds preliminary selection data without the final minimum-size threshold. `results/release.log` and top-level per-scene JSON describe the final policy. Historical exploratory logs retained. Times are JS reconstruction measurements on laboratory CPU, not N4020 and not a native speed guarantee. For reproducible timing avoid concurrent jobs.

## Audio
`lpc.py`: separate LPR1 mono PCM16 reference implementation; 1024-sample independently coded blocks, raw or Rice plus fixed first/second-order or fitted LPC4/8/12. Coefficients Q12, exact reconstruction using integer arithmetic, per-block CRC. No ORC3/ATM integration. Stream does not store sample rate. Noise falls back to RAW; framing means RAW size may exceed unframed PCM. This is lossless, not a matched-rate comparison to lossy MDCT.

## OBMC
`overlap.js`: isolated luma predictor with 16x16 blocks and 0/2/4 pixel overlap, using same quarter-pixel motion vectors for all variants. Benchmark measures six P-frames per scene, residual bytes only, no complete container or native timing. No new stream instruction. Not selected for default codec.

## Open issues
See YCLC_SPEC.md and PATENT_NOTEBOOK.md. Decoder is JS reference, no full native/ATM integration or formal FTO. Spatial and adaptive branches have limited gain on established clips; preserve existing code as baseline. Adaptive temporal branch can be expensive and is not a replacement for Moving Layers. The tree's rate estimate is heuristic. No quadtree+binary/ternary syntax, CfL, CDEF, ADST, DWT, range coding or ANS adopted. Simple deblocking deferred to real visual evaluation because in-loop use changes all dependent references. Keep Rust Awakening as next roadmap step.
