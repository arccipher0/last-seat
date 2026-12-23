import * as T from '../vendor/three.module.min.js'
import { tuckAt } from './gown.js'

// A shallow, upholstered salon chair. Coordinate the exposed edge of
// the seat, the lining over it and the four points bearing on the floor.
export function foundation(
  chair,
  hem,
  { sheet, round, arc, oval, profile, wood, velvet, gilt, darkgold },
) {
  const { PI, sin, cos } = Math,
    tau = 2 * PI
  const top = (u, s, h, d = 0) => {
    const a = sin(u * tau),
      b = cos(u * tau)
    const length = (a ** 4 + b ** 4) ** 0.25
    const x = a / length,
      z = b / length
    return [x * 0.236 * s, 1.284 + h, -0.172 + z * 0.203 * s + d]
  }
  const lathe = (material, keys, n, padded = false) => {
    return sheet(chair, material, 100, n, (u, t) => {
      const v = top(u, ...profile(keys, t))
      // The rear bolster rebounds outside the seated depression.
      if (padded)
        v[1] +=
          0.0045 *
          T.MathUtils.smoothstep(v[1], 1.323, 1.344) *
          T.MathUtils.smoothstep(-v[2], 0.21, 0.3)
      return v
    })
  }
  // Ogee moulding below two welt cords. The centre of the velvet
  // compresses under the player's weight.
  lathe(
    wood,
    [
      [0.01, -0.039],
      [0.913, -0.039],
      [0.946, -0.04],
      [0.974, -0.034],
      [0.971, -0.026],
      [0.951, -0.019],
      [0.954, 0.014],
      [0.982, 0.021],
      [0.994, 0.025],
      [0.997, 0.033],
      [0.972, 0.038],
      [0.9, 0.039],
    ],
    28,
  )
  const nap = new T.MeshPhysicalMaterial({
    color: velvet.color,
    roughness: 0.83,
    sheen: 0.54,
    sheenColor: 0xb33936,
    sheenRoughness: 0.74,
    vertexColors: true,
    side: T.DoubleSide,
  })
  nap.name = 'Claret velvet'
  const cushion = lathe(
    nap,
    [
      [0.85, 0.029],
      [0.958, 0.034],
      [0.978, 0.044],
      [0.956, 0.053],
      [0.901, 0.06],
      [0.78, 0.063],
      [0.56, 0.064],
      [0.31, 0.063],
      [0.01, 0.062],
      [0, 0.062],
    ],
    20,
    true,
  )
  // The nap goes dark underneath the gathered silk and around the posts.
  // Both are fixed relative to this seat, even as her waist turns above.
  const p = cushion.geometry.attributes.position
  const tint = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const margin = Math.max(0, -z - tuckAt(x))
    const skirt = T.MathUtils.smoothstep(y, 1.32, 1.35) * Math.exp((-margin * margin) / 0.0019)
    const d = Math.hypot(Math.abs(x) - 0.189, z + 0.327)
    const post = 1 - T.MathUtils.smoothstep(d, 0.019, 0.056)
    const light = (1 - 0.78 * skirt) * (1 - 0.75 * post)
    tint.setXYZ(i, light, light, light)
  }
  cushion.geometry.setAttribute('color', tint)
  for (const [k, h, r] of [
    [0.969, -0.033, 0.002],
    [0.96, 0.009, 0.0019],
    [0.998, 0.029, 0.0033],
    [0.978, 0.044, 0.0016],
  ])
    round(chair, gilt, r, (u) => top(u, k, h), 84, 6)
  // Brass upholstery tacks are spaced along the curved rail, including the corners.
  let last = top(0, 0.962, -0.006)
  const steps = 240
  const distances = [0]
  for (let i = 1; i <= steps; i++) {
    const pt = top(i / steps, 0.962, -0.006)
    distances.push(distances[i - 1] + Math.hypot(pt[0] - last[0], pt[2] - last[2]))
    last = pt
  }
  for (let i = 0, j = 1; i < 64; i++) {
    const length = (distances[steps] * i) / 64
    while (distances[j] < length) j++
    const u = (j - 1 + (length - distances[j - 1]) / (distances[j] - distances[j - 1])) / steps
    const r = 0.0037 + 0.00064 * cos((i * PI) / 2)
    oval(chair, gilt, top(u, 0.962, -0.006), r, r, r, 0, 0, 0, 9)
  }
  const spindle = [
    [0.85, 0.017],
    [0.852, 0.02],
    [0.861, 0.021],
    [0.872, 0.017],
    [0.879, 0.012],
    [0.901, 0.012],
    [0.94, 0.016],
    [0.956, 0.021],
    [0.973, 0.019],
    [0.978, 0.014],
    [0.989, 0.014],
    [1.052, 0.016],
    [1.116, 0.022],
    [1.132, 0.026],
    [1.144, 0.024],
    [1.164, 0.016],
    [1.17, 0.024],
    [1.177, 0.024],
    [1.188, 0.02],
    [1.201, 0.027],
    [1.219, 0.03],
    [1.24, 0.023],
    [1.256, 0.025],
    [1.269, 0.02],
  ]
  const peg = (side, back, y) => {
    const t = (1.269 - y) / 0.419
    return [
      side * (back ? 0.186 + 0.017 * t : 0.165 + 0.008 * t),
      y,
      back ? -0.316 - 0.056 * t : -0.049 + 0.014 * t,
    ]
  }
  for (const side of [-1, 1])
    for (const back of [true, false]) {
      function spindleAt(u, t, lift = 0) {
        const [y, r] = profile(spindle, t)
        const [x, , z] = peg(side, back, y)
        return [x + sin(u * tau) * (r + lift), y, z + cos(u * tau) * (r + lift)]
      }
      sheet(chair, wood, 20, 54, spindleAt)
      sheet(chair, darkgold, 20, 7, (u, v) => {
        const [x, y, z] = peg(side, back, 0.85 + 0.0135 * v)
        const r = v < 0.27 ? 0.019 + 0.01 * v : 0.02186
        return [x + sin(u * tau) * r, y, z + cos(u * tau) * r]
      })
      for (const i of [2, 6, 9, 13, 16, 17, 20, 22])
        round(
          chair,
          i === 20 ? darkgold : gilt,
          i === 13 ? 0.0022 : 0.00155,
          (u) => spindleAt(u, i / (spindle.length - 1)),
          25,
        )
      for (let j = 0; j < 8; j++)
        arc(
          chair,
          darkgold,
          0.00092,
          Array.from({ length: 17 }, (_, i) =>
            spindleAt(
              j / 8 + 0.028 * sin((i * PI) / 16),
              (10 + (2.5 * i) / 16) / (spindle.length - 1),
            ),
          ),
          14,
          5,
        )
      hem.unshift(Array.from({ length: 24 }, (_, i) => spindleAt(i / 24, 0)))
    }
  const stretcher = (a, b) => {
    const f = (u, v, r) => {
      const angle = u * tau
      const dx = b[0] - a[0],
        dz = b[2] - a[2],
        len = Math.hypot(dx, dz)
      const radius = 0.0104 + 0.0044 * cos(v * 6 * PI) ** 6 + 0.002 * sin(v * PI) + r
      return [
        a[0] + v * dx - (radius * sin(angle) * dz) / len,
        a[1] + radius * cos(angle),
        a[2] + v * dz + (radius * sin(angle) * dx) / len,
      ]
    }
    sheet(chair, wood, 12, 42, (u, v) => f(u, v, 0))
    for (let i = 1; i <= 5; i++) round(chair, gilt, 0.0013, (u) => f(u, i / 6, 0.0004), 20)
  }
  for (const side of [-1, 1]) stretcher(peg(side, true, 0.956), peg(side, false, 0.956))
  for (const back of [false, true]) stretcher(peg(-1, back, 0.956), peg(1, back, 0.956))
}
