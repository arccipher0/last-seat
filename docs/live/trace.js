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
export function trace({ stage, cam, select, music }) {
  const panel = document.querySelector('#rays')
  panel.innerHTML =
    '<canvas aria-hidden="true"></canvas><div class="solo">' +
    ['Full mix', 'Direct', 'Room']
      .map(
        (text, i) =>
          '<button data-part="' + ['all', 'direct', 'room'][i] + '">' + text + '</button>',
      )
      .join('') +
    '</div><span id="pathCaption"></span>'
  const canvas = panel.firstElementChild,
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
    paths = {}
  for (const seat of ['A3', 'F9']) {
    const b = document.createElement('button')
    b.className = 'listener'
    b.textContent = seat
    panel.appendChild(b)
    b.onclick = () => select(seat)
    markers[seat] = b
    paths[seat] = routes(seat)
  }
  const p = new T.Vector3(),
    v = new T.Vector3()
  let w, h
  function pixel(pt) {
    p.copy(pt).project(cam)
    return [((p.x + 1) * w) / 2, ((1 - p.y) * stage.parentElement.clientHeight) / 2]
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
      document.querySelector('#pathCaption').textContent = 'Animation at 1/20 speed'
      for (const [id, b] of Object.entries(markers)) {
        b.setAttribute('aria-pressed', id === seat)
        b.disabled = document.querySelector('[data-seat="' + id + '"]').disabled
      }
    }
    panel.classList.toggle('settled', !moving)
    if (moving) return
    w = stage.clientWidth
    h = stage.clientHeight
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
