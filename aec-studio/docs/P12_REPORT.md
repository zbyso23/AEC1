# P12 — GL Accelerator

Baseline P11D (3 GiB). Presentation acceleration only; no format or encoding change.

- Monitor > Video inspector > Preview backend: AUTO (prefers GL except recognized software renderers), CPU reference, WebGL2 preferred (falls back to CPU and exposes reason). AUTO is heuristic, not benchmark-based; P16 will handle measured selection.
- `src/gl-preview.js` uses unsigned integer R8UI Y/U/V textures, nearest chroma lookup, separate YCL and AECV1 conversions, RGB24 input also accepted. YCL integer rounding matches clRender. AECV1 reference uses JS floating math + Uint8ClampedArray; shader uses scaled integer math with nearest/even rounding, accepted tolerance 1 LSB due to floating tie differences. Texture storage reused until dimensions/layout change. No normal-playback readPixels. Scaling via browser canvas compositor; no custom GPU upscaler. No GPU computation of codec transforms or prediction in this phase.
- `ycl_bridge` can pack reconstructed planes for preview; no detachment of cached planes. Export uses unchanged RGB path. Worker queue remains conservative using RGB worst-case budget. Packed planes are 1.5 bytes/pixel versus 3 bytes/pixel RGB. CPU renderer accepts either, including on GL failure.
- CPU inspector overlays automatically take CPU path. Separate persistent canvas surfaces, existing transport/fullscreen unchanged. Context loss handler falls back and attempts restoration when browser restores. Positive WebGL browser and context-loss/restore tests pending because WebGL2 is unavailable in provided Chromium, even with SwiftShader requested. No claim of hardware speedup.
- Tools > Test WebGL2 pixel parity: explicit readback test, 30 cases; only when paused/idle. DEBUG JSON includes selection/actual backend, renderer information (if exposed), fallback reason, bytes, texture reallocations, context losses, CPU submission timing and test results. GL timings are CPU submission, not actual GPU completion. Diagnostic readback is excluded from normal playback counters.
- Media budget remains 3 GiB; existing WASM heap and packet protections unchanged.

## Evidence
- `node tests/t21_gl_planes.js`: 1,089 YCL frames, exact CPU RGB parity, 16,593,408 planar bytes vs 33,186,816 RGB, low cache fallback and invalid buffer checks.
- `node tests/t13_player.js`, `t04_container`, `t06_video_parity`, `t11_fortress`, `t14_turbo`, `t21_gl_planes`: passed (see logs). Not a complete historical suite.
- `python tests/gl_egl.py`: actual GLSL compiled and rendered in native Mesa OpenGL ES 3.2 llvmpipe (software), 30 configurations across both YUV matrices and RGB24, multiple resolutions through 720p, repeat uploads. Native EGL uses the same shader sources, but does not test browser WebGL binding or physical GPU speed.
- `python tests/browser_gl_fallback.py`: passed in-memory Chromium with disabled GL, YCL playback to EOF, CPU selection, inspector, selftest unavailable result, reset, zero HTTP requests.
- `python tests/browser_gl.py`: attempted, failed on WebGL2 context creation before positive browser tests. Use the script with a WebGL2-capable Chromium. For hardware run, use default arguments or GUI parity button; --software requests SwiftShader. Direct file:// not rerun here. Fullscreen GPU positive, context restore and performance remain to verify on user's hardware.
