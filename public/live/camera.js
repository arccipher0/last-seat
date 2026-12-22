import * as T from '../vendor/three.module.min.js'
import { seats } from '../room.js'
const { sin, cos, atan2, hypot, exp, log, max, min, PI } = Math
const mix = (a, b, u) => a + (b - a) * u
const clamp = T.MathUtils.clamp
// A shot uses an orbit centre, radius, azimuth, elevation, film height, roll
// and two compositional offsets. Animate logarithmic distances to keep a hand
// the same apparent speed in the stalls and ten centimetres from the lens.
export function cameraRig(cam, stage, instrument, reduced) {
  let frame,
    start,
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
  function composition() {
    const h = stage.clientHeight,
      w = stage.clientWidth
    const a = w / h,
      phone = (w <= 780 && w < h * 1.04) || w * 1.25 < stage.parentElement.clientHeight,
      front = seat === 'A3'
    if (mode === 'strings') {
      const p = instrument.position
      return [p.x, p.y, p.z + 0.016, 0.225, 0, 0, 0.129, PI / 2 + instrument.rotation.z, 0.5, 0.524]
    }
    if (mode === 'trace')
      return [
        0,
        0.6,
        4.16,
        13.8,
        yaw,
        1.12 + pitch,
        max(15.5, 14.8 / a) * scale,
        0,
        0.5,
        phone ? 0.552 : 0.48,
      ]
    if (mode === 'orbit' && focus === 'portrait')
      return [0, 2.028, 0.016, 0.74 * scale, yaw, pitch, max(0.438, 0.326 / a) * scale, 0, 0.5, 0.5]
    if (mode === 'orbit' && focus !== 'wide') {
      const right = focus === 'bridge'
      const p = instrument.localToWorld(new T.Vector3(0, right ? -0.04 : 0.293, 0.017))
      return [
        p.x,
        p.y,
        p.z,
        0.66 * scale,
        yaw,
        pitch,
        max(0.37, (right ? 0.245 : 0.368) / a) * scale,
        0,
        0.5,
        0.524,
      ]
    }
    if (mode === 'orbit')
      return [
        -0.01,
        1.68,
        0.05,
        1.76 * scale,
        yaw,
        pitch,
        max(1.55, 1.11 / a) * scale,
        0,
        0.5,
        0.51,
      ]
    const [x, y, z] = seats[seat].eye
    const height = front ? 1.61 : 1.58
    return [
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
  }
  function shot() {
    const dest = composition(),
      f = stage.clientHeight / stage.parentElement.clientHeight
    dest[6] /= f
    dest[9] *= f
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
    if (next === 'orbit' && detail !== 'wide') {
      yaw = detail === 'bridge' ? 0.54 : -0.5
      pitch = detail === 'portrait' ? -0.142 : 0.18
    }
    start = frame?.slice()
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
      const turn = start[4] - dest[4]
      dest[4] += Math.round(turn / (PI * 2)) * PI * 2
      frame = dest.map((d, i) =>
        i === 3 || i === 6 ? exp(mix(log(start[i]), log(d), u)) : mix(start[i], d, u),
      )
      const mid = sin(u * PI)
      if (start[3] < 2.5 && dest[3] < 2.5 && Math.abs(start[4] - dest[4]) > 1.3)
        frame[3] += 0.77 * mid
      frame[5] += mid * (start[5] > 0.74 || dest[5] > 0.74 ? 0.035 : 0.105)
    }
    const [x, y, z, r, az, el, h, roll, cx, cy] = frame
    target.set(x, y, z)
    cam.position
      .set(sin(az) * cos(el), sin(el), cos(az) * cos(el))
      .multiplyScalar(r)
      .add(target)
    cam.userData.focus = r
    cam.userData.iris =
      mode === 'trace' ? 0 : mode === 'strings' ? 1.4 : r > 5 ? 4.85 : r > 2 ? 5.6 : 7.4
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
