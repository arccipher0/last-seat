import * as T from '../vendor/three.module.min.js'
// Camera marks in metres, scored to the rubato of this recording.
// Time, minimum width, iris, first and last [eye, centre, film height, roll].
const strings = 21.84,
  turn = 40.143,
  letter = 43.49
const cuts = [
  [
    0,
    0.203,
    16,
    [0.229, 1.616, 0.497, -0.138, 1.61, 0.177, 0.198, 0.22],
    [0.028, 1.73, 0.61, -0.129, 1.609, 0.189, 0.34, 0.074],
  ],
  [
    4.164,
    0.253,
    13,
    [0.741, 1.87, 0.514, 0.313, 1.764, 0.175, 0.212, 0.179],
    [0.569, 1.945, 0.657, 0.293, 1.758, 0.173, 0.258, 0.076],
  ],
  [
    7.929,
    0.344,
    11,
    [-0.71, 1.819, 0.46, 0.003, 2.024, 0.012, 0.499, 0],
    [-0.143, 1.978, 0.696, 0, 2.053, 0.045, 0.37, 0.06],
  ],
  [
    13.29,
    1.04,
    8,
    [-0.71, 1.28, 2.04, 0.005, 1.691, 0, 1.63, 0],
    [0.53, 1.78, 1.65, -0.029, 1.718, 0.012, 1.339, 0.015],
  ],
  [
    18.72,
    0.736,
    8,
    [0.68, 2.642, -0.752, 0.106, 1.86, 0.195, 1.092, 0.039],
    [0.139, 2.36, -1.04, 0.047, 1.875, 0.161, 0.951, 0.01],
  ],
  [
    strings,
    0.189,
    11,
    [-0.515, 1.357, 0.408, -0.132, 1.59, 0.155, 0.174, 0.215],
    [0.394, 1.906, 0.533, 0.18, 1.735, 0.174, 0.241, 0.069],
    [0.184, 1.872, 0.811, 0.043, 1.667, 0.151, 0.375, 0.252],
  ],
  [
    30.873,
    1.258,
    6,
    [0.671, 1.421, 1.645, 0.002, 1.766, 0.034, 1.179, 0.019],
    [0.126, 1.71, 2.335, 0.02, 1.43, 0.0, 2.18, 0],
  ],
  [
    36.589,
    0.24,
    14,
    [-0.541, 2.163, 0.187, -0.052, 2.058, 0.033, 0.399, -0.04],
    [-0.429, 2.016, 0.412, -0.021, 2.056, 0.042, 0.346, 0],
  ],
  [
    turn,
    0.852,
    9,
    [-0.225, 1.91, -0.998, -0.33, 1.747, 0.28, 1.37, 0],
    [-0.526, 2.26, -0.752, -0.421, 1.666, 0.256, 1.254, -0.051],
  ],
  [
    letter,
    0.386,
    5,
    [-0.567, 1.238, 1.447, -0.925, 0.62, 2.341, 0.609, -0.089],
    [-0.941, 1.093, 2.022, -0.917, 0.542, 2.289, 0.411, -0.059],
    [-0.926, 1.024, 2.112, -0.913, 0.541, 2.282, 0.376, -0.054],
  ],
  [
    53.31,
    0.256,
    13,
    [-0.45, 1.955, 0.524, -0.024, 2.028, 0.048, 0.333, 0],
    [-0.226, 1.949, 0.472, -0.02, 2.012, 0.068, 0.235, 0],
  ],
  [
    57.075,
    0.899,
    9,
    [-0.746, 1.767, 1.554, -0.013, 1.804, 0.04, 1.081, 0.0],
    [-0.922, 1.13, 2.34, 0.002, 1.684, 0.057, 1.442, 0.0],
  ],
]
// In a tall frame the space above the hand can carry Elena's face.
// Keep that relationship through the cuts. These lens shifts are scored,
// never steered by individual notes. Width, then x and y at both ends.
const portrait = [
  [0.222, 0.004, -0.02, 0.005, 0.008],
  [0.309, -0.016, 0.001, 0.037, 0.048],
  [0.354, -0.014, -0.027, -0.026, -0.041],
  [1.121, 0, 0.002, -0.024, -0.033],
  [0.883, 0.005, 0.013, -0.052, -0.061],
  [0.245, 0.009, -0.043, 0.022, 0.039],
  [1.275, 0.028, 0.008, -0.039, -0.076],
  [0.306, -0.015, -0.049, -0.038, -0.068],
  [1.081, -0.174, -0.189, -0.052, -0.063],
  [0.38, 0, 0, 0, 0],
  [0.297, -0.016, -0.025, -0.027, -0.028],
  [1.08, -0.012, 0.027, -0.035, -0.072],
]
export function filmCamera(cam) {
  const target = new T.Vector3(),
    forward = new T.Vector3(),
    mark = new T.Vector3()
  return function move(time, reduced = false) {
    const i = cuts.findLastIndex(([start]) => time >= start)
    const [t, width, iris, a, b, c] = cuts[i]
    const u = T.MathUtils.clamp((time - t) / ((cuts[i + 1]?.[0] ?? 60) - t), 0, 1)
    const k = reduced ? 0.5 : u * (0.47 + u * 1.59 - u * u * 1.06)
    const point = a.map((v, j) => v + (b[j] - v) * k)
    const tall =
      t === letter
        ? 1 - T.MathUtils.smoothstep(cam.aspect, 0.82, 1.08)
        : 1 - T.MathUtils.smoothstep(cam.aspect, 0.68, 1.18)
    const [w, l0, l1, v0, v1] = portrait[i]
    let moveX = T.MathUtils.lerp(l0, l1, k),
      moveY = T.MathUtils.lerp(v0, v1, k)
    let approach = 1,
      minimum = T.MathUtils.lerp(width, w, tall),
      aperture = iris
    if (t === strings) {
      // Keep both hands in the same take. Come out over the waist of the
      // guitar, then in to the heel. Ease to rest over the high position.
      const phase = reduced ? 0.5 : u
      const step = phase * phase * (3 - 2 * phase)
      const arc = Math.sin(Math.PI * phase) ** 2
      const pass = (first, through, last) =>
        T.MathUtils.lerp(first, last, step) + (through - 0.5 * (first + last)) * arc
      for (let j = 0; j < a.length; j++) point[j] = pass(a[j], c[j], b[j])
      minimum = pass(w, 0.621, 0.457) * T.MathUtils.lerp(width / w, 1, tall)
      moveX = pass(l0, 0.015, l1)
      moveY = pass(v0, 0.089, v1)
      aperture = pass(iris, 6.75, 13 - 5 * tall)
    }
    if (t === letter) {
      // One continuous approach from the seat number to the hand.
      // Follow an arc so perspective eases before the first line is read.
      const d = reduced ? 0.388 : T.MathUtils.clamp((time - t) / 3.96, 0, 1)
      approach = d * (0.73 + d * (1.54 - 1.27 * d))
      const linger = reduced ? 0.018 : T.MathUtils.smoothstep(u, 0.18, 1.07)
      const blend = (a, b, c) => a + (b - a) * approach + (c - b) * linger
      for (let j = 0; j < a.length; j++) point[j] = blend(a[j], b[j], c[j])
      // Hold the plaque above the page for two seconds before tipping
      // towards the inscription. Preserve both in the stationary view.
      const hold = Math.sin(approach * Math.PI) ** 2
      point[4] += 0.037 * hold
      point[6] += 0.054 * hold
      const angle = ([x, , z, tx, , tz]) => Math.atan2(x - tx, tz - z)
      const span = ([x, , z, tx, , tz]) => Math.hypot(x - tx, tz - z)
      const yaw = blend(angle(a), angle(b), angle(c))
      const length = blend(span(a), span(b), span(c))
      point[0] = point[3] + length * Math.sin(yaw)
      point[2] = point[5] - length * Math.cos(yaw)
    }
    const [x, y, z, tx, ty, tz, h, roll] = point
    cam.clearViewOffset()
    cam.position.set(x, y, z)
    if (t === turn)
      cam.position.x += 0.089 * k * (1 - T.MathUtils.smoothstep(cam.aspect, 0.7, 1.12))
    target.set(tx, ty, tz)
    cam.up.set(0, 1, 0)
    cam.lookAt(target)
    cam.rotateZ(roll)
    const r = target.distanceTo(cam.position)
    const gate = Math.max(h, (minimum + 0.032 * (1 - approach)) / cam.aspect)
    const full = t === letter ? Math.max(gate, 0.706) : gate
    const height = T.MathUtils.lerp(gate, full, tall)
    cam.fov = (360 / Math.PI) * Math.atan(height / (2 * r))
    if (tall > 0) {
      if (t === letter) {
        // A tall frame can hold the brass number as well as the
        // signature. Ease the shift against the upper edge of the rim.
        cam.worldToLocal(mark.set(-0.91956, 0.81502, 2.47609))
        const rise = (mark.y * r) / -mark.z - 0.434 * full
        moveY += 0.5 * (rise + Math.sqrt(rise * rise + 0.00031))
      }
      cam.setViewOffset(
        cam.aspect,
        1,
        (moveX * tall) / height,
        (-moveY * tall) / height,
        cam.aspect,
        1,
      )
    }
    cam.near = 0.032
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    cam.userData.beamDistance = r
    cam.userData.focus = r
    cam.userData.iris = aperture + 6 * (1 - approach)
    cam.userData.rack = t === turn
    if (t === turn) {
      // Pull focus from the comb to the letter as her head turns.
      // Interpolate optical power so the highlights open continuously.
      forward.copy(target).sub(cam.position).normalize()
      const near = mark.set(0, 2.008, -0.064).sub(cam.position).dot(forward)
      const far = mark.set(-0.919, 0.574, 2.31).sub(cam.position).dot(forward)
      const pull = reduced ? 0.63 : T.MathUtils.smoothstep(u, 0.22, 0.94)
      cam.userData.focus = 1 / T.MathUtils.lerp(1 / near, 1 / far, pull)
    }
    return i
  }
}

const $ = (s) => document.querySelector(s)
export function direct({ cam, music, state, to, reduced, stage, select, current }) {
  const frameCamera = filmCamera(cam)
  const bar = $('#screening'),
    range = $('#seek'),
    toggle = $('#pauseFilm'),
    button = $('#dedication')
  let opening = false,
    last = 0,
    active = false,
    dragging = false,
    at = 0,
    previous = '',
    resume = false
  const wake = () => {
    opening = false
    last = performance.now()
    bar.classList.remove('hush')
  }
  for (const evt of ['pointermove', 'pointerdown', 'focusin', 'keydown'])
    stage.addEventListener(evt, wake)
  button.onclick = () => {
    to('dedication')
    music.original()
    music.play()
  }
  function enter() {
    active = true
    previous = ''
    toggle.focus({ preventScroll: true })
    wake()
    // Let the opening shot clear early. A touch or keyboard gesture
    // restores the longer reading interval at any point in the film.
    opening = true
  }
  $('#ear').onclick = () => {
    const next = current() === 'F9' ? 'A3' : 'F9'
    if (!document.querySelector('[data-seat=' + next + ']').disabled) select(next)
  }
  $('#chairs').onclick = () => to('seat')
  $('#response').onclick = () => {
    to('strings')
    $('#tune').click()
    $('#tune').focus()
  }
  toggle.onclick = () => (['playing', 'loading'].includes(state()) ? music.pause() : music.play())
  range.onpointerdown = () => {
    resume = state() === 'playing'
    music.pause()
    dragging = true
  }
  range.oninput = () => {
    at = +range.value
    if (!dragging) {
      const hold = state() === 'paused'
      music.playFrom(at).then(() => {
        if (hold && active) music.pause()
      })
    }
  }
  const release = () => {
    if (!dragging) return
    dragging = false
    music.playFrom(at).then(() => {
      if (!resume && active) music.pause()
    })
  }
  range.onlostpointercapture = range.onpointercancel = release
  window.addEventListener('pointerup', release)
  function leave() {
    active = false
    dragging = false
    bar.classList.remove('hush')
    button.focus({ preventScroll: true })
  }
  function frame(time) {
    if (dragging) time = at
    else at = time
    const elapsed = time
    time = music.phraseTime(time)
    const i = frameCamera(time, reduced.matches)
    if (!dragging) {
      range.max = music.duration()
      range.value = elapsed
    }
    const playing = state() === 'playing'
    if (previous !== state()) {
      previous = state()
      toggle.textContent =
        {
          loading: 'Loading…',
          playing: 'Pause',
          paused: 'Resume',
          ended: 'Replay',
          error: 'Retry',
        }[state()] || 'Play'
      $('#response').hidden = state() !== 'ended'
    }
    const stamp = new Date(Math.round(elapsed * 10) * 100).toISOString().slice(15, 19)
    if ($('#cinemaTime').textContent !== stamp) $('#cinemaTime').textContent = stamp
    const ear = $('#ear')
    const other = current() === 'F9' ? 'A3' : 'F9'
    ear.disabled = $('[data-seat=' + other + ']').disabled
    if (ear.textContent !== current()) {
      ear.textContent = current()
      ear.setAttribute(
        'aria-label',
        'Listening from ' + current() + '. Switch to ' + (current() === 'F9' ? 'A3' : 'F9'),
      )
    }
    $('#duetName').hidden = !music.joined() || time >= 4.164
    const dwell = opening && !music.joined() ? 1080 : 2200
    bar.classList.toggle('hush', !dragging && playing && performance.now() - last > dwell)
    const text =
      cuts[i][0] === letter && (reduced.matches || time > 45.452)
        ? 'Beside a rose on the empty seat, a letter reads “Mamá, I finally learned the rest of your ringtone. Elena.”'
        : ''
    if ($('#inscription').textContent !== text) $('#inscription').textContent = text
  }
  return { frame, enter, leave, time: () => (dragging ? at : music.time()) }
}
