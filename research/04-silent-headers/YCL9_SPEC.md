# YCL9 — The Silent Headers (experimental)

YCL8 header/index grammar and limits unchanged except magic YCL9. All legacy GOP opcodes remain supported without change. New GOP opcode 9: canonical Huffman table (u16 symbol count, sorted byte symbol/length pairs, max length 24; empty allowed), followed by one unwrapped YCL8 GOP. No nesting. Outer GOP CRC covers the table and entire inner GOP. Index and header retain separate CRCs. No table or coefficient prediction crosses a GOP. Inner packets and lengths keep their previous grammar; only coefficient streams can be replaced. The decoder checks the outer CRC before evaluating the inner GOP and never regenerates ECA3/AEE7 payloads. The JS reference delegates to the previous GOP decoder via a synchronous scoped context; it also recomputes the inner GOP CRC for compatibility. Legacy decoding outside this scope rejects the new marker.

## Compact coefficient payload

- u32 zero marker (invalid length for old ECA3 chunks).
- u8 layout: low two bits 0 raster blocks / 1 diagonal blocks / 2 coefficient-major raster / 3 coefficient-major diagonal. Bit 2: DC difference prediction. Bit 3: 8x8 instead of 4x4. Other bits invalid. Diagonal uses DCT indices directly and WHT index-to-sequency ranks [0,3,1,2], alternating direction along diagonals. Coefficient-major stores the same position from every block consecutively. DC prediction is first-order difference across consecutive blocks, reset to zero at each coefficient payload (not each plane for combined payloads). No prediction across packets. Original and transformed values must fit signed INT16; encoder skips candidates with overflow. Raster without DC needs no rearrangement.
- u8 mode: 0 raw cPack tokens; 1 local canonical Huffman; 2 local context Huffman (previous token byte zero/nonzero); 3 shared GOP canonical Huffman (single context).
- u32 uncompressed token byte count, 1..3*expected coefficient count.
- mode 0: token bytes. Modes 1/2: u32 length followed by existing e7huff payload (tables, u32 bit count, MSB-first data). Mode 3: u32 bit count, MSB-first bits, shared table above. Padding bits zero. cPack is existing zero-marker + unsigned VarInt run / folded signed nonzero VarInt. Exactly expected coefficient count and all packet bytes must be consumed. Decoder reconstructs signed INT16 values, checks bounds and restores original block layout before unchanged inverse transform. Empty outer residual packets keep their old representation.

Encoder enumerates eight layouts and compares actual payload lengths for raw, local Huffman, local context Huffman and GOP-shared Huffman. Shared table trained from smallest raw-token candidate per payload; this is a heuristic, not guaranteed optimal. It may retain individual legacy payloads or entire legacy GOPs; wrapper/table cost included. No change to quantized coefficients, reference pictures, motion vectors, frame timing or quantization. The isolated matrix experiment is NOT part of the wire format.

## Safety and seek

Original GOP seek semantics preserved. Outer CRC catches accidental corruption; no cryptographic authentication. Parser caps inherited from YCL8. Full decode validates all used packets; indexed seek may skip unrequested packets. JS implementation only; no native codec benchmark or formal security audit. Standard historical Huffman/scan/DC methods are used, but no FTO warranty.
