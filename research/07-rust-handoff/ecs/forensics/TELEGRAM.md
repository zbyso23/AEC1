# AEC → ECS R6: Why AEC HUF wins

## Reproduction
Unpack the previously supplied AEC_to_ECS_R6_Telegram_20261125170618.zip into a directory. Run:

```
node ablate.js aec_huf_exact.js /path/to/unpacked/R6_packet > ablation.csv
```

The JS functions are extracted verbatim from Autoencoder_2_7_EntropyLab_20261125155102.html, carried into the later AEC labs. Node runs the same code. The script selects the 22 unique manifest entries, validates their original HUF files against INT16LE inputs, and checks byte-identical re-encoding. All tested lossless variants reconstruct the original coefficients exactly (22 datasets x 7 alternative representations/policies, plus baseline). The inputs are actual codec outputs of procedural sources, not captured real-world media. No new native timing or N4020 measurement.

## Findings
- 1,970,176 coefficients, 1,741,326 zeros (88.38%). Raw INT16 3,940,352 bytes; literal folded VarInt 1,972,502; RLE+VarInt 333,217; AEE7 full 136,946.
- INT16+AEE7 609,383; literal VarInt+AEE7 336,535; RLE+VarInt+plain/RAW 141,894. Original AUTO selected contextual Huffman for all 21 nonzero streams, RAW for the all-zero stream. AEE7 blocks are 65,536 **packed bytes**, not coefficients.
- Shuffle coefficients with a fixed deterministic permutation: 245,528 bytes (+79.3%). Transpose frequency/time within each audio segment/channel and coefficient/tile within each video frame: 166,544 bytes (+21.6%). Same histogram and exact inverse permutation; order matters. Original video order is frame/tile row/tile column/RGB channel/Hadamard index. Original audio order is segment/channel/MDCT frame/frequency.
- Split gap VarInts and nonzero folded VarInts into independent AEE7 streams, add 4-byte length: 141,489 bytes overall; wins for selected streams (static video L1 1696→1476, fade L1 4296→3819). Per-stream oracle choosing original, transpose or split: 136,109 bytes before selector metadata. Not an implemented container.
- Prior R5 baseline CSV: best of six measured AUTO configurations per unique dataset totals 146,452 bytes. This is a prior measurement, not a new ECS run or equal-checkpoint comparison.

## Exact AEC representation
Zero token byte 0, then unsigned little-endian base-128 VarInt run length (>=1). Adjacent nonzero coefficients use positive n→2n−1, negative n→−2n, base-128 VarInt. A run can span MDCT frames, channels and source segments; entropy block boundaries are independent and may split a VarInt. Huffman contexts depend on the previous **packed byte** being zero/nonzero (including VarInt continuation bytes; not semantic coefficient categories). Initial context 0 per block. Each block selects RAW, plain canonical Huffman, or two-context canonical Huffman by actual bytes. Canonical table is uint16 count + (uint8 symbol,uint8 length) pairs, bit length uint32, MSB-first bits padded with zeros. AEE7 header is magic + uint32 packed length + CRC32 of packed bytes; per-block mode byte + uint32 payload size. Coefficient count is external in parent AEC metadata.

## Difference from ECS R5
sherlock.cpp extenc(v,0) (mode 20) emits Elias-gamma(gap+1) for positions in a separate stream, Huffman values conditioned on four spatial/phase contexts derived from 64-coefficient blocks and geometry.period. Its signed token mapping is different, escape 255 carries full INT16LE for values >=128 or <=-128. micro.hpp ECA2 histwire encodes symbol/count VarInts and can reuse histograms. R5 AUTO partitions by coefficient count, not packed bytes. Therefore 'RLE+CtxHuff' is not the AEC algorithm; hypotheses about which component explains the residual gap require controlled ablations.

## Request for R6
1. Add an exact AEC-like native baseline (RLE+folded VarInt+canonical byte Huffman, context previous byte zero/nonzero, RAW fallback), then integrated candidate with independently framed checkpoint blocks. Keep wire format compatible with existing ECS and assign a new mode ID. Don't quietly change mode 20.
2. Compare equal coefficient count/checkpoint boundaries, equivalent CRC coverage and geometry, and separately report payload/model/header overhead. AEC original blocks are byte-based, ECS coefficient-based. Run packed-byte and coefficient-based segmentation as separate ablations.
3. Compare gamma/Rice vs VarInt gap runs, interleaved vs split streams, byte context vs position context, canonical lengths vs histogram counts, reuse, and signed magnitude escape vs folded VarInt. Preserve input order unless reversible layout has explicit metadata; compare across real-media holdouts.
4. For ECO, fuse prefix decode and VarInt/RLE expansion into caller INT16 buffer, no intermediate packed stream required. Use bounded LUT and explicit run/output checks. CRC32 of packed bytes can be checked incrementally; output invalid on error. Benchmark full pipeline, not just prefix engine. Compare zero fill, peak scratch bytes, p95 latency, throughput and CPU under load on N4020.
5. Critical edge case: existing AEC cUnpack rejects folded 65536, so -32768 cannot roundtrip through current AEC cPack/cUnpack. Current AEC generators constrain values to ±32767. ECS must support full INT16; explicitly test -32768, 32767, run length boundaries 127/128/16383/16384, empty and all-zero, split VarInt boundaries, truncated/overlong and invalid runs. Do not blindly copy AEC parser. Full security audit and patent review remain open.

No AEC or ECS production files modified. Research baseline only.
