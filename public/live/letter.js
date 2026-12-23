import * as T from '../vendor/three.module.min.js'
import { cutRose, surface } from './rose.js'
import { chairX } from '../room.js'
const { PI, sin, cos, pow } = Math
export const page = { width: 0.217, depth: 0.26, x: -0.036, z: 0.022, yaw: 0.102 }
const velvetSpan = 0.48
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
// Project the still life directly onto the two supporting surfaces. Only the
// soft silhouettes are painted. There are no transparent planes to sort.
function contact(c, layers, width, height, paper = false) {
  const sizeX = paper ? page.width : velvetSpan
  const sizeZ = paper ? page.depth : velvetSpan
  c.save()
  c.translate(width / 2, height / 2 - height * 2)
  c.scale(width / sizeX, height / sizeZ)
  if (paper) {
    c.rotate(page.yaw)
    c.translate(-page.x, -page.z)
  }
  c.shadowOffsetY = height * 2
  c.lineJoin = c.lineCap = 'round'
  c.fillStyle = c.strokeStyle = '#000'
  for (const layer of layers) {
    const { points, width: line, blur, alpha } = layer
    c.shadowBlur = (blur * width) / sizeX
    c.shadowColor = 'rgba(22, 3, 10, ' + alpha + ')'
    c.beginPath()
    for (const [i, [x, z]] of points.entries()) {
      const px = x + blur * 0.25,
        pz = z - blur * 0.26
      if (i) c.lineTo(px, pz)
      else c.moveTo(px, pz)
    }
    if (line) {
      c.lineWidth = line
      c.stroke()
    } else {
      c.closePath()
      c.fill()
    }
  }
  c.restore()
}
function velvetMap(shadows) {
  const canvas = document.createElement('canvas')
  const size = 768
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')
  c.fillStyle = '#fff'
  c.fillRect(0, 0, size, size)
  const points = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => {
    const x = (i * page.width) / 2,
      z = (j * page.depth) / 2
    return [
      x * cos(page.yaw) + z * sin(page.yaw) + page.x,
      z * cos(page.yaw) - x * sin(page.yaw) + page.z,
    ]
  })
  contact(
    c,
    [{ points, blur: 0.011, alpha: 0.47 }, { points, blur: 0.003, alpha: 0.72 }, ...shadows],
    size,
    size,
  )
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
function stationery(shadows) {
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
  contact(c, shadows, paper.width, paper.height, true)
  const tex = new T.CanvasTexture(paper)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
export function dedicationSeat() {
  const group = new T.Group(),
    x = chairX(0, 3),
    a = x * 0.041
  group.name = 'A4 · the dedication'
  group.position.set(x - 0.24 * sin(a), 0.532, 2.34 + 0.216 - 0.018 * x * x - 0.24 * cos(a))
  group.rotation.y = PI + a
  return group
}
export function letter(scene) {
  const group = dedicationSeat()
  scene.add(group)
  function mesh(geo, mat, parent = group) {
    const o = new T.Mesh(geo, mat)
    parent.add(o)
    return o
  }
  function thread(nodes, r, mat) {
    const path = new T.CatmullRomCurve3(nodes.map((p) => new T.Vector3(...p)))
    mesh(new T.TubeGeometry(path, Math.max(42, nodes.length), r, 8), mat)
  }
  const { rose, shadows } = cutRose()
  group.add(rose)
  function cushion(i, j) {
    const d = pow(i ** 6 + j ** 6, 1 / 6)
    const fall = T.MathUtils.smoothstep(d, 0.67, 1)
    const wave = 0.21 * sin(j * 8 + 13 * i) + 0.05 * sin(i * 39 + j * 4)
    return [
      i * 0.234 * (1 - 0.1 * j ** 8),
      0.005 - 0.026 * fall + 0.002 * wave,
      -j * 0.213 * (1 - 0.12 * i ** 8),
      new T.Color(0x971631).multiplyScalar(
        0.55 + 0.25 * sin(i * 3 + j * 2) + 0.19 * wave - 0.12 * fall + 0.012 * sin((j + 1) * 126.5),
      ),
    ]
  }
  const velour = mesh(
    surface(80, 80, (u, v) => cushion(2 * u - 1, 2 * v - 1)),
    new T.MeshStandardMaterial({
      side: T.DoubleSide,
      map: velvetMap(shadows),
      vertexColors: true,
      roughness: 0.82,
    }),
  )
  velour.name = 'Carmine velvet'
  const { position, uv } = velour.geometry.attributes
  for (let i = 0; i < position.count; i++)
    uv.setXY(i, 0.5 + position.getX(i) / velvetSpan, 0.5 - position.getZ(i) / velvetSpan)
  const trim = new T.MeshStandardMaterial({ color: 0xad5e27, metalness: 0.5 })
  // Seat piping follows the same rounded cross-section, including the front turn.
  const piping = []
  for (let k = 0; k <= 108; k++) {
    const a = -0.52 + ((PI + 1.04) * k) / 108
    const i = cos(a),
      j = -sin(a)
    const r = (0.864 + 0.021 * T.MathUtils.smoothstep(j, 0.16, 0.42)) / pow(i ** 6 + j ** 6, 1 / 6)
    const [x, y, z] = cushion(i * r, j * r)
    piping.push([x, y + 0.0006, z])
  }
  thread(piping, 0.00135, trim)
  const card = mesh(
    surface(36, 36, (u, v) => [
      (u - 0.5) * page.width,
      0.008 + 0.006 * (1 - u) ** 9 * v ** 6 + 0.004 * u ** 7 * (1 - v) ** 8,
      (0.5 - v) * page.depth,
    ]),
    new T.MeshBasicMaterial({ map: stationery(shadows), color: 0xf5dcc4, side: T.DoubleSide }),
  )
  card.position.set(page.x, 0, page.z)
  card.rotation.y = page.yaw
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
  const mount = mesh(new T.CylinderGeometry(0.046, 0.049, 0.029, 56), rail)
  mount.rotation.x = PI / 2 + oval.rotation.x
  mount.position.copy(oval.position)
  mount.translateY(-0.015)
  for (const sign of [-1, 1]) {
    for (let r of [0.949, 1]) {
      const hem = []
      for (let k = 0; k <= 36; k++) {
        const t = k / 36
        // Follow the curved A4 back in hall.js and tuck both ends into the upholstery.
        const x = sign * (0.041 + (0.206 * r - 0.041) * (1 - (1 - t) ** 4))
        const y = 0.234 - (1 - r) * 0.26 - 0.26 * t ** 3
        const h = (0.532 + y - 0.392) / 0.634
        const i = x / 0.238
        const front = -0.135 - 0.132 * h + 0.085 * i * i + 0.04 * cos((PI * i) / 2) * sin(PI * h)
        hem.push([x, y, front + 0.0033])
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
      arc.map(([x, y, z]) => [x - sign * 0.024, y + 0.024, z]),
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
