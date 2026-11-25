# ECS Laboratory final (R7 research)

Read FINAL_REPORT_CS.md. Source-only package; R6 sources and AEC corpus are retained for reproducibility. `final.cpp` adds experimental ECA3 kinds 5/6, `final_pre.cpp` is the initial AEE7 split ablation (NOT wire-compatible for kind 5, not distributed). No production API for the new kinds. Old R6 is unchanged.

```
make -j2 all
make test
python3 cross_final.py
python3 run.py final_portable
python3 run.py final_native
./final_portable encode-size input.i16le output.eca 1 256
./final_portable encode-eco input.i16le output.eca 2 48
./final_portable decode output.eca restored.i16le
cmp input.i16le restored.i16le
```

Layout argument 0 generic, 1 audio, 2 video. Width 0 disables layout. ECO measures 9 samples and chooses the fastest candidate within 4% of minimum bytes (including headers), then writes selected stream. `bench` separately measures 21 further samples. ECO may select different bytes on different machines. Maximum 262144 coefficients, 1 MiB checkpoint. Runtime quarantine: `ECS_FINAL_DISABLE_SPLIT=1 ECS_FINAL_DISABLE_LAYOUT=1 ECS_DISABLE_AE7=1`. Existing `ECS_DISABLE` still controls R6 internals. Old kinds use R6 API. The new experimental formats are not for untrusted input in production. `final_native_partial.csv` is incomplete after final source adjustment; `split_aee7_*.csv` are earlier ablation only. Full final portable CSV is the basis of the report.
