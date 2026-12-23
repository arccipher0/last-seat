import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Raycaster,
  Vector3,
  PerspectiveCamera,
  Object3D,
} from '../public/vendor/three.module.min.js'
import { cutRose } from '../public/live/rose.js'
import { filmCamera } from '../public/live/dedication.js'
import { dedicationSeat, page } from '../public/live/letter.js'

const { rose } = cutRose()
rose.updateMatrixWorld(true)
const bloom = rose.getObjectByName('Carmine bloom')
const fromBud = (x, y, z) => new Vector3(x, y, z).applyMatrix4(bloom.matrixWorld)

test('the whole stem tip ends inside the green receptacle under the rose', () => {
  const stem = rose.getObjectByName('Stem')
  const base = bloom.getObjectByName('Receptacle')
  const { position } = stem.geometry.attributes
  const { radialSegments } = stem.geometry.parameters
  const tip = new Vector3()
  for (let i = position.count - radialSegments - 1; i < position.count; i++) {
    tip.fromBufferAttribute(position, i).applyMatrix4(stem.matrixWorld)
    assert.ok(bloom.worldToLocal(tip.clone()).y < 0)
    assert.ok(base.worldToLocal(tip).length() < base.geometry.parameters.radius)
  }
})

test('only red folds or the closed heart can show through the centre of the A4 rose', () => {
  const ray = new Raycaster()
  // Look through the core and between neighbouring whorls, at up to 60 degrees off-axis.
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    for (const tilt of [0, Math.PI / 6, Math.PI / 3]) {
      const r = 0.2 * Math.sin(tilt)
      const eye = fromBud(r * Math.sin(a), 0.2 * Math.cos(tilt), r * Math.cos(a))
      for (const offset of [-0.017, 0, 0.017]) {
        const target = fromBud(offset * Math.cos(a), 0.023, -offset * Math.sin(a))
        ray.set(eye, target.sub(eye).normalize())
        const [hit] = ray.intersectObject(rose)
        assert.ok(hit)
        assert.ok(['Rose petals', 'Wine heart'].includes(hit.object.name), hit.object.name)
      }
    }
  }
})

test('the film sees petals at the core from the entire approach to A4', () => {
  const seat = dedicationSeat(),
    { rose: flower } = cutRose()
  seat.add(flower)
  seat.updateMatrixWorld(true)
  const camera = new PerspectiveCamera(40, 16 / 9, 0.03, 38),
    move = filmCamera(camera)
  const petals = flower.getObjectByName('Carmine bloom')
  const ray = new Raycaster()
  for (let j = 0; j < 120; j++) {
    move(43.49 + (9.819 * j) / 119)
    for (const [u, v] of [
      [0, 0],
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ]) {
      const centre = petals.localToWorld(new Vector3(0.017 * u, 0.023, 0.017 * v))
      ray.set(camera.position, centre.sub(camera.position).normalize())
      const [hit] = ray.intersectObject(flower)
      assert.ok(['Rose petals', 'Wine heart'].includes(hit?.object.name))
    }
  }
})

test('the paper fits throughout and the number has time to register', () => {
  const seat = dedicationSeat(),
    card = new Object3D()
  card.position.set(page.x, 0.008, page.z)
  card.rotation.y = page.yaw
  seat.add(card)
  const rim = seat.localToWorld(
    new Vector3(0, 0.234 + 0.052 * Math.cos(-0.34), -0.158 + 0.052 * Math.sin(-0.34)),
  )
  const corners = [-1, 1].flatMap((x) =>
    [-1, 1].map((y) =>
      card.localToWorld(new Vector3((x * page.width) / 2, 0, (y * page.depth) / 2)),
    ),
  )
  for (const aspect of [0.4, 0.462, 0.5634, 0.7, 0.8, 0.85, 0.934, 1, 1.6, 16 / 9, 2.18]) {
    const camera = new PerspectiveCamera(40, aspect, 0.03, 38),
      move = filmCamera(camera)
    for (const still of [true, false]) {
      for (let i = 0; i < 120; i++) {
        const t = 43.49 + (9.819 * i) / 119
        move(t, still)
        for (const c of corners) {
          const p = c.clone().project(camera)
          assert.ok(Math.max(Math.abs(p.x), Math.abs(p.y)) < 0.9, `page ${aspect} at ${t}`)
        }
        if (still || t < 45.34 || aspect <= 0.82) {
          assert.ok(rim.clone().project(camera).y < 0.99, `badge ${aspect} at ${t}`)
        }
      }
    }
  }
})
