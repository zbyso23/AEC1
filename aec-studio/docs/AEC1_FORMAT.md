# AEC1.2 — P06 wire-format checkpoint

This document freezes the **current envelope layout for the P07/P08 integration target**; P23 remains the final public freeze after long-run, interoperability and security testing. No new wire version or new codecs in P06. Existing canonical P00–P05 output remains the target for compatibility. Reader now rejects some formerly accepted noncanonical inputs. All integers unsigned little-endian; offsets absolute from byte zero. CRC32 IEEE (reflected 0xEDB88320, initial/final XOR 0xffffffff); CRC is accidental corruption detection, NOT authentication.

## 128-byte header

| Offset | Type | Meaning |
|---:|---|---|
| 0 | 4 bytes | ASCII AEC1 |
| 4 | u16 | Major = 1 |
| 6 | u16 | Minor 0–2 |
| 8 | u32 | Header size = 128 |
| 12 | u32 | Flags: bit 0 video, bit 1 audio; at least one; no unknown bits |
| 16,20 | u32 each | Crop W,H (even for 4:2:0) |
| 24,28 | u32 each | Coded W,H, rounded up to multiple of 16 |
| 32,36 | u32 each | Rational CFR numerator, denominator |
| 40–43 | u8 each | Color matrix, range, chroma (=1 for 4:2:0), profile |
| 44,48 | u32 each | Total video frames, nominal GOP max (0 unspecified) |
| 52 | u32 | Audio rate Hz |
| 56,57 | u8 each | Channels (1/2), codec ID (1 legacy MDCT; 2 ORC3) |
| 58 | u16 | Audio block size (1024 legacy; 0 ORC3) |
| 60,61 | u8 each | Video quantizer and audio quality hints |
| 62 | u16 | Reserved = 0 |
| 64 | u64 | Total audio samples per channel |
| 72 | u64 | Duration ticks = max(video duration, audio duration) |
| 80 | u32 | Timebase = 240000 ticks/sec |
| 84,88 | u32 each | Video index count, audio index count |
| 92 | u32 | Reserved = 0 |
| 96,104,112 | u64 each | Video index offset, audio index offset, exact file size |
| 120 | u32 | Reserved = 0 |
| 124 | u32 | CRC of bytes [0,124) |

Absent tracks must have zero count and total; historical unused metadata may be nonzero. Color/profile/quality fields are legacy hints, not a complete color-management specification; current player paths support their original reconstruction, not arbitrary matrix/range conversion. VFR, HDR, rotation, odd dimensions and track start offsets are not represented by this envelope. Track lengths can differ; both start at tick zero. P07 must report any normalization, not silently trim. Frame start tick = floor(frame * fpsDen * 240000 / fpsNum); inverse returns the frame whose quantized start is at or before tick (not clamped). Audio duration = floor(samples * 240000 / rate). P06 uses exact BigInt arithmetic before converting to safe JS Number, rejects unrepresentable results.

## Data and indexes

Data area [128,videoIndexOffset) contains contiguous non-overlapping chunks in any physical order, no padding/gaps. Video and audio indexes are individually sorted by contiguous frame/sample position (not necessarily physical position). Each index is count * 32 bytes followed by u32 CRC over its entries; empty index CRC = 0. Video index immediately precedes audio index, audio index ends exactly at declared file size. No trailing bytes. Independent GOP / audio checkpoint boundaries enable random access.

| Video entry offset | Type | Meaning |
|---:|---|---|
| 0 | u64 | Absolute chunk offset |
| 8,12,16,20,24,28 | u32 each | Byte size, first frame (zero-based), frame count, payload CRC, mode, reserved=0 |

| Audio entry offset | Type | Meaning |
|---:|---|---|
| 0 | u64 | Absolute chunk offset |
| 8 | u32 | Byte size |
| 12 | u64 | First sample per channel |
| 20,24,28 | u32 each | Sample count, payload CRC, mode |

### Payloads

- Video mode 0 (all minors): u16 packet count, count u32 lengths, concatenated AECV1 packets. Each >=7 bytes; first byte type 0=I/1=P, second QP 0–51, third range coder preamble 0. First packet must be I. No leftover bytes. Actual entropy/prediction syntax is `src/20_video.js`, `src/10_rc.js` (unchanged in P06).
- Video mode 1 (minor >=1): complete self-contained YCL9/A/B/C byte stream including inner index and any dictionary. Inner dimensions, frame count and frame rate match outer metadata. Actual wire syntax in supplied reference/specs and `src/ycl_reference.js`; see `AEC1_YCL_EXTENSION.md` for provenance.
- Audio mode 0 (codec 1): u16 MDCT frame count, u16 lengths, concatenated range-coded packets >=5 bytes, exact consumption. MDCT N=1024; count = ceil(sampleCount/1024)+1 including priming/tail. See `src/30_audio.js`.
- Audio mode 1 (codec 2, minor 2): complete BASE-only ORC3 stream, independent checkpoint, rate/channel/sample count match outer index. 24 or 48 kHz. No ULTRA; reference `src/orc_reference.js`, supplied ATM4 spec. Audio track uses one codec ID throughout.
- Writer selects minor 2 for ORC3 audio, otherwise minor 1 if any video mode 1, otherwise minor 0. No source MP4 passthrough.

## P06 implementation resource limits (not all wire field ranges)

250,000 entries total (8 MB serialized index entries; JS object overhead extra), 256 MiB max generic chunk; YCL/ORC3 <=64 MiB; max 4096 AECV1 packets per chunk, max 300 YCL frames, YCL reference pixel cap 921600/frame and total cap per reference; max 1,048,576 audio samples per chunk and ORC3 max 6 seconds; crop dimensions <=8192, preview/full AECV1 decode check <=32 MiB RGBA equivalent. FPS positive numerator/denominator <=10 million, FPS <=240000 (unique tick starts). Legacy audio 8–192 kHz. Safe integer offsets/totals <=2^53-1, video total <=u32. These bounds are not a promise that all boundary combinations decode in real time or fit every browser. Open reads header and indexes with Blob.slice, no whole-file allocation; verification reads one outer chunk at a time. Writer retains encoded parts in memory; true long-file streaming writer is still pending. Reserved fields, exact durations, gap-free layout, index cap and canonical packet requirements are tightened; unusual legacy streams with unused gaps, inaccurate duration, enormous indexes or noncanonical payloads may be rejected.

## Verification levels

Open: header/index validation only; later payloads checked lazily. Structure: all outer CRCs, AECV1 packet table/header, YCL parser/inner GOP CRCs, ORC3 parser and metadata, legacy audio packet table. Does not assert all entropy/program semantics. Decode: additionally reconstruct every video frame and audio checkpoint, require finite PCM and exact sample totals. Raw YCL checks inner GOP CRCs and optionally decodes each group. Verification does not authenticate a sender, prove file authenticity, guarantee visual correctness or prove absence of parser vulnerabilities. Worker deadline/cancel is the outer guard; a timed out job is not a pass. Debug JSON records result/error and track/index. No new Rust implementation.
