import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from '../public/vendor/three.module.min.js'
import { cameraRig } from '../public/live/camera.js'
import { createPlayer } from '../public/live/player.js'
import { notes } from '../public/live/score.js'

function fretboard(guitar, width, height, reduced) {
  const stage = {
    clientWidth: width,
    clientHeight: height,
    parentElement: { clientHeight: height },
  }
  const cam = new T.PerspectiveCamera(36, width / height, 0.05, 38)
  const rig = cameraRig(cam, stage, guitar, { matches: reduced })
  rig.to('orbit')
  rig.update(performance.now())
  rig.to('orbit', 'F9', 'neck')
  const settle = () => rig.update(performance.now() + 2000)
  settle()
  return { stage, cam, rig, settle }
}

test('portrait Fretboard keeps the reaching hand in frame and the climbing fingertips apart', () => {
  const scene = new T.Scene()
  const guitar = new T.Group()
  scene.add(guitar)
  const player = createPlayer(scene, guitar)
  const pads = scene.getObjectByName('Finger pads')
  const joints = scene.getObjectByName('Inset knuckles')
  const matrix = new T.Matrix4()
  const lenses = [
    fretboard(guitar, 320, 568, false),
    fretboard(guitar, 390, 844, true),
    fretboard(guitar, 390, 844, false),
    fretboard(guitar, 515, 780, false),
  ]
  function check(t, climb) {
    player.update(t, true, notes, t, null)
    for (const { stage, cam, settle } of lenses) {
      settle()
      const w = stage.clientWidth
      const label = `${w}px, ${t.toFixed(3)}s`
      function project(mesh, index) {
        mesh.getMatrixAt(index, matrix)
        const radius = new T.Vector3().setFromMatrixColumn(matrix, 0).length()
        const p = new T.Vector3().setFromMatrixPosition(matrix)
        p.applyMatrix4(guitar.matrixWorld).applyMatrix4(cam.matrixWorldInverse)
        const r = (radius * w * cam.projectionMatrix.elements[0]) / (-2 * p.z)
        p.applyMatrix4(cam.projectionMatrix)
        p.set(((1 + p.x) * w) / 2, ((1 - p.y) * stage.clientHeight) / 2, 0)
        assert.ok(p.x - r > 0 && p.x + r < w, 'Cropped finger at ' + label)
        return { p, r }
      }
      const fingers = [5, 6, 7, 8].map((i) => [
        project(pads, i),
        project(joints, 2 * i + 1),
        project(joints, 2 * i),
      ])
      for (let i = 1; i < fingers.length; i++) {
        const a = fingers[i - 1][0],
          b = fingers[i][0]
        assert.ok(a.p.distanceTo(b.p) > a.r + b.r, 'Touching pads at ' + label)
      }
      if (!climb) continue
      // Approximate the two outer wooden links as tapered capsules in screen space.
      for (const [i, [pad]] of fingers.entries()) {
        for (const other of [fingers[i - 1], fingers[i + 1]]) {
          if (!other) continue
          for (const [a, b] of [
            [other[0], other[1]],
            [other[1], other[2]],
          ]) {
            const link = new T.Line3(a.p, b.p)
            const u = link.closestPointToPointParameter(pad.p, true)
            const gap = pad.p.distanceTo(link.at(u, new T.Vector3())) - pad.r
            assert.ok(gap >= T.MathUtils.lerp(a.r, b.r, u), 'Hidden fingertip at ' + label)
          }
        }
      }
    }
  }
  // Check projected pad-to-pad clearance for the full minute. Check the
  // adjoining links too during both climbs and the wider reaches.
  for (let i = 0; i < 60 * 60; i++) {
    const t = i / 60
    const wide = (t >= 12.9 && t <= 14.1) || (t >= 15.3 && t <= 16.5) || (t >= 20.32 && t <= 20.73)
    check(t, wide)
  }
  for (const start of [21.45, 39.74]) for (let i = 0; i <= 168; i++) check(start + i / 240, true)
})

test('the Fretboard lens preserves a drag when the phone turns', () => {
  const { stage, cam, rig, settle } = fretboard(new T.Group(), 390, 844, false)
  const initial = cam.quaternion.clone()
  rig.drag(0.1, -0.05)
  settle()
  const dragged = cam.quaternion.clone()
  assert.ok(dragged.angleTo(initial) > 0.2)
  stage.clientWidth = 844
  stage.clientHeight = 390
  stage.parentElement.clientHeight = 390
  cam.aspect = 844 / 390
  settle()
  assert.ok(cam.quaternion.angleTo(dragged) < 1e-6)
})

// Compare the actual outline with the phone controls. Scan support points
// once in head space, then project them through the whole recital at 10 Hz.
test('the portrait clears the comb and chin, including the bow and a landscape phone', () => {
  const scene = new T.Scene(),
    guitar = new T.Group()
  scene.add(guitar)
  const player = createPlayer(scene, guitar)
  const points = player.head.children
    .filter((o) => o.userData.portrait)
    .map((o) => o.geometry.attributes.position)
  const point = new T.Vector3()
  const contour = []
  for (let i = 0; i < 90; i++) {
    const pole = new T.Vector3().setFromSphericalCoords(
      1,
      Math.acos(1 - (2 * (i + 0.5)) / 90),
      i * 2.39996,
    )
    let best = -Infinity
    const keep = new T.Vector3()
    for (const values of points) {
      for (let j = 0; j < values.count; j++) {
        const d = point.fromBufferAttribute(values, j).dot(pole)
        if (d > best) {
          best = d
          keep.copy(point)
        }
      }
    }
    contour.push(keep)
  }
  const eyes = [new T.Vector3(-0.043, -0.011, 0.069), new T.Vector3(0.043, -0.011, 0.069)]
  const tests = []
  for (const [w, h, top, bottom] of [
    [320, 450, 129, 392],
    [375, 636, 169, 558],
    [568, 320, 47, 266],
    [390, 844, 179, 761],
  ]) {
    const rows = [
      [top - 44, top],
      [bottom, bottom + 44],
    ].map(([top, bottom]) => ({ getBoundingClientRect: () => ({ top, bottom, height: 44 }) }))
    const stage = {
      clientWidth: w,
      clientHeight: h,
      parentElement: { clientHeight: h },
      getBoundingClientRect: () => ({ top: 0 }),
      querySelectorAll: () => rows,
    }
    for (const [lens, dx, dy, zoom] of [
      ['portrait', 0, 0, 1],
      ['portrait', 0.185, 0.25, 1],
      ['portrait', -0.55, 0.05, 0.49],
      ['wide', 0.53, 0.367, 0.49],
    ]) {
      const cam = new T.PerspectiveCamera(36, w / h, 0.05, 38)
      const rig = cameraRig(cam, stage, guitar, { matches: true })
      rig.to('orbit', 'F9', lens)
      rig.drag(dx, dy)
      rig.zoom(zoom)
      rig.update(0)
      const matrix = new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
      tests.push({
        w,
        h,
        top,
        bottom,
        lens,
        matrix,
        vertices: zoom < 1 && lens === 'portrait' ? eyes : contour,
      })
    }
  }
  const m = new T.Matrix4()
  for (let i = 0; i <= 600; i++) {
    player.update(i / 10, true, notes, i / 10, null)
    for (const { w, h, top, bottom, lens, matrix, vertices } of tests) {
      m.multiplyMatrices(matrix, player.head.matrixWorld)
      for (const v of vertices) {
        point.copy(v).applyMatrix4(m)
        const y = ((1 - point.y) * h) / 2
        if (y < top + 2 || y > bottom - 2)
          assert.fail(lens + ' behind controls at ' + w + '×' + h + ', ' + i / 10 + 's')
      }
    }
  }
})

test('the Stage entry from either seat holds the headstock and picking elbow on a phone', () => {
  const scene = new T.Scene(),
    guitar = new T.Group()
  scene.add(guitar)
  const player = createPlayer(scene, guitar)
  const elbow = scene.getObjectByName('Picking elbow')
  const stage = { clientWidth: 390, clientHeight: 844, parentElement: { clientHeight: 844 } }
  const views = []
  for (const seat of ['F9', 'A3']) {
    const cam = new T.PerspectiveCamera(36, 390 / 844, 0.05, 38)
    const rig = cameraRig(cam, stage, guitar, { matches: true })
    rig.to('seat', seat)
    rig.update(0)
    rig.to('orbit')
    rig.update(0)
    views.push(cam)
  }
  const p = new T.Vector3()
  for (let i = 0; i <= 600; i++) {
    const t = i / 10
    player.update(t, true, notes, t, null)
    for (const cam of views) {
      p.copy(elbow.position).project(cam)
      assert.ok(p.x > -0.88, 'elbow at ' + t)
      for (const x of [-0.033, 0.033])
        for (const z of [-0.043, -0.018]) {
          p.set(x, 0.642, z).applyMatrix4(guitar.matrixWorld).project(cam)
          assert.ok(p.x < 0.95, 'headstock at ' + t)
        }
    }
  }
})
