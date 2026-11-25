# YCL5 experimental wire format (not stable)
All u32 and i16 little-endian. CRC = inherited e7crc. Header 32 bytes: magic YCL5, u32 w,h,n,maxGOP,fps,groupCount,baseQ. u32 header CRC. Index groupCount * 20 bytes, entries (start frame, frame count, absolute offset, byte length, CRC), then u32 index CRC. Data contiguous, first start 0, sum count n, count <= maxGOP. Header caps kgParams; no trailing data. GOP CRC checked before decoding.

Each GOP: u8 opcode; parameters below; then u32 length + YCL4 independent key packet (including qY/qC). RAW (0): remaining frame count-1 ordinary length-prefixed YCL4 P-packets. Other opcodes: optional extra data, then i16 repair count (0..remaining frames); each repair = i16 local frame index strictly increasing + u32 length + YCL4 P-packet with dx=dy=filter=0. No repairs to anchor or stored repeat prefix. All P-packets use key quantizers. Corrections can use ordinary YCL4 modes 0/2/3/4. Non-repaired frames are pure program outputs.

| Opcode | i16 parameters | Additional data |
|---|---|---|
|0 RAW| none | regular packets |
|1 HOLD| none | none |
|2 COLOR_RAMP| gY,oY,gCb,oCb,gCr,oCr | none |
|3 TRANSLATE| endpoint dx,dy in quarter luma pixels | none |
|4 BLEND| none | length-prefixed absolute YCL4 packet, all planes INTRA, zero vector, same quantizers |
|5 AFFINE| a,b,c,d endpoint matrix Q12 | none |
|6 REPEAT| period 2..16, < GOP length | period-1 regular YCL4 P-packets |

Programs require GOP length >=2. COLOR_RAMP gain in [0,512], offset [-255,255]. TRANSLATE abs <=4800. AFFINE each coefficient within 2048 of identity. For frame i, denom N-1, interpolate from identity/zero at i=0 to endpoint. Round(n,d)=floor((n+floor(d/2))/d), ties toward +infinity. COLOR_RAMP computes clip(round((sample*g + o*256)/256)). BLEND weights t=round(256*i/(N-1)), output (a*(256-t)+b*t+128)>>8. Translate uses hpPredict bilinear, denominator 4 for Y and 8 for chroma. AFFINE transforms coordinates around plane center, Q12, using incrementally updated source positions and edge clamp. Bilinear weighted sum rounded over 2^24. REPEAT uses stored decoded prefix frame i mod period. See motion.js for normative experimental behavior. Anchor independently decoded; program predictions do not depend on previous corrections. RAW and repeat prefix follow YCL4. Sparse repair is applied to predicted frame as if it were the prior reference of an ordinary YCL4 zero-vector packet. Seek validates full GOP CRC and reconstructs only dependencies of target; it does not validate unused nested packets. Full decode validates every nested packet. No cross-GOP dependency. No security guarantee.
