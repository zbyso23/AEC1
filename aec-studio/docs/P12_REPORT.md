# P12 — GL ACCELERATOR

Base: P11C AEC Open & Fullscreen checkpoint, includes P15 MEDIA TURBO. Presentation-only backend; no codec, media budget, format, audio clock or export change. `build.py` produces one offline `index.html`.

## Implementation
- Decoder worker accepts `planes:true` for presentation. YCL packets return `ycl420` packed planar Y/U/V; legacy RPC and media export still return RGB24. Transfer-safe copies protect cached reconstruction. AECV1 already returns packed I420. Playback queue estimate is 1.5 bytes/pixel; original 16 MiB queue cap stays.
- `gl-renderer.js` uses one fullscreen triangle, integer R8UI/RED_INTEGER textures, nearest chroma and explicit top-left pixel orientation. Allocates storage at resolution change, uses `texSubImage2D` per plane, no GPU readback in production. YCL uses the exact P10 fixed-point rounding; AECV1 uses reference floating matrix and round-even (observed up to one 8-bit level difference). CPU renderer handles both layouts; inspection overlays use CPU.
- Separate CPU/GL canvases; renderer selection and status in Video inspector. AUTO and WebGL2 preferred have the same optimistic try/fallback behavior until adaptive scheduling in P16. Context loss switches to CPU and context restore attempts to reinitialize and redraw. No persistent frame readback; diagnostic stats include GL submissions, upload bytes, allocations and CPU fallback reason. GL submit time is NOT GPU completion time or a performance claim.

## Validation
- `t19_gl_planes.js`: 42 fixtures, 1,089 frames, 16,593,408 planar bytes vs 33,186,816 RGB bytes; cached and uncached parity, transfer-detach, small cache fallback PASS.
- `t07_ycl.js`: 42 fixtures, 1,089 decoded frames, 252 intentional corruption checks, three encoder profiles PASS. `t13_player.js`: 27 clock/frame cases, 1,089 cached frame comparisons, 1,038 hits PASS.
- `t11_fortress.js`: AECV1+ORC3, raw/wrapped YCL and YCL+ORC3 full decode; 31 recomputed-CRC invalid structures/payloads, seek/clock checks PASS.
- `gl_shader_egl.py`: exact production GLSL extracted from source, compiled and rendered using Mesa OpenGL ES 3.2 llvmpipe. 18x10, 320x180, 1280x720 random planes. YCL all RGB channels exact; AECV1 max 1 at 720p (10 channels differed). Correct orientation, alpha and chroma alignment. This is native software GL, not WebGL validation or physical GPU.
- Browser positive GL test blocked: WebGL2 context creation failed in Chromium both with default and explicit SwiftShader options. Retained raw failure and probes in logs; browser-specific GPU texture allocation/reuse, canvas compositing, context restoration and fullscreen GL are not verified. `tests/browser_gl.py` is supplied for target hardware. `--software` optionally requests SwiftShader; `CHROMIUM` can specify browser executable. Default is direct file://, `--in-memory` for restricted test environments.
- Native open/fullscreen regression: actual AEC file picker, fullscreen playback/control reveal, reopen same file, media picker, source monitor drop, fullscreen chooser, invalid-file recovery, audio clock, zero HTTP/page errors PASS (in memory, CPU fallback).

- Forced WebGL2-unavailable browser regression PASS: real AECV1 audio playback, manual CPU renderer and overlay, real YCL CPU fallback pixel parity and EOF (one dropped frame in this software run), audio-only reset, zero HTTP/page errors. First test attempted an overlay on an incorrect YCL fixture (disabled as designed); corrected fixture and reran successfully. Raw logs preserved.

## Limits
No measured hardware GPU speedup, no N4020 measurements, no direct file:// revalidation here. YCL CPU fallback converts the planar frame on the main thread (not the old worker RGB conversion). GPU memory is additional to the 512 MiB media budget; no total process RAM bound. No complete historical suite rerun. P13 will build on this presentation backend; GPU encoding and motion/transform acceleration are not part of P12.
