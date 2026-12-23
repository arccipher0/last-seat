import assert from 'node:assert/strict'
import test from 'node:test'
import { Line3, Raycaster, Triangle, Vector3 } from '../public/vendor/three.module.min.js'
import { instrument } from './instrument-rig.mjs'
import { compile, sample } from '../public/live/fingering.js'
import { notes } from '../public/live/score.js'
import {
  fretY,
  nutY,
  nutZ,
  saddleZ,
  crownZ,
  boardZ,
  sections,
  stringRadius,
  stringX,
} from '../public/live/action.js'
import { winding, peghead } from '../public/live/headstock.js'

const guitar = instrument()
const rig = guitar.userData
const eps = 1e-7
const bounds = (m) => {
  m.geometry.computeBoundingBox()
  return m.geometry.boundingBox
}
const mesh = (name) => guitar.children.find((m) => m.material?.name === name)
const wire = bounds(mesh('Fret wire'))
const position = (s) => rig.strings[s].mesh.geometry.attributes.position
test('all six courses pass through the slots, clear adjacent rollers and wind on their own', () => {
  const shell = mesh('Slotted peghead').geometry
  const { position } = (shell.index ? shell.toNonIndexed() : shell).attributes
  const triangles = []
  for (let i = 0; i < position.count; i += 3) {
    const tri = new Triangle(
      ...[0, 1, 2].map((j) => new Vector3().fromBufferAttribute(position, i + j)),
    )
    triangles.push({
      tri,
      low: Math.min(tri.a.y, tri.b.y, tri.c.y),
      high: Math.max(tri.a.y, tri.b.y, tri.c.y),
    })
  }
  const rollers = [],
    pearl = {}
  peghead(
    () => {},
    (a, b, r, m) => {
      if (m === pearl) rollers.push({ axis: new Line3(new Vector3(...a), new Vector3(...b)), r })
    },
    { pearl },
  )
  assert.equal(rollers.length, 6)
  const temp = new Vector3(),
    p = new Vector3()
  for (let s = 0; s < 6; s++) {
    const radius = stringRadius(s),
      { start, coil } = winding(s)
    assert.deepEqual(start, [stringX(s, nutY), nutY, nutZ + radius])
    const bearing = rollers[s < 3 ? s : 8 - s]
    const run = new Line3(new Vector3(...start), coil.getPoint(0))
    const gap = ({ axis, r }) => axis.closestPointToPoint(p, true, temp).distanceTo(p) - radius - r
    // The gap to the wood has to exceed half a sample interval, even on the bevel.
    for (const curve of [run, coil]) {
      const steps = 384
      const interval = (curve === run ? run.distance() : coil.getLength()) / steps
      let wood = Infinity,
        neighbour = Infinity
      for (let i = 0; i <= steps; i++) {
        if (curve === run) run.at(i / steps, p)
        else coil.getPoint(i / steps, p)
        const d = gap(bearing)
        assert.ok(curve === coil ? Math.abs(d) < eps : d >= -eps)
        for (const roller of rollers)
          if (roller !== bearing) neighbour = Math.min(neighbour, gap(roller))
        for (const { tri, low, high } of triangles) {
          if (p.y < low - 0.002 || p.y > high + 0.002) continue
          wood = Math.min(wood, tri.closestPointToPoint(p, temp).distanceTo(p) - radius)
        }
      }
      assert.ok(wood > interval * 0.5 + 0.00042, 'wood ' + s + ' gap ' + wood)
      assert.ok(neighbour > interval * 0.5, 'roller ' + s + ' gap ' + neighbour)
    }
  }
})
function underside(s, ring) {
  const p = position(s)
  let min = Infinity
  for (let j = ring * 9; j < ring * 9 + 9; j++) min = Math.min(min, p.getZ(j))
  return min
}
test('the entire fret wire sits over ebony and the neck stays below its gluing surface', () => {
  const board = bounds(mesh('Ebony'))
  assert.ok(board.min.y <= wire.min.y && board.max.y >= wire.max.y)
  assert.ok(Math.abs(wire.max.z - crownZ) < eps)
  assert.ok(Math.abs(board.max.z - boardZ) < eps)
  const rose = guitar.children.find((m) => m.material?.color?.getHex() === 0x572116)
  const ray = new Raycaster(new Vector3(), new Vector3(0, 0, -1))
  for (let y = 0.18; y < 0.47; y += 0.01)
    for (let x = -0.024; x <= 0.024; x += 0.004) {
      ray.ray.origin.set(x, y, 0.03)
      const top = ray.intersectObject(rose)[0]?.point.z
      assert.ok(Math.abs(top - board.min.z) < 0.0002, `neck at ${x},${y}: ${top}`)
    }
})
test('six gauges meet all nineteen crowns and stay clear between them', () => {
  for (let f = 0; f <= 19; f++)
    for (const pressure of [0.2, 0.67, 1]) {
      rig.stops = Array.from({ length: 6 }, (_, s) => ({ s, f, pressure }))
      rig.animate([], 0, false, null, -1, null)
      for (let s = 0; s < 6; s++) {
        const p = position(s)
        assert.ok(Math.abs(underside(s, 0) - nutZ) < eps)
        assert.ok(Math.abs(underside(s, sections.length - 1) - saddleZ) < eps)
        for (let n = 1; n <= 19; n++) {
          const index = sections.indexOf(fretY(n))
          assert.ok(Math.abs(p.getY(index * 9) - fretY(n)) < eps)
          const gap = underside(s, index) - wire.max.z
          assert.ok(n === f && pressure === 1 ? Math.abs(gap) < eps : gap > eps)
        }
      }
    }
})
test('strings clear the crowns through every attack, loaded stroke and release', () => {
  const chart = compile(notes)
  for (const { t } of notes)
    for (const dt of [-0.022, 0, 0.002, 0.012, 0.041]) {
      const time = t + dt
      const { contacts, stops, releases, damping } = sample(chart, time)
      Object.assign(rig, { contacts, stops, releases, damping })
      rig.animate(releases, time, true, null, -1, null)
      for (let s = 0; s < 6; s++) {
        const p = position(s)
        let min = Infinity
        for (let i = 0; i < p.count; i++) min = Math.min(min, p.getZ(i))
        assert.ok(min >= wire.max.z - eps, `string ${s} at ${time}s`)
      }
    }
})
test('releasing a note starts exactly at the loaded shape on both axes', () => {
  const chart = compile(notes)
  for (const n of notes) {
    const { contacts, stops, releases, damping } = sample(chart, n.t)
    Object.assign(rig, { contacts, stops, releases, damping })
    rig.animate(releases, n.t, true, null, -1, null)
    const before = position(n.s).array.slice()
    rig.contacts = []
    rig.animate(releases, n.t, true, null, -1, null)
    const after = position(n.s).array
    let err = 0
    for (let i = 0; i < after.length; i++) err = Math.max(err, Math.abs(before[i] - after[i]))
    assert.ok(err < eps, `release jump on string ${n.s} at ${n.t}s: ${err}`)
  }
})
