# 2.11.2 — The Celeron Challenge

Research milestone. ATM1 v1 unchanged. Not a shipping decoder or native player.

## Delivered
- New HTML appended to 2.11.1; all prior labs preserved. Open/create ATM1 in Time Machine, then run Celeron benchmark. JS inverse uses reusable 4x4 scratch and DC shortcut; checks exact RGB parity before timing. Browser holds compressed file in RAM and allocates inside entropy/audio. CSV measures wall-clock stages, not CPU utilization.
- C++20 `native/celeron.cpp`: stream header/index then one checkpoint from disk, CRC, reusable frame/INT16/scratch arrays, H4 butterfly, constant-tile shortcut, private direct AEE7 unpack, research ECS fallback via C API. Native PCM for the exact single-record ORC3 BASE MDCT variant emitted by Time Machine (AP91, window sizes 64/256, quantizer map, M/S). Other ORC3 programs rejected. PCM still uses AUN1->BTI1 restoration with re-encoding; no direct audio entropy path yet. Output interleaved f32 (little endian on tested x86), entire checkpoint containing requested sample, not a suffix beginning at sample. RGB24 frame output. No display/audio callback. No external deps for C++ beyond compiler/stdlib.
- `rust/`: dependency-free safe Rust parser over Read+Seek, checked index, lazy packet CRC, ECA3 ZERO/RAW/HUF canonical decode and H4 inverse, CLI and tests. Kind 2 unsupported by design. Rust has no PCM/ORC3 support yet. Rust toolchain was not available here: code is UNCOMPILED/UNTESTED, including tests. Rust is a starting point, not a verified executable. No rANS in the standalone Rust source; this is not a legal FTO conclusion. C++ research code still includes historical rANS; do not distribute as product.

## Ubuntu / N4020 or i5-12400F
```
cd native
make celeron
./celeron info ../fixtures/time_fixture.atm1
./celeron frame ../fixtures/time_fixture.atm1 0 frame.rgb
./celeron pcm ../fixtures/time_fixture.atm1 0 checkpoint.f32
./celeron bench ../fixtures/time_fixture.atm1 9
/usr/bin/time -v ./celeron run ../fixtures/time_fixture.atm1 100
```
Use a longer clip of your own exported by Time Machine; ATM1 currently capped at 60s, 64MiB and 230400 pixels. `bench` compares RGB exactly against old reference for every frame and times stages; reference run is extra work and not a utilization benchmark. `run` omits reference work, prewarms MDCT tables, measures process CPU via std::clock and wall time, with digest to ensure reconstruction happens. `single_core_realtime_pct = 100 * cpu_seconds / decoded_media_seconds`. NOT total CPU usage, excludes audio/render output, startup and table initialization. Warm cache, one thread, no GPU, no `-march=native`. `wall_realtime_factor = media_seconds / wall_seconds`. For concurrent load run the same command idle and during your UE5 shader/build workload; record CPU model, governor, temperatures, and wall factor, repeat >=5 times. Do not infer whole-system CPU percent from this without measuring system and playback. Use `/usr/bin/time -v` for RSS. On Linux optionally pin one allowed CPU with `taskset -c <cpu>`. No dependency downloads required for C++.

```
cd ../rust
cargo test --offline
cargo build --release --offline
./target/release/aec-core frame ../fixtures/time_fixture.atm1 0 frame.rgb
cmp frame.rgb ../fixtures/frame0.rgb
```
If Rust build/test fails, report it before proceeding; the Rust source was not verified by a compiler here.

## Reproduce laboratory tests
`python tests/celeron_test.py` from package root with Python Playwright and Chromium installed; set CHROMIUM if different. It generates 12-frame 30fps synthetic animation (320x180 stereo), textured landscape (640x360 stereo) and 64x48 mono; checks first-frame RGB and first checkpoint PCM with JS, compares all 12 frames x9 to previous C++ decoder; corrupts one packet and tests next checkpoint and truncated file rejection. Output CSV and JSON in tests; larger temporary fixtures removed. `python tests/celeron_ui.py` verifies HTML panel. Run `make celeron` first. Browser `set_content` used, not file:// navigation. `tests/celeron_report.json` and `bench_*.csv` are actual measurements from AMD EPYC 9V74 VM, not N4020. Larger case is a different scene, so not a controlled scaling test. Native PCM first-checkpoint tested exact float equality for all three fixtures on this platform, tolerance 1e-6 in test. 324 frame comparisons and 3 JS RGB comparisons, 3 PCM comparisons, 3 corruption/seek checks. No fuzzing, no actual audio device/render, no long real media. Results use 0.4s clips repeated; warm-cache only. 640x360 clip size 3,771,437 B for 0.4s, ~75.4 Mb/s, not competitive video compression.

## Roadmap adjustment
Before native player/720p N4020 goals, port temporal prediction and residuals to checkpointed container; benchmark dense content and choose real entropy decode budgets. Native audio path must decode ECA3 directly rather than restore/re-encode BTI1; implement other ORC3 programs with test fixtures. Rust toolchain build and tests on target; port PCM, then buffered playback, seek flush and audio clock. Verify real CPU/RSS/underruns and load with UE5. Continue 2.11.3 Fortress (harden nested formats, clean research code isolation, fuzzing, legal review) and 2.12 Real World (real media and subjective testing). Do not claim 720p or 1% CPU target achieved. No new restoration tuning.
