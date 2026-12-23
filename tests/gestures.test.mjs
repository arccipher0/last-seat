import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from '../public/vendor/three.module.min.js'
import { cameraRig } from '../public/live/camera.js'
import { stringX } from '../public/live/guitar.js'
import { strings } from '../public/live/strings.js'

const stage = {
  clientHeight: 800,
  clientWidth: 1200,
  parentElement: { clientHeight: 800 },
  querySelector: (selector) =>
    selector === '.rayField'
      ? { clientWidth: 1200, clientHeight: 660, offsetLeft: 0, offsetTop: 65 }
      : null,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 800 }),
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} expected ${b}`)

test('a drag during travel can cross the clearance arc and half turn continuously', (t) => {
  t.mock.method(performance, 'now', () => 0)
  const cam = new T.PerspectiveCamera()
  const rig = cameraRig(cam, stage, new T.Group(), { matches: false })
  rig.update(0)
  rig.to('orbit')
  rig.update(1140)
  rig.to('orbit')
  rig.update(570)
  for (let i = 0; i < 800; i++) {
    const before = cam.position.clone()
    rig.drag(0.001, 0)
    rig.update(570)
    assert.ok(before.distanceTo(cam.position) < 0.01, `jump at drag step ${i}`)
  }
  rig.update(1140)
  near(cam.userData.focus, 1.76)
  near(cam.position.x, -0.01 + 1.76 * Math.sin(Math.atan2(0.34, 8.6) - 4.9 * 0.8) * Math.cos(0.105))
})

test('iris stays continuous through interruptions, zoom, and seat changes', (t) => {
  t.mock.method(performance, 'now', () => 0)
  const cam = new T.PerspectiveCamera()
  const rig = cameraRig(cam, stage, new T.Group(), { matches: false })
  let iris = 4.85
  function sample(ms) {
    rig.update(ms)
    assert.ok(Math.abs(cam.userData.iris - iris) < 0.15)
    iris = cam.userData.iris
  }
  sample(0)
  rig.to('strings')
  for (let ms = 0; ms <= 600; ms += 10) sample(ms)
  for (const [mode, target] of [
    ['trace', 0],
    ['seat', 5.6],
    ['strings', 1.4],
    ['orbit', 7.4],
  ]) {
    rig.to(mode, 'A3')
    for (let ms = 0; ms <= 1520; ms += 10) sample(ms)
    near(iris, target)
  }
  for (let i = 0; i < 120; i++) {
    rig.zoom(1.002)
    sample(1600)
  }
  near(iris, 5.6)
})

test('releasing or cancelling one touch preserves the other string and its bend', (t) => {
  const buttons = Array.from({ length: 6 }, () => ({
    animate() {},
    setAttribute() {},
    classList: { toggle() {} },
  }))
  const panel = {
    querySelectorAll: (s) => (s === '[data-string]' ? buttons : []),
    setAttribute() {},
  }
  const free = { setAttribute() {} }
  globalThis.matchMedia = () => ({ matches: true })
  globalThis.document = { querySelector: (s) => (s === '#free' ? free : panel) }
  t.after(() => {
    delete globalThis.document
    delete globalThis.matchMedia
  })
  const guitar = new T.Group()
  const cam = new T.PerspectiveCamera(36, 1.5)
  cam.position.z = 0.24
  cam.updateMatrixWorld()
  const played = []
  const music = { pluck: (s) => played.push(s) }
  const lesson = strings({ stage, guitar, cam, music })
  free.onclick()
  function pointer(pointerId, course, type = 'pointerup') {
    const p = new T.Vector3(stringX(course, 0), 0, 0.016).project(cam)
    return { pointerId, clientX: 600 * (1 + p.x), clientY: 400, type }
  }
  lesson.down(pointer(1, 0))
  lesson.move(pointer(1, -0.2))
  lesson.down(pointer(2, 4))
  lesson.move(pointer(2, 4.25))
  near(lesson.pull()[0].strength, -0.0022)
  near(lesson.pull()[4].strength, 0.00275)
  lesson.up(pointer(2, 4.25))
  assert.equal(lesson.pull()[4], undefined)
  near(lesson.pull()[0].strength, -0.0022)
  lesson.down(pointer(3, 0))
  lesson.up(pointer(3, 0, 'pointercancel'))
  near(lesson.pull()[0].strength, -0.0022)
  lesson.up(pointer(1, -0.2))
  near(lesson.update(0).manual[0].bend, -0.0022)
  assert.deepEqual(played, [4, 0])
  assert.deepEqual(lesson.pull(), Array(6).fill(undefined))
})
