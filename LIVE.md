# From fingertip to balcony

### One attack, two ways in

The recorded *Gran Vals* and the visitor’s own take share a transport. The recording keeps its original phrasing. The [317 string events](public/live/score.js) tell the automaton what to play, including simultaneous notes. They never double the recording with a synthetic guitar. The [hands](public/live/player-hands.js) prepare fret positions before a shift and group bass and treble by attack. Crowded voicings are a best fit. The physical recording does not reveal every finger choice.

A visitor can take over the [instrument](public/live/guitar.js). The pointer ray meets the six strings in guitar coordinates. Dragging sideways displaces a string until it slips free. Releasing early plucks it, too. The same event excites the physical string model and the drawn string. Fast brushes test the swept interval against each string. On a guided attempt the lit course supplies the next fret. A wrong note sounds without advancing. The correct notes go into the take. Free play records the selected chord voicing and the order of attacks. Long idle gaps are shortened to 1.2 seconds in the lesson and 3 seconds in free play. A free take ends at 128 notes or the attack crossing 27 seconds.

**Hear my take** plays the phrase from the selected seat. The browser renders a dry performance locally with overlapping string decays, then feeds it through the same two receivers. The visitor can replay, move, hear the other seat or switch back to Ikäläinen’s recording. The take stays in memory. No microphone, permissions or upload are involved.

### The stage

[Three.js](public/vendor/THREE-LICENSE.txt) renders the theatre and automaton, including the reverse side visible on stage. The geometry uses metres. The stage is 0.85 m high. Positive Y points up and positive Z points toward the audience. The soundhole’s rest position is (−0.075, 1.625, 0.15). The guitar has a 650 mm scale. The local Y axis points toward the nut and the string plane is 16 mm above the soundboard.

The [camera](public/live/camera.js) interpolates distance and film height logarithmically. A close-up stays relative to the moving guitar. The horizontal screen centre determines the listener’s bearing, including the asymmetric framing around the title. In Sound paths or Play guitar, the listener stays in the selected seat. The top-down display uses mirror sources to draw four wall bounces at one twentieth speed. The balcony return and diffuse field remain audible in Room. The visual traces omit those two contributions.

Each of the 25 carved petals corresponds to a pitch from E3 to E5. Bass notes fold up an octave and pitches above the range reach the last petal. [The relay](public/live/echo.js) sends light along a fine wire to the jewel on the relevant petal. The hall groups static geometry by seating block, performs frustum checks and retracts the upper structure during the cutaway. Fingers share buffers. The optional half-float light diffusion pass downsamples highlights while retaining the base plate. The same pixel budget applies through movement and rest, capped at 3.2 million pixels and 2.6 device pixels per CSS pixel.

Chrome stills of this scene stand in during startup and on graphics failure. Seat selection, audio and the box office remain usable without WebGL.

### For Mamá

The last rehearsal is empty except for Elena and a rose at A4. The crescent and skyline are miniature stage flats. The night changes over the course of the recording. The glass bead follows the curved surface of the carved cheek. The rose, cream paper and [hand-lettered note](public/live/letter.js) stay in the same seat when you orbit. The dedication is fictional. It draws on a listener’s memory of a familiar phone melody.

The [director](public/live/dedication.js) moves a perspective camera between fourteen pairs of marks. The camera fits a minimum horizontal field on narrow screens. A reflected camera supplies the varnished boards. When available, the floating-point pass uses the depth of the same multisampled scene for focus, halation and light shafts. Reduced motion holds each shot at one position. Moving between shots leaves the listener at the selected seat. The seat switch on the transport changes the mix.

**Hear our duet** takes a completed guided phrase and gives it to Elena. Each recorded melody note retains its timing, velocity, touch position and attack variation. Elena adds the bass and inner voice from the score on the visitor’s beats. The last note has three quarters of a second to ring before the recorded guitarist enters. The browser renders the handoff into a single mono source with overlapping decay. The timeline converts the new opening length into the corresponding camera and expression cues. The original recording runs at its native speed. Replay, seek, seat comparison and room isolation share that source.

### Hand study

The [fingering solver](public/live/fingering.js) considers sets of finger assignments in fret order and the cost of moving between them. It carries notes across changes of bass and treble where the grip allows and tests a shared index barre. The thumb supports the neck along an elliptical section. Each picking finger approaches, loads and releases a string and follows through. The wrist follows the contact area of a visitor's brush within its reach. A stopped string drops toward the fret. Six harmonics approximate the triangular displacement at release, with oscillation slowed for visibility. Sound synthesis runs at audio rate.

The tests check scored contacts, sustain, spacing, forward and reverse strums, wrist travel and the end pose. The chart is an interpretation. A perfectly simultaneous six-string custom input shares a thumb across two bass strings. Very rapid changes can ask for faster travel than a human player could manage.
