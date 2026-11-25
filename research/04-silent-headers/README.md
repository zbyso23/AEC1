# AEC 2.11.2A.4g.4 — The Silent Headers

Open `lab.html`, scroll to The Silent Headers. Import a YCL8 file from `baseline/`, or run the existing Old Transform lab and click Repack last YCL8. Export YCL9, import it again and use the frame slider. All earlier laboratory sections remain. `fixtures/` contains the repacked streams. `headers.js` is the new layer; `build.py` rebuilds the HTML from the exact prior HTML. No external network needed for the browser lab.

Reproduction (Python + Playwright + Chromium at /usr/bin/chromium):

```
python build.py
python tests/benchmark.py
python tests/matrices.py
```

Benchmark compares byte-identical RGB and YUV reconstructions and coefficient arrays. All frames independently sought. Ablations: raw compact tokens, local tables only, raster-only with shared/local tables, all layouts with shared/local tables. Timing: median of seven interleaved series, three complete RGB decodes each, on the available laboratory CPU/Chromium; no display or audio. `opposed_16.ycl8` is the previous actual YCL7 opposed-motion fixture with only container magic and header CRC updated, using YCL8's supported legacy GOP grammar. It tests the Moving Layers path, not a new YCL8 encode. All other baseline fixtures from Old Transform. `sources/` contains two original RGB frames per scene for the separate DCT8 matrix experiment (luma only, simple difference vs previous source frame for residual, not motion-compensated). Matrix steps are round(Q*(16+alpha*(x+y))/16), alpha 0/1/2. Compare to flat Q32 with at least the same luma PSNR; reported byte counts are isolated coefficient payloads with local coding, not video size. No matrix enabled in YCL9. `results/` includes raw reports and reproduction logs.

No ATM integration, native Rust/C++ decoder, N4020 benchmark, independent real-video corpus, full fuzz/security or patent/FTO audit. No new claims of patent freedom. See YCL9_SPEC.md. Next: A.4g.5 The Memory of Images.
