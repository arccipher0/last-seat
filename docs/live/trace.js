import * as T from '../vendor/three.module.min.js'
import { seats, guitar } from '../room.js'
import { notes } from './score.js'
const source = new T.Vector3(...guitar)
function routes(seat) {
  const eye = new T.Vector3(...seats[seat].eye)
  const paths = [[source, eye]]
  // Mirror the emitter at each vertical surface, then find the specular point.
  for (const [ax, value] of [
    ['x', -5.9],
    ['x', 5.9],
    ['z', -3.85],
    ['z', 11.5],
  ]) {
    const mirror = source.clone()
    mirror[ax] = 2 * value - mirror[ax]
    const hit = eye.clone().lerp(mirror, (value - eye[ax]) / (mirror[ax] - eye[ax]))
    paths.push([source, hit, eye])
  }
  return paths.map((points) => {
    const d = points.map((p, i) => (i ? p.distanceTo(points[i - 1]) : 0))
    return { points, d, len: d.reduce((a, b) => a + b) }
  })
}

const paths = { A3: routes('A3'), F9: routes('F9') }
const stations = Object.values(paths).map(([direct]) => direct.points[1])
const bounces = Object.values(paths).flatMap((room) => room.slice(1).map(({ points }) => points[1]))

// Fit the actual reflection points on the camera plane. Frame both routes
// together so switching ears changes the sound, never the shot. The space
// left by controls, the ticket and phone safe areas is measured in CSS pixels.
export function traceView(stage, yaw, pitch, scale) {
  const { sin, cos, min, max, hypot } = Math
  const { clamp } = T.MathUtils
  const room = stage.querySelector('.rayField')
  const width = room.clientWidth || stage.clientWidth
  const height = room.clientHeight || stage.clientHeight
  const elevation = 1.12 + pitch
  const radius = 13.8
  const az = sin(yaw)
  const bz = cos(yaw)
  const co = cos(elevation)
  const si = sin(elevation)
  function project(p) {
    const x = p.x,
      y = p.y - 0.6,
      z = p.z - 4.16
    const along = x * az + z * bz
    const f = radius / (radius - co * along - si * y)
    return [(x * bz - z * az) * f, (si * along - co * y) * f]
  }
  const [a, b] = stations.map(project)
  const origin = project(source)
  const points = [origin, a, b, ...bounces.map(project)]
  const pad = clamp(height * 0.036, 12, 32)
  // At full zoom allow a wall to leave the frame, but keep the source
  // clear of the mask and the entire 46px tap target of each seat inside.
  const seatPad = clamp(height * 0.2, 24, 30)
  function axis(i, length) {
    const values = points.map((p) => p[i])
    const lo = min(...values),
      hi = max(...values)
    const left = min(a[i], b[i]),
      right = max(a[i], b[i])
    const distance = max(right - origin[i], origin[i] - left)
    return {
      fit: (length - pad * 2) / (hi - lo),
      limit: min((length - 2 * seatPad) / (right - left), (length - seatPad - 12) / distance),
      centre: (ppm) =>
        clamp(
          (length - (lo + hi) * ppm) / 2,
          max(seatPad - left * ppm, 12 - origin[i] * ppm),
          min(length - seatPad - right * ppm, length - 12 - origin[i] * ppm),
        ),
    }
  }
  const x = axis(0, width),
    y = axis(1, height)
  const apart = 56 / hypot(a[0] - b[0], a[1] - b[1])
  const ppm = min(x.limit, y.limit, max(apart, min(x.fit, y.fit) / scale))
  const cx = (room.offsetLeft + x.centre(ppm)) / stage.clientWidth
  const cy = (room.offsetTop + y.centre(ppm)) / stage.clientHeight
  return [0, 0.6, 4.16, radius, yaw, elevation, stage.clientHeight / ppm, 0, cx, cy]
}
export function trace({ stage, cam, select, music }) {
  const panel = document.querySelector('#rays')
  panel.innerHTML =
    '<div class="rayField"><canvas aria-hidden="true"></canvas></div><div class="mix"><div class="solo">' +
    ['Full mix', 'Direct', 'Room']
      .map(
        (text, i) =>
          '<button data-part="' + ['all', 'direct', 'room'][i] + '">' + text + '</button>',
      )
      .join('') +
    '</div><span id="pathCaption">Animation at 1/20 speed</span></div>'
  const field = panel.firstElementChild,
    canvas = field.firstElementChild,
    g = canvas.getContext('2d')
  const buttons = [...panel.querySelectorAll('button')]
  let part = 'all',
    current
  function solo(id) {
    for (const b of buttons) b.setAttribute('aria-pressed', id === b.dataset.part)
    music.isolate?.(id)
    part = id
  }
  for (const b of buttons) b.onclick = () => solo(b.dataset.part)
  solo('all')
  const markers = {},
    choices = {}
  for (const seat of ['A3', 'F9']) {
    const b = document.createElement('button')
    const choice = document.querySelector('[data-seat="' + seat + '"]')
    b.className = 'listener'
    b.innerHTML = '<span>' + seat + '</span>'
    field.appendChild(b)
    b.onclick = () => {
      if (!choice.disabled) select(seat)
    }
    choices[seat] = choice
    markers[seat] = b
  }
  const p = new T.Vector3(),
    v = new T.Vector3()
  let w, h, left, top, fullW, fullH
  function pixel(pt) {
    p.copy(pt).project(cam)
    return [((p.x + 1) * fullW) / 2 - left, ((1 - p.y) * fullH) / 2 - top]
  }
  function dot(pt, r, color) {
    const [x, y] = pixel(pt)
    g.fillStyle = color
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  function renderPath({ points, d, len }, idx, time, playing, score) {
    const active = part === 'all' || (idx ? 'room' : 'direct') === part
    const color = idx ? '#ff996d' : '#fff0a8'
    g.globalAlpha = active ? (idx ? 0.68 : 1) : 0.095
    g.lineWidth = idx ? 1.3 : 2.5
    g.strokeStyle = color
    g.beginPath()
    g.moveTo(...pixel(points[0]))
    for (const pt of points.slice(1)) g.lineTo(...pixel(pt))
    g.stroke()
    if (!active) return
    if (idx) dot(points[1], 2.6, color)
    if (!playing) return
    let prev = -1
    for (const n of score) {
      if (n.t > time) break
      const dist = ((time - n.t) * 343) / 20
      if (dist > len + 1.1 || n.t === prev) continue
      prev = n.t
      for (let k = 8; k >= 0; k--) {
        const m = dist - k * 0.113
        if (m < 0 || m > len) continue
        const i = m < d[1] ? 1 : 2
        const u = (m - (i === 2 ? d[1] : 0)) / d[i]
        v.copy(points[i - 1]).lerp(points[i], u)
        g.globalAlpha = (1 - k / 9) * 0.6
        dot(v, k ? 2 : 4, color)
        if (!k) {
          g.globalAlpha = 0.125
          dot(v, 9, color)
          g.globalAlpha = 1
          dot(v, 2.6, '#ffffec')
        }
      }
    }
  }
  function update(on, seat, time, playing, moving, reduced) {
    if (!on) return
    if (current !== seat) {
      current = seat
      for (const [id, b] of Object.entries(markers)) b.setAttribute('aria-pressed', id === seat)
    }
    panel.classList.toggle('settled', !moving)
    if (moving) return
    w = field.clientWidth
    h = field.clientHeight
    left = field.offsetLeft
    top = field.offsetTop
    fullW = stage.clientWidth
    fullH = stage.parentElement.clientHeight
    const dpi = Math.min(2, devicePixelRatio)
    if (canvas.width !== Math.round(w * dpi) || canvas.height !== Math.round(h * dpi)) {
      canvas.width = Math.round(w * dpi)
      canvas.height = Math.round(h * dpi)
      g.scale(dpi, dpi)
    }
    g.clearRect(0, 0, w, h)
    paths[seat].forEach((path, i) =>
      renderPath(path, i, time, playing && !reduced, music.score?.() || notes),
    )
    g.globalAlpha = 1
    dot(source, 4, '#fff4b7')
    for (const [id, b] of Object.entries(markers)) {
      // A booking response can change availability without changing the listening seat.
      if (b.disabled !== choices[id].disabled) b.disabled = choices[id].disabled
      const [x, y] = pixel(paths[id][0].points[1])
      b.style.left = x + 'px'
      b.style.top = y + 'px'
    }
  }
  return {
    update,
    leave() {
      panel.classList.remove('settled')
      solo('all')
      current = null
    },
  }
}
