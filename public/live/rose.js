import * as T from '../vendor/three.module.min.js'
import { mergeGeometries, mergeVertices } from '../vendor/BufferGeometryUtils.js'

const { PI, sin, cos } = Math
const tau = 2 * PI
const v = (...args) => new T.Vector3(...args)
const colour = (hex) => new T.Color(hex)

export function surface(m, n, fn) {
  const p = [],
    uv = [],
    rgb = [],
    idx = []
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= m; i++) {
      const u = i / m,
        v = j / n
      let [x, y, z, c] = fn(u, v)
      p.push(x, y, z)
      uv.push(u, v)
      if (c) rgb.push(c.r, c.g, c.b)
      const k = j * (m + 1) + i
      if (i * j) idx.push(k - m - 2, k - m - 1, k, k - m - 2, k, k - 1)
    }
  const g = new T.BufferGeometry()
  for (const [key, arr, stride] of [
    ['position', p, 3],
    ['uv', uv, 2],
    ['color', rgb, 3],
  ])
    if (arr.length) g.setAttribute(key, new T.Float32BufferAttribute(arr, stride))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function join(pieces) {
  const result = mergeGeometries(pieces)
  for (const g of pieces) g.dispose()
  return result
}

function petals() {
  // Count, radius and height in millimetres. Tight folds in the bud,
  // cupped petals through the middle and three loose guard petals.
  const rings = [
    [3, 5, 49],
    [4, 10.8, 47],
    [5, 17.7, 46],
    [5, 25.8, 44],
    [6, 35.8, 41],
    [6, 46.5, 36],
    [3, 53, 31],
  ]
  const wine = colour(0x420726),
    red = colour(0xab092a),
    scarlet = colour(0xe33331),
    blush = colour(0xff7660)
  const geo = []
  for (const [j, [count, width, height]] of rings.entries()) {
    const open = j / (rings.length - 1)
    for (let i = 0; i < count; i++) {
      const angle = j * 2.4 + (tau * i) / count + 0.064 * sin(3.7 * i + j)
      const twist = 0.46 + 1.11 * (1 - open) ** 2 + 0.32 * sin(2.6 * i + 0.7 * j)
      const size = 0.986 + 0.049 * sin(i * 4.12 + j * 3.3)
      const span = ((1.57 - open * 0.14 + 0.115 * sin(i * 4.9 + j * 1.2)) * PI) / count
      const rise = height + 2.1 * sin(i * 2.34 + j * 2.9)
      const lip = 1.74 + open * (5.8 + 1.1 * cos(2.83 * i))
      const pigment = red.clone().lerp(scarlet, 0.05 + 0.59 * open + 0.072 * sin(angle * 7))
      geo.push(
        surface(j === 6 ? 38 : 26, j > 4 ? 20 : 15, (u, t) => {
          const q = u * 2 - 1
          const crease = sin(6.4 * q + angle * 0.7) + 0.45 * cos(q * 13.72 + angle * 4)
          const corner = q * q * (0.38 + 0.62 * q ** 4)
          const fold = t ** 7
          const turn =
            angle + span * q * (0.81 + 0.19 * sin(PI * t * 0.8) - 0.12 * fold) + twist * (t - 0.62)
          const rim = width * size * (1 - 0.19 * corner + 0.134 * q)
          const root = 2.4 + 9.4 * open
          const cup = (1.65 + open * 1.64) * sin(PI * t)
          const r =
            (1 - t) * root +
            t * rim +
            cup +
            lip * (fold - t * t * 0.55) +
            (0.42 + open * 0.76) * t ** 3 * crease
          const h =
            rise * (t - 0.27 * corner * t ** 2) -
            lip * fold +
            1.82 * sin(PI * t) * (q + open) +
            (0.63 + open * 0.66) * t ** 4 * crease
          const edge = t ** 9
          const c = wine.clone().lerp(pigment, t ** 1.64 * (1 - 0.46 * corner))
          c.lerp(blush, edge * (0.205 - 0.019 * open) * (1 - 0.81 * corner))
          c.multiplyScalar((0.41 + 0.62 * t) * (1.02 - 0.22 * open + 0.064 * crease + 0.082 * q))
          return [0.001 * r * sin(turn), 0.001 * h, 0.001 * r * cos(turn), c]
        }),
      )
    }
  }
  return join(geo)
}

// The petals grow out of a single pleated cup. Underneath, the receptacle
// closes against its rounded bottom, safely behind every fold.
function heart() {
  const bud = colour(0x520722),
    base = colour(0x350619)
  // No UV seam through the heart when the pleats are lit from the side.
  const shell = new T.SphereGeometry(1, 48, 24)
  shell.deleteAttribute('uv')
  shell.deleteAttribute('normal')
  const g = mergeVertices(shell)
  shell.dispose()
  const pos = g.attributes.position
  const rgb = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    const t = 0.5 + 0.5 * y
    const a = Math.atan2(x, z)
    const radius = 0.0275 * (1.36 - 0.86 * t) * (1 + 0.09 * sin(a * 7 + 2 * t))
    pos.setXYZ(i, x * radius, -0.001 + 0.023 * t, z * radius)
    rgb.push(...base.clone().lerp(bud, t).toArray())
  }
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.computeVertexNormals()
  return g
}
function calyx() {
  const geo = []
  const base = colour(0x2a2615),
    tip = colour(0x586125)
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5
    geo.push(
      surface(8, 10, (u, t) => {
        const r = 0.004 + 0.017 * t
        const q = 2 * u - 1
        const turn = a + 0.31 * q * (1.25 - t) + 0.19 * t
        return [
          r * sin(turn),
          -0.0074 + 0.009 * t + 0.001 * (1 - q * q),
          r * cos(turn),
          base.clone().lerp(tip, t),
        ]
      }),
    )
  }
  return join(geo)
}

function blade(origin, angle, length, curl, lift) {
  const dark = colour(0x19331d),
    green = colour(0x47633a),
    rib = colour(0xb39251)
  const lower = [],
    upper = []
  const g = surface(16, 56, (u, t) => {
    const q = 2 * u - 1,
      edge = Math.abs(q)
    const fold = (0.001 + 0.999 * sin(PI * t)) ** 0.83
    const vane = 18 * sin(t * 0.51) + t * 26 - edge * 4 - 0.21 * q
    const branch = (0.5 + 0.5 * sin(vane)) ** 6
    const serration = 1 + (0.027 * sin(PI * t * 28) + 0.011 * cos(PI * t * 56)) * edge ** 3
    const w = length * fold * (0.238 - 0.018 * t) * serration * q
    const s = length * t
    const a = angle + curl * t
    const x = origin.x + sin(a) * s + cos(a) * w
    const z = origin.z - cos(a) * s + sin(a) * w
    const y =
      origin.y +
      lift * t +
      fold * (0.0026 + 0.004 * edge + 0.0024 * q + 0.00035 * sin(vane) + 0.00017 * branch)
    if (q === -1) lower.push([x, z])
    if (q === 1) upper.push([x, z])
    const c = dark.clone().lerp(green, 0.22 + 0.6 * t + 0.08 * q + 0.145 * sin(vane))
    c.lerp(rib, (0.22 + 0.12 * t) * (1 - edge) ** 18 + 0.115 * branch * (1 - edge))
    return [x, y, z, c]
  })
  return { g, contour: [...upper, ...lower.reverse()] }
}

export function cutRose() {
  const rose = new T.Group()
  rose.name = 'For Mamá'
  const bloom = new T.Group()
  bloom.name = 'Carmine bloom'
  rose.add(bloom)
  bloom.position.set(0.117, 0.0158, -0.069)
  bloom.rotation.set(0.248, -0.37, 0.49)
  bloom.updateMatrix()
  const greens = new T.MeshStandardMaterial({
    roughness: 0.64,
    side: T.DoubleSide,
    vertexColors: true,
  })
  function mount(parent, name, g, finish, roughness = 0.63) {
    const m = finish.isMaterial ? finish : new T.MeshStandardMaterial({ roughness, color: finish })
    const o = new T.Mesh(g, m)
    o.name = name
    parent.add(o)
    return o
  }
  mount(
    bloom,
    'Rose petals',
    petals(),
    new T.MeshStandardMaterial({ roughness: 0.68, vertexColors: true, side: T.DoubleSide }),
  )
  // A closed red bud behind the rolled tips seals the sightline down the stem.
  mount(
    bloom,
    'Wine heart',
    heart(),
    new T.MeshStandardMaterial({ roughness: 0.78, vertexColors: true }),
  )
  const base = mount(bloom, 'Receptacle', new T.SphereGeometry(0.007, 18, 12), 0x36411c)
  base.position.y = -0.0035
  mount(bloom, 'Sepals', calyx(), greens)
  const curve = new T.CatmullRomCurve3([
    v(0.053, 0.00035, 0.174),
    v(0.058, 0.0116, 0.151),
    v(0.062, 0.0134, 0.138),
    v(0.074, 0.0124, 0.084),
    v(0.088, 0.0095, 0.035),
    v(0.104, 0.0088, -0.009),
    v(0.117, 0.0095, -0.046),
    v(0, -0.0055, 0).applyMatrix4(bloom.matrix),
  ])
  mount(rose, 'Stem', new T.TubeGeometry(curve, 44, 0.00265, 12), 0x516026)
  const end = mount(rose, 'Fresh cut', new T.CircleGeometry(0.00266, 12), 0xb68f64)
  end.position.copy(curve.getPoint(0))
  end.quaternion.setFromUnitVectors(v(0, 0, 1), curve.getTangent(0).negate())
  const leaves = [],
    shadows = []
  for (const [from, angle, L, curl, lift] of [
    [0.62, -0.91, 0.043, 0.14, 0.004],
    [0.53, 1.07, 0.08, -0.21, 0.01],
    [0.345, 0.61, 0.05, 0.12, 0.007],
  ]) {
    const { g, contour } = blade(curve.getPoint(from), angle, L, curl, lift)
    leaves.push(g)
    shadows.push({ points: contour, blur: 0.007, alpha: 0.47 })
  }
  mount(rose, 'Leaflets', join(leaves), greens)
  shadows.push({
    points: curve.getPoints(26).map((p) => [p.x, p.z]),
    width: 0.0055,
    blur: 0.0029,
    alpha: 0.78,
  })
  const centreXZ = v(0, 0.028, 0).applyMatrix4(bloom.matrix)
  shadows.push({
    points: Array.from({ length: 32 }, (_, i) => [
      centreXZ.x + 0.052 * sin((i * tau) / 32),
      centreXZ.z + 0.052 * cos((i * tau) / 32),
    ]),
    blur: 0.018,
    alpha: 0.82,
  })
  return { rose, shadows }
}
