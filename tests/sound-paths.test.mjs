import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from '../public/vendor/three.module.min.js'
import { guitar, seats } from '../public/room.js'
import { cameraRig } from '../public/live/camera.js'

const source = new T.Vector3(...guitar)
const eyes = Object.values(seats).map((s) => new T.Vector3(...s.eye))
const walls = [
  ['x', -5.9],
  ['x', 5.9],
  ['z', -3.85],
  ['z', 11.5],
]
// Reflect the listener this time. Each path turns where the ray to
// this virtual ear intersects its wall.
const hits = eyes.flatMap((eye) =>
  walls.map(([axis, d]) => {
    const mirror = eye.clone()
    mirror[axis] = 2 * d - eye[axis]
    return source.clone().lerp(mirror, (d - source[axis]) / (mirror[axis] - source[axis]))
  }),
)

// Full screen, height above ticket, then the CSS window between the
// navigation, sound controls and playback row after performing a duet.
const windows = [
  [320, 568, 380, 0, 131, 320, 179],
  [320, 568, 370, 0, 147, 320, 153],
  [390, 844, 612, 0, 176, 390, 366],
  [568, 320, 210, 204, 47, 160, 163],
  [844, 390, 280, 211, 47, 422, 233],
  [1440, 900, 697, 0, 70, 1440, 541],
]
function frame([w, h, stageHeight, left, top, width, height], dx, dy, zoom) {
  const field = { offsetLeft: left, offsetTop: top, clientWidth: width, clientHeight: height }
  const stage = {
    clientWidth: w,
    clientHeight: stageHeight,
    parentElement: { clientHeight: h },
    querySelector: () => field,
  }
  const cam = new T.PerspectiveCamera(36, w / h, 0.05, 38)
  const rig = cameraRig(cam, stage, null, { matches: true })
  rig.to('trace')
  rig.drag(dx, dy)
  rig.zoom(zoom)
  rig.update(performance.now())
  function project(point) {
    const p = point.clone().project(cam)
    return new T.Vector2(((1 + p.x) * w) / 2 - left, ((1 - p.y) * h) / 2 - top)
  }
  const margin = (p) => Math.min(p.x, p.y, width - p.x, height - p.y)
  return { margin, project }
}

test('Sound paths fits both seats and all eight wall reflections inside the available space', () => {
  for (const size of windows) {
    const { margin, project } = frame(size, 0, 0, 1)
    for (const point of [source, ...hits])
      assert.ok(margin(project(point)) >= 9, 'Cropped reflection in ' + size)
  }
})

test('dragging and zooming preserve the source and both 46px listening buttons', () => {
  for (const size of windows) {
    for (const x of [-1, -0.2, 0, 0.22, 1])
      for (const y of [-1, 0, 1])
        for (const scale of [0.4, 1, 1.5]) {
          const { margin, project } = frame(size, x, y, scale)
          const [a, b] = eyes.map(project)
          assert.ok(Math.min(margin(a), margin(b)) >= 23, 'Controls over seat in ' + size)
          assert.ok(a.distanceTo(b) > 52, 'Merged seats in ' + size)
          assert.ok(margin(project(source)) >= 11, 'Missing guitar in ' + size)
        }
  }
})
