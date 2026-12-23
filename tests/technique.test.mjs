import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Mesh, Raycaster, Scene, Vector3 } from '../public/vendor/three.module.min.js'
import { fretY, sections, stringRadius, stringX } from '../public/live/action.js'
import { notes, chords, melody } from '../public/live/score.js'
import { compile, sample } from '../public/live/fingering.js'
import { createPlayer } from '../public/live/player.js'
import { instrument } from './instrument-rig.mjs'

const chart = compile(notes)
const scene = new Scene()
const guitar = instrument()
scene.add(guitar)
const rig = guitar.userData
const player = createPlayer(scene, guitar)
const palm = scene.getObjectByName('Fretting palm')
const pads = scene.getObjectByName('Finger pads')
const nails = scene.getObjectByName('Inlaid nails')
const soles = scene.getObjectByName('Index linings')
const links = scene.getObjectByName('Boxwood phalanges')
const hinges = scene.getObjectByName('Inset knuckles')
const m = new Matrix4()
function centre(mesh, i) {
  mesh.getMatrixAt(i, m)
  return new Vector3().setFromMatrixPosition(m)
}
function pose(t) {
  player.update(t, true, notes, t, null)
  return sample(chart, t)
}

// Interpolate the two rings either side of the contact on the actual
// deformed string. Opposite vertices give the centre of each cross section.
function wire(s, y) {
  const p = rig.strings[s].mesh.geometry.attributes.position
  const j = sections.findIndex((top) => top <= y)
  const mix = (sections[j - 1] - y) / (sections[j - 1] - sections[j])
  function ring(k) {
    return new Vector3()
      .fromBufferAttribute(p, k * 9)
      .lerp(new Vector3().fromBufferAttribute(p, k * 9 + 4), 0.5)
  }
  return ring(j - 1).lerp(ring(j), mix)
}
const probe = new Raycaster(new Vector3(), new Vector3(0, 0, 1))
function distanceAt(x, y, mesh, index) {
  const piece = new Mesh(mesh.geometry, mesh.material)
  mesh.getMatrixAt(index, piece.matrixWorld)
  probe.ray.origin.set(x, y, 0.006)
  return probe.intersectObject(piece, false)[0]?.point.z ?? Infinity
}

test('the rendered pad, nail or barré facing meets each loaded string within 0.05 mm', () => {
  assert.equal(chart.order.length, 317)
  for (const n of chart.order) {
    for (const dt of [-0.022, 0]) {
      const t = n.t + dt
      const q = pose(t)
      rig.animate(rig.releases, t, true, null, -1, null)
      const pad = centre(pads, n.lane)
      const { x, y, z } = wire(n.s, pad.y)
      const face = Math.min(distanceAt(x, y, pads, n.lane), distanceAt(x, y, nails, n.lane))
      const gap = face - z - stringRadius(n.s)
      assert.ok(
        Math.abs(pad.x - x) < 0.00004 && Math.abs(gap) < 0.00005,
        'Picking contact at ' +
          t +
          's on string ' +
          n.s +
          ', lateral ' +
          (pad.x - x) * 1000 +
          ' mm, gap ' +
          gap * 1000 +
          ' mm',
      )
      if (dt) continue
      for (const [i, p] of q.slots.entries()) {
        if (p.pressure !== 1) continue
        for (const s of p.hold.courses) {
          const c = wire(s, p.y)
          const wood = distanceAt(c.x, c.y, pads, 5 + i)
          const bearing = p.bar
            ? Math.min(wood, distanceAt(c.x, c.y, soles, 0), distanceAt(c.x, c.y, soles, 1))
            : wood
          const gap = bearing - c.z - stringRadius(s)
          assert.ok(
            Math.abs(gap) < 0.00005,
            'Left finger ' +
              (i + 1) +
              ' on string ' +
              s +
              ' at ' +
              t +
              's, gap ' +
              gap * 1000 +
              ' mm',
          )
        }
      }
    }
  }
})

test('all thirty wooden sections stay rigid through lifts, wide shifts, barrés and the bow', () => {
  const fps = 120
  const lengths = Array.from({ length: 30 }, (_, j) => {
    const i = Math.floor(j / 3)
    const total = [99, 87, 91, 84, 70, 86, 91, 86, 73, 77][i]
    return total * (i === 0 || i === 9 ? [0.44, 0.32, 0.24] : [0.45, 0.32, 0.23])[j % 3]
  })
  const axis = new Vector3(),
    last = [],
    planted = []
  let previousPalm, velocity, previousFocus
  for (let k = 0; k < 60 * fps; k++) {
    const t = k / fps
    const { slots, framing } = pose(t)
    if (k)
      assert.ok(Math.abs(framing - previousFocus) * fps < 0.25, 'Lens raced the palm at ' + t + 's')
    previousFocus = framing
    for (let j = 0; j < 30; j++) {
      links.getMatrixAt(j, m)
      const len = axis.setFromMatrixColumn(m, 1).length() * 1000
      if (Math.abs(len - lengths[j]) > 0.002)
        assert.fail('Section ' + j + ' changed length at ' + t + 's')
    }
    for (let i = 0; i < 10; i++) {
      const tip = centre(pads, i)
      if (last[i]) {
        const speed = tip.distanceTo(last[i]) * fps
        assert.ok(speed < (i < 5 ? 0.55 : 1.05), 'Tip ' + i + ' jumped at ' + t + 's')
      }
      const slot = slots[i - 5]
      if (slot && slot.pressure === 1 && planted[i] === slot.hold)
        assert.ok(
          Math.hypot(tip.x - last[i].x, tip.y - last[i].y) < 1e-7,
          'Planted pad moved at ' + t + 's',
        )
      planted[i] = slot?.pressure === 1 ? slot.hold : null
      last[i] = tip
    }
    if (previousPalm) {
      const next = palm.position.clone().sub(previousPalm).multiplyScalar(fps)
      assert.ok(next.length() < 0.67, 'Fretting palm jumped at ' + t + 's')
      if (velocity)
        assert.ok(next.distanceTo(velocity) * fps < 12, 'Abrupt wrist reversal at ' + t + 's')
      velocity = next
    }
    previousPalm = palm.position.clone()
  }
})

test('the brass flower clears the knuckles and wrist even over the heel', () => {
  const flower = palm.children.find((child) => child.material.metalness > 0.4)
  const buffer = flower.geometry.attributes.position
  const wire = Array.from({ length: buffer.count }, (_, i) =>
    new Vector3().fromBufferAttribute(buffer, i),
  )
  const wrist = scene.getObjectByName('Fretting wrist')
  const arm = new Vector3(),
    d = new Vector3()
  for (const t of [
    0.027, 5.67, 12.08, 13.385, 16.203, 18.459, 22.221, 26.28, 26.925, 34.26, 38.265, 56.1, 59.99,
  ]) {
    pose(t)
    scene.updateMatrixWorld(true)
    const inv = palm.matrix.clone().invert()
    const ball = wrist
      .getWorldPosition(arm)
      .applyMatrix4(guitar.matrixWorld.clone().invert())
      .applyMatrix4(inv)
    for (const p of wire)
      assert.ok(ball.distanceTo(p) > 0.0235, 'Wrist reached the flower at ' + t + 's')
    for (let i = 5; i <= 8; i++) {
      const root = centre(hinges, 20 + i).applyMatrix4(inv)
      const shaft = centre(hinges, i * 2)
        .applyMatrix4(inv)
        .sub(root)
      links.getMatrixAt(i * 3, m)
      const size = d.setFromMatrixColumn(m, 0).length()
      for (const p of wire) {
        const u = d.subVectors(p, root).dot(shaft) / shaft.lengthSq()
        const gap = d.addScaledVector(shaft, -Math.min(1, Math.max(0, u))).length() - size
        assert.ok(gap > 0.0005, 'Knuckle ' + (i - 4) + ' reached the flower at ' + t + 's')
      }
    }
  }
})

test('guide slides, legato releases and a changing inner voice leave the melody supported', () => {
  for (const t of [2.41, 2.5, 2.56]) {
    const p = sample(chart, t).slots[0]
    assert.ok(p.guide)
    assert.ok(Math.abs(p.x - stringX(4, p.y)) < 1e-7)
  }
  const high = sample(chart, 22.221)
  assert.deepEqual(
    high.courses[5].map((a) => a.f),
    [14, 12, 11],
  )
  assert.equal(sample(chart, 22.345).slots[3].pressure, 1)
  assert.equal(sample(chart, 22.41).courses[5][0].f, 12)
  const bar = sample(chart, 18.084).slots[0].hold
  for (let i = 0; i < 90; i++) {
    const q = sample(chart, 18.084 + i / 120)
    assert.equal(q.slots[0].hold, bar)
    assert.equal(q.courses[5][0].f, 2)
    assert.equal(q.courses[5][0].pressure, 1)
  }
  const final = sample(chart, 59.99)
  assert.equal(final.settle, 1)
  assert.equal(final.picks[0].x, stringX(0, final.picks[0].y))
})

test('custom takes retain their grips, irregular rhythm and playable approach from both ends', () => {
  for (const grip of Object.values(chords)) {
    const n = { grip, t: 0, s: 5, v: 0.75, f: grip.frets[5] }
    const one = compile([n])
    const result = sample(one, 0)
    assert.deepEqual(
      result.courses.map((course) => course[0]?.f ?? 0),
      grip.frets,
    )
    const cue = sample(chart, 0, n)
    assert.deepEqual(
      result.slots.map((p) => p.y),
      cue.slots.map((p) => p.y),
    )
  }
  const gaps = [0, 0.3, 0.041, 0.01, 0.52, 0.21, 0.19, 0.1, 0.32, 0.07, 0.51, 0.17, 0.31]
  let t = 0
  const taps = melody.map((n, i) => ({
    ...n,
    t: (t += gaps[i]),
    position: (0.173 + (i % 2 ? 0.061 : -0.041)) / (fretY(n.f) + 0.173),
  }))
  const take = compile(taps)
  assert.deepEqual(
    take.order.map((n) => n.t),
    taps.map((n) => n.t),
  )
  for (const [j, shift] of take.shifts.entries())
    if (j) {
      const prev = take.shifts[j - 1]
      assert.ok(prev.t <= shift.t && prev.end <= shift.end)
    }
  for (const n of taps) {
    const q = sample(take, n.t)
    assert.ok(q.contacts.some((c) => c.s === n.s && c.dt === 0))
    assert.equal(q.courses[n.s][0]?.f ?? 0, n.f)
    assert.ok(q.picks.every((p) => [p.x, p.y, p.z].every(Number.isFinite)))
    assert.ok(Math.abs(q.wrist - sample(take, n.t - 1e-6).wrist) < 1e-5)
  }
})

test('the hands turn into the bass stretch and the treble run without locking a joint', () => {
  const direction = (j) => {
    links.getMatrixAt(j, m)
    return new Vector3().setFromMatrixColumn(m, 1).normalize()
  }
  const bend = (i) => (direction(3 * i).angleTo(direction(3 * i + 1)) * 180) / Math.PI
  const chord = sample(chart, 20.343)
  const fifth = sample(chart, 20.721)
  for (const i of [0, 1, 3]) assert.equal(fifth.slots[i].hold, chord.slots[i].hold)
  assert.equal(fifth.slots[2].hold.s, 1)
  assert.equal(fifth.slots[2].hold.f, 7)
  assert.ok(fifth.turn > 0.9)
  for (const hit of chart.order) {
    const q = pose(hit.t)
    if (q.slots[3].pressure === 1) assert.ok(bend(8) > 47, 'Little finger locked at ' + hit.t)
    if (hit.lane === 1 && hit.s === 5) {
      assert.ok(sample(chart, hit.t - 0.08).reach > 0.9)
      assert.ok(bend(1) > 45, 'Straight picking index on the high E at ' + hit.t)
    }
  }
})

test('the index unrolls from the chord under the open bass while the third finger sustains', () => {
  for (const [open, repeat, leading] of [
    [35.013, 35.22, 35.451],
    [53.313, 53.502, 53.688],
  ]) {
    const before = sample(chart, open)
    const after = sample(chart, repeat)
    assert.equal(before.slots[0].bar, 2)
    assert.ok(after.slots[0].flat < 0.6)
    assert.equal(after.slots[2].hold, before.slots[2].hold)
    assert.equal(after.slots[2].pressure, 1)
    assert.equal(sample(chart, leading).courses[3][0].f, 1)
  }
  for (const t of [38.265, 56.322]) {
    const stopped = sample(chart, t + 0.117)
    assert.equal(stopped.slots[0].pressure, 1)
    const next = sample(chart, t + 0.378)
    assert.equal(next.courses[3][0].f, 1)
    assert.equal(next.courses[1].length, 0)
    assert.equal(sample(chart, t + 0.755).courses[1][0].f, 2)
  }
})

test('each climb over the heel clears the strings and places the index ahead of the middle', () => {
  for (const attack of [21.843, 40.143]) {
    const [index, middle, ring, little] = sample(chart, attack - 0.093).slots
    assert.equal(index.hold.f, 11)
    assert.ok(index.pressure > 0)
    assert.ok(!middle.hold && middle.z > index.z + 0.002)
    assert.ok(ring.z - index.z > 0.018)
    assert.ok(little.x - stringX(5, little.y) > 0.004)
    const [guide, next] = sample(chart, attack).slots
    const lead = next.hold.touch - guide.hold.touch
    assert.equal(guide.hold, index.hold)
    assert.equal(next.hold.f, 12)
    assert.ok(lead > 0.045 && lead < 0.065)
    assert.equal(guide.pressure, 1)
    assert.equal(next.pressure, 1)
  }
})

test('a cut from Play guitar begins with the three first attacks seated on their strings', () => {
  const first = notes[0].t
  function state() {
    return {
      contacts: rig.contacts.map((p) => [p.s, p.dt]),
      neck: player.head.matrixWorld.toArray(),
      box: guitar.matrixWorld.toArray(),
      pads: pads.instanceMatrix.array.slice(),
    }
  }
  player.update(first, true, notes, 900, null, first, 'concert')
  const opening = state()
  assert.equal(opening.contacts.filter((p) => p[1] === 0).length, 3)
  const manual = { ...melody[0], age: 1, v: 0, manual: [] }
  for (let j = 1; j <= 48; j++) player.update(0, false, notes, 900 + j / 60, manual, 0, 'manual')
  assert.equal(rig.contacts.length, 0)
  for (let i = 0; i <= 3; i++) {
    const mark = (first * i) / 3
    player.update(mark, true, notes, 900.8 + (i + 1) / 90, null, mark, 'concert', undefined, true)
  }
  assert.deepEqual(state(), opening)
})
