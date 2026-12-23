import * as T from '../vendor/three.module.min.js'
import { seats } from '../room.js'
import { traceView } from './trace.js'
const { sin, cos, atan2, hypot, exp, log, max, min, PI } = Math
const mix = (a, b, u) => a + (b - a) * u
const { clamp, smoothstep } = T.MathUtils

// Envelope of the peineta, hair and bun over the whole recital. A fixed
// envelope avoids having the camera counteract the movement of her head.
const crown = [
  [2.229, -0.04, 0.14, 0.13],
  [2.17, -0.021, 0.16, 0.18],
  [2.111, -0.036, 0.164, 0.216],
]
function headroom([x, y, z, r, az, el]) {
  const a = sin(az),
    b = cos(az),
    u = sin(el),
    v = cos(el)
  let top = 0
  for (const [h, d, w, l] of crown) {
    const away = -x * a + (d - z) * b
    const span = hypot(a * w, b * l)
    for (const side of [-1, 1]) {
      const along = away + side * span
      const depth = (h - y) * u + along * v
      top = max(top, (r * ((h - y) * v - along * u)) / (r - depth))
    }
  }
  return top
}

// Extreme points of the comb, chin and face across the recital, in metres.
// Use a fixed silhouette so Elena can lean into the shot without the camera
// tracking each intake of breath. Pinching brings the eyes into the same space.
const outline = [
  [-0.023, 2.205, -0.185],
  [0.057, 2.195, 0.076],
  [0.09, 2.191, -0.151],
  [-0.031, 2.199, 0.049],
  [0.028, 2.225, -0.042],
  [-0.077, 2.188, -0.179],
  [0.044, 2.215, -0.141],
  [-0.038, 2.221, -0.116],
  [-0.032, 2.224, -0.061],
  [0.022, 2.204, 0.066],
  [0.033, 2.198, -0.184],
  [0.003, 2.219, -0.149],
  [-0.031, 1.909, 0.131],
  [-0.012, 1.87, 0.067],
  [0.069, 1.971, 0.115],
  [0.027, 1.995, 0.164],
  [-0.037, 1.99, 0.169],
  [0.035, 1.946, 0.135],
  [0.019, 1.887, 0.076],
  [-0.072, 1.948, 0.108],
  [-0.099, 2.19, -0.06],
  [0.113, 2.18, -0.133],
  [0.01, 2.227, -0.054],
  [-0.106, 2.165, -0.171],
  [0.12, 2.186, -0.073],
  [0.103, 2.163, 0.083],
  [-0.017, 2.086, 0.156],
  [-0.01, 2.021, -0.255],
  [0.133, 1.995, 0.004],
  [-0.147, 2.031, -0.136],
  [0.053, 1.894, 0.005],
  [0.088, 2.007, -0.186],
  [-0.039, 1.966, -0.206],
  [0.019, 1.887, 0.076],
  [-0.081, 1.96, 0.101],
  [0.111, 1.962, -0.044],
  [0.064, 1.98, -0.186],
  [-0.069, 1.916, -0.007],
]
const expression = [
  [-0.08, 2.048, -0.004],
  [0.105, 2.021, 0.005],
  [0.037, 2.044, 0.028],
  [0.045, 2.048, -0.007],
  [0.066, 2.045, 0.007],
  [-0.035, 2.052, 0.014],
  [-0.031, 1.91, 0.132],
  [0.11, 1.964, 0.041],
  [-0.015, 1.883, 0.086],
  [0.028, 1.941, 0.135],
  [0.02, 1.889, 0.079],
  [-0.075, 1.951, 0.106],
  [-0.003, 1.967, 0.148],
]
function framePlayer(shot, stage, rows, scale = 1) {
  if (!rows?.length) return shot
  const h = stage.clientHeight
  const origin = stage.getBoundingClientRect().top
  let ceiling = 0,
    sill = h
  for (const el of rows) {
    const rect = el.getBoundingClientRect()
    if (!rect.height) continue
    if (rect.top - origin < h * 0.45) ceiling = max(ceiling, rect.bottom - origin)
    else sill = min(sill, rect.top - origin)
  }
  const gap = clamp(0.018 * h, 7, 23)
  const start = (ceiling + gap) / h,
    end = (sill - gap) / h
  const [x, y, z, r, az, el] = shot
  const a = sin(az),
    b = cos(az),
    u = sin(el),
    v = cos(el)
  function span(points) {
    let top = 0,
      bottom = 0
    for (const [i, j, k] of points) {
      const along = (i - x) * a + (k - z) * b
      const depth = (j - y) * u + along * v
      const p = (r * ((j - y) * v - along * u)) / (r - depth)
      top = max(top, p)
      bottom = max(bottom, -p)
    }
    return [top + 0.01, bottom + 0.01]
  }
  const [top, bottom] = span(outline)
  const q = clamp((1 - scale) / 0.51, 0, 1)
  const [brow, lip] = q ? span(expression) : [top, bottom]
  const high = mix(top, brow, q)
  const low = mix(bottom, lip, q)
  shot[6] = max(shot[6], (high + low) / max(0.32, end - start))
  const minY = start + high / shot[6],
    maxY = end - low / shot[6]
  const aim = mix(shot[9], 0.34, q)
  // A small shoulder at either limit avoids a hitch during a drag.
  const soften = (d) => 0.5 * (d + Math.hypot(d, 0.014))
  shot[9] = minY + soften(aim - minY) - soften(aim - maxY)
  return shot
}

// A shot uses an orbit centre, radius, azimuth, elevation, film height, roll,
// two compositional offsets and an iris. Animate logarithmic distances to keep a hand
// the same apparent speed in the stalls and ten centimetres from the lens.
export function cameraRig(cam, stage, instrument, reduced) {
  let frame,
    start,
    winding = 0,
    since = 0,
    duration = 0,
    seat = 'F9',
    mode = 'seat'
  let yaw = 0,
    pitch = 0,
    scale = 1,
    progress = 1,
    focus = 'wide'
  const target = new T.Vector3(),
    axis = new T.Vector3()
  const narrow = () => stage.clientWidth <= 780 && stage.clientWidth < stage.clientHeight
  const titles = stage.querySelectorAll?.('h1,.date,#original')
  const masthead = stage.querySelectorAll?.('header,.modes')
  const frameRows = stage.querySelectorAll?.('header,.modes,#lenses,.transport,#original')
  function clearHead(shot, rows) {
    if (!rows?.length) return shot
    const h = stage.clientHeight
    const origin = stage.getBoundingClientRect().top
    let top = 0
    for (const row of rows) {
      const box = row.getBoundingClientRect()
      if (box.height && box.top - origin < h * 0.45) top = max(top, box.bottom - origin)
    }
    if (!top) return shot
    const gap = (top + clamp(h * 0.022, 9, 24)) / h
    const extent = headroom(shot)
    shot[6] = max(shot[6], extent / max(0.3, 0.664 - gap))
    const margin = gap + extent / shot[6] - shot[9]
    // Ease into the optical shift when a drag approaches the title.
    shot[9] += 0.5 * (margin + Math.sqrt(margin * margin + 0.000144))
    return shot
  }
  function composition() {
    const h = stage.clientHeight,
      w = stage.clientWidth
    const a = w / h,
      phone =
        (w <= 780 && w <= stage.parentElement.clientHeight) ||
        w * 1.25 <= stage.parentElement.clientHeight,
      front = seat === 'A3'
    if (mode === 'strings') {
      const p = instrument.position
      const offset = w < h ? 0.524 : mix(0.494, 0.524, smoothstep(h, 342, 529))
      return [
        p.x,
        p.y,
        p.z + 0.016,
        0.225,
        0,
        0,
        0.129,
        PI / 2 + instrument.rotation.z,
        0.5,
        offset,
      ]
    }
    if (mode === 'trace') return traceView(stage, yaw, pitch, scale)
    if (mode === 'orbit' && focus === 'portrait')
      return framePlayer(
        [0, 2.028, 0.016, 0.74 * scale, yaw, pitch, max(0.438, 0.326 / a) * scale, 0, 0.5, 0.5],
        stage,
        frameRows,
        scale,
      )
    if (mode === 'orbit' && focus !== 'wide') {
      const right = focus === 'bridge'
      const { phraseY = 0.293, positionY = 0.293, pickY = 0 } = instrument.userData
      const detail = smoothstep(1 - scale, 0, 0.51)
      const glide = mix(0.293, phraseY, reduced.matches ? 0.44 : 0.687)
      const y = right ? -0.061 + 0.66 * pickY : mix(glide, positionY, detail * 0.91)
      // The shorter pan in reduced motion needs room for the little finger at the heel.
      const width = right ? 0.213 : reduced.matches && narrow() ? 0.286 : 0.244
      const p = instrument.localToWorld(
        new T.Vector3(right ? -0.024 : 0.027, y, right ? 0.038 : 0.024),
      )
      return [
        p.x,
        p.y,
        p.z,
        (!right && narrow() ? 0.66 : 0.575) * scale,
        yaw,
        pitch,
        max(right ? 0.24 : 0.256, width / a) * scale,
        0,
        0.5,
        phone ? 0.524 : 0.468,
      ]
    }
    if (mode === 'orbit') {
      const detail = smoothstep(1 - scale, 0, 0.52)
      // With the neck pointing across a narrow screen, split the space
      // between the headstock and the elbow. Ease back to the original
      // axis for a close inspection of the player.
      const centre = smoothstep(1 / a, 1.2, 1.48) * (1 - detail)
      return framePlayer(
        [
          -0.01 + 0.026 * centre,
          1.68 + 0.174 * detail,
          0.05 - 0.053 * detail,
          1.76 * scale,
          yaw,
          pitch,
          max(1.55, (1.205 - 0.095 * detail) / a) * scale,
          0,
          0.5,
          0.51,
        ],
        stage,
        frameRows,
      )
    }
    const [x, y, z] = seats[seat].eye
    const height = front ? 1.61 : 1.58
    const view = [
      0,
      height,
      0,
      hypot(x, y - height, z),
      atan2(x, z),
      atan2(y - height, hypot(x, z)),
      phone ? (front ? max(h < 470 ? 2.95 : 2.39, 1.27 / a) : 3.96) : front ? 1.93 : 3.92,
      0,
      phone ? 0.5 : front ? 0.672 : 0.624,
      phone ? (front ? (h < 470 ? 0.56 : 0.558) : 0.572) : 0.516,
    ]
    return clearHead(view, phone ? titles : masthead)
  }
  function shot() {
    const dest = composition(),
      radius = dest[3],
      f = stage.clientHeight / stage.parentElement.clientHeight
    dest[4] += winding
    dest[6] /= f
    dest[9] *= f
    // Carry aperture with the shot, including when a move is interrupted.
    dest.push(
      mode === 'trace'
        ? 0
        : mode === 'strings'
          ? 1.4
          : 7.4 - 1.8 * smoothstep(radius, 1.8, 2.14) - 0.75 * smoothstep(radius, 4.5, 5.5),
    )
    return dest
  }
  function to(next, id = seat, detail = 'wide') {
    focus = detail
    const old = mode
    mode = next
    seat = id
    yaw = mode === 'orbit' ? frame?.[4] || 0 : 0
    pitch = mode === 'orbit' ? 0.105 : 0
    scale = 1
    if (next === 'orbit' && detail === 'neck') {
      // Look just over the knuckles so each pad clears its neighbour during the climb.
      // Pick the angle once on entry. A resize or a shift of the hand never steers a drag.
      const portrait = narrow()
      yaw = portrait ? -0.185 : -0.338
      pitch = portrait ? 0.285 : 0.18
    } else if (next === 'orbit' && detail !== 'wide') {
      yaw = detail === 'bridge' ? 0.84 : -0.5
      pitch = detail === 'bridge' ? -0.16 : -0.142
    }
    start = frame?.slice()
    // Pick the short way round once. A drag during travel may cross ±π.
    const turn = 2 * PI
    winding = start ? Math.round((start[4] - composition()[4]) / turn) * turn : 0
    since = performance.now()
    duration =
      reduced.matches || !start || old === 'dedication' || mode === 'dedication'
        ? 0
        : old === 'seat' && mode === 'seat'
          ? 975
          : old === 'trace' || mode === 'trace'
            ? 1520
            : 1140
    progress = duration ? 0 : 1
  }
  function update(ms) {
    const dest = shot()
    progress = duration ? clamp((ms - since) / duration, 0, 1) : 1
    const u = progress ** 3 * (10 + progress * (-15 + 6 * progress))
    if (u === 1) frame = dest
    else {
      frame = dest.map((d, i) =>
        i === 3 || i === 6 ? exp(mix(log(start[i]), log(d), u)) : mix(start[i], d, u),
      )
      const mid = sin(u * PI)
      const close = 1 - smoothstep(max(start[3], dest[3]), 2.15, 2.8)
      const arc = smoothstep(Math.abs(start[4] - dest[4]), 0.8, 1.8)
      frame[3] += 0.77 * mid * close * arc
      const peak = max(start[5], dest[5])
      const lift = mix(0.105, 0.035, smoothstep(peak, 0.62, 0.86))
      frame[5] += mid * min(lift, PI / 2 - 0.02 - peak)
    }
    const [x, y, z, r, az, el, h, roll, cx, cy, iris] = frame
    target.set(x, y, z)
    cam.position
      .set(sin(az) * cos(el), sin(el), cos(az) * cos(el))
      .multiplyScalar(r)
      .add(target)
    cam.userData.focus = r
    cam.userData.iris = iris
    cam.up.set(0, 1, 0)
    cam.lookAt(target)
    cam.rotateZ(roll)
    cam.fov = (360 / PI) * Math.atan(h / (2 * r))
    cam.near = min(0.14, r * 0.059)
    cam.setViewOffset(cam.aspect, 1, (0.5 - cx) * cam.aspect, 0.5 - cy, cam.aspect, 1)
    cam.updateMatrixWorld()
    axis.set(0, 0, 0).unproject(cam).sub(cam.position).normalize()
    return [cam.position.toArray(), axis.multiplyScalar(r).add(cam.position).toArray()]
  }
  function drag(dx, dy) {
    if (mode === 'orbit') {
      yaw -= dx * (focus === 'wide' ? 4.9 : 2.3)
      if (focus !== 'wide') yaw = clamp(yaw, -1, 1)
      pitch = clamp(pitch + dy * 2.75, -0.33, 1.02)
    }
    if (mode === 'trace') {
      yaw = clamp(yaw - dx * 2.1, -0.72, 0.72)
      pitch = clamp(pitch + dy * 1.2, -0.37, 0.42)
    }
  }
  function zoom(k) {
    scale = clamp(scale * k, mode === 'trace' ? 0.55 : 0.49, mode === 'trace' ? 1.28 : 1.22)
  }
  return {
    to,
    update,
    drag,
    zoom,
    get arriving() {
      return progress < 1
    },
    get high() {
      return cam.position.y > 2.23 && frame[3] > 5.2
    },
  }
}
