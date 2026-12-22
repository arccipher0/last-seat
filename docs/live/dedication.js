import * as T from '../vendor/three.module.min.js'
// Camera marks in metres, scored to the rubato of this recording.
// Time, minimum width, iris, first and last [eye, centre, film height, roll].
const cuts = [
  [
    0,
    0.203,
    16,
    [0.265, 1.589, 0.49, -0.119, 1.599, 0.177, 0.209, 0.22],
    [0.028, 1.73, 0.61, -0.129, 1.609, 0.189, 0.34, 0.074],
  ],
  [
    4.164,
    0.253,
    13,
    [0.628, 1.742, 0.493, 0.297, 1.78, 0.175, 0.226, 0.17],
    [0.258, 1.9, 0.608, 0.285, 1.782, 0.173, 0.321, 0.059],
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
    0.513,
    10,
    [0.759, 2.28, -0.704, 0.069, 1.868, 0.021, 0.837, 0.079],
    [0.329, 2.35, -0.945, 0.053, 1.912, 0.011, 0.748, 0.015],
  ],
  [
    21.84,
    0.33,
    12,
    [0.019, 1.883, 0.52, -0.117, 1.618, 0.17, 0.293, 0.271],
    [0.418, 1.74, 0.433, -0.136, 1.602, 0.179, 0.218, 0.283],
  ],
  [
    26.46,
    0.346,
    15,
    [0.631, 1.863, 0.413, 0.075, 1.702, 0.175, 0.373, 0.12],
    [0.419, 1.911, 0.51, 0.191, 1.741, 0.165, 0.278, 0.06],
  ],
  [
    30.873,
    0.758,
    8,
    [1.053, 1.622, 1.66, -0.032, 1.839, 0.05, 0.983, 0.057],
    [-0.028, 1.44, 1.48, 0.003, 1.835, 0.018, 1.023, 0.0],
  ],
  [
    36.589,
    0.24,
    14,
    [-0.541, 2.163, 0.187, -0.052, 2.047, 0.033, 0.36, -0.04],
    [-0.439, 2.002, 0.404, -0.023, 2.024, 0.042, 0.263, 0],
  ],
  [
    40.143,
    0.852,
    9,
    [-0.225, 1.91, -0.998, -0.33, 1.747, 0.28, 1.37, 0],
    [-0.526, 2.26, -0.752, -0.421, 1.666, 0.256, 1.254, -0.051],
  ],
  [
    43.49,
    0.406,
    11,
    [-0.567, 1.238, 1.447, -0.925, 0.62, 2.341, 0.609, -0.089],
    [-0.82, 1.093, 1.773, -0.92, 0.554, 2.296, 0.473, -0.03],
  ],
  [
    45.77,
    0.384,
    5,
    [-0.975, 1.089, 2.016, -0.916, 0.541, 2.293, 0.411, -0.08],
    [-0.882, 1.002, 2.154, -0.912, 0.541, 2.29, 0.36, 0.04],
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
    [-0.24, 1.541, 1.891, 0.005, 1.799, 0.044, 1.186, 0.0],
    [-0.47, 1.554, 2.117, 0.005, 1.729, 0.044, 1.373, 0.0],
  ],
]
const $ = (s) => document.querySelector(s)
export function direct({ cam, music, state, to, reduced, stage, select, current }) {
  const target = new T.Vector3()
  const bar = $('#screening'),
    range = $('#seek'),
    toggle = $('#pauseFilm'),
    button = $('#dedication')
  let last = 0,
    active = false,
    dragging = false,
    at = 0,
    previous = '',
    resume = false
  const wake = () => {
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
    const i = cuts.findLastIndex(([start]) => time >= start)
    const [t, width, iris, a, b] = cuts[i]
    const u = T.MathUtils.clamp((time - t) / ((cuts[i + 1]?.[0] ?? 60) - t), 0, 1)
    const k = reduced.matches ? 0.5 : u * (0.47 + u * 1.59 - u * u * 1.06)
    const [x, y, z, tx, ty, tz, h, roll] = a.map((v, j) => v + (b[j] - v) * k)
    cam.clearViewOffset()
    cam.position.set(x, y, z)
    target.set(tx, ty, tz)
    cam.up.set(0, 1, 0)
    cam.lookAt(target)
    cam.rotateZ(roll)
    const r = target.distanceTo(cam.position)
    cam.fov = (360 / Math.PI) * Math.atan(Math.max(h, width / cam.aspect) / (2 * r))
    cam.near = 0.032
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    cam.userData.focus = r
    cam.userData.iris = iris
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
    bar.classList.toggle('hush', playing && performance.now() - last > 2200)
    const text =
      i === 11
        ? 'Beside a rose on the empty seat, a letter reads “Mamá, I finally learned the rest of your ringtone. Elena.”'
        : ''
    if ($('#inscription').textContent !== text) $('#inscription').textContent = text
  }
  return { frame, enter, leave, time: () => (dragging ? at : music.time()) }
}
