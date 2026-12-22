import * as T from '../vendor/three.module.min.js'
import { chairX } from '../room.js'
const { PI, sin, cos, pow } = Math
// A small pen alphabet. End strokes dovetail at the next letter's upstroke.
const nib = {
  M: [
    43,
    'M-3 -22 Q-5 -32 9 -40 Q15 -44 12 -34 L4 0 Q16 -26 25 -38 Q29 -43 26 -29 L21 -3 Q35 -33 42 -40 Q45 -42 42 -31 C31 4 36 6 46 -7',
  ],
  a: [21, 'M17 -15 C12 -26 -3 -10 3 -2 Q7 5 17 -17 Q12 10 22 -6'],
  m: [35, 'M0 -6 Q11 -28 6 -10 L4 0 Q19 -34 16 -9 L15 -1 C20 -12 31 -29 28 -12 Q24 8 36 -6'],
  á: [21, 'M17 -15 C12 -26 -3 -10 3 -2 Q7 5 17 -17 Q12 10 22 -6 M10 -26 L17 -34'],
  ',': [7, 'M4 -1 Q6 0 0 8'],
  I: [22, 'M-2 -28 Q0 -36 26 -37 M15 -36 L9 -2 M-1 1 Q2 -4 22 -2'],
  f: [16, 'M0 -6 Q22 -30 15 -38 C6 -46 2 17 7 18 Q13 17 8 -6 Q12 -4 17 -7'],
  i: [12, 'M0 -6 Q11 -28 6 -12 Q2 7 13 -6 M8 -25 L8 -27'],
  n: [24, 'M0 -6 Q11 -27 6 -11 L4 0 Q22 -36 17 -9 Q15 6 25 -6'],
  l: [12, 'M0 -6 C19 -30 9 -51 5 -26 Q-1 12 13 -6'],
  y: [21, 'M0 -6 Q8 -27 6 -13 Q1 15 18 -16 C13 22 6 25 1 19 Q-4 12 22 -6'],
  e: [16, 'M0 -6 C13 -7 14 -22 7 -18 C-3 -11 1 10 17 -6'],
  r: [16, 'M0 -6 Q10 -23 5 -19 Q1 -14 12 -17 Q7 8 17 -6'],
  d: [22, 'M15 -15 C11 -27 -4 -8 3 -1 C13 8 27 -50 22 -38 Q17 -32 14 -10 Q11 6 23 -6'],
  t: [14, 'M0 -6 Q16 -41 10 -31 Q-4 14 15 -6 M-1 -20 L18 -22'],
  h: [22, 'M0 -6 C19 -34 8 -50 5 -27 L3 0 Q19 -33 16 -9 Q14 7 23 -6'],
  s: [15, 'M0 -6 L9 -18 C4 -11 17 -5 8 -1 Q5 1 2 -2 L16 -6'],
  o: [18, 'M12 -17 C2 -22 -3 1 6 0 C15 -1 16 -17 10 -17 Q7 -11 19 -8'],
  u: [23, 'M0 -6 Q8 -27 6 -13 Q1 15 18 -16 Q12 8 24 -6'],
  g: [22, 'M16 -15 C9 -26 -4 -8 3 -1 Q9 4 18 -18 C13 22 6 25 1 19 Q-4 12 23 -6'],
  '.': [6, 'M5 0 L5 -1'],
  E: [29, 'M28 -31 C36 -48 -6 -39 15 -22 C30 -28 -4 -20 3 -5 Q9 6 30 -6'],
  ' ': [15, ''],
}
function stationery() {
  const paper = document.createElement('canvas')
  paper.width = 1280
  paper.height = 1536
  const c = paper.getContext('2d')
  let seed = 13
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const lit = c.createRadialGradient(342, 276, 20, 650, 700, 1050)
  lit.addColorStop(0, '#ffedce')
  lit.addColorStop(0.72, '#ffe2b0')
  lit.addColorStop(1, '#dfa76a')
  c.fillStyle = lit
  c.fillRect(0, 0, 1280, 1536)
  c.strokeStyle = '#aa743a'
  c.lineWidth = 2
  for (let a of [34, 44]) c.strokeRect(a, a, 1280 - a * 2, 1536 - a * 2)
  // Blind embossed fan, the hall's mark
  for (let i = -10; i <= 10; i++) {
    c.save()
    c.translate(640, 184)
    c.rotate(i * 0.127)
    c.fillStyle = '#bb8040'
    c.beginPath()
    c.ellipse(0, -64, 3.5, 36 - 0.27 * i * i, 0, 0, PI * 2)
    c.fill()
    c.restore()
  }
  function pen(text, x, y, scale, angle) {
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.scale(scale, scale)
    c.transform(1, 0, -0.18, 1, 0, 0)
    c.lineCap = c.lineJoin = 'round'
    c.strokeStyle = '#4f271c'
    for (const char of text) {
      const [w, d] = nib[char]
      c.save()
      c.translate(0, random() * 1.5)
      c.rotate(0.055 * (random() - 0.5))
      c.lineWidth = 1.85 + 0.5 * random()
      c.stroke(new Path2D(d))
      c.restore()
      c.translate(w, 0)
    }
    c.restore()
  }
  pen('Mamá,', 128, 384, 4.8, -0.055)
  pen('I finally learned', 115, 631, 3.49, -0.034)
  pen('the rest of your', 121, 835, 3.67, -0.026)
  pen('ringtone.', 132, 1030, 3.93, -0.019)
  pen('Elena', 557, 1336, 5.14, -0.11)
  c.lineWidth = 6
  c.strokeStyle = '#692f20'
  c.stroke(new Path2D('M512 1398 Q756 1284 1053 1301 Q859 1306 782 1348'))
  c.strokeStyle = '#aa301b'
  c.lineWidth = 9
  c.stroke(new Path2D('M467 1339 C366 1256 445 1200 466 1263 C520 1188 537 1259 467 1339Z'))
  const bits = c.getImageData(0, 0, 1280, 1536)
  for (let k = 0; k < bits.data.length; k += 4) {
    const noise = 14 * random() - 7
    for (let j = 0; j < 3; j++) bits.data[k + j] += noise
  }
  c.putImageData(bits, 0, 0)
  const tex = new T.CanvasTexture(paper)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
function surface(m, n, fn) {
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
export function letter(scene) {
  const group = new T.Group(),
    x = chairX(0, 3),
    a = x * 0.041
  group.name = 'A4 · the dedication'
  group.position.set(x - 0.24 * sin(a), 0.532, 2.34 + 0.216 - 0.018 * x * x - 0.24 * cos(a))
  group.rotation.y = PI + a
  scene.add(group)
  function mesh(geo, mat, parent = group) {
    const o = new T.Mesh(geo, mat)
    parent.add(o)
    return o
  }
  function thread(nodes, r, mat) {
    const path = new T.CatmullRomCurve3(nodes.map((p) => new T.Vector3(...p)))
    mesh(new T.TubeGeometry(path, 42, r, 7), mat)
  }
  const velour = mesh(
    surface(80, 80, (u, v) => {
      const i = u * 2 - 1,
        j = v * 2 - 1
      const d = pow(i ** 6 + j ** 6, 1 / 6)
      const fall = T.MathUtils.smoothstep(d, 0.67, 1)
      const wave = 0.21 * sin(j * 8 + 13 * i) + 0.05 * sin(i * 39 + j * 4)
      return [
        i * 0.234 * (1 - 0.1 * j ** 8),
        0.005 - 0.026 * fall + 0.002 * wave,
        -j * 0.213 * (1 - 0.12 * i ** 8),
        new T.Color(0x971631).multiplyScalar(
          0.57 + 0.34 * sin(i * 3 + j * 2) + 0.25 * wave - 0.22 * fall + 0.012 * sin(v * 253),
        ),
      ]
    }),
    new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.82 }),
  )
  velour.name = 'Carmine velvet'
  const trim = new T.MeshStandardMaterial({ color: 0xad5e27, metalness: 0.5 })
  for (let side of [-1, 1])
    thread(
      Array.from({ length: 31 }, (_, k) => {
        let j = k / 15 - 1
        return [side * 0.205 * (1 - 0.19 * j ** 8), 0.002 - 0.027 * j ** 8, 0.21 * j]
      }),
      0.0013,
      trim,
    )
  // Local contact penumbra for the curved paper and the flower.
  function shadow(w, h, x, z, angle, blur = 9) {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const ctx = c.getContext('2d')
    ctx.shadowBlur = blur
    ctx.shadowColor = '#000'
    ctx.shadowOffsetY = 300
    ctx.fillStyle = '#000'
    ctx.fillRect(32, -268, 192, 192)
    const shade = mesh(
      new T.PlaneGeometry((w * 4) / 3, (h * 4) / 3),
      new T.MeshBasicMaterial({
        transparent: true,
        map: new T.CanvasTexture(c),
        opacity: 0.59,
        depthWrite: false,
      }),
    )
    shade.rotation.order = 'YXZ'
    shade.rotation.set(-PI / 2, angle, 0)
    shade.position.set(x, 0.0063, z)
  }
  const card = mesh(
    surface(36, 36, (u, v) => [
      (u - 0.5) * 0.217,
      0.008 + 0.006 * (1 - u) ** 9 * v ** 6 + 0.004 * u ** 7 * (1 - v) ** 8,
      (0.5 - v) * 0.26,
    ]),
    new T.MeshBasicMaterial({ map: stationery(), color: 0xf5dcc4, side: T.DoubleSide }),
  )
  card.position.set(-0.036, 0, 0.022)
  card.rotation.y = 0.102
  shadow(0.224, 0.267, -0.034, 0.026, 0.102)
  const stem = new T.MeshStandardMaterial({ color: 0x5e712c, roughness: 0.55 })
  thread(
    [
      [0.052, 0.012, 0.193],
      [0.074, 0.014, 0.086],
      [0.112, 0.013, -0.045],
      [0.128, 0.031, -0.109],
    ],
    0.0028,
    stem,
  )
  for (let [x, z, phi, L] of [
    [0.107, -0.021, -0.61, 0.066],
    [0.09, 0.032, 0.66, 0.089],
    [0.076, 0.085, 0.58, 0.051],
  ]) {
    const leaf = mesh(
      surface(16, 36, (u, t) => {
        const v = u * 2 - 1,
          r = sin(PI * t)
        return [
          v * (0.31 + 0.014 * sin(t * 78)) * r * L,
          0.016 + 0.014 * t + 0.006 * r * (Math.abs(v) + 0.15 * cos(42 * t - 11 * Math.abs(v))),
          -t * L,
          new T.Color(0x4b6733).lerp(
            new T.Color(0xd4a552),
            0.15 * t + 0.6 * (1 - Math.abs(v)) ** 12,
          ),
        ]
      }),
      new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.44 }),
    )
    leaf.rotation.y = -phi
    leaf.position.set(x, 0, z)
    shadow(L * 0.41, L * 0.8, x + 0.45 * L * sin(phi), z - 0.45 * L * cos(phi), -phi, 30)
  }
  shadow(0.013, 0.275, 0.087, 0.054, -0.275, 24)
  shadow(0.086, 0.091, 0.127, -0.085, 0.48, 35)
  const rose = new T.Group()
  group.add(rose)
  rose.position.set(0.117, 0.024, -0.084)
  rose.rotation.set(0.39, -0.53, 0.42)
  const silk = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.58,
    side: T.DoubleSide,
  })
  for (let i = 0; i < 31; i++) {
    const s = i / 30
    const petal = mesh(
      surface(22, 16, (u, v) => {
        const q = u * 2 - 1
        const r =
          0.003 +
          0.01 * s +
          (0.005 + 0.035 * s) * v ** 1.85 +
          0.012 * s * v * (1 - q * q) +
          0.003 * sin(v * PI)
        const h =
          v * (0.048 - 0.019 * s * s - 0.009 * q * q + 0.0017 * sin(6 * q + i)) -
          0.003 * sin(v * PI)
        const theta = (0.78 + 0.58 * (1 - s)) * q + 0.4 * v
        const dye = new T.Color(0x610521)
          .lerp(new T.Color(0xd62e31), 0.22 + s * 0.38 + v * 0.27)
          .lerp(new T.Color(0xff9678), v ** 6 * (0.15 + 0.42 * s))
        return [
          r * sin(theta),
          h,
          r * cos(theta),
          dye.multiplyScalar(0.33 + 0.79 * v + 0.065 * cos(q * 12 + i)),
        ]
      }),
      silk,
      rose,
    )
    petal.rotation.y = i * 2.398
    petal.position.y = 0.007 * (1 - s)
  }
  // The same curved chair back carries its number on the audience side.
  const crest = document.createElement('canvas')
  crest.width = crest.height = 256
  const c = crest.getContext('2d')
  c.fillStyle = '#331016'
  c.fillRect(0, 0, 256, 256)
  c.fillStyle = '#ffe3a2'
  c.font = '122px Georgia,serif'
  c.textAlign = 'center'
  c.fillText('A4', 128, 165)
  c.strokeStyle = '#d48142'
  c.lineWidth = 4
  c.beginPath()
  c.arc(128, 128, 114, 0, PI * 2)
  c.stroke()
  const badge = new T.CanvasTexture(crest)
  badge.colorSpace = T.SRGBColorSpace
  const brass = new T.MeshStandardMaterial({ color: 0xecad62, roughness: 0.34, metalness: 0.76 })
  const rail = new T.MeshStandardMaterial({ color: 0x4e1e0f, roughness: 0.34 })
  const oval = mesh(new T.CircleGeometry(0.047, 64), new T.MeshBasicMaterial({ map: badge }))
  oval.position.set(0, 0.234, -0.158)
  oval.rotation.x = -0.34
  const rim = mesh(new T.TorusGeometry(0.047, 0.0044, 8, 56), brass)
  rim.position.copy(oval.position)
  rim.rotation.copy(oval.rotation)
  for (const sign of [-1, 1]) {
    for (let r of [0.949, 1]) {
      const hem = []
      for (let k = 0; k <= 36; k++) {
        const t = k / 36
        const x = sign * (0.213 * r - 0.151 * Math.exp(-t * 13)),
          y = 0.235 - 0.18 * t
        hem.push([x, y, -0.095 - 0.14 * y + 0.067 * (x / 0.21) ** 2])
      }
      thread(hem, r === 1 ? 0.0027 : 0.0013, r === 1 ? trim : brass)
    }
    const arc = Array.from({ length: 24 }, (_, i) => [
      sign * 0.253,
      0.138 + 0.003 * sin((i * PI) / 23),
      0.15 - 0.016 * i,
    ])
    thread(arc, 0.034, rail)
    for (const z of [0.15, -0.218]) {
      const cap = mesh(new T.SphereGeometry(0.034, 18, 12), rail)
      cap.position.set(sign * 0.253, 0.138, z)
      const grip = mesh(new T.TorusGeometry(0.034, 0.002, 7, 24), brass)
      grip.position.set(sign * 0.253, 0.138, z)
    }
    thread(
      arc.map(([x, y, z]) => [x - sign * 0.024, y + 0.022, z]),
      0.002,
      brass,
    )
    for (let k = 0; k <= 5; k++) {
      const pin = mesh(new T.SphereGeometry(0.0038, 8, 6), brass)
      pin.position.set(sign * 0.244, 0.171, 0.116 - k * 0.056)
    }
  }
  const spot = new T.SpotLight(0xffdfa8, 1.3, 1.9, 0.36, 0.85)
  spot.position.set(-0.61, 1.42, 1.94)
  spot.target = group
  scene.add(spot)
  return group
}
