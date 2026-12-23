import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from '../public/vendor/three.module.min.js'
import { createPlayer } from '../public/live/player.js'
import { phrasing } from '../public/live/phrasing.js'
import { filmCamera } from '../public/live/dedication.js'
import { shell } from '../public/live/guitar.js'
import { hemShadow } from '../public/live/hall.js'
import { notes } from '../public/live/score.js'

const scene = new T.Scene(),
  guitar = new T.Group()
scene.add(guitar)
const { head, body, hem, update } = createPlayer(scene, guitar)
const dress = scene.getObjectByName('Brocade')
const earrings = head.children.filter((m) => m.isGroup)
const tear = head.getObjectByName('Tear')
function set(t, wall = t, playing = true) {
  update(t, playing, notes, wall, null, t, 'concert')
  scene.updateMatrixWorld(true)
}

test('the intake before the tear breaks in two, then the shoulders yield to the final resolution', () => {
  const score = phrasing()
  const at = (t) => score(notes, t, t, t, 'concert')
  const breaths = [52.41, 53.19, 53.88, 54.38, 56.69].map((t) => at(t).volume)
  assert.ok(breaths[1] > breaths[0] + 0.24)
  assert.ok(breaths[2] < breaths[1] - 0.125)
  assert.ok(breaths[3] > breaths[1] + 0.26)
  assert.ok(breaths[4] < breaths[2])
  assert.ok(at(59.98).lean - at(58.1).lean > 0.1)
  set(53.19)
  const k = body.children.find((o) => o.morphTargetInfluences)
  const volume = k.morphTargetInfluences[0]
  set(54.38)
  assert.ok(k.morphTargetInfluences[0] > volume + 0.25)
  assert.ok(dress.children.some((o) => o.morphTargetInfluences?.[0] > 0.65))
  assert.equal(tear.visible, true)
  set(59.82)
  assert.equal(tear.visible, false)
})

test('seeking restores the exact body, earrings, tear and instrument after a hold or backwards jump', () => {
  function pose(t, wall, playing) {
    set(t, wall, playing)
    return [
      ...[head, head.parent, body, guitar, ...earrings].map((m) => m.matrixWorld.toArray()),
      ...[body, dress].map((g) => g.children.flatMap((c) => c.morphTargetInfluences || [])),
      tear.visible ? tear.geometry.attributes.position.array.slice() : null,
    ]
  }
  assert.equal(earrings.length, 2)
  for (const t of [8.73, 23.1, 37.68, 54.4, 55.981, 57.16]) {
    const ref = pose(t, t, true)
    assert.deepEqual(pose(t, t + 5, false), ref)
    pose(58.9, 71, true)
    pose(3.36, 76, true)
    assert.deepEqual(pose(t, 78, false), ref)
  }
})

test('the shoulders carry the instrument without stretching an arm or snapping the head', () => {
  const arms = [
    ['Fretting', 0.279, 0.244],
    ['Picking', 0.328, 0.221],
  ].map(([side, upper, lower]) => ({
    shoulder: scene.getObjectByName(side + ' shoulder').position,
    elbow: scene.getObjectByName(side + ' elbow').position,
    wrist: scene.getObjectByName(side + ' wrist').position,
    upper,
    lower,
  }))
  const prev = new T.Quaternion(),
    now = new T.Quaternion(),
    tip = new T.Vector3(),
    p = new T.Vector3(),
    axis = new T.Vector3()
  for (let i = 0; i <= 3600; i++) {
    const t = i / 60
    set(t)
    head.getWorldQuaternion(now)
    tip.set(0, -0.102, 0.057).applyMatrix4(head.matrixWorld)
    if (i) {
      assert.ok(prev.angleTo(now) < 0.021, 'turn at ' + t)
      assert.ok(p.distanceTo(tip) < 0.0023, 'chin at ' + t)
    }
    p.copy(tip)
    prev.copy(now)
    for (const { shoulder, elbow, wrist, upper, lower } of arms) {
      assert.ok(Math.abs(shoulder.distanceTo(elbow) - upper) < 0.00001, 'upper at ' + t)
      assert.ok(Math.abs(wrist.distanceTo(elbow) - lower) < 0.00001, 'forearm at ' + t)
    }
    for (const drop of earrings) {
      axis.set(0, -1, 0).transformDirection(drop.matrixWorld)
      assert.ok(axis.y < -0.982, 'earring at ' + t)
    }
  }
})

test('the soundbox rests on the changing folds and the hem stays on the boards', () => {
  const contour = shell()
    .getPoints(180)
    .filter((v) => v.x > 0)
  const section = new Float32Array(2771)
  for (let i = 0, j = 1; i < section.length; i++) {
    const y = i * 0.0001 - 0.126
    while (contour[j].y < y) j++
    const a = contour[j - 1],
      b = contour[j]
    section[i] = a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y)
  }
  const silk = []
  for (const m of dress.children) {
    const p = m.geometry.attributes.position
    for (let j = 0; j < p.count; j++) {
      if (p.getY(j) > 1.408 && Math.abs(p.getX(j)) < 0.25 && p.getZ(j) > -0.03) silk.push([m, j])
    }
  }
  const local = new T.Vector3(),
    inverse = new T.Matrix4()
  for (let i = 0; i <= 600; i++) {
    set(i / 10)
    inverse.copy(guitar.matrixWorld).invert()
    let clearance = Infinity
    for (const [m, j] of silk) {
      m.getVertexPosition(j, local).applyMatrix4(m.matrixWorld).applyMatrix4(inverse)
      const index = Math.round((local.y + 0.126) * 10000)
      if (index < 0 || index >= section.length) continue
      const d = Math.max(Math.abs(local.x) - section[index], local.z, -local.z - 0.096)
      clearance = Math.min(clearance, d)
    }
    assert.ok(
      clearance > 0.0001 && clearance < 0.0045,
      'lap at ' + i / 10 + ' measured ' + clearance,
    )
  }
  const edge = hem.at(-1)
  const low = Math.min(...edge.map((p) => p[1])) - 0.0031
  assert.ok(low >= 0.85 && low < 0.851)
  const { data, width } = hemShadow(hem).image
  for (const [x, y, z] of edge) {
    const contact =
      data[Math.floor(((1 + x) * width) / 2) + Math.floor(((1 + z) * width) / 2) * width]
    assert.ok(contact > 110)
  }
  assert.equal(data[0], 0)
})

test('four distinct chair feet bear on the deck inside their own contact shadows', () => {
  const chair = scene.getObjectByName('Salon chair')
  const feet = hem.slice(0, -2)
  assert.equal(feet.length, 4)
  const { data, width } = hemShadow(feet).image
  const centers = []
  for (const rim of feet) {
    const center = new T.Vector3()
    for (const [x, y, z] of rim) {
      center.add(new T.Vector3(x, y, z))
      assert.ok(Math.abs(y - 0.85) < 1e-6)
      const i = Math.floor(((1 + x) * width) / 2) + width * Math.floor(((1 + z) * width) / 2)
      assert.ok(data[i] > 230)
    }
    center.divideScalar(rim.length)
    for (const c of centers) assert.ok(c.distanceTo(center) > 0.32)
    centers.push(center)
  }
  const p = new T.Vector3()
  const contact = centers.map(() => 0)
  for (const mesh of chair.children) {
    const pos = mesh.geometry.attributes.position
    for (let j = 0; j < pos.count; j++) {
      p.fromBufferAttribute(pos, j)
      assert.ok(p.y > 0.84999)
      if (p.y > 0.85001) continue
      const foot = centers.findIndex((c) => c.distanceTo(p) < 0.022)
      assert.ok(foot >= 0)
      contact[foot]++
    }
  }
  assert.ok(contact.every((n) => n >= 20))
})

test('one continuous crossing of the strings, one uninterrupted approach to the letter', () => {
  for (const aspect of [0.46, 1, 1.77]) {
    const camera = new T.PerspectiveCamera(40, aspect, 0.032, 38)
    const move = filmCamera(camera)
    for (const still of [false, true])
      for (const [start, end] of [
        [21.84, 30.873],
        [43.49, 53.31],
      ]) {
        const index = move(start, still)
        for (let i = 1; start + i / 120 < end; i++) {
          const from = camera.position.clone(),
            angle = camera.quaternion.clone(),
            aperture = camera.userData.iris
          assert.equal(move(start + i / 120, still), index)
          assert.ok(from.distanceTo(camera.position) < (still ? 1e-9 : 0.006))
          assert.ok(angle.angleTo(camera.quaternion) < (still ? 1e-6 : 0.013))
          assert.ok(Math.abs(aperture - camera.userData.iris) < 0.061)
        }
      }
  }
})
