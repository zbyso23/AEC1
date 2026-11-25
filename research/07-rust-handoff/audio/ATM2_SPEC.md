# ATM2 v2 – The Sleeping Pixels (research)

ATM2 extends ATM1 with exact temporal reuse. No change in quantization, audio bytes, reconstruction policy, timebase or checkpoint boundaries. ATM1 remains readable by its original reader; old readers reject ATM2. This is not a release format.

## Wire format
All integers little endian unless noted. Header and 24-byte index entries identical to ATM1_SPEC.md except magic `ATM2` and version u32=2. Index CRC32 covers header first 44 bytes followed by index; each packet has its own CRC32. Existing limits: 64 MiB, 60 s, dimensions divisible by 4, <=230400 pixels, 12/24/30 fps, q 1..128, checkpoint 1..12 frames. Frame records inside packet are u32 byte length (including opcode), u8 opcode, payload. After all frames: u32 audio length + unchanged AUN1 bytes. First record of each checkpoint MUST be INTRA.

* 0 INTRA: same coefficient chunk sequence as ATM1. Each chunk u32 length + ECA3, count min(262144, remaining). Total w*h*3 coefficients, block raster order, per block 3 channels x16 Hadamard coefficients.
* 1 SKIP: no payload. Keep previous reconstructed RGB in place.
* 2 PATCH: u8 map type, u32 changed tile count, map, followed by ECA3 chunk sequence for exactly count*48 coefficients. Map type 0: ceil(N/8) bytes, LSB-first raster tile bitmap, unused high bits zero. Type 1: count sorted unique u16 tile indices. N=w*h/16. Replace each tile with its inverse transformed coefficients. Nonchanged tiles untouched. Count must be 1..N.
* 3 MOTION: signed i8 dx,dy in 4x4 tiles, each -2..2, not both zero; then same map and replacement payload as PATCH. Each nonchanged target tile (x,y) copies previous RGB tile (x+dx,y+dy) from a separate source buffer. Out-of-range reference must be patched. Count may be zero only if all references are valid. Apply patches in ascending map order. No interpolation. Native uses two RGB buffers only for motion (currently eagerly allocated second buffer).

For browser-compatible streams ECA3 kind 0/1/4 only (ZERO/RAW16/HUF); native reader can also read existing ECS R6 kinds. Encoder currently converts existing ATM1, comparing exact quantized tile coefficients, not source pixels. It selects smallest candidate by actual encoded size within a conservative 65% changed tile cap; motion has an extra 15% changed-tile improvement requirement and only the best sampled candidate is fully evaluated. No calibrated CPU cost selector. No lossy residual or approximate skip. No new independent entropy format. Audio transport unchanged. Seeking decodes at most one checkpoint from its initial INTRA; subsequent checkpoints independent. JS returns an internal mutable RGB buffer: copy if retaining prior frames. Native decoder publishes output only on successful frame/seek operation.

## Build, test, benchmark
```
cd native
make celeron sleeping
./celeron run ../fixtures/cartoon.atm1 100
./sleeping run ../fixtures/cartoon.atm2 100
./sleeping frame ../fixtures/cartoon.atm2 8000 frame.rgb
./sleeping pcm ../fixtures/cartoon.atm2 0 audio.f32
cd ..
python tests/sleep_test.py
python tests/sleep_negative.py
```
Tests require Python Playwright and Chromium (CHROMIUM env override), no media download. Benchmark CPU process time includes checkpoint IO/CRC, decode, reconstruction and existing audio transport, excludes render and sound output, warm short procedural files and repeated invocations. Three independent runs alternating order; compare median `single_core_realtime_pct`, not whole machine CPU. Results `tests/sleep_report.json`, log, CSV. Negative random case uses all INTRA and adds 5 bytes/frame. CRC invalid and valid-CRC malformed modes rejected, not exhaustive fuzzing. Browser file:// not tested directly; load via Playwright set_content. Rust source remains ATM1-only and uncompiled here. Research ECS code still includes rANS; not for production distribution. N4020 and long real video not measured. Next: true motion compensation with bounded residuals, rate/quality/CPU selection, direct Rust port, hardening, 720p.
