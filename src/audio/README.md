# Listening to the room

[Performance credit](../../public/music/CREDITS.md) · [Composer and bars 13–16](https://www.classicfm.com/composers/tarrega/nokia-theme-tune-origins/)

The four bars begin about 14.33 seconds into Ikäläinen's performance. The first attack in the excerpt is about 28 ms in. An answering bass note and the next phrase arrive without a gesture. The guitar's accompaniment remains audible throughout. There is no telephone effect and recognition is listener dependent.

To rebuild the bundled excerpt, run `sh src/audio/excerpt.sh` at the project root with FFmpeg, curl and shasum installed. It downloads the CC0 master if absent and checks its Commons SHA-1 identifier. Serving the project uses local files only.

One Web Audio buffer source feeds both receivers. Direct gain partly compensates for distance. A gentle shelf shifts attack detail. Direct stereo placement uses the sine of the difference between guitar and camera bearings. Reflections use the same calculations for image sources across side walls, rear walls and F9's soffit. Each delays only the extra path length at 343 m/s. The source attacks stay aligned.

A shared stereo convolution models diffuse returns beginning at 29 ms and decaying by about 60 dB in 1.26 seconds. Seeded noise shapes the impulse response only. Both seats keep receiving every note even while inaudible. Complementary exponential gain ramps with a 24 ms time constant switch the two continuously active mixes. Playback uses AudioContext time and allows late energy after the final cadence.

This is an illustrative mix. It retains the recorded room, simplifies the acoustic surfaces and avoids individualized ear transfer functions. The comparison has been balanced on this particular take. Recalibrate if the source or poses change.

## Verification

With Chrome, Playwright and FFmpeg installed, run `node tests/audio.mjs` and `HZ=48000 node tests/audio.mjs`. An external Playwright install can be selected using PLAYWRIGHT_MODULE pointing at its index.mjs. Static test routes run in the browser harness. No live server is needed.

The tests render the entire cue for each seat and a switching pass through Chromium OfflineAudioContext into private/audio. They compare integrated LUFS, true peaks, and power retained on mono fold. They also exercise play, pause, resume, replay, rapid switching, a pagehide event and failure followed by retry. An automated browser test cannot judge the recognition of the opening phrase or headphone localization.

## Live instrument and performance study

The onsets in public/live/score.js are a transcription of this specific excerpt. I measured spectral changes every 3 ms, checked pitch candidates against the partials before and after each attack and listened to the opening, subsequent waltz and repeated passage. The chart contains 191 attacks and 317 string events. The opening chord is low E, D4 and E5. Frets and string choices are playable interpretations. The mixed recording cannot identify individual fingers, and short ornaments and sustained notes within chords remain ambiguous.

The playable instrument learns its attack from the same CC0 recording. At 23 selected pitches I measured the changing amplitude and phase of up to 24 partials during the first 147 ms. A short Hann window tracks each at 7 ms intervals. Subtracting a fraction of the energy present before the note reduces bleed. Twelve further 47 ms fragments retain the fine sound of contact after filtering out bass and suppressing harmonics. The resulting signed 8-bit tables are in public/live/voice.js. The mixed source leaves some sound from neighboring strings, especially on chords.

A pluck excites the nearest profile at the requested pitch. Contact position moves the harmonic nodes relative to the fretted length, while speed and distance from the bridge color the stroke. Two slightly detuned, damped oscillations per partial carry the sound past the attack. All six strings feed the same wooden body and sympathetic resonances. Playing a string again damps its previous vibration without cutting off the body. This is a model of the recorded guitar, with approximations for its dimensions, damping and tuning.

Each accepted strike stores its time, string, fret, strength, point of contact and a number encoding the fret shift and seed for the small changes in attack. A custom performance renders the strikes and overlapping releases into one dry buffer in memory. The continuous playback clock, pause and resume, replay and spatial path are shared with the recorded performance. The user's take never leaves the page.

Moving the camera steers the guitar and individual returns. Moving behind the player rolls off direct high frequencies. The mix interpolates between the calibrated receivers, retaining fixed path delays to avoid pitch changes. Trace mode isolates the direct branch or the simulated early and late returns. The source recording's own room remains present in the direct branch. An output knee above .73 limits coincident full-strength manual strikes. The measured recorded playback remains below that knee in both seats.

Run `node tests/audio-live.mjs` to check the isolated paths against the full impulse, render a plucked phrase, compare bridge and neck tone, check dynamics and repeatability, test head turns and simultaneous attacks, and exercise the custom and original transports in Chrome. The output is private/live/sound/manual.wav. The environment variable HZ selects the offline sample rate. These are browser renders, with no physical mobile or headphone measurement.
