#!/usr/bin/env python3
from pathlib import Path
import os,subprocess
p=Path(__file__).resolve().parent
subprocess.run([os.environ.get('CLANG','clang'),'--target=wasm32','-O3','-msimd128','-nostdlib','-fno-builtin','-Wl,--no-entry','-Wl,--export=sad16','-Wl,--export=sse','-Wl,--export=ycl_forward','-Wl,--export=ycl_inverse','-Wl,--export=ycl_apply','-Wl,--export=__heap_base','-Wl,--export-memory','-Wl,--initial-memory=131072','-Wl,--max-memory=33554432','-Wl,--strip-all',str(p/'simd.c'),'-o',str(p/'simd.wasm')],check=True)
