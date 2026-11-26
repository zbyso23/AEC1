# P09 — Studio GUI / Browser Awakening

## Scope
- Redesigned shell and CSS, no third-party UI framework or runtime assets.
- Workspace tabs (Media, Samples, Lab, Tools), inspector tabs, pointer/keyboard splitter, collapse, responsive monitor-first narrow layout. All 67 previous DOM IDs preserved and 99 IDs unique. Tab changes do not reconstruct the canvas/transport/inputs; workspace tab scroll resets to the top intentionally. Layout settings are session-local, not persisted across reload.
- Source/AEC switching: native browser source video via local Blob URL; explicit AEC player pause, separate controls, revoke URL when leaving or replacing source. Source preview starts fresh when reopened and is not synchronized with AEC. Browser support depends on input format. No false source fallback.
- AEC and raw YCL single-file drop opens; standard video drop selects media import. No automatic encoding. Drag/drop verified with synthetic browser DataTransfer; physical OS drag not tested.
- Status, clip metadata and throttled (4 Hz except state changes) live dropped-frame/underrun/queue counters, UI state in JSON. All prior diagnostics remain accessible. Empty and audio-only monitor clears stale frame. Fullscreen transport preserved (2.2s / bottom 28px).
- No change to codec algorithms or format. 12 core/worker/codec/player-math/fullscreen source files byte-identical to P08 archive. No new performance claim. P07 memory, FPS, duration and resolution limits apply.

## Reproduction
`python3 build.py` (stdlib only). Run `node tests/t01_util_rc.js` through `t13_player.js`; `t10_sample_worker.js --quick` and `--ycl` are the short cases. Browser scripts require optional Playwright + Chromium, not runtime dependencies. `python tests/browser_studio.py --in-memory` runs GUI identity, state retention, tab keyboard, splitter, playback, fullscreen, debug download, four layout sizes, DataTransfer drop and native source preview. `python tests/browser_player.py --in-memory`, `python tests/browser_media.py --in-memory`, `python tests/browser_player_tracks.py --in-memory` cover previous paths. `python tests/browser_file_probe.py` specifically probes file://.

## Evidence
See `P09_LOGS/` for exit codes, logs and actual browser screenshots. Initial parallel browser launch produced a renderer crash in the UI test; sequential rerun passed before the final workspace scroll adjustment. Keep intermediate logs distinct from final GUI runs. No external HTTP observed in successful browser tests. N4020, physical A/V latency, accessibility audit, other browser engines and long HD playback remain unverified. This is a developer checkpoint, not a release.

Final recorded results: 13/13 Node suites passed (T10 quick + YCL variants; 14 commands total). Four browser suites in sequential run passed in-memory; the dedicated GUI suite was rerun after the final scroll adjustment and passed (including native H.264 preview readyState=4, no error). The direct file probe failed at browser navigation with `net::ERR_BLOCKED_BY_ADMINISTRATOR`, before application code ran. A single dropped frame was observed in one YCL Football playback regression; another run had zero. No zero-drop guarantee. Screenshots represent actual final GUI test output, not mockups.
