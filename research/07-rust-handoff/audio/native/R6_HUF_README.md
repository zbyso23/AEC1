# ECS R6 HUF Bridge — research preview

This is an additive experiment based on R6 P0. Input: Sherlock's HUF forensics telegram (`forensics/`) and the previously delivered AEC corpus (`corpus/`). No production AEC files modified. No claim of patent clearance or production security.

## Reproduce
`make -j2 all r6_native`; `make huf-bench`; `make huf-fuzz` (clang, libFuzzer, ASan/UBSan); `ECS_R5=/path/to/r5_portable python3 cross.py`. Prior P0 logs and CSV retained for provenance, not new measurements. `huf_compare.csv`, `huf_bench.log`, `fuzz_huf.log`, `cross_huf.log` are new. On 22 unique coefficient streams native AEE7 output is byte-identical to the supplied JavaScript encoded streams. Full signed INT16 extension accepts folded 65536 for -32768; original JS decoder rejects that code, so this extension is NOT compatible with old JS at that edge. Empty stream uses ZERO in AUTO but can be explicitly decoded as kind 4. Canonical VarInt validation stricter than original JS. Native decoder supports the 65,536 packed byte boundaries (including split VarInts) and resets byte context per entropy block. Maximum coefficient count 262144 within ECA3. AEE7 standalone commands are reference tools, not untrusted-input production tools.

```
./r6_portable aec-encode in.i16le out.huf
./r6_portable aec-decode out.huf recovered.i16le 102400
./r6_portable encode-auto 1 2 in.i16le out.eca
./r6_portable decode out.eca recovered.i16le
```

## Wire extension
ECA3 v1 top-level kind **4** (kind 3 remains reserved internally for legacy handling; older readers reject new kind 4). Payload is complete AEE7 as described in `forensics/TELEGRAM.md`. Outer CRC unchanged. Inner CRC over packed bytes retained for compatibility. Decode allowlist bit **24**; disable new encoder candidate with `ECS_DISABLE_AE7=1`. Existing ECA1/ECA2, ECA3 kinds 0/1/2, and mode 20 are unchanged. `encode` is old selector; `encode-auto` compares old winner with AEE7 and chooses AEE7 only if strictly smaller. This is a size-based experiment even if FAST policy is requested; no measured ECO decision yet. No changes to inner ECA2 candidate ID 20. Runtime quarantine is not physical code removal. Old R6 readers cannot decode new kind 4.

## Decode design
Canonical Huffman decoder uses 10-bit lookup (two 2 KiB LUTs), bounded code lengths 24, fallback canonical search, strict model/padding/bit count validation. Prefix decoding emits bytes directly to stateful bounded folded VarInt/RLE expansion; no intermediate packed buffer. Run state persists across packed-byte entropy blocks. CRC over packed bytes incremental; outer CRC checked first. Caller scratch still receives decoded INT16, then committed via memcpy after validation. Not zero-copy to final output. The AEE7 decoding path itself uses fixed-size local structures, but overall library contains other allocating modes; no peak RSS or complete stack usage measurement.

## Benchmarks
22 unique procedural AEC coefficient streams, two segment policies: full stream (22 checkpoints) and short (112 checkpoints, audio ~0.25 s, video 1 frame). All 4 representations use identical ECA3 outer framing/CRC. AEE7 has inner CRC in addition; other representations have their own format requirements. Timings are warm, native C++ portable build invoked via ctypes, include decoding/CRC/commit and Python call overhead; 20 timed repetitions after warm-up. Sum of per-stream medians is a descriptive aggregate, not a measured continuous playback latency. Scratch column is caller-provided INT16 scratch only. AEC-byte header/model/payload overhead independently reported. AEC-plain permits RAW or plain Huffman. R6-SIZE unchanged. AUTO+AEC compares actual total payload size. Baseline original AEE7 used packed byte block splitting; short checkpoints reset at coefficient/media boundaries while retaining inner packed-byte blocks. No independent block-size sweep, gamma/Rice/split/reuse factorial ablation or holdout performed. No N4020, native load testing, real media, JS timing, CPU profiling or full security/patent audit.

## Results
659 targeted and corpus checks (including exact hash/encode, roundtrip, full signed range endpoints, empty, all-zero, 127/128 and 16383/16384 run lengths, split VarInts, malformed/overlong runs and values, allowlist, truncation); 194 existing cross/legacy tests and 66 new native/portable tests. 3924 sanitizer fuzz inputs in 11 seconds with CRC-recomputed outer envelope, no reported crash. Counts are test assertions/roundtrips, not independent security coverage. New test fuzzer checks output guards and transactional output on error. Fuzz still short, inner CRC may reject invalid data after parser processing. Further fuzzing and legal review required.

## Next
Measure true ECO selection on N4020 and actual media; compare Rice/Gamma/VarInt gap coding, canonical lengths vs counts, context and split-stream choices using controlled ablations. Integrate into AEC only after review. Keep baseline exact for reproducibility.
