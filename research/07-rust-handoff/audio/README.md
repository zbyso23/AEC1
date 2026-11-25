# AEC 2.11.1 — The Time Machine

Open the HTML offline, scroll to **2.11.1 – The Time Machine**. Create demo A/V or import local video and optional separate audio. Playback, pause, seek and verify all. Export/open ATM1. FAITHFUL is default; RESTORE/ENHANCE invoke existing Confidence Engine at the same output dimensions/rate (not full super-resolution or bandwidth synthesis in this player). All earlier labs retained. Experimental, not a final codec. See ATM1_SPEC.md for exact format and Rust handoff. UNION_README.md documents previous integration.

## Native reader (Linux, GCC C++20)

```
cd native
make time_machine
./time_machine info ../fixtures/time_fixture.atm1
./time_machine verify ../fixtures/time_fixture.atm1
./time_machine frame ../fixtures/time_fixture.atm1 32000 /tmp/frame.rgb
./time_machine audio ../fixtures/time_fixture.atm1 32000 /tmp/audio.bti1
```

Sample positions are 48 kHz integer ticks, not milliseconds. Native frame extraction decodes ECA3 directly and writes RGB24 (64x48 in fixture), audio only restores the independent BTI1 transport; it does not play PCM. Full R6 decoder is research-only and not a release-ready dependency. `make union` still builds the earlier utility. Native reader doesn't repack ATM1. Prior source includes research rANS; isolate before distribution. Compiler prints pre-existing warnings in research main functions. No N4020/subjective/production certification.

## Reproduce tests

Python 3 + Playwright + Chromium and ffmpeg for local import test. From package root after `make -C native time_machine`, run `python tests/time_test.py` and `python tests/time_extra.py`. Tests generate local procedural inputs, no download. Golden fixture included. See logs and time_bench.json; timings are indicative JS CPU on lab host with warm engine, 36 seek operations per configuration, upper-middle p50 and nearest-rank p95; include packet CRC, one video frame and one full audio checkpoint, not process startup/rendering/audio device. Different segmentation alters audio transform boundaries so sizes are not equal-quality controlled comparisons. Old test logs/fixtures retained from 2.11 (not rerun in this pass).
