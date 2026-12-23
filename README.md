# Last Seat

**Play the first thirteen notes. Elena will wait for you.**

[![Elena playing a classical guitar in a miniature theatre, with a crescent moon behind her](media/elena.jpg)](https://arccipher0.github.io/last-seat/)

[**Take a seat**](https://arccipher0.github.io/last-seat/) · [How the hands work](LIVE.md) · [Inside the sound](src/audio/README.md) · [Box office API](CONTRACT.md)

It’s the last rehearsal at Lumen Hall. A carved guitarist is playing Francisco Tárrega’s *Gran Vals*. You might know four bars of it from an old phone. She learned the rest for someone.

### Your first minute

Choose **A3**, put on headphones and press **For Mamá**. Stay through the bow. Everything you see, from the tuning pegs to the little city behind the stage, is drawn in your browser.

On a second visit, open **Play guitar**. Follow the lit strings. Hesitate on a note, finish the phrase and choose **Hear our duet**. Listen for your hesitation in the lower part Elena adds. Your timing, touch and attack shape the opening. The original recorded performance takes over at the next phrase.

![A3, the close listening position, with the two ticket choices below the stage](media/Front.jpg)

### Three things to try

| Try this | Watch or listen for |
| --- | --- |
| Switch between A3 and F9 mid-phrase | The string attack comes forward near the stage. Under the balcony, listen for the tail of the room. The music never restarts. |
| Choose **Stage → Plucking hand** | A fingertip takes up tension before a string slips free. Drag around the instrument to see the contact from another angle. |
| Choose **Play guitar → Free play** | Brush the strings near the bridge, then farther up the neck. Choose **Hear my take** and move seats as Elena plays it back. |

![Carved fingertips above six strings and a decorated soundhole](media/Hand.jpg)

### Cantabile · a closer look

At 20.72 seconds, watch the [fretting hand](public/live/fret-hand.js). Three fingers stay planted while the fourth reaches for the next bass note. At 38 seconds, the melody lifts Elena’s chin. The [breathing and posture cues](public/live/phrasing.js) move the guitar with her. Each [earring](public/live/pendants.js) settles in its own time.

The rose in her hair is smaller than a fingernail on a phone screen. To keep light steady across its petals as she turns, a [small ray tracer](tools/light/transfer.cpp) measures which parts of the carving can see each lamp. The [browser](public/live/portrait.js) interpolates those measurements as she plays.

### One instrument, two performances

A [score of 317 string events](public/live/score.js) drives the articulated hands during the recording. The [fingering solver](public/live/fingering.js) carries held notes across chord changes. Its decisions are a playable interpretation of the music. Fast shifts and crowded chords are approximations.

When you play, [Web Audio](public/audio.js) builds each pluck from the point of contact and the way you release the string. Your take stays in memory. No microphone is involved. The [camera](public/live/dedication.js) can move across the stage while your ears stay in one seat. The room acoustics are illustrative.

### Two ways to run it

The **[browser edition](https://arccipher0.github.io/last-seat/)** runs on GitHub Pages. It includes the performance, instrument, duet and a downloadable souvenir ticket saved in your tab. There is no shared inventory on this static site.

The **local edition** adds a real Node.js and SQLite reservation service for the fictional show. Neither edition takes money. With Node.js 22.13 or later, clone or download this repository and run the following from its root. No installation is needed to play.

```sh
npm start
```

Open [the local rehearsal](http://127.0.0.1:4173/). The box office binds to loopback and saves demo data under `private/booking`. A new tab normally starts a fresh show. Reloading keeps the current ticket. Choose **Try again** for a fresh inventory. A WebGL 2 browser gives the full experience. If graphics are unavailable, still views, seat comparison and tickets remain usable.

<details>
<summary>Keyboard and touch controls</summary>

| Action | Control |
| --- | --- |
| Start or pause from the page | Space, or the round play button |
| Replay the current performance | R or the replay arrow |
| Change seats | Select A3 or F9, or use the arrow keys with a seat focused |
| Explore the stage | Drag, pinch or scroll. The arrow keys and + / − also move the camera. |
| Listen to the direct signal or the room by itself | Sound paths, then Direct or Room |
| Pluck in Play guitar | Tap or drag over the strings, use the pitch buttons or press 1 through 6 from bass to treble |
| Return to the seats | Escape or Seats |

</details>

### What if two people want the last seat?

[Watch the silent 21-second booking check](media/box-office.mp4) · [Read the request contract](CONTRACT.md)

The selection on screen has no effect on inventory. A confirmation creates a fresh request key, saves that key with the show and seat in session storage, then asks the box office for a ticket. The server owns the price. Only its receipt supplies the printed seat and ticket ID.

| Situation | Result |
| --- | --- |
| Two independent buyers request F9 | One gets 201. The other gets 409 and can review A3 if available. |
| A committed reply gets lost | The same key, show and seat recover the original receipt with 200, even after a restart. |
| A retry changes the seat or show | 409 preserves the original outcome. |
| Someone starts another demo | A new show ID leaves all earlier bookings untouched. |

[The store](src/booking/store.mjs) uses a SQLite write transaction before looking up the request key. A unique index covers issued tickets by show and seat. Both winners and losers get durable request outcomes. A browser can therefore retry after an ambiguous network failure without a second booking. The ticket image on screen and the downloaded PNG use the same canvas.

### Verification

```sh
npm test
```

The Node suite checks booking, hand contacts, articulation, lighting, shot framing and audio. It runs without installing dependencies. [More checks and Pages export instructions](TESTING.md).

### Credits and music

Francisco Tárrega, *Gran Vals*. Guitar by Joni Ikäläinen, 2024, [CC0 recording and excerpt details](public/music/CREDITS.md). Elena Vela and Lumen Hall are fictional. Cormorant Garamond and DM Sans are locally bundled under the [Cormorant](public/fonts/Cormorant-LICENSE.txt) and [DM Sans](public/fonts/DMSans-LICENSE.txt) SIL Open Font Licenses. The modeled plaques use the system Baskerville face. No system font files are distributed.

Three.js and BufferGeometryUtils are bundled locally under the [MIT license](public/vendor/THREE-LICENSE.txt). All performance and theatre geometry is generated in code. The guided and free-play instrument uses local string synthesis.
