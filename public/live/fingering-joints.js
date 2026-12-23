import { varnish } from './carving.js'
import { padScale } from './fret-hand.js'

// Ten carved digits, each with three graduated sections, a mortise and
// two polished capstan joints. A single instance batch per finish.
export function automatonDigits(T, parent, ivory, gilt, darkgold, pearl) {
  const V = (...v) => new T.Vector3(...v)
  const { cos, sin, PI, max } = Math
  const wood = ivory.clone()
  wood.vertexColors = true
  const padsWood = ivory.clone()
  varnish(padsWood, 'digit')
  varnish(wood, 'digit')
  const carved = new T.LatheGeometry(
    [
      [0.67, 0.025],
      [0.86, 0.05],
      [0.98, 0.126],
      [1, 0.193],
      [0.97, 0.24],
      [0.96, 0.62],
      [0.89, 0.81],
      [0.88, 0.9],
      [0.76, 0.98],
      [0.52, 1],
    ].map(([r, y]) => new T.Vector2(r, y)),
    18,
  )
  const colors = []
  for (let i = 0; i < carved.attributes.position.count; i++) {
    const u = carved.attributes.uv.getX(i),
      v = carved.attributes.uv.getY(i)
    const grain = 0.978 + 0.035 * sin(u * PI * 14 + 2 * v) + 0.027 * sin(u * PI * 4 - 1.6 * v)
    const edge = 0.45 + 0.55 * sin(PI * v) ** 0.35
    colors.push(edge * grain, edge * grain ** 1.3, edge * grain ** 1.7)
  }
  carved.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  function instanced(name, g, m, n, castShadow = false) {
    const mesh = new T.InstancedMesh(g, m, n)
    mesh.name = name
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.castShadow = castShadow
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    parent.add(mesh)
    return mesh
  }
  const ball = () => new T.SphereGeometry(1, 16, 10)
  const links = instanced('Boxwood phalanges', carved, wood, 30, true)
  const knuckles = instanced('Inset knuckles', ball(), darkgold, 30, true)
  const ridges = instanced(
    'Gilt wire rims',
    new T.TorusGeometry(0.987, 0.049, 6, 18).rotateX(PI / 2),
    gilt,
    60,
  )
  const rivets = instanced('Recessed hinge pins', ball(), gilt, 40)
  const cups = instanced('Mother of pearl insets', ball(), pearl, 40)
  // At macro distance a low-resolution sphere leaves a visible gap when
  // the tip pivots over a taut string. Keep a finer arc only on the pads.
  const pads = instanced('Finger pads', new T.SphereGeometry(1, 36, 22), padsWood, 10, true)
  // Cut a pearl cap to the curvature of the last link. A flat oval
  // leaves a lip under a tightly curled finger on the five-note chords.
  const nail = new T.SphereGeometry(1, 28, 18)
  const shell = nail.attributes.position
  for (let i = 0; i < shell.count; i++) {
    const x = 0.642 * shell.getX(i),
      y = shell.getY(i) - 0.34
    const cap = Math.sqrt(1 - x * x - max(0, y) ** 2)
    shell.setXYZ(i, x, y, cap - 0.073 + 0.12 * shell.getZ(i))
  }
  nail.computeVertexNormals()
  const nails = instanced('Inlaid nails', nail, pearl, 10)
  // A narrow doeskin facing under the index. The two pieces are rigid
  // with their links. Their contact faces line up across the knuckle
  // when laid flat, including the taper from the A to the high E.
  const lining = new T.CylinderGeometry(1, 1, 1, 20, 5)
  const surface = lining.attributes.position
  for (let i = 0; i < surface.count; i++) {
    const t = surface.getY(i) + 0.5,
      z = surface.getZ(i)
    surface.setXYZ(i, 0.0037 * surface.getX(i), t, 0.0022 * (1 + z))
  }
  lining.computeVertexNormals()
  const leather = new T.MeshStandardMaterial({ color: 0xc6854d, roughness: 0.87 })
  const soles = instanced('Index linings', lining, leather, 2)
  const matrix = new T.Matrix4(),
    size = V()
  function place(mesh, index, p, scaleX, scaleY, scaleZ) {
    matrix.setPosition(p)
    const elem = matrix.elements
    const at = mesh.instanceMatrix.array
    const j = index * 16
    for (let k = 0; k < 3; k++) {
      at[j + k] = elem[k] * scaleX
      at[j + 4 + k] = elem[4 + k] * scaleY
      at[j + 8 + k] = elem[8 + k] * scaleZ
      at[j + 12 + k] = elem[12 + k]
    }
    at[j + 15] = 1
  }
  const z = V(),
    x = V(),
    y = V(),
    p = V(),
    q = V(),
    u = V(),
    v = V(),
    a = V(),
    b = V()
  // Both hinges flex in the same plane. The distal link follows the
  // middle link at a lower rate. Solve both angles from the target chord.
  function finger(i, root, tip, pole, r, length, flat = 0, full = false) {
    // A short barré lays the last link across the treble strings. For a
    // five-string barré the middle link lies down as well. The index base
    // opens with the palm instead of scaling the finger to fit the chord.
    const wide = full ? flat : 0
    const thumb = i === 0 || i === 9
    const l0 = (thumb ? 0.44 : 0.45) * length,
      l1 = 0.32 * length,
      l2 = length - l0 - l1
    const lastRise = 0.0004,
      middleRise = 0.00068
    const distal = Math.sqrt(l2 * l2 - lastRise * lastRise)
    if (wide) {
      // Unroll from the base knuckle. Keep it below the distal joint
      // so that the middle hinge cannot turn inside out at full reach.
      root.y += (tip.y - root.y) * wide * wide
      root.z += Math.min(0, tip.z - 0.004 - root.z) * wide
    }
    if (flat) {
      const mx = tip.x + distal + Math.sqrt(l1 * l1 - middleRise * middleRise)
      const rise = tip.z + lastRise + middleRise - root.z
      const toBase = Math.sqrt(max(0.0001, l0 * l0 - (tip.y - root.y) ** 2 - rise * rise))
      const want = 0.069 * (1 - wide) + Math.min(0.0735, mx + toBase) * wide
      root.x += (want - root.x) * flat
    }
    u.subVectors(tip, root)
    const reach = max(0.0001, u.length())
    u.multiplyScalar(1 / reach)
    x.crossVectors(u, pole)
    if (x.lengthSq() < 0.0001) x.crossVectors(u, size.set(0, 1, 0))
    x.normalize()
    v.crossVectors(x, u).normalize()
    let lo = 0,
      hi = 2.06,
      tx,
      ty
    for (let j = 0; j < 18; j++) {
      const m = (lo + hi) * 0.5
      tx = l0 + l1 * cos(m) + l2 * cos(m * 1.67)
      ty = l1 * sin(m) + l2 * sin(m * 1.67)
      if (tx * tx + ty * ty > reach * reach) lo = m
      else hi = m
    }
    const f = reach / (tx * tx + ty * ty)
    a.copy(root)
      .addScaledVector(u, l0 * tx * f)
      .addScaledVector(v, l0 * ty * f)
    const c = cos((lo + hi) / 2),
      s = sin((lo + hi) / 2)
    b.copy(a)
      .addScaledVector(u, l1 * f * (tx * c + ty * s))
      .addScaledVector(v, l1 * f * (ty * c - tx * s))
    if (flat) {
      // Rotate the fingertip around the last hinge at an even rate.
      p.set(distal, 0, lastRise).normalize()
      b.sub(tip).normalize()
      const angle = b.angleTo(p)
      if (angle > 1e-6)
        b.multiplyScalar(sin(angle * (1 - flat))).addScaledVector(p, sin(angle * flat))
      b.setLength(l2).add(tip)
      const d = u.subVectors(b, root).length()
      u.normalize()
      const along = (l0 * l0 - l1 * l1 + d * d) / (2 * d)
      const height = Math.sqrt(max(0, l0 * l0 - along * along))
      if (wide) v.lerp(p.set(0, 0, 1), wide)
      else v.subVectors(a, root)
      v.addScaledVector(u, -v.dot(u)).normalize()
      a.copy(root).addScaledVector(u, along).addScaledVector(v, height)
    }
    if (flat) x.lerp(p.set(0, 1, 0), flat).normalize()
    for (let j = 0; j < 3; j++) {
      const begin = j === 0 ? root : j === 1 ? a : b
      const end = j === 0 ? a : j === 1 ? b : tip
      y.subVectors(end, begin)
      const len = max(0.000001, y.length())
      y.normalize()
      if (flat && j === 2) x.lerp(p.set(0, 1, 0), flat).normalize()
      z.crossVectors(x, y).normalize()
      if (flat > 0) x.crossVectors(y, z).normalize()
      matrix.makeBasis(x, y, z)
      const radius = r * [1, 0.92, padScale][j]
      const at = i * 3 + j
      place(links, at, begin, radius, len, radius)
      place(ridges, at * 2, p.copy(begin).addScaledVector(y, 0.17 * len), radius, radius, radius)
      place(
        ridges,
        at * 2 + 1,
        p.copy(begin).addScaledVector(y, 0.834 * len),
        radius * 0.91,
        radius,
        radius * 0.91,
      )
      if (i === 5 && j > 0) {
        // Nominal fall across the six gauges is 0.1 mm per course.
        const endRadius = r * padScale
        const hingeRadius = endRadius + lastRise + 0.00021
        const a = j === 1 ? hingeRadius + middleRise + 0.0003 : hingeRadius
        const b = j === 1 ? hingeRadius : endRadius
        q.copy(y).addScaledVector(z, (a - b) / len)
        matrix.makeBasis(x, q, z)
        place(soles, j - 1, p.copy(begin).addScaledVector(z, -a), 1, len, 1)
        matrix.makeBasis(x, y, z)
      }
      if (!j) place(knuckles, 20 + i, root, radius * 0.92, radius * 0.88, radius * 0.92)
      if (j < 2) {
        const k = i * 2 + j
        place(knuckles, k, end, radius * 0.946, radius * 0.861, radius * 0.946)
        for (const sign of [1, -1]) {
          const id = k * 2 + (sign + 1) / 2
          place(
            rivets,
            id,
            p.copy(end).addScaledVector(x, radius * sign * 0.934),
            radius * 0.104,
            radius * 0.465,
            radius * 0.465,
          )
          place(
            cups,
            id,
            p.copy(end).addScaledVector(x, radius * sign * 1.025),
            radius * 0.06,
            radius * 0.229,
            radius * 0.229,
          )
        }
      } else {
        place(pads, i, tip, radius, radius, radius)
        place(nails, i, tip, radius, radius, radius)
      }
    }
  }
  return {
    finger,
    finish(occlude, bar) {
      occlude?.(pads.instanceMatrix.array, bar)
      for (const m of [links, ridges, knuckles, rivets, cups, pads, nails, soles])
        m.instanceMatrix.needsUpdate = true
    },
  }
}
