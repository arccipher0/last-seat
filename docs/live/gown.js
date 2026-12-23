import * as T from '../vendor/three.module.min.js'
import { brocade } from './brocade.js'

export const gatherAt = (x) => Math.exp(-(((Math.abs(x) - 0.187) / 0.059) ** 2))
export const tuckAt = (x) => 0.338 - 0.069 * gatherAt(x)

export function gown(dress, { sheet, round, profile, gauss, velvet, ribbon, gilt }) {
  const { sin, cos, exp, PI: pi } = Math,
    tau = pi * 2
  const { smoothstep, lerp } = T.MathUtils
  // The forward edge crosses the lap, bends over the knees and falls to
  // the apron. Rear fabric drapes around the sides of the seat.
  // The outer cord rests on the boards. Fine gilt stitches follow the
  // weave of the brocade even in the tightest return of a pleat.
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
  // In horizontal sections the rear panel describes two soft returns.
  // Start at the axis between her calves, come round each corner of
  // the chair and meet the outer side seam with a vertical tangent.
  function train(a, v, w, f, b, wave, extra) {
    const reach = smoothstep(v, 0.506, 0.602)
    const back = (b + f) * 0.5,
      half = (f - b) * 0.5
    const z0 = 0.108 + 0.054 * (1 - v * 1.7)
    const d = Math.max(0.014, w - 0.245)
    const fall = 0.146 + 1.305 * d
    const points = [
      [0, z0],
      [0.134, z0 - 0.012],
      [0.222, 0.075],
      [0.254 + 0.092 * d, -0.022],
      [w - 0.626 * d, -fall * 0.69],
      [w - 0.376 * d, -fall],
      [w - 0.13 * d, -fall * 0.78],
      [w - 0.024 * d, back - 0.122 - 0.42 * d],
      [w, back],
    ]
    const q = (Math.abs(a - pi) * 2) / pi
    const [x, z] = profile(points, q)
    const [x1, z1] = profile(points, q - 0.0006),
      [x2, z2] = profile(points, q + 0.0006)
    const k = Math.hypot(x2 - x1, z2 - z1)
    const ease = smoothstep(q, 0.19, 0.46) * (1 - smoothstep(q, 0.71, 0.96))
    const clearance =
      wave * (0.76 + 0.24 * smoothstep(q, 0.86, 1) - 0.54 * ease) + extra * (1 - 0.62 * ease)
    const sx = x + (clearance * (z2 - z1)) / k
    const sz = z - (clearance * (x2 - x1)) / k
    const dx = Math.abs(sin(a)) * (w + wave + extra)
    const dz = back + cos(a) * (half + wave + extra)
    return [Math.sign(pi - a) * lerp(sx, dx, reach), lerp(sz, dz, reach)]
  }
  function skirt(u, v, extra = 0) {
    const [y, w, f, b, k] = profile(layers, v)
    const a = tau * u,
      ang = a + 0.137 * v + 0.047 * sin(a * 2 + v * 3)
    // At the contact patch the folds flatten and spread along the pad.
    const seat =
      smoothstep(v, 0.39, 0.504) *
      (1 - smoothstep(v, 0.717, 0.806)) *
      (1 - smoothstep(cos(a), 0.363, 0.75))
    const wave =
      (1 - 0.925 * seat) *
      k *
      (sin(ang * 16) + 0.42 * sin(ang * 32 + 0.91) + 0.25 * sin(ang * 9 + v * 5))
    const billow = gauss(v - 0.605, 0.156)
    const rear = cos(a) < 0 && v < 0.605 ? train(a, v, w, f, b, wave, extra) : null
    const x = rear ? rear[0] : sin(a) * (w + wave + extra)
    const ground =
      y +
      billow *
        (0.026 * sin(a) * (1 - 0.68 * seat) + 0.034 * gauss(x - 0.143, 0.115)) *
        Math.max(0, cos(a)) +
      0.013 * gauss(v, 0.07) * (0.6 + 0.4 * sin(ang * 16))
    const z = rear ? rear[1] : (b + f) / 2 + cos(a) * ((f - b) / 2 + wave + extra)
    const knee = 1.507 - 4.8 * (x - 0.036) ** 2 - 2.11 * (z - 0.115) ** 2
    let h =
      ground +
      (Math.log1p(exp((knee - ground) * 34)) / 34) *
        smoothstep(v, 0.4, 0.61) *
        smoothstep(cos(a), 0, 0.3) *
        (1 - smoothstep(v, 0.804, 0.902))
    const lift =
      smoothstep(v, 0.478, 0.538) *
      (1 - smoothstep(z, 0.026, 0.175)) *
      (1 - smoothstep(Math.abs(x), 0.226, 0.278))
    h += (lift * Math.log1p(exp((1.351 - h) * 290))) / 290
    return [x, h, z]
  }
  // A separate lining stops short of the free hem, turns around
  // the seat corners and hollows under the silk above each knee.
  function lining(u, v) {
    const tucked = 1 - smoothstep(v, 0.024, 0.205)
    const t = 0.112 + 0.888 * v
    const back =
      smoothstep(-cos(tau * u), 0.09, 0.44) *
      smoothstep(t, 0.463, 0.522) *
      (1 - smoothstep(t, 0.56, 0.628))
    const p = skirt(u, t, -0.015 * tucked)
    p[1] += 0.004 * back
    const tip =
      smoothstep(t, 0.19, 0.41) *
      (1 - smoothstep(t, 0.548, 0.588)) *
      smoothstep(-cos(u * tau), 0.25, 0.52) *
      (1 - smoothstep(-cos(u * tau), 0.67, 0.762))
    p[2] += 0.028 * tip
    const hip =
      smoothstep(cos(u * tau), 0.34, 0.84) *
      smoothstep(t, 0.708, 0.8) *
      (1 - smoothstep(t, 0.87, 0.93))
    p[1] -= 0.013 * hip
    return p
  }
  sheet(dress, velvet, 208, 64, lining)
  const hem = [Array.from({ length: 208 }, (_, i) => lining(i / 208, 0))]
  for (const v of [0.904, 0.927, 0.96])
    round(dress, gilt, 0.0028, (u) => skirt(u, v, 0.002), 136, 4)
  for (const v of [0.04, 0.27, 0.48]) {
    const flounce = (u, q) => {
      const a = u * tau
      const drape =
        v +
        0.029 * sin(a * 8 + 0.85) +
        0.071 * (0.5 - 0.5 * cos(a)) +
        0.232 * q +
        (v === 0.48 ? 0.102 * smoothstep(-cos(a), 0.055, 0.64) * (1 - q) ** 1.3 : 0)
      // End at the middle waist cord. The outside of the pleat
      // clears its lining all the way up to the stitched edge.
      const seam = v === 0.48 ? smoothstep(q, 0.63, 1) : 0
      const t = drape + (0.927 - drape) * seam
      const pt = skirt(
        u,
        t,
        0.012 +
          0.047 * (1 - q) ** 2 +
          0.006 * sin(a * 40 + t * 3) * (1 - q) ** 3 -
          0.00921 * seam ** 5,
      )
      const knee =
        gauss(pt[0] - 0.036, 0.23) *
        gauss(pt[2] - 0.115, 0.236) *
        smoothstep(t, 0.4, 0.54) *
        smoothstep(cos(a), 0, 0.3) *
        (1 - smoothstep(t, 0.81, 0.92))
      pt[1] = Math.max(0.854, pt[1] + knee * (0.013 + 0.012 * (1 - q)) * (1 - seam ** 4))
      if (v === 0.04) {
        // The noses of the folds bear the weight. Keep a little air in
        // the recesses, with the gold piping just over 3 mm in radius.
        const fold = sin(16 * (a + 0.047 * sin(2 * a)))
        const floor = 0.85325 + 0.0045 * (1 - fold) ** 2 + 0.0017 * (1 + sin(8 * a + 0.85)) ** 2
        pt[1] += (floor - pt[1]) * (1 - smoothstep(q, 0, 0.345))
      }
      if (v === 0.48) {
        // Lift the back ruffle onto the seat and gather it between the posts.
        const gather = gatherAt(pt[0])
        const c = smoothstep(-pt[2], 0.114, 0.258)
        const tuck = tuckAt(pt[0])
        pt[2] += Math.log1p(exp((-tuck - pt[2]) * 48)) / 48
        pt[1] += (c * Math.log1p(exp((1.357 + 0.003 * gather - pt[1]) * 150))) / 150
      }
      return pt
    }
    const pleats = v === 0.04 ? 432 : 288
    const lace = sheet(
      dress,
      v === 0.27 ? carmine : vermilion,
      pleats,
      v === 0.48 ? 29 : 24,
      flounce,
    )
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
    round(dress, gilt, 0.0031, (u) => flounce(u, 0), pleats, 6)
    if (v === 0.04) hem.push(Array.from({ length: pleats }, (_, i) => flounce(i / pleats, 0)))
  }
  return hem
}
