# Release checks

## GitHub Pages

Run `npm run pages` from the repository root with Node.js 22.13 or later. Publish the generated `docs/` directory from the main branch. The included files already target the project path `/last-seat/`. Forks should update the social card base in [the builder](scripts/pages.mjs) and the README links. Use a local HTTP server when testing the static edition, since modules need an origin. A simple option with Python installed is `python3 -m http.server 8080 --bind 127.0.0.1 --directory docs`.

The builder copies the live scene, makes asset URLs relative and substitutes [a per-tab ticket](scripts/tab-ticket.js) for the local API client. All seating and audio controls are the same. The tests below exercise the full local edition. To smoke-test the static edition, play the guided notes, try the duet, switch seats, save a demo ticket, reload it and reset. No request to `/api/` should occur.

## Local edition

`npm test` needs only Node. It runs two servers on separate threads with separate connections to the same temporary database. The suite tests 20 races, concurrent duplicate requests, a proxy that discards a committed response, server restart, key misuse, independent resets and invalid inputs.

The same command runs the performance tests, including the 317 string events, the hand and instrument geometry, the light on the carving, the framing on small screens and the audio paths. The standalone fingering check below repeats a subset.

The optional browser checks use Playwright with installed Google Chrome. If needed, run `npm install --ignore-scripts` for the development dependency. Audio measurements and the proof clip also use FFmpeg and FFprobe.

- `node tests/fingering.mjs` verifies the chart, contact geometry, sustained notes, fast strokes, movable wrist and bow. This check only needs Node.
- `node tests/dedication.mjs` checks eight viewport sizes, the duet, changing seats during the film, pausing, seeking, returning to the guitar and restoring the original recording. It saves a private audio sample of the handoff.
- `node tests/performance.mjs` runs the actual 3D scene with touch, strums starting on the soundboard, a guided take, custom replay, a booking and forced graphics context loss.
- `node tests/audio-live.mjs` checks plucks, head turns, clipping protection, isolation and the custom transport.
- `npm run check:browser` tests two independent browser contexts, failed media, delayed audio, mobile layouts, rapid switches, keyboard controls, reduced motion, ticket download, recovery on reload and isolated reset.
- `node tests/audio.mjs` and `HZ=48000 node tests/audio.mjs` render both mixes and live gain changes at two sample rates.
- `node tests/profile.mjs` measures a running local build at three viewport widths.
- `node tests/proof.mjs` creates a silent engineering cut from fresh API results in a separate in-memory demo. The proof condenses events for reading. The longer restart and cross-process checks live in the Node suite.

There is no production switch that injects faults. Only the test harness can discard replies. The server binds to IPv4 loopback and serves files inside `public/` only. Research, review captures, database files and local QA logs stay out of source control.
