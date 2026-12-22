import assert from 'node:assert/strict'
import test from 'node:test'
import { notes } from '../public/live/score.js'
import { compile, sample } from '../public/live/fingering.js'
import { fretY, stringX } from '../public/live/guitar.js'
import * as T from '../public/vendor/three.module.min.js'
import { createPlayer } from '../public/live/player.js'

const chart = compile(notes)
const near = (a, b, tolerance = 1e-8) =>
  assert.ok(Math.abs(a - b) < tolerance, `${a} should be within ${tolerance} of ${b}`)
const stop = (q, s) => q.stops.find((n) => n.s === s && n.pressure === 1)

function checkAttack(chart, note) {
  const { s, t, f } = note
  const q = sample(chart, t)
  const hit = q.contacts.find((c) => c.s === s && c.dt === 0)
  assert.ok(hit, `No contact on ${s} at ${t}`)
  const last = q.releases[s]
  assert.equal(last.t, t)
  near(last.x, hit.x)
  near(last.y, hit.y)
  near(last.z, hit.z)
  assert.ok(Math.abs(last.x - stringX(s, last.y)) > 0.0005)
  if (f) {
    assert.equal(stop(q, s)?.f, f, `Missing fret ${f} on ${s} at ${t}`)
    const frame = chart.left.findLast((a) => a.t <= t)
    const i = frame.slots.findIndex((n) => n?.courses.includes(s))
    const pad = q.slots[i]
    assert.ok(pad.y > fretY(f) && pad.y < fretY(f - 1))
    near(pad.z, 0.0114)
    if (!pad.bar) near(pad.x, stringX(s, pad.y))
  } else
    assert.ok(
      !q.stops.some((c) => c.s === s && c.pressure > 0),
      `Open course ${s} is stopped at ${t}`,
    )
}

test('every attack of Gran Vals loads, sounds and releases the intended course', () => {
  for (const n of notes) {
    checkAttack(chart, n)
    const load = sample(chart, n.t - 0.022).contacts.find((c) => c.s === n.s)
    const hit = sample(chart, n.t).releases[n.s]
    near(load.x - stringX(n.s, load.y), 0.5 * (hit.x - stringX(n.s, hit.y)))
    near(load.z, 0.016 + 0.5 * (hit.z - 0.016))
    assert.ok(!sample(chart, n.t + 0.001).contacts.some((c) => c.s === n.s))
  }
})

test('left hand keeps common tones and an index barre while treble voices alternate', () => {
  for (let i = 0; i <= 100; i++) {
    const q = sample(chart, 5.295 + i * 0.00753)
    for (const s of [3, 4]) assert.equal(stop(q, s)?.f, 2)
  }
  assert.equal(sample(chart, 38.265).slots[0].bar, 4)
  const melody = chart.order.filter((n) => n.s === 5 && n.t >= 21.843 && n.t <= 22.41)
  assert.deepEqual(
    melody.map((n) => n.lane),
    [2, 1, 2, 1],
  )
  assert.equal(new Set(chart.order.filter((n) => n.t === 0.027).map((n) => n.lane)).size, 3)
})

test('a six-course brush works in either direction and a snapped chord keeps all contacts', () => {
  const frets = [0, 0, 2, 2, 1, 0]
  for (const step of [-0.012, 0, 0.012]) {
    const events = frets
      .map((f, s) => ({ s, f, v: 0.72, t: 0.1 + s * step }))
      .sort((a, b) => a.t - b.t)
    const score = compile(events)
    for (const n of events) checkAttack(score, n)
    const end = sample(score, 0.2)
    assert.ok(end.releases.every(Boolean))
    if (step) {
      const p = sample(
        score,
        Math.min(events.find((n) => n.s === 0).t, events.find((n) => n.s === 1).t) + 0.004,
      )
      assert.ok(p.picks[0].s > 0 && p.picks[0].s < 1)
    }
  }
  const manual = sample(chart, 6, { frets })
  assert.equal(manual.contacts.length, 0)
  assert.deepEqual(
    frets.map((_, s) => stop(manual, s)?.f || 0),
    frets,
  )
})

test('sample is seekable, with a rest after the resonance of the final bass', () => {
  const t = notes.at(-1).t
  const strike = sample(chart, t)
  assert.equal(sample(chart, t + 1).settle, 0)
  assert.equal(sample(chart, t + 2.25).settle, 1)
  assert.deepEqual(sample(chart, t), strike)
  assert.ok(sample(compile([]), 200).picks.every((p) => Number.isFinite(p.x)))
})

test('both articulated hands reach the strings throughout the performance', () => {
  const scene = new T.Scene(),
    guitar = new T.Group()
  scene.add(guitar)
  const player = createPlayer(scene, guitar)
  const parts = ['Finger pads', 'Inset knuckles', 'Boxwood phalanges'].map((name) =>
    scene.getObjectByName(name),
  )
  const pos = (obj, i) => {
    const m = new T.Matrix4()
    obj.getMatrixAt(i, m)
    return new T.Vector3().setFromMatrixPosition(m)
  }
  for (let i = 0; i < 60 * 60; i++) {
    const t = i / 60
    player.update(t, true, notes, t, null)
    scene.updateMatrixWorld(true)
    for (const obj of parts) assert.ok(obj.instanceMatrix.array.every(Number.isFinite))
    const pads = Array.from({ length: 10 }, (_, i) => pos(parts[0], i))
    for (let j = 0; j < 10; j++)
      for (let k = j + 1; k < 10; k++)
        assert.ok(pads[j].distanceTo(pads[k]) > 0.011, `Finger pads overlap at ${t}`)
  }
  for (const n of chart.order) {
    const { t, s, lane } = n
    player.update(t, true, notes, t, null)
    scene.updateMatrixWorld(true)
    scene.traverse((o) => assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
    const pad = pos(parts[0], lane)
    const q = sample(chart, t)
    const hit = guitar.userData.contacts.find((e) => e.s === s)
    near(pad.x, hit.x, 0.0001)
    near(pad.y, hit.y, 0.0001)
    near(pad.z - 0.82 * [0.0094, 0.0078, 0.0078, 0.0078, 0.0068][lane], q.picks[lane].z, 0.0001)
  }
})

test('a take carries the touch point back to the wrist and the released string', () => {
  const passage = [-0.04, 0.058, 0].map((y, i) => ({
    s: 5,
    f: 3,
    t: i * 0.51,
    v: 0.71,
    position: (0.173 + y) / (fretY(3) + 0.173),
  }))
  const played = compile(passage)
  const neutral = compile(passage.map(({ position, ...n }) => n))
  for (const [i, n] of passage.entries()) {
    const hit = sample(played, n.t)
    const rest = sample(neutral, n.t)
    near(hit.wrist, [-0.04, 0.058, 0][i])
    near(hit.contacts[0].y, rest.contacts[0].y + hit.wrist)
    checkAttack(played, n)
  }
})
