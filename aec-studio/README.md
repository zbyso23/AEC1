# AEC Studio — The Browser Awakening / P00–P01 checkpoint

Open `index.html` in Chromium/Brave via file://. Build: `python3 build.py` (stdlib only, no network). Node is optional for core tests; Python Playwright + Chromium optional for browser tests. No Rust, npm or server required for the application. Generate test clip, seek by frame, save .aec, reopen, probe APIs and test embedded FFmpeg. This is a development checkpoint, not a release or complete player.

Core recovered from code blocks in supplied progress.html, including subsequent patches. Original Rust specification retained only as historical input in docs/. Current browser-first approach supersedes it. FFmpeg binaries supplied by user; distribution licensing/provenance not audited. Do not publish this bundle before review.

Tests: `for t in tests/t0*.js; do node "$t" || exit; done`; `python tests/browser.py` (direct file); `python tests/browser.py --in-memory` (separate in-memory smoke). The latter is not proof of file:// compatibility. See docs/TEST_REPORT.txt.

## P02–P03 checkpoint
Browser diagnostics now execute WASM instantiation, SIMD validation, transferable worker roundtrip, WebGL readback, OffscreenCanvas drawing, WebGPU buffer readback, WebCodecs configuration query, offline audio rendering and SAB atomics where available. A failed optional probe does not disable CPU fallback. TRACE/STATS/OFF, refreshable JSON snapshot and export are available. The bounded serial codec lane supports cancellation, timeouts and worker restart; reset discards the opened clip. RGBA preview scratch buffers are reused. The pool limit covers retained buffers, not total process RAM. FFmpeg remains a separate test worker. Multiworker scheduling, GPU codec kernels, actual media conversion and continuous playback are future work. No full YCLC/ORC3 parity claim. Tests: t01–t05 and browser smoke; see docs/P03_TEST_REPORT.txt. Direct file navigation is blocked by this environment's Chromium administrator policy; test on your local browser and export diagnostics.

## P04 video checkpoint
See docs/P04_VIDEO_CORE.md and P04_TEST_REPORT.txt. Select synthetic scene, QP and resolution, generate clip and use Video Inspector overlays. Forward seek reuses the current GOP; debug report includes video and encode statistics. Six Node suites and in-memory browser smoke passed. This remains AECV1, not YCLC; missing original research code blocks full P04 completion. Raw single-run benchmark data and 22-case frozen baseline hashes are included. Test local file:// on your machine.
