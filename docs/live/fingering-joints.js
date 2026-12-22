// Ten carved digits, each with three graduated sections, a mortise and
// two polished capstan joints. A single instance batch per finish.
export function automatonDigits(T, parent, ivory, gilt, darkgold, pearl) {
  const V = (...v) => new T.Vector3(...v)
  const { cos, sin, PI, max } = Math
  const wood = ivory.clone()
  wood.vertexColors = true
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
  const pads = instanced('Finger pads', ball(), ivory, 10, true)
  const nails = instanced('Inlaid nails', ball(), pearl, 10)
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
  function finger(i, root, tip, pole, r, length, bar = 0) {
    u.subVectors(tip, root)
    const reach = max(0.0001, u.length())
    u.multiplyScalar(1 / reach)
    x.crossVectors(u, pole)
    if (x.lengthSq() < 0.0001) x.crossVectors(u, size.set(0, 1, 0))
    x.normalize()
    v.crossVectors(x, u).normalize()
    const thumb = i === 0 || i === 9
    const l0 = (thumb ? 0.44 : 0.45) * length,
      l1 = 0.32 * length,
      l2 = length - l0 - l1
    let lo = 0,
      hi = 1.86,
      tx,
      ty
    for (let j = 0; j < 10; j++) {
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
    const c = cos(hi),
      s = sin(hi)
    b.copy(a)
      .addScaledVector(u, l1 * f * (tx * c + ty * s))
      .addScaledVector(v, l1 * f * (ty * c - tx * s))
    if (bar > 0) {
      a.lerp(p.set(root.x * 0.62 + tip.x * 0.38, tip.y, tip.z + 0.001), bar)
      b.lerp(p.set(root.x * 0.3 + tip.x * 0.7, tip.y, tip.z + 0.0006), bar)
    }
    for (let j = 0; j < 3; j++) {
      const begin = j === 0 ? root : j === 1 ? a : b
      const end = j === 0 ? a : j === 1 ? b : tip
      y.subVectors(end, begin)
      const len = max(0.000001, y.length())
      y.normalize()
      z.crossVectors(x, y).normalize()
      if (bar > 0) x.crossVectors(y, z).normalize()
      matrix.makeBasis(x, y, z)
      const radius = r * [1, 0.92, 0.82][j]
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
        q.copy(tip)
          .addScaledVector(y, -radius * 0.34)
          .addScaledVector(z, radius * 0.867)
        place(nails, i, q, radius * 0.68, radius * 1.04, radius * 0.186)
      }
    }
  }
  return {
    finger,
    finish() {
      for (const m of [links, ridges, knuckles, rivets, cups, pads, nails])
        m.instanceMatrix.needsUpdate = true
    },
  }
}
