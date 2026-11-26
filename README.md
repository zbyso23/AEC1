# AEC — Beyond the codec

[Česky](README.cs.md) · [Technical documentation](docs/TECHNICAL.en.md) · [Technická dokumentace](docs/TECHNICAL.cs.md)

**Research into efficient audiovisual compression, low-power playback and a self-contained media studio.**

AEC brings together experimental video prediction, audio coding, entropy research and a browser-first media application. The goal is not merely to compress more: it is to make the cost of encoding, decoding and presentation visible, controllable and appropriate to the hardware available.

## A laboratory and a studio

- **Video research:** YCL4 through YCLC experiments, from closed-loop repair and motion prediction to compact headers, multi-anchor prediction and adaptive spatial geometry.
- **Audio research:** ORC/ORC3, tracker experiments and native-reader work, preserved with their fixtures and historical specifications.
- **Low-power engineering:** The Celeron Challenge investigates bounded decoding and reusable buffers. ECO is also relevant to powerful computers running other demanding work simultaneously.
- **AEC Studio:** a standalone HTML media application with direct AEC playback, range selection, waveform, fullscreen, source preview and media import/export experiments.
- **Heterogeneous acceleration:** JavaScript reference paths, WebGL2 presentation, experimental WebGPU motion search, WASM SIMD and calibrated hybrid selection. Manual overrides remain available.
- **MAX ENCODE:** independent work scheduling with deterministic output assembly, not a different compression-quality setting.

## Explore the project

| Area | Entry point |
|---|---|
| Current browser studio | [aec-studio/index.html](aec-studio/index.html) (download and open locally) |
| Original studio documentation | [aec-studio/README.md](aec-studio/README.md) |
| Celeron and native reader | [research/01-celeron/](research/01-celeron/) |
| Video experiments | [research/](research/) |
| Research integration and handoff | [research/07-rust-handoff/START_HERE.md](research/07-rust-handoff/START_HERE.md) |
| Reproducibility | [Technical guide](docs/TECHNICAL.en.md) |

## Get started locally

The P17 checkpoint is a browser application, not a shipping Rust desktop product. Open `aec-studio/index.html` locally in a compatible Chromium/Brave browser. The supplied offline build can be recreated with `cd aec-studio && python3 build.py`. The upstream README lists optional Node and Python/Playwright tests and the environment limitations of the historical reports. Start with a synthetic clip; open, seek and export only with media you may use.

## Research integrity

Each historical lab remains independently accessible with its baseline, tests, specifications and results. Compression, parity and timing results apply to the particular configurations and fixtures measured. Historical synthetic results are not universal performance claims; physical GPU acceleration, direct file navigation, native audio output and low-end hardware performance need local validation. A successful import does not certify the codec.

**Development status:** P17 MAX ENCODE, experimental. No public release, patent clearance or royalty-free third-party claim is implied. Read the original patent notebook and review all media, FFmpeg artifacts, their license obligations and provenance before publishing the repository or distributing binaries. The existing repository LICENSE is not a blanket license for third-party contents.
