// Elena is a carved musical automaton. Dimensions are metres throughout.
import * as T from '../vendor/three.module.min.js'
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js'
import { makeHands } from './player-hands.js'
import { brocade } from './brocade.js'
import { varnish } from './carving.js'

export function createPlayer(scene, instrument) {
  const { PI: pi, sin, cos, exp } = Math,
    tau = pi * 2
  const V = (...p) => new T.Vector3(...p)
  function material(color, roughness = 0.42, metalness = 0) {
    return new T.MeshStandardMaterial({ color, roughness, metalness, side: T.DoubleSide })
  }
  const gilt = material(0xe8a74d, 0.24, 0.78),
    darkgold = material(0x83421b, 0.3, 0.57)
  const hair = material(0x1f1019, 0.32),
    silk = material(0xa70e27, 0.45),
    velvet = material(0x51091e, 0.5),
    ribbon = material(0xd22030, 0.36)
  const ivory = material(0xffc28d, 0.47),
    skin = material(0xd9875a, 0.45),
    lips = material(0xa42832, 0.4),
    ebony = material(0x160b10, 0.32)
  const pearl = material(0xffe7be, 0.27, 0.18),
    wood = material(0x43191b, 0.31),
    tress = material(0x401b20, 0.38)
  varnish(ivory, 'hand')
  function group(parent, ...pos) {
    const a = new T.Group()
    if (pos.length) a.position.set(...pos)
    parent.add(a)
    return a
  }
  function add(parent, g, m, pos) {
    const mesh = new T.Mesh(g, m)
    if (pos) mesh.position.copy(pos)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  function oval(p, m, xyz, x, y, z, a = 0, b = 0, c = 0, n = 12) {
    const ob = add(p, new T.SphereGeometry(1, n, Math.ceil(n * 0.6)), m, V(...xyz))
    ob.scale.set(x, y, z)
    ob.rotation.set(a, b, c)
    return ob
  }
  function arc(p, m, r, points, n = 24, sides = 5, closed = false) {
    const curve = new T.CatmullRomCurve3(
      points.map((a) => V(...a)),
      closed,
    )
    return add(p, new T.TubeGeometry(curve, n, r, sides, closed), m)
  }
  // Collapse rigid pieces by finish. Pigments are baked into vertex
  // colours, while cloth, the painted face and moving joints stay separate.
  const finishes = [
    material(0xffffff, 0.4),
    material(0xffffff, 0.31, 0.14),
    material(0xffffff, 0.256, 0.74),
  ]
  for (const m of finishes) m.vertexColors = true
  varnish(finishes[0], 'limb')
  function pack(p) {
    for (const child of [...p.children])
      if (child.userData.fixed) {
        child.updateMatrix()
        for (const item of [...child.children]) {
          item.applyMatrix4(child.matrix)
          p.add(item)
        }
        p.remove(child)
      }
    const byMat = new Map()
    for (const o of [...p.children])
      if (o.isMesh) {
        o.updateMatrix()
        const geo = o.geometry
        geo.applyMatrix4(o.matrix)
        let m = o.material
        if (!m.vertexColors && !m.map) {
          const colors = new T.BufferAttribute(
            new Float32Array(geo.attributes.position.count * 3),
            3,
          )
          const { r, g, b } = m.color
          for (let i = 0; i < colors.count; i++) colors.setXYZ(i, r, g, b)
          geo.setAttribute('color', colors)
          m = finishes[m.metalness > 0.4 ? 2 : m.metalness > 0.1 ? 1 : 0]
        }
        if (!byMat.has(m)) byMat.set(m, [])
        byMat.get(m).push(geo)
        p.remove(o)
      }
    for (const [m, g] of byMat) {
      const mesh = add(p, g.length === 1 ? g[0] : mergeGeometries(g), m)
      if (g.length > 1) g.forEach((h) => h.dispose())
      mesh.castShadow = m !== finishes[2]
    }
  }
  const bot = group(scene),
    body = group(bot),
    head = group(body),
    dress = group(bot),
    chair = group(bot)
  // Horizontal sections run from hem/chin toward crown. UV orientation fixes
  // the seam behind the object; share seam normals on periodic surfaces.
  function sheet(p, m, n, w, fn, periodic = true) {
    let v = [],
      uv = [],
      idx = []
    for (let j = 0; j <= w; j++)
      for (let i = 0; i <= n; i++) {
        const q = j * (n + 1) + i
        const a = i / n,
          b = j / w
        v.push(...fn(a, b))
        uv.push(a, b)
        if (i < n && j < w) idx.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1)
      }
    const g = new T.BufferGeometry()
    g.setIndex(idx)
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.computeVertexNormals()
    if (periodic) {
      const a = g.attributes.normal
      for (let j = 0; j <= w; j++) {
        const i = j * (n + 1)
        const s = V()
          .fromBufferAttribute(a, i)
          .add(V().fromBufferAttribute(a, i + n))
          .normalize()
        a.setXYZ(i, ...s.toArray())
        a.setXYZ(i + n, ...s.toArray())
      }
    }
    return add(p, g, m)
  }
  const round = (p, m, r, fn, n = 72, k = 5) =>
    arc(
      p,
      m,
      r,
      Array.from({ length: n }, (_, i) => fn(i / n)),
      n,
      k,
      true,
    )
  const profile = (keys, t) => {
    const f = Math.max(0, Math.min(keys.length - 1.000001, (keys.length - 1) * t)),
      i = Math.floor(f),
      v = f - i
    return keys[i].map((b, j) => {
      const a = keys[Math.max(0, i - 1)][j],
        c = keys[i + 1][j],
        d = keys[Math.min(keys.length - 1, i + 2)][j]
      return b + 0.5 * v * (c - a + v * (2 * a - 5 * b + 4 * c - d + v * (3 * (b - c) + d - a)))
    })
  }
  const gauss = (x, s) => exp((-x * x) / (s * s))
  // Painted maple mask. Nose, philtrum, closed eyelids and soft cheeks are
  // continuous with the face surface, so the silhouette turns cleanly.
  const faceKeys = [
    [-0.106, 0.001, 0.002, 0.057],
    [-0.101, 0.024, 0.026, 0.043],
    [-0.088, 0.044, 0.052, 0.022],
    [-0.07, 0.056, 0.067, 0.011],
    [-0.042, 0.069, 0.077, 0.002],
    [-0.015, 0.077, 0.082, 0],
    [0.009, 0.078, 0.085, -0.003],
    [0.046, 0.076, 0.087, -0.007],
    [0.079, 0.064, 0.078, -0.011],
    [0.105, 0.039, 0.054, -0.017],
    [0.116, 0.001, 0.001, -0.019],
  ]
  const face = (a, v) => {
    const [y, rx, rz, z] = profile(faceKeys, v)
    const x = sin(a) * rx,
      u = Math.abs(x),
      c = cos(a)
    const nose =
      gauss(x, 0.011) * gauss(y + 0.018, 0.032) * 0.012 +
      gauss(x, 0.0105) * gauss(y + 0.035, 0.0095) * 0.0135 +
      gauss(u - 0.009, 0.0048) * gauss(y + 0.038, 0.005) * 0.0054
    const cheeks = 0.0064 * gauss(u - 0.04, 0.024) * gauss(y + 0.029, 0.022)
    const eyes =
      gauss(u - 0.033, 0.024) *
      (0.0038 * gauss(y - 0.012, 0.013) -
        0.0046 * gauss(y + 0.001, 0.01) +
        0.0041 * gauss(y + 0.008, 0.007) -
        0.0012 * gauss(y + 0.014, 0.0025))
    const mouth =
      0.0055 * gauss(x, 0.025) * gauss(y + 0.059, 0.014) +
      0.0015 * gauss(u - 0.003, 0.0022) * gauss(y + 0.05, 0.006) -
      0.002 * gauss(x, 0.018) * gauss(y + 0.076, 0.007)
    return [x, y, z + c * rz + Math.max(0, c) * (nose + cheeks + eyes + mouth)]
  }
  const faceZ = (x, y) => {
    let lo = 0,
      hi = 1
    for (let i = 0; i < 15; i++) {
      const mid = (lo + hi) / 2
      if (profile(faceKeys, mid)[0] > y) hi = mid
      else lo = mid
    }
    return face(Math.asin(T.MathUtils.clamp(x / profile(faceKeys, lo)[1], -0.999, 0.999)), lo)[2]
  }
  const enamel = ivory.clone()
  enamel.color.set(0xffffff)
  enamel.vertexColors = true
  varnish(enamel, 'face')
  enamel.roughness = 0.488
  const mask = sheet(head, enamel, 104, 82, (u, v) => face(tau * u - pi + 0.63 * sin(tau * u), v))
  const pos = mask.geometry.attributes.position
  const colors = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
  const blush = new T.Color(0xed684d),
    shade = new T.Color(0x9f412f)
  for (let i = 0; i < pos.count; i++) {
    const x = Math.abs(pos.getX(i)),
      y = pos.getY(i),
      z = pos.getZ(i)
    const color = ivory.color.clone()
    if (z > 0) {
      color.lerp(blush, 0.65 * gauss(x - 0.043, 0.02) * gauss(y + 0.032, 0.017))
      color.lerp(shade, 0.66 * gauss(x - 0.034, 0.022) * gauss(y + 0.002, 0.011))
      color.lerp(shade, 0.44 * gauss(x, 0.016) * gauss(y + 0.042, 0.005))
    }
    // Thin stain gathers at the hairline, cheek and the jaw's turned edge.
    const shadow = 1 - 0.32 * gauss(y - 0.054 + 0.44 * x, 0.012) - 0.24 * gauss(y + 0.104, 0.014)
    colors.setXYZ(i, shadow * color.r, shadow * color.g, shadow * color.b)
  }
  mask.geometry.setAttribute('color', colors)
  const earrings = []
  // A tiny painted beauty mark and a trace of gold dust under the eye.
  const mark = (m, x, y, r) =>
    oval(head, m, [x, y, faceZ(x, y) + 0.00019], r, r, r * 0.56, 0, x * 9, 0, 6)
  mark(wood, -0.042, -0.048, 0.00108)
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 18; i++) {
      const x = sign * (0.034 + 0.013 * sin(i * 5.43) * sin(i * 1.45) + 0.01 * sin(i * 0.35))
      const y = -0.023 - 0.005 * cos(i * 4.66) - 0.004 * sin(i * 3.18)
      mark(i % 5 ? skin : gilt, x, y, 0.00012 + 0.00029 * (0.5 + 0.5 * cos(i * 6.87)))
    }
  }
  for (const side of [-1, 1]) {
    const brow = (u, w) => {
      const x = side * (0.013 + 0.044 * u),
        y =
          0.0175 +
          0.0062 * sin((u - 0.06) * pi * 0.98) -
          0.0095 * u +
          0.0043 * (1 - u ** 1.7) * (0.3 + 0.7 * sin(pi * 0.5 * Math.min(1, u * 7))) * w +
          side * 0.0008 * (1 - u)
      return [x, y, faceZ(x, y) + 0.00055]
    }
    const lid = (u, w) => {
      const x = side * (0.013 + 0.044 * u),
        y = -0.0103 - 0.0039 * sin(pi * u) + 0.006 * u ** 3 + 0.004 * (0.065 + sin(u * 2.82)) * w
      return [x, y, faceZ(x, y) + 0.0006 + u ** 12 * 0.002]
    }
    sheet(head, tress, 32, 3, brow, false)
    sheet(head, ebony, 40, 3, lid, false)
    sheet(
      head,
      skin,
      28,
      2,
      (u, v) => {
        const x = side * (0.015 + 0.035 * u),
          y = -0.001 + 0.005 * sin(pi * u) + 0.0008 * v * sin(pi * u)
        return [x, y, faceZ(x, y) + 0.00033]
      },
      false,
    )
    for (let i = 0; i < 10; i++) {
      const [x, y, z] = lid(0.48 + 0.049 * i, 0.31)
      arc(
        head,
        ebony,
        0.00024,
        [
          [x, y, z],
          [x + side * 0.00027 * i, y - 0.0016, z + 0.0028],
          [x + side * (0.0007 * i), y - 0.002 + i * 0.00037, z + 0.0045 + 0.00039 * i],
        ],
        4,
      )
    }
    const lidGold = Array.from({ length: 16 }, (_, i) => {
      const [x, y] = lid(0.09 + i * 0.054, 1)
      return [x, y + 0.002, faceZ(x, y + 0.002) + 0.00065]
    })
    arc(head, gilt, 0.00038, lidGold, 24)
    oval(
      head,
      wood,
      [side * 0.007, -0.0415, faceZ(side * 0.007, -0.0415)],
      0.0026,
      0.00115,
      0.00072,
      1.14,
      side * 0.15,
    )
    oval(head, ivory, [side * 0.075, -0.026, -0.005], 0.012, 0.021, 0.012)
    const drop = group(head, side * 0.081, -0.041, 0.001)
    earrings.push(drop)
    oval(drop, gilt, [0, 0, 0], 0.007, 0.007, 0.004)
    oval(drop, pearl, [0, 0, 0.002], 0.004, 0.004, 0.003)
    round(
      drop,
      gilt,
      0.0013,
      (u) => [0.009 * sin(tau * u), -0.023 + 0.019 * cos(tau * u), 0],
      32,
      6,
    )
    oval(drop, ribbon, [0, -0.035, 0], 0.005, 0.011, 0.005)
    oval(drop, gilt, [0, -0.046, 0], 0.0025, 0.003, 0.0025)
    round(
      drop,
      darkgold,
      0.00075,
      (u) => [0.006 * sin(u * tau), -0.024 + 0.016 * cos(u * tau), 0],
      28,
    )
    for (let i = 0; i < 6; i++) {
      const a = (i * pi) / 3
      oval(
        drop,
        gilt,
        [0.0082 * sin(a), -0.023 + 0.0175 * cos(a), 0],
        0.0016,
        0.0019,
        0.0017,
        0,
        0,
        0,
        7,
      )
    }
    oval(drop, pearl, [0, -0.015, 0], 0.0027, 0.004, 0.0027)
    pack(drop)
  }
  for (const upper of [true, false])
    sheet(
      head,
      upper ? lips : ribbon,
      36,
      6,
      (u, v) => {
        const a = u * 2 - 1,
          x = 0.019 * a,
          y =
            -0.06 +
            a * a * 0.00098 +
            0.00039 * sin(a * 2) +
            (upper
              ? (0.004 + 0.0023 * gauss(Math.abs(a) - 0.35, 0.19)) * (1 - a * a)
              : -0.006 * (1 - a * a)) *
              v
        return [x, y, faceZ(x, y) + 0.00045 + (0.001 + 0.0027 * sin(v * pi)) * (1 - a * a)]
      },
      false,
    )
  arc(
    head,
    wood,
    0.00045,
    Array.from({ length: 22 }, (_, i) => {
      let a = i / 10.5 - 1,
        x = 0.019 * a,
        y = -0.06 + a * a * 0.00098 + 0.00039 * sin(a * 2)
      return [x, y, faceZ(x, y) + 0.00065 + 0.0015 * (1 - a * a)]
    }),
  )
  // Cascades carved from dark walnut, with a hand-chased gold parting.
  // Each lock follows the contour of the head and vanishes under the bun.
  const auburn = material(0x34151d)
  const russet = material(0x582122)
  function cap(a, v, out = 0) {
    const end =
      2.023 -
      0.801 * cos(a) +
      0.094 * gauss(a, 0.19) -
      0.26 * gauss(pi - Math.abs(a), 0.73) -
      0.101 * gauss(Math.abs(a) - 0.63, 0.48) +
      0.068 * sin(a * 3) * gauss(a, 1)
    const wave = (1 - v) * end
    const r = 0.004 * sin(v * pi) + out
    const turn = a + 0.058 * sin(wave * 3) * gauss(a, 1.22) + 0.065 * sin(a) * sin(v * pi * 1.72)
    return [
      (0.0865 + r) * sin(wave) * sin(turn),
      0.014 + (0.116 + r) * cos(wave),
      -0.015 + (0.105 + r) * sin(wave) * cos(turn),
    ]
  }
  sheet(head, hair, 72, 22, (u, v) => cap(tau * u - pi, v))
  // A rolled-under lip closes the cap at the temples, fringe and nape.
  sheet(head, hair, 84, 5, (u, v) => {
    const a = tau * u - pi
    const [x, y, z] = cap(a, 0, 0.0002)
    const t = 1 - v
    const w = 1 - 0.38 * t ** 1.4
    return [x * w, y - 0.003 * sin(t * pi) + (0.074 - 0.056 * cos(a)) * t ** 1.86, z * w]
  })
  for (const sign of [-1, 1]) {
    for (let lock = 0; lock < 9; lock++) {
      const strand = (u, v, out = 0) => {
        const a = u * pi - 0.27 * sin(pi * u)
        const base = 0.006 + 0.115 * lock + 0.022 * sin(lock * 3.711)
        const thickness = 0.122 + 0.022 * sin((lock + 1) * 3.711) - 0.022 * sin(lock * 3.711)
        const t = base + thickness * v
        const root = Math.min(
          1,
          t +
            0.058 * sin(a * 2.76 + sign * 0.65) * sin(a) * cos(t * pi) * (1 - t) -
            0.275 * sin(a * 0.71) * t ** 2 * (1 - t) ** 2 * 14 +
            0.017 * cos(a * 5.4 + lock * 0.36 + sign * 0.81) * sin(a),
        )
        const shell =
          (0.001 +
            0.0052 * Math.pow(Math.max(0, sin(pi * v)), 0.56) +
            0.00085 * sin(3 * v * tau + lock) +
            out) *
          (1 - 0.48 * t) *
          (0.7 + 0.31 * sin(a))
        return cap(a * sign, root, shell)
      }
      sheet(head, lock % 3 === 1 ? hair : auburn, 40, 7, (u, v) => strand(u, v), false)
      if (lock < 7) {
        for (const h of lock % 2 === 0 ? [0.22, 0.46] : [0.22]) {
          const col = h === 0.46 && lock % 3 === 0 ? russet : h === 0.22 ? tress : hair
          arc(
            head,
            col,
            0.00048,
            Array.from({ length: 25 }, (_, j) =>
              strand(0.001 + j * 0.04, h + 0.045 * sin(lock + j * 0.44), 0.00006),
            ),
            27,
            3,
          )
        }
      }
    }
    // Taper the loose side curl down to a chisel point.
    const curl = [
      [sign * 0.061, 0.044, 0.035],
      [sign * 0.073, 0.019, 0.041],
      [sign * 0.078, 0.004, 0.031],
      [sign * 0.076, -0.012, 0.029],
      [sign * 0.069, -0.023, 0.037],
      [sign * 0.071, -0.032, 0.033],
      [sign * 0.073, -0.031, 0.029],
      [sign * 0.073, -0.028, 0.03],
    ]
    const wave = new T.CatmullRomCurve3(curl.map((a) => V(...a)))
    for (const offset of [-1, 1]) {
      sheet(head, offset < 0 ? hair : tress, 8, 28, (u, v) => {
        const point = wave.getPoint(v)
        const tan = wave.getTangent(v)
        const ax = tan
          .clone()
          .cross(V(1, 0, 0))
          .normalize()
        const ay = ax.clone().cross(tan)
        const w = 0.0032 * (1 - v) ** 0.76 + 0.00006
        return point
          .addScaledVector(ax, w * (0.75 * offset + cos(u * tau)))
          .addScaledVector(ay, w * sin(u * tau))
          .toArray()
      })
    }
  }
  arc(
    head,
    gilt,
    0.00087,
    Array.from({ length: 21 }, (_, j) => cap(0, 0.011 + j * 0.049, 0.006)),
    38,
  )
  const centre = cap(0, 0.024, 0.0056)
  oval(head, gilt, centre, 0.0036, 0.006, 0.003, 0.21)
  oval(head, ribbon, [centre[0], centre[1], centre[2] + 0.0016], 0.0021, 0.004, 0.0014, 0.24)
  oval(head, hair, [0, -0.002, -0.118], 0.073, 0.067, 0.058, 0, 0, 0, 24)
  // Coiled chignon. Narrow glinting ridges twist round the central hair pin.
  for (let i = 0; i < 4; i++) {
    const coil = (t, w = 0) => {
      const a = i * pi * 0.5 + 6.25 * t + w,
        b = 0.047 + 1.61 * t
      return [0.0685 * sin(b) * cos(a), -0.002 + 0.062 * sin(b) * sin(a), -0.115 - 0.056 * cos(b)]
    }
    for (let k = 0; k < 4; k++)
      arc(
        head,
        k === 2 ? auburn : k === 3 ? tress : hair,
        0.009,
        Array.from({ length: 23 }, (_, j) => coil(j / 22, 0.24 * k)),
        34,
        8,
      )
  }
  oval(head, darkgold, [0, -0.002, -0.18], 0.014, 0.014, 0.005)
  oval(head, gilt, [0, -0.002, -0.185], 0.011, 0.011, 0.002)
  oval(head, ribbon, [0, -0.002, -0.186], 0.007, 0.007, 0.005)
  for (let i = 0; i < 9; i++) {
    const a = (tau * i) / 9
    oval(
      head,
      pearl,
      [0.011 * cos(a), -0.002 + 0.011 * sin(a), -0.186],
      0.00184,
      0.00184,
      0.00184,
      0,
      0,
      0,
      7,
    )
  }
  const comb = group(head, 0, 0.048, -0.092)
  comb.rotation.x = -0.19
  for (let i = -6; i <= 6; i++) {
    const a = i * 0.142
    const radial = (d, t = 0) => [d * sin(a + t), d * cos(a + t), 0.01 * (a + t) ** 2]
    arc(comb, gilt, 0.0016, [radial(0.05), radial(0.086), radial(0.127)], 8)
    round(
      comb,
      gilt,
      0.00125,
      (u) => radial(0.105 + 0.022 * cos(tau * u), 0.057 * sin(tau * u)),
      22,
    )
    oval(comb, pearl, radial(0.13), 0.0035, 0.0035, 0.0035, 0, 0, 0, 8)
  }
  for (let d of [0.081, 0.09, 0.123])
    arc(
      comb,
      gilt,
      0.0017,
      Array.from({ length: 24 }, (_, i) => [
        d * sin(i * 0.074 - 0.85),
        d * cos(i * 0.074 - 0.85),
        0.01 * (i * 0.074 - 0.85) ** 2,
      ]),
      36,
    )
  comb.userData.fixed = true
  function rose(p, x, y, z, r, turn) {
    const flower = group(p, x, y, z)
    flower.rotation.y = turn
    // A graduated carmine glaze at each petal's root holds the shadows
    // between the folds when the flower turns through the spotlight.
    const red = new T.Color(0xc80924),
      tip = new T.Color(0xed2734)
    const wine = new T.Color(0x430316)
    for (let k = 0; k < 18; k++) {
      const t = (k + 1) / 18,
        a = k * 2.3999
      const petal = (u, v) => {
        const l = (u - 0.5) * 2
        const edge = 1 - l * l
        const b = a + l * (1.59 - 0.84 * t) * (0.8 + 0.2 * v) + 0.62 * v
        const crimp = 0.029 * sin(u * 14 + a) + 0.016 * sin(u * 22 - a)
        const w = v * (0.79 + 0.21 * edge)
        const rim = (0.13 + 0.86 * t) * (0.19 + 0.61 * w + 0.28 * w ** 4 + crimp * v ** 3)
        const lift =
          0.2 + w * (0.92 - 0.46 * t) - 0.12 * v ** 6 + 0.094 * l * sin(v * pi) + crimp * v ** 3
        return [r * rim * cos(b), r * rim * sin(b), r * lift]
      }
      const blade = sheet(flower, finishes[0], k > 8 ? 13 : 9, k > 8 ? 7 : 5, petal, false)
      const uv = blade.geometry.attributes.uv
      const color = new T.BufferAttribute(new Float32Array(uv.count * 3), 3)
      const pigment = wine.clone()
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i),
          v = uv.getY(i)
        pigment
          .copy(wine)
          .lerp(red, v * v * (0.59 + 0.17 * t + 0.24 * sin(pi * u)))
          .lerp(tip, 0.28 * v ** 7)
        color.setXYZ(i, pigment.r, pigment.g, pigment.b)
      }
      blade.geometry.setAttribute('color', color)
    }
    oval(flower, velvet, [0, 0, r * 0.11], r * 0.58, r * 0.58, r * 0.32)
    round(
      flower,
      darkgold,
      r * 0.033,
      (u) => [r * 0.53 * sin(tau * u), r * 0.53 * cos(tau * u), r * 0.016],
      22,
      4,
    )
    oval(flower, velvet, [0, 0, r * 0.65], r * 0.17, r * 0.17, r * 0.31)
    oval(flower, gilt, [0, 0, r * 0.946], r * 0.058, r * 0.058, r * 0.054)
    flower.userData.fixed = true
  }
  rose(head, -0.087, 0.025, -0.041, 0.049, -1.05)
  rose(head, -0.071, -0.011, -0.084, 0.031, -1.1)
  pack(head)
  // One seed of glass, caught at the lower edge of the painted lid.
  const glass = new T.Mesh(
    new T.SphereGeometry(1, 20, 16),
    new T.MeshStandardMaterial({
      color: 0xfbd6b2,
      metalness: 0.6,
      roughness: 0.084,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  )
  const spark = new T.Mesh(
    new T.SphereGeometry(0.225, 10, 8),
    new T.MeshBasicMaterial({ color: new T.Color(3.6, 2.7, 1.6) }),
  )
  spark.position.set(-0.63, 0.46, 0.63)
  glass.add(spark)
  head.add(glass)
  const path = Array.from({ length: 81 }, (_, i) => {
    const t = i / 80,
      x = -0.031 - 0.008 * sin(pi * t * 0.8),
      y = -0.015 - 0.064 * t
    return V(x, y, faceZ(x, y) + 0.0003)
  })
  const glassPath = new T.CatmullRomCurve3(path)
  // Seated bodice and neck with turned jewellery.
  const bodiceShape = [
    [1.314, 0.16, 0.11, -0.156],
    [1.43, 0.117, 0.084, -0.127],
    [1.495, 0.094, 0.078, -0.11],
    [1.56, 0.108, 0.08, -0.099],
    [1.66, 0.14, 0.109, -0.087],
    [1.701, 0.147, 0.119, -0.078],
    [1.74, 0.162, 0.102, -0.078],
    [1.785, 0.177, 0.076, -0.077],
    [1.808, 0.139, 0.067, -0.077],
    [1.84, 0.059, 0.05, -0.066],
    [1.855, 0.033, 0.043, -0.066],
  ]
  function bodice(u, v, extra = 0) {
    const [y, w, d, z] = profile(bodiceShape, v),
      a = tau * u
    return [sin(a) * (w + extra), y, z + cos(a) * (d + extra)]
  }
  sheet(body, brocade(silk, false, true), 72, 45, bodice)
  for (let i = 0; i < 18; i++)
    arc(
      body,
      i % 3 === 0 ? gilt : velvet,
      0.0014,
      Array.from({ length: 21 }, (_, k) => bodice(i / 18, 0.16 + k * 0.03, 0.001)),
      24,
    )
  for (const v of [0.205, 0.244, 0.788, 0.819, 0.878, 0.938])
    round(body, gilt, 0.002, (u) => bodice(u, v, 0.002))
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      arc(
        body,
        gilt,
        0.0014,
        Array.from({ length: 16 }, (_, j) =>
          bodice(
            s * ((j / 16) * 0.216),
            0.698 + i * 0.026 + sin(((j / 16) * pi) / 1.8) * (0.09 - i * 0.026),
            0.002,
          ),
        ),
        23,
      )
    }
  // A turned maple neck floats on a ball set into a shadowed brass collar.
  const neck = [
    [1.827, 0.044, -0.064],
    [1.857, 0.04, -0.059],
    [1.876, 0.041, -0.059],
    [1.9, 0.04, -0.054],
    [1.931, 0.039, -0.051],
    [1.94, 0.037, -0.049],
    [1.95, 0.032, -0.048],
    [1.977, 0.03, -0.044],
  ]
  sheet(body, ivory, 48, 19, (u, v) => {
    const [y, r, z] = profile(neck, v)
    return [r * sin(u * tau), y, z + r * cos(u * tau)]
  })
  oval(body, darkgold, [0, 1.963, -0.046], 0.0405, 0.035, 0.041, 0, 0, 0, 24)
  for (const [y, r, c] of [
    [1.928, 0.039, darkgold],
    [1.934, 0.039, gilt],
    [1.938, 0.038, gilt],
  ])
    round(
      body,
      c,
      0.0016,
      (u) => [
        (r + 0.001) * sin(tau * u),
        y,
        -0.051 + (y - 1.928) * 0.15 + (r + 0.001) * cos(tau * u),
      ],
      42,
    )
  sheet(body, velvet, 48, 8, (u, v) => [
    0.043 * sin(u * tau),
    1.851 + 0.024 * v,
    -0.059 + 0.043 * cos(u * tau),
  ])
  for (let i = 0; i < 2; i++)
    round(
      body,
      gilt,
      0.0018,
      (u) => [0.043 * sin(u * tau), 1.852 + 0.023 * i, -0.059 + 0.043 * cos(u * tau)],
      42,
    )
  for (let j = 0; j < 18; j++) {
    const a = (j * tau) / 18
    round(
      body,
      darkgold,
      0.0009,
      (u) => [
        0.044 * sin(a + 0.146 * sin(u * tau)),
        1.863 + 0.009 * cos(u * tau),
        -0.059 + 0.044 * cos(a + 0.146 * sin(u * tau)),
      ],
      12,
      4,
    )
    oval(
      body,
      pearl,
      [0.045 * sin(a), 1.863, -0.059 + 0.045 * cos(a)],
      0.0028,
      0.0033,
      0.0028,
      0,
      0,
      0,
      7,
    )
  }
  // The central garnet points down towards the strings.
  oval(body, gilt, [0, 1.854, -0.013], 0.009, 0.014, 0.003, 0, 0, 0, 14)
  oval(body, ribbon, [0, 1.854, -0.0108], 0.006, 0.011, 0.0025)
  oval(body, pearl, [0, 1.838, -0.011], 0.003, 0.005, 0.0029)
  rose(body, -0.124, 1.796, 0.002, 0.034, -0.45)
  pack(body)
  // The forward edge crosses the lap, bends over the knees and falls to
  // the apron. Rear fabric drapes around the sides of the seat.
  // Repeated silk brocade. The painted sprigs sit inside a raised metal
  // outline, using the same radius and centre as its path on the hem.
  const vermilion = brocade(ribbon),
    carmine = brocade(velvet, true)
  const layers = [
    [0.855, 0.53, 0.635, -0.63, 0.065],
    [0.885, 0.5, 0.6, -0.604, 0.055],
    [0.955, 0.462, 0.547, -0.561, 0.037],
    [1.12, 0.407, 0.5, -0.49, 0.031],
    [1.246, 0.34, 0.446, -0.4, 0.023],
    [1.315, 0.299, 0.401, -0.308, 0.016],
    [1.357, 0.266, 0.326, -0.295, 0.014],
    [1.368, 0.205, 0.15, -0.264, 0.013],
    [1.393, 0.159, 0.052, -0.235, 0.011],
    [1.442, 0.12, -0.025, -0.23, 0.006],
    [1.48, 0.105, -0.023, -0.205, 0.002],
  ]
  function skirt(u, v, extra = 0) {
    const [y, w, f, b, k] = profile(layers, v)
    const a = tau * u,
      ang = a + 0.137 * v + 0.047 * sin(a * 2 + v * 3)
    const wave = k * (sin(ang * 16) + 0.42 * sin(ang * 32 + 0.91) + 0.25 * sin(ang * 9 + v * 5))
    const billow = gauss(v - 0.605, 0.156)
    const x = sin(a) * (w + wave + extra)
    const ground =
      y +
      billow * (0.036 * sin(a) + 0.034 * gauss(x - 0.143, 0.115)) * Math.max(0, cos(a)) +
      0.013 * gauss(v, 0.07) * (0.6 + 0.4 * sin(ang * 16))
    const z = (b + f) / 2 + cos(a) * ((f - b) / 2 + wave + extra)
    const knee = 1.507 - 4.8 * (x - 0.036) ** 2 - 2.11 * (z - 0.115) ** 2
    const h =
      ground + (Math.log1p(exp((knee - ground) * 34)) / 34) * T.MathUtils.smoothstep(v, 0.4, 0.61)
    return [x, h, z]
  }
  sheet(dress, velvet, 144, 22, skirt)
  for (const v of [0.017, 0.042, 0.1, 0.904, 0.927, 0.96])
    round(dress, gilt, 0.0028, (u) => skirt(u, v, 0.002), 136, 4)
  for (const v of [0.04, 0.27, 0.48]) {
    const flounce = (u, q) => {
      const a = u * tau
      const drape = v + 0.029 * sin(a * 8 + 0.85) + 0.071 * (0.5 - 0.5 * cos(a)) + 0.232 * q
      const seam = v === 0.48 ? T.MathUtils.smoothstep(q, 0.63, 1) : 0
      const t = drape + (0.922 - drape) * seam
      const pt = skirt(
        u,
        t,
        0.012 +
          0.047 * (1 - q) ** 2 +
          0.006 * sin(a * 40 + t * 3) * (1 - q) ** 3 -
          0.018 * seam ** 6,
      )
      const knee =
        gauss(pt[0] - 0.036, 0.23) *
        gauss(pt[2] - 0.115, 0.236) *
        T.MathUtils.smoothstep(t, 0.4, 0.54)
      pt[1] = Math.max(0.854, pt[1] + knee * (0.013 + 0.012 * (1 - q)) * (1 - seam ** 4))
      if (v === 0.48) {
        // Lift the back ruffle onto the seat and gather it between the posts.
        const c = T.MathUtils.smoothstep(-pt[2], 0.21, 0.285)
        const gather = gauss(Math.abs(pt[0]) - 0.182, 0.071)
        pt[2] += c * gather * 0.066
        pt[1] += c * (Math.log1p(exp((1.357 + 0.009 * gather - pt[1]) * 91)) / 91)
      }
      return pt
    }
    const lace = sheet(dress, v === 0.27 ? carmine : vermilion, 240, v === 0.48 ? 20 : 12, flounce)
    const colors = new T.BufferAttribute(
      new Float32Array(lace.geometry.attributes.position.count * 3),
      3,
    )
    for (let i = 0; i < colors.count; i++) {
      const y = lace.geometry.attributes.uv.getY(i)
      const x = lace.geometry.attributes.uv.getX(i)
      const soft = 0.92 + 0.08 * sin(tau * 16 * x + 1.75 * y)
      const s = soft - (v === 0.48 ? 0.32 : 0.71) * y ** 1.25
      colors.setXYZ(i, s, s, s)
    }
    lace.geometry.setAttribute('color', colors)
    lace.material.vertexColors = true
    round(dress, gilt, 0.0031, (u) => flounce(u, 0), 240, 5)
    round(dress, darkgold, 0.0014, (u) => flounce(u, 0.14), 240, 3)
    for (let i = 0; i < 24; i++) {
      const u = (i + 0.5) / 24
      round(
        dress,
        gilt,
        0.00115,
        (t) => flounce(u + 0.009 * sin(tau * t), 0.31 + 0.17 * cos(tau * t)),
        16,
        3,
      )
    }
  }
  pack(dress)
  // The same fan appears on the peineta, the salon arch and the backrest.
  // The back posts terminate at the gilt lip of the upholstered seat.
  const railSeat = (a, r) => [0.238 * sin(a), 1.316 + r, -0.256 + 0.127 * cos(a)]
  oval(chair, wood, [0, 1.306, -0.256], 0.245, 0.037, 0.13, 0, 0, 0, 32)
  oval(chair, velvet, [0, 1.331, -0.256], 0.234, 0.024, 0.121, 0, 0, 0, 32)
  for (const h of [0, -0.012]) round(chair, gilt, 0.0035, (u) => railSeat(tau * u, h), 48)
  for (const side of [-1, 1]) {
    const x = side * 0.189
    const a = [
      [x, 1.314, -0.323],
      [x, 1.35, -0.328],
      [x, 1.38, -0.33],
      [x * 1.075, 1.713, -0.36],
    ]
    arc(chair, wood, 0.022, a, 16, 14)
    for (const dz of [-1, 1])
      arc(
        chair,
        darkgold,
        0.0016,
        a.map(([i, j, k]) => [i + side * 0.013, j, k + dz * 0.018]),
        21,
      )
    for (const h of [1.385, 1.464, 1.589, 1.71]) {
      const t = (h - 1.38) / 0.333
      const px = x * (1 + 0.075 * t),
        pz = -0.33 - 0.03 * t
      oval(chair, wood, [px, h, pz], 0.028, 0.017, 0.028, 0, 0, 0, 12)
      for (const i of [-1, 1])
        round(
          chair,
          gilt,
          0.0018,
          (u) => [px + 0.027 * sin(tau * u), h + 0.006 * i, pz + 0.027 * cos(tau * u)],
          18,
        )
    }
    oval(chair, darkgold, [x * 1.075, 1.727, -0.36], 0.017, 0.022, 0.017, 0, 0, 0, 16)
    oval(chair, gilt, [x * 1.075, 1.742, -0.36], 0.013, 0.017, 0.013, 0, 0, 0, 16)
    oval(chair, pearl, [x * 1.075, 1.76, -0.36], 0.005, 0.007, 0.005)
  }
  const rail = (x, h, d) => [x, h + 0.053 * cos(x * 7.85), d - 0.348 - 0.041 * cos(x * 7.85)]
  for (const [h, r] of [
    [1.446, 0.019],
    [1.647, 0.023],
  ]) {
    for (const offset of [0, 0.006]) {
      const rim = (t) => rail(0.2 * t, h + offset, offset === 0 ? 0 : -r - 0.001)
      arc(
        chair,
        offset === 0 ? wood : gilt,
        offset === 0 ? r : 0.0018,
        Array.from({ length: 17 }, (_, j) => rim(j / 8 - 1)),
        32,
        offset === 0 ? 12 : 5,
      )
    }
  }
  for (let k = -6; k <= 6; k++) {
    const bridge = (t, a = 0) => {
      const x = (0.003 + 0.026 * t) * k + a
      return rail(x, 1.44 + 0.205 * t, 0.012 * sin(pi * t))
    }
    const poly = Array.from({ length: 15 }, (_, j) => bridge(j / 14))
    arc(chair, wood, 0.0063, poly, 15)
    arc(
      chair,
      darkgold,
      0.0015,
      poly.map(([x, y, z]) => [x, y, z - 0.006]),
      10,
      3,
    )
    round(
      chair,
      gilt,
      0.00145,
      (u) => bridge(0.74 + 0.163 * cos(u * tau), 0.008 * sin(u * tau)),
      18,
      4,
    )
    oval(chair, gilt, bridge(0.54), 0.0079, 0.008, 0.008, 0, 0, 0, 9)
  }
  for (const [r, d, m] of [
    [0.045, 0.009, wood],
    [0.038, 0.027, gilt],
    [0.033, 0.03, velvet],
    [0.021, 0.037, darkgold],
    [0.012, 0.042, ribbon],
  ])
    oval(chair, m, [0, 1.505, -0.39 - d], r, r, 0.011, 0, 0, 0, 22)
  for (let i = 0; i < 10; i++) {
    const a = (tau * i) / 10
    oval(
      chair,
      gilt,
      [0.026 * cos(a), 1.505 + 0.026 * sin(a), -0.433],
      0.008,
      0.003,
      0.002,
      0,
      0,
      a,
      7,
    )
  }
  pack(chair)
  const hands = makeHands({
    T,
    bot,
    body,
    group,
    add,
    sheet,
    arc,
    round,
    oval,
    pack,
    profile,
    ivory,
    gilt,
    pearl,
    darkgold,
    silk,
    ribbon,
    velvet,
  })
  const rest = V(-0.075, 1.625, 0.15)
  // The long phrases precede and outlast the little hand impulses. The
  // shoulders carry the waltz; the gaze anticipates the changes of position.
  const ease = (v) => {
    v = Math.max(0, Math.min(1, v))
    return v * v * (3 - 2 * v)
  }
  let lastWall = 0,
    playWeight = 0,
    drift = 0
  function update(time, playing, notes, wallTime, manual, phraseTime = time) {
    const dt = Math.max(0, Math.min(0.1, wallTime - lastWall))
    lastWall = wallTime
    playWeight += ((playing && !manual ? 1 : 0) - playWeight) * (1 - exp(-dt * 4))
    drift += dt * (1 - 0.95 * playWeight)
    const n = hands.score(time, notes, manual)
    const final = notes.at(-1)?.t ?? 60,
      tail = time - final
    const settle = manual ? 0 : ease((tail - 0.15) / 1.45)
    const bow = manual ? 0 : ease((tail - 0.52) / 1.54)
    const lilting = playWeight * (1 - settle),
      t = drift + time
    const breath = sin(1.44 * t + 0.34 * sin(0.68 * t)),
      bar = time * ((2 * pi) / 1.128)
    const breatheAt = (centre, span) => exp(-(((phraseTime - centre) / span) ** 2))
    const lift =
      lilting *
      (0.68 * breatheAt(3.87, 0.74) +
        breatheAt(21.55, 1.2) +
        0.71 * breatheAt(30.38, 1.1) +
        0.91 * breatheAt(39.94, 1.23) +
        1.18 * breatheAt(50.55, 1.4) +
        0.91 * breatheAt(57.5, 1.04))
    const swing = sin(0.87 * t + 0.62 * sin(t * 0.41))
    const sway =
      0.017 * swing + 0.011 * breath + lilting * (0.017 * sin(bar * 0.25) + 0.009 * sin(bar - 1.2))
    const gesture = (manual?.age != null ? 0.55 : lilting) * (n.expression || 0)
    const lean = 0.016 + 0.022 * gesture + 0.115 * bow - 0.03 * lift
    body.rotation.set(lean, 0.033 * swing + 0.021 * lift, sway, 'ZXY')
    body.position.set(
      1.42 * sway,
      0.003 * breath + 0.68 * lean * lean,
      -1.42 * lean - 0.004 * swing,
    )
    head.position.set(0.002, 2.024 + 0.001 * breath, -0.034 + 0.004 * gesture)
    head.rotation.set(
      0.272 + 0.088 * gesture + 0.049 * breath - 0.279 * lift + 0.257 * bow,
      0.055 + 0.134 * swing + 0.232 * n.focus - 0.35 * lift - 0.33 * settle,
      -0.096 - 0.072 * swing + 0.096 * lift - 0.092 * bow,
      'YXZ',
    )
    const forming = ease((phraseTime - 52.96) / 1.88) * (1 - ease((phraseTime - 57.28) / 1.33))
    glass.visible = !manual && forming > 0 && final > 54
    if (glass.visible) {
      const slide = ease((phraseTime - 54.92) / 3.23)
      glassPath.getPoint(slide, glass.position)
      glass.rotation.set(0.29 + slide * 0.53, -0.44, -0.31 + 0.6 * slide)
      glass.scale.set(0.00238, 0.00232 + 0.0014 * sin(pi * slide), 0.00189).multiplyScalar(forming)
    }
    for (const e of earrings) {
      e.rotation.z = -head.rotation.z + 0.043 * sin(1.73 * t) - sway
      e.rotation.x = -head.rotation.x - lean + 0.045 * sin(1.66 * t)
    }
    instrument.position.copy(rest)
    instrument.position.y += breath * 0.003 + gesture * 0.003 - 0.007 * settle
    instrument.position.x -= sway * 0.24
    instrument.position.z += lean * 0.212 - 0.004 * breath
    instrument.rotation.set(
      0.23 * lean,
      0.018 * swing,
      -1.15 + 0.011 * breath + 0.004 * gesture + sway * 0.47,
    )
    instrument.updateMatrixWorld(true)
    body.updateMatrixWorld(true)
    hands.update(instrument, n, wallTime, playing || manual)
  }
  update(0, false, [], 0, null)
  return { update, head, body }
}
