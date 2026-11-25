# ATM1 v1 — AEC 2.11.1 Time Machine

Experimental file format, not a production specification or security certification. All integers unsigned little-endian unless noted. All offsets absolute from file start. CRC32 IEEE (reflected 0xEDB88320, init and final XOR 0xffffffff). No cross-checkpoint state. A checkpoint contains consecutive independent video frames and an independent audio block.

## Header (48 bytes)

| Offset | Bytes | Meaning |
|---:|---:|---|
|0|4|ASCII ATM1|
|4|4|version = 1|
|8|4|width, multiple of 4, >=4|
|12|4|height, multiple of 4, >=4; width*height <=230400|
|16|4|integer frame rate: 12, 24, or 30|
|20|4|video quantization step 1..128|
|24|4|audio channels 0, 1, 2|
|28|4|total video frames (1..60*fps)|
|32|4|max frames per checkpoint, 1..12|
|36|4|checkpoint count = ceil(total_frames/step)|
|40|4|file length, <=64 MiB|
|44|4|CRC32 over bytes [0,44) concatenated with complete index [48,48+24*count)|

Index: 24 bytes per entry, six u32 fields: start frame (i*step), frame count (min(step,total-start)), absolute offset, packet length, CRC32 over packet, reserved=0. Offsets must be contiguous; first packet begins at 48+24*count, last ends exactly at file length. Header/index parse does NOT scan/check all packet payloads. Check each packet CRC before interpretation; a bad packet does not prevent seeking to another valid packet. CRC detects accidental corruption, not malicious changes.

## Packet

For each frame (in order), exactly ceil(width*height*3/262144) chunks, each `u32 len` followed by one complete ECA3 v1 segment. ECA3 length 32..1048576. Each chunk produces min(262144,remaining) INT16 coefficients. Coefficient order: 4x4 tiles in row-major order, then R,G,B, then 16 row-major Walsh-Hadamard coefficients. Quantization matches JS xvcoeff. Decoding: multiply coefficients by q, apply separable H4 (rows `[1,1,1,1]`, `[1,-1,1,-1]`, `[1,1,-1,-1]`, `[1,-1,-1,1]`), divide by 16, round ties toward +infinity, clamp to [0,255]. No inter-frame prediction in ATM1 v1. Output RGB24, row-major.

After video: `u32 audio_len` + AUN1 bytes. Length must be zero iff nc=0. AUN1 restores one BASE-only BTI1 audio file (kind=1, sample rate 48000, sample count=checkpoint frames*48000/fps). BTI1 contains ORC3 with BASE-only flag; channels must match header. This is a temporary audio bridge, not the final direct native audio format. See previous UNION_README and exact JS/C++ source. Native reader verifies AUN1 restoration/BTI1/ORC3 basic metadata; it does NOT decode native PCM or fully validate nested ORC3 syntax. Browser supports ECA3 kinds 0/1/4 only; native R6 supports research kind 2 as well. ATM1 HTML encoder emits only the common subset. No ATM1 full ECS repack command yet.

## Clock and seek

Integer time base 1/48000 seconds, samples per frame = 48000/fps (4000,2000,1600). PTS(frame)=frame*samples_per_frame; total samples=total_frames*samples_per_frame. Valid sample range [0,total_samples). Native CLI rejects out-of-range; UI clamps to start/end for navigation. Seek: frame=floor(sample/samples_per_frame), cp=floor(frame/step), local=frame-index[cp].start. No earlier packet needed. For audio, decode cp block and skip sample-index[cp].start*samples_per_frame samples. Browser schedules audio against AudioContext clock, pre-roll 180ms and lookahead 200ms; late blocks skip already elapsed samples and increment underrun counter. Video follows same clock, can drop frames if slow. It holds the full compressed file in RAM, caches up to 3 parsed packets; not disk streaming. No external server. Import is CFR sampling of browser-decoded local video plus optional separate audio track from time zero; audio padded or truncated, no original container audio extraction or source PTS preservation. Resolution 160x96 or 320x180 in UI; max 60s and 64MiB.

## Rust handoff / next phase

1. Implement checked header/index reader from `Read+Seek` with u64 checked arithmetic, bounded buffers, lazy packet CRC; do not read entire movie. Keep wire sizes for this v1 prototype; decide u64 offsets in future production format. Explicit errors for bad magic/version/limits/CRC/unsupported codec. Golden fixture and independent C++ reader included.
2. Isolate clean ZERO/RAW/HUF implementation (R6 research code not for distribution). Initially use portable subset; ECS kind 2 optional behind audited module. Reuse caller-owned INT16 scratch, decode directly into inverse transform, avoid AUN1 re-encode for audio. Test entire INT16 domain, exact RGB parity and rounding; no unsafe Rust needed for basic parser. Native C API `ecs6_info` / `ecs6_decode` available for experimental FFI; check sizes and error codes, no unwinding across FFI.
3. Port AP91/ORC3 BASE audio reconstruction (MDCT/M-S, quantization map, program instructions) with explicit arithmetic and cross-language tolerance for floats. Derive PCM golden vectors from JS; direct coefficient path instead of reconstructing BTI1. Move video to temporal prediction with independent reference/reset at checkpoint. This is separate work from the index.
4. Playback: bounded reusable video/audio buffers, audio-driven scheduling, no allocation in audio callback, pause/seek flush; measure p50/p95 decode, latency, underruns, dropped frames, RSS, CPU (including concurrent UE5/compilation) on N4020 and i5-12400F. Test duration >60s in future format. No external dependencies selected yet; Rust toolchain unavailable in this environment and no Rust build was attempted.
5. Before release: sanitizers/fuzzing all nested formats, physically isolate research rANS, legal FTO and claim review, subjective testing. Checkpoint size is encoder policy; default 6 frames (0.5s at 12fps). Do not confuse RESTORE/ENHANCE preprocessing with decoder profile. Current player is BASE-only, no optional detail track yet.
