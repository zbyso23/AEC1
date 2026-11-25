# ATM3 — Moving Pixels / Silent Coefficients (research draft)

ATM3 inherits the ATM2 header and checkpoint index (see ATM1_SPEC.md and ATM2_SPEC.md). Magic `ATM3`, little-endian version 3. Index CRC and per-checkpoint CRC unchanged. Same caps (640*360 pixels, 60 s, 64 MiB), 48 kHz timeline, independent checkpoints. The audio record remains byte-identical AUN1 transport. ATM3 is not a final distribution format.

Each checkpoint begins with opcode 0. Frame lengths, opcode 0 INTRA, 1 SKIP, 2 PATCH, 3 global MOTION retain ATM2 wire syntax. The decoder additionally retains signed INT16 coefficients alongside RGB, for exact references. No references cross checkpoints. INTRA initializes both states. PATCH/MOTION update both. A decoder must reject any error and not publish the frame; JS invalidates its local cursor, CLI exits.

## Opcode 4 — LOCAL

After opcode byte: map_mode u8 (0=raw, 1=RLE), map_bytes LE32, map payload, changed_count LE32, ECA3 chunks for exactly changed_count*48 coefficients (length-prefixed, chunk cap 262144). Map has N = width*height/16 entries, raster tile order. Mode 0 exactly N bytes; mode 1 pairs (u8 code, u8 run_length 1..255) expanding to exactly N. No trailing bytes. Codes:

- 0: copy corresponding previous tile (no transform).
- 1..25: copy previous tile at displacement indexed by k=code-1; dx=k%5-2, dy=floor(k/5)-2, in units of 4 pixels. Code 13 is identity.
- 26: absolute 48 coefficients.
- 27..51: residual from previous tile, displacement k=code-27, same mapping. Code 39 is identity residual.

Any referenced tile must be in range; no wrapping of spatial coordinates. For codes 27..51 addition is modulo 65536, reinterpreted as signed INT16. All 48 coefficients are ordered RGB planes of 16 Hadamard coefficients, as in ATM1. Decode absolute and residual tiles using existing inverse transform, copy exact tiles from previous RGB. Changes counted by code >=26; must equal declared changed_count. No subpixel support or lossy changes. Encoder tests exact matches and heuristic RLE/VarInt cost for absolute/residual alternatives, then compares serialized byte size to ATM2 candidates. It does not guarantee optimal rate or CPU. Map RLE selected only when smaller than raw map. No new entropy format. Old decoders reject ATM3.

## Native A.2 option

`moving` uses reference AEE7 canonical table construction; `moving_fast` uses AEC_FAST_CANON (one pass counting lengths, prefix offsets, one pass by ascending symbol) and identical bitstream/CRC/validation. The 10-bit prefix LUT and decoding remain unchanged. This option is not enabled by default: measured whole-pipeline speedups are inconsistent. Reference and fast executables both contain research ECS code, including rANS; not for production distribution. No Rust ATM3 port yet. Native audio still uses AUN1/BTI1 bridge.
