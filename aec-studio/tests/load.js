// Loads the codec core sources (everything that is not UI) into a fresh vm context.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const CORE = ['00_util.js', '10_rc.js', '20_video.js', '30_audio.js', '40_container.js', '50_mediaio.js'];
module.exports = function load() {
  const ctx = vm.createContext({ console, setTimeout, TextEncoder, TextDecoder, Math, Uint8Array, Int32Array, Float64Array, Float32Array });
  ctx.globalThis = ctx;
  for (const f of CORE) {
    const p = path.join(__dirname, '..', 'src', f);
    if (!fs.existsSync(p)) continue;
    vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: f });
  }
  return ctx.AEC;
};
module.exports.CORE = CORE;
