import * as T from '../vendor/three.module.min.js'
import { shell } from './guitar.js'

const V = (...p) => new T.Vector3(...p)
const { abs, exp, max, min } = Math
const { smoothstep } = T.MathUtils
const falloff = (x) => exp(-x * x)

// Ease each seam and its gilt trim together. The same displacement is
// applied to adjacent panels, including the invisible depth pass. Keep
// the direction of the weave fixed and carry the normal with the cloth.
function tailor(group, fields) {
  const a = V(),
    b = V(),
    c = V(),
    d = V(),
    n = V()
  const meshes = []
  for (const m of group.children) {
    if (!m.isMesh) continue
    const g = m.geometry
    const p = g.attributes.position
    const offsets = [],
      normals = []
    let extent = 0
    for (const field of fields) {
      const xyz = new Float32Array(p.count * 3)
      const norm = new Float32Array(p.count * 3)
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i)
        field(a, x, y, z)
        const delta = a.lengthSq()
        if (!delta) continue
        extent = max(extent, delta)
        a.toArray(xyz, i * 3)
        n.fromBufferAttribute(g.attributes.normal, i)
        const h = 0.0001
        field(b, x + h, y, z).sub(a)
        field(c, x, y + h, z).sub(a)
        field(d, x, y, z + h).sub(a)
        b.set(n.dot(b), n.dot(c), n.dot(d)).multiplyScalar(-1 / h)
        b.add(n)
          .normalize()
          .sub(n)
          .toArray(norm, i * 3)
      }
      offsets.push(new T.BufferAttribute(xyz, 3))
      normals.push(new T.BufferAttribute(norm, 3))
    }
    if (extent) {
      g.morphTargetsRelative = true
      g.morphAttributes.position = offsets
      g.morphAttributes.normal = normals
      m.updateMorphTargets()
      meshes.push(m)
    }
  }
  return (a, b) => {
    for (const m of meshes) {
      m.morphTargetInfluences[0] = a
      m.morphTargetInfluences[1] = b
    }
  }
}

// The top of the bodice opens slightly with the ribs. The sleeve roots,
// necklace, brooch and throat have their own attachments to this curve.
function air(q, x, y, z) {
  const t = smoothstep(y, 1.47, 1.791)
  const ribs = 1 - smoothstep(y, 1.712, 1.842)
  return q.set(0.016 * x * t, 0.0088 * t, (0.0035 + 0.039 * (z + 0.076) * ribs) * t)
}

function reach(q, x, y, z) {
  const t = smoothstep(y, 1.644, 1.785) * smoothstep(x, 0.03, 0.165)
  return q.set(0.0028 * t, 0.0032 * t, 0.007 * t)
}

function pressure(q, x, y, z) {
  const mass = smoothstep(y, 1.302, 1.47)
  const near = mass * falloff((x - 0.029) / 0.119) * falloff((z - 0.111) / 0.125)
  // The other bout just brushes the flounce over her right hip.
  const edge =
    smoothstep(y, 1.195, 1.341) *
    falloff((x + 0.221) / 0.097) *
    falloff((z - 0.106) / 0.115) *
    smoothstep(z, -0.062, 0.047)
  return q.set(
    (x - 0.029) * near * 0.012,
    -0.0091 * near - 0.0128 * edge,
    (z - 0.111) * near * 0.015 - 0.002 * edge,
  )
}

function follow(q, x, y, z) {
  const top = smoothstep(y, 1.324, 1.463) * (1 - smoothstep(z, -0.009, 0.079))
  const folds = smoothstep(y, 1.19, 1.35) * (1 - smoothstep(y, 1.35, 1.48))
  return q.set(top * (z + 0.121) * 0.039 + 0.0018 * folds, 0.00086 * folds * x, -x * 0.039 * top)
}

// Tabulate the binding of the same Bézier outline that forms the ribs.
// Only the section resting on the lap can make contact with the knee.
const outline = shell()
  .getPoints(120)
  .filter((v) => v.x > 0)
const spans = new Float32Array(1301)
for (let i = 0, j = 1; i < spans.length; i++) {
  const y = i / 5000 - 0.125
  while (outline[j].y < y) j++
  const a = outline[j - 1],
    b = outline[j]
  spans[i] = a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y)
}

function saddle(gown) {
  const knee = []
  for (const m of gown.children) {
    if (!m.isMesh) continue
    const g = m.geometry
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i),
        x = p.getX(i),
        z = p.getZ(i)
      if (y < 1.446 || z < 0.005 || z > 0.248 || x < -0.109 || x > 0.167) continue
      knee.push(x, y, z)
      for (let j = 0; j < 2; j++) {
        const a = g.morphAttributes.position?.[j]
        knee.push(a?.getX(i) || 0, a?.getY(i) || 0, a?.getZ(i) || 0)
      }
    }
  }
  const iv = new T.Quaternion(),
    v = V()
  return (g, load, twist) => {
    iv.copy(g.quaternion).invert()
    // Project a vertical correction into the instrument's frame. Three
    // Newton steps prevent sliding through the silk as the neck tips up.
    const axis = V(0, -1, 0).applyQuaternion(iv)
    for (let k = 0; k < 3; k++) {
      let correction = -0.03
      for (let i = 0; i < knee.length; i += 9) {
        v.set(
          knee[i] + load * knee[i + 3] + twist * knee[i + 6],
          knee[i + 1] + load * knee[i + 4] + twist * knee[i + 7],
          knee[i + 2] + load * knee[i + 5] + twist * knee[i + 8],
        )
          .sub(g.position)
          .applyQuaternion(iv)
        if (v.y < -0.124 || v.y > 0.13 || v.x < 0.05) continue
        const t = (v.y + 0.125) * 5000
        const j = Math.floor(t)
        const delta = spans[j + 1] - spans[j]
        const side = max(v.z, -0.0975 - v.z, 0)
        const inside = spans[j] + delta * (t - j) + 0.00181 - v.x - side * 1.6
        const lift = inside / max(0.68, axis.x - 5000 * delta * axis.y)
        if (lift > correction) correction = lift
      }
      g.position.y += correction
    }
  }
}

const waist = V(0, 1.447, -0.124),
  ball = V(0, 1.963, -0.046),
  base = V(0, 1.863, -0.059)
const transform = new T.Quaternion(),
  delta = V()

export function articulate(p, body, spindle, head) {
  // Rotate from the waist and the two brass bearings. Locate the collar
  // on the moving top seam, then carry the mask from the upper ball.
  body.rotation.set(p.lean, p.turn, p.tilt, 'ZXY')
  body.position.copy(waist).applyQuaternion(body.quaternion).negate().add(waist)
  body.position.x += 0.164 * p.side
  body.position.y -= 0.0016 * p.load
  spindle.rotation.set(p.neck, 0.22 * (p.yaw - p.turn), 0.24 * (p.roll - p.tilt), 'YXZ')
  spindle.position
    .copy(base)
    .addScaledVector(air(delta, base.x, base.y, base.z), p.volume - 0.43)
    .sub(delta.copy(base).applyQuaternion(spindle.quaternion))
  head.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ')
  head.quaternion.premultiply(
    transform.multiplyQuaternions(body.quaternion, spindle.quaternion).invert(),
  )
  head.position.set(0.001, 0.061, -0.0045).applyQuaternion(head.quaternion).add(ball)
}

export function support(body, gown, brooch, guitar) {
  const chest = tailor(body, [air, reach])
  const drape = tailor(gown, [pressure, follow])
  const settle = saddle(gown)
  const flower = brooch.position.clone(),
    d = V(),
    e = V()
  const front = V(),
    normal = V()
  const a = V(0.165, 1.773, -0.072),
    b = V(-0.195, 1.794, -0.063)
  const shoulders = [b.clone(), a.clone()]
  const sternum = V(0, 1.701, 0.043)
  function anchor(p, q, volume, arm) {
    return p
      .copy(q)
      .addScaledVector(air(d, q.x, q.y, q.z), volume)
      .addScaledVector(reach(e, q.x, q.y, q.z), arm)
  }
  function dress(p) {
    const v = p.volume - 0.43
    chest(v, p.reach)
    drape(p.load, p.twist)
    anchor(brooch.position, flower, v, p.reach)
    anchor(shoulders[0], b, v, p.reach)
    // The forearm stays on the lower bout as the bow deepens. The
    // picking shoulder yields behind the sleeve rather than driving it in.
    shoulders[0].z -= 0.013 * p.bow
    anchor(shoulders[1], a, v, p.reach)
    anchor(front, sternum, v, p.reach).applyMatrix4(body.matrixWorld)
    normal.set(0, 0, 1).applyQuaternion(guitar.quaternion)
    const pos = guitar.position
    pos.y = 1.625
    pos.z =
      front.z + (0.108 + (front.x - pos.x) * normal.x + (front.y - pos.y) * normal.y) / normal.z
    settle(guitar, p.load, p.twist)
    guitar.updateMatrixWorld(true)
  }
  return { dress, shoulders }
}
