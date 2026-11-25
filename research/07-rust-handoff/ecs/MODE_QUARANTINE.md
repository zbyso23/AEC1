# R4 encoder quarantine — dependencies for review

- Common to ECS-S/SP/SP2/SPA: combinatorial significance mask ranking, count Huffman books, nonzero value book. SP/SP2/SPA additionally predict count; SP2/SPA have phase/adaptation.
- ECS-Z: combinatorial mask and nonzero values plus zero-run coding.
- ECS-F: band-dependent count prediction.
- ECS-V/VZ: XOR spatial/temporal prediction, VZ also exact prediction runs.
- ECS-TI/TIZ: XOR template/phase prediction, TIZ also exact prediction runs.
- ECS-IZ: global inversion, hierarchy of active masks, combinatorial rank.
- ECS-X: gap Rice coding, context-dependent value Huffman; ECS-F256: phase count model and combinatorial positions, separate context values.
- ZERO and RAW16: framing fallbacks, mandatory in current AUTO. If a common primitive is flagged, disable every dependent mode; disabling mode IDs does not remove code or prohibit decoding prior streams. Standalone CLI bypasses this policy. No claims mapping or fresh FTO opinion here; see historical PATENT_PASS_R3.md.

Example: `ECS_DISABLE=ECS-V,ECS-VZ,ECS-TI,ECS-TIZ ./auto_portable encode fast video16 in.i16le out.eca`.

R6 HUF Bridge: ECA3 kind 4 is the AEE7 candidate, allowlist bit 24. `ECS_DISABLE_AE7=1` disables it in `encode-auto`; mode 20 is unchanged. No new FTO review; runtime disable does not physically remove source.
