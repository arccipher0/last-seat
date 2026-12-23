// Elena is a carved musical automaton. Dimensions are metres throughout.
import * as T from '../vendor/three.module.min.js'
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js'
import { support, articulate } from './support.js'
import { phrasing } from './phrasing.js'
import { pendants } from './pendants.js'
import { gown } from './gown.js'
import { foundation } from './chair.js'
import { makeHands } from './player-hands.js'
import { tear } from './tear.js'
import { brocade } from './brocade.js'
import { varnish, walnut, petals } from './carving.js'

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
    material(0xffffff, 0.276, 0.74),
    material(0xffffff, 0.39),
    material(0xffffff, 0.56),
    material(0xffffff, 0.46),
  ]
  for (const m of finishes) m.vertexColors = true
  varnish(finishes[0], 'limb')
  walnut(finishes[3])
  petals(finishes[4])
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
          const finish = o.userData.lock
            ? 3
            : m.metalness > 0.4
              ? 2
              : m.metalness > 0.1
                ? 1
                : p === head && m !== ivory
                  ? 5
                  : 0
          m = finishes[finish]
        }
        if (!byMat.has(m)) byMat.set(m, [])
        byMat.get(m).push(geo)
        p.remove(o)
      }
    for (const [m, g] of byMat) {
      const mesh = add(p, g.length === 1 ? g[0] : mergeGeometries(g), m)
      if (g.length > 1) g.forEach((h) => h.dispose())
      mesh.castShadow = m !== finishes[2]
      if (p === head) mesh.userData.portrait = true
    }
  }
  const bot = group(scene),
    body = group(bot),
    spindle = group(body),
    head = group(spindle),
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
  // The eyelids and the bridge of the nose need close sampling to carry
  // the soft shadows of the lashes and hair as she turns into the light.
  enamel.shadowSide = T.BackSide
  const mask = sheet(head, enamel, 180, 184, (u, v) => face(tau * u - pi + 0.69 * sin(tau * u), v))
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
  for (const side of [-1, 1]) {
    const lid = (u, w) => {
      const x = side * (0.013 + 0.044 * u),
        y = -0.0103 - 0.0039 * sin(pi * u) + 0.006 * u ** 3 + 0.004 * (0.024 + sin(u * 2.963)) * w
      return [x, y, faceZ(x, y) + 0.00048 + u ** 10 * 0.00134]
    }
    sheet(head, ebony, 56, 4, lid, false)
    // Each tapered lash is swept in the plane of the closed eyelid.
    // The free end curls back into the light. Stagger the little fans.
    for (let i = 0; i < 11; i++) {
      const spread = i / 10
      const [x, y, z] = lid(0.416 + 0.053 * i + 0.006 * sin(i * 3.73), 0.21)
      const width = 0.00029 + 0.00009 * sin(i * 2.38)
      const len = 0.0046 + 0.0032 * spread + 0.00042 * sin(i * 1.243)
      const direction = side * (0.09 + spread * 0.8 + 0.053 * sin(i * 3.6))
      sheet(head, ebony, 7, 11, (u, v) => {
        const reach = len * v
        const r = width * (1.008 - v * v) ** 0.75
        const across = r * cos(u * tau)
        const high = r * sin(u * tau)
        return [
          x + direction * reach + across,
          y - reach * (0.84 - v * (0.28 + 0.615 * spread)) + high,
          z + reach * (1.12 - 0.27 * v) - direction * across + high * (0.56 - 0.52 * v),
        ]
      })
    }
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
    // A small planed hollow and a softer lobe where the earring hinges.
    const ear = sheet(head, ivory, 40, 32, (u, v) => {
      const t = v * pi
      const h = -cos(t),
        local = sin(t)
      const across = cos(tau * u) * local,
        length = -side * sin(tau * u) * local
      const dent = gauss(h - 0.117, 0.495) * gauss(length - 0.061 + 0.412 * h * h, 0.533)
      const x = 0.0749 + (0.0123 - 0.0061 * dent + 0.0012 * gauss(h + 0.58, 0.36)) * across
      const y = -0.0261 + 0.02024 * h
      const z = -0.0041 + 0.0117 * length * (1 + 0.18 * h) - 0.0034 * h + 0.0011 * (1 - h * h)
      return [side * x, y, z]
    })
    const cheek = ear.geometry.attributes
    const warmth = new T.Color(0xbf6b46)
    const echo = new T.BufferAttribute(new Float32Array(cheek.position.count * 3), 3)
    for (let i = 0; i < echo.count; i++) {
      const x = Math.abs(cheek.position.getX(i)),
        y = cheek.position.getY(i),
        z = cheek.position.getZ(i)
      const r =
        gauss(y + 0.025, 0.01) * gauss(z + 0.0027, 0.0065) * T.MathUtils.smoothstep(x, 0.076, 0.081)
      const c = ivory.color.clone().lerp(warmth, 0.11 + 0.765 * r)
      echo.setXYZ(i, c.r, c.g, c.b)
    }
    ear.material = enamel
    ear.geometry.setAttribute('color', echo)
    const drop = group(head, side * 0.081, -0.041, 0.001)
    earrings.push(drop)
    oval(drop, gilt, [0, 0, 0], 0.007, 0.007, 0.004, 0, 0, 0, 24)
    oval(drop, pearl, [0, 0, 0.002], 0.004, 0.004, 0.003)
    round(
      drop,
      gilt,
      0.0013,
      (u) => [0.009 * sin(tau * u), -0.023 + 0.019 * cos(tau * u), 0],
      32,
      6,
    )
    oval(drop, ribbon, [0, -0.035, 0], 0.005, 0.011, 0.005, 0, 0, 0, 20)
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
      42,
      10,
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
    const x = (0.0865 + r) * sin(wave) * sin(turn)
    const y = 0.014 + (0.116 + r) * cos(wave)
    const z = -0.015 + (0.105 + r) * sin(wave) * cos(turn)
    // Turn the front locks inward and up at the ear. The opening carries
    // through the cap and all the scallops, including the rolled lip.
    const tuck = gauss(y + 0.033, 0.027) * gauss(z + 0.002, 0.024)
    return [x * (1 - 0.156 * tuck), y + 0.005 * tuck, z - 0.0024 * tuck]
  }
  sheet(head, hair, 160, 40, (u, v) => cap(tau * u - pi, v))
  // A rolled-under lip closes the cap at the temples, fringe and nape.
  sheet(head, hair, 160, 10, (u, v) => {
    const a = tau * u - pi
    const [x, y, z] = cap(a, 0)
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
        // Two chased grooves sit in one continuous piece of walnut.
        // The small wandering veins follow their centres in the varnish.
        const g = sin(10.56 * u + lock) * 0.04
        const dome = Math.max(0, sin(pi * v))
        const shell =
          (0.00125 +
            0.0053 * dome ** 0.64 -
            0.00096 * gauss(v - g - 0.225, 0.071) -
            0.00061 * gauss(v + g - 0.57, 0.093) +
            0.00032 * sin(3 * v * tau + lock) * dome +
            out) *
          (1 - 0.48 * t) *
          (0.7 + 0.31 * sin(a))
        return cap(a * sign, root, shell)
      }
      const wave = sheet(head, lock % 3 === 1 ? hair : auburn, 80, 23, strand, false)
      wave.userData.lock = true
      const path = wave.geometry.attributes.uv
      for (let i = 0; i < path.count; ++i) path.setX(i, path.getX(i) + lock / 10.56)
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
      sheet(head, offset < 0 ? hair : tress, 12, 46, (u, v) => {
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
  // A little walnut ridge carries the inlay between the scallops.
  // Roll it into the crown before it disappears into the bun.
  for (const wire of [false, true]) {
    const part = (u, v) => {
      const t = 0.014 + v * 0.975
      const ease = 1 - T.MathUtils.smoothstep(t, 0.795, 1)
      const depth = (0.00509 - 0.00239 * t) * ease
      const w = (wire ? 0.0009 : 0.00221) * (1 - 0.16 * t) * ease
      const sink = 0.0014 * (1 - ease)
      const r = wire ? depth + w * (cos(tau * u) - 0.31) : depth * (0.31 + 0.69 * cos(tau * u))
      const [x, y, z] = cap(0, t, r - sink)
      return [x + w * sin(tau * u), y, z]
    }
    sheet(head, wire ? gilt : hair, 14, 84, part)
  }
  const centre = cap(0, 0.024, 0.00516)
  oval(head, gilt, centre, 0.0036, 0.006, 0.003, 0.21)
  oval(head, ribbon, [centre[0], centre[1], centre[2] + 0.0016], 0.0021, 0.004, 0.0014, 0.24)
  oval(head, hair, [0, -0.002, -0.118], 0.073, 0.067, 0.058, 0, 0, 0, 32)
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
        42,
        10,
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
    oval(comb, pearl, radial(0.13), 0.0035, 0.0035, 0.0035, 0, 0, 0, 15)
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
    const red = new T.Color(0xc50828),
      tip = new T.Color(0xf4373e)
    const wine = new T.Color(0x430316)
    for (let k = 0; k < 18; k++) {
      const t = (k + 1) / 18,
        a = k * 2.3999
      const petal = (u, v) => {
        const l = (u - 0.5) * 2
        const edge = 1 - l * l
        const b = a + l * (1.59 - 0.84 * t) * (0.8 + 0.2 * v) + 0.62 * v
        const crimp = 0.034 * sin(u * 13 + a) + 0.015 * sin(u * 22 - a)
        const lip = (0.064 + 0.026 * sin(u * 12 + 1.5 * a)) * (0.54 + t * 0.47) * v ** 8
        const w = v * (0.79 + 0.21 * edge)
        const rim = (0.13 + 0.86 * t) * (0.19 + 0.61 * w + 0.224 * w ** 4 + lip + crimp * v ** 3)
        const lift =
          0.2 +
          w * (0.92 - 0.46 * t) -
          0.05 * v ** 6 -
          lip +
          0.094 * l * sin(v * pi) +
          crimp * v ** 3
        return [r * rim * cos(b), r * rim * sin(b), r * lift]
      }
      const large = k > 8 && r > 0.035
      const blade = sheet(flower, finishes[4], large ? 30 : 22, large ? 15 : 11, petal, false)
      const uv = blade.geometry.attributes.uv
      const color = new T.BufferAttribute(new Float32Array(uv.count * 3), 3)
      const pigment = wine.clone()
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i),
          v = uv.getY(i)
        pigment
          .copy(wine)
          .lerp(red, v * v * (0.59 + 0.17 * t + 0.24 * sin(pi * u)))
          .lerp(tip, (0.26 + 0.12 * sin(k + u * 4)) * v ** 7)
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
    oval(flower, velvet, [0, 0, r * 0.65], r * 0.125, r * 0.125, r * 0.276, 0, 0, 0, 18)
    oval(flower, gilt, [0, 0, r * 0.923], r * 0.054, r * 0.054, r * 0.052, 0, 0, 0, 16)
    flower.userData.fixed = p === head
    return flower
  }
  rose(head, -0.087, 0.025, -0.041, 0.049, -1.05)
  rose(head, -0.071, -0.011, -0.084, 0.031, -1.1)
  pack(head)
  const wet = tear(head, faceZ)
  // Seated bodice and neck with turned jewellery.
  const bodiceShape = [
    [1.39, 0.137, 0.088, -0.146],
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
  sheet(spindle, ivory, 48, 19, (u, v) => {
    const [y, r, z] = profile(neck, v)
    return [r * sin(u * tau), y, z + r * cos(u * tau)]
  })
  oval(spindle, darkgold, [0, 1.963, -0.046], 0.0405, 0.035, 0.041, 0, 0, 0, 24)
  for (const [y, r, c] of [
    [1.928, 0.039, darkgold],
    [1.934, 0.039, gilt],
    [1.938, 0.038, gilt],
  ])
    round(
      spindle,
      c,
      0.0016,
      (u) => [
        (r + 0.001) * sin(tau * u),
        y,
        -0.051 + (y - 1.928) * 0.15 + (r + 0.001) * cos(tau * u),
      ],
      42,
    )
  pack(spindle)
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
  const brooch = rose(body, -0.124, 1.796, 0.002, 0.034, -0.45)
  pack(brooch)
  pack(body)
  const hem = gown(dress, { sheet, round, profile, gauss, velvet, ribbon, gilt })
  pack(dress)
  // The same fan appears on the peineta, the salon arch and the backrest.
  // The back posts terminate at the gilt lip of the upholstered seat.
  chair.name = 'Salon chair'
  foundation(chair, hem, { sheet, round, arc, oval, profile, wood, velvet, gilt, darkgold })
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
  const bearings = support(body, dress, brooch, instrument)
  const hands = makeHands({
    shoulders: bearings.shoulders,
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
    ribbon,
    velvet,
  })
  const performance = phrasing()
  const jewellery = pendants(head, earrings)
  body.name = 'Back'
  spindle.name = 'Neck'
  head.name = 'Elena'
  dress.name = 'Brocade'
  brooch.name = 'Corsage'
  function update(
    time,
    playing,
    notes,
    wallTime,
    manual,
    phraseTime = time,
    mode,
    mapTime,
    cut = false,
  ) {
    const kind = mode || (manual ? 'manual' : !playing && !time ? 'wait' : 'concert')
    // The lesson draws the picking hand aside to make room for the visitor.
    // Only a continuous camera move should see it travel back to the strings.
    const q = hands.score(time, notes, manual, wallTime, cut || (playing && !manual && time >= 0))
    const p = performance(notes, time, phraseTime, wallTime, kind, manual, mapTime, cut)
    const final = notes.at(-1)?.t ?? 60
    articulate(p, body, spindle, head)
    body.updateMatrixWorld(true)
    brooch.rotation.x = 0.029 * (p.volume - 0.45) + 0.017 * p.weight
    instrument.position.x = -0.075 + 0.0034 * p.sway - 0.0022 * p.twist
    instrument.rotation.set(
      0.33 * p.lean - 0.017 * (p.volume - 0.4),
      0.461 * p.turn - 0.004 * p.pluck + 0.432 * p.lean + 0.18 * p.tilt,
      -1.15 + p.rock,
      'YXZ',
    )
    bearings.dress(p)
    wet(kind === 'concert' && final > 54 ? phraseTime : 0)
    jewellery(p.time, p.history)
    hands.update(instrument, q, p)
  }
  update(0, false, [], 0, null)
  return { update, head, body, hem }
}
