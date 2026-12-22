import { compile, sample, ease } from './fingering.js'
import { automatonDigits } from './fingering-joints.js'
// Two-bone IK, plus deformable phalanges. Fingers are evaluated in the
// instrument's moving reference frame; the elbows are solved in world space.
export function makeHands({
  T,
  bot,
  body,
  group,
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
}) {
  const { sin, cos, sqrt, PI, exp } = Math,
    tau = PI * 2
  const V = (...a) => new T.Vector3(...a),
    Y = V(0, 1, 0),
    smooth = (n) => {
      let v = Math.max(0, Math.min(1, n))
      return v * v * (3 - 2 * v)
    }
  function joint(p, m, r) {
    oval(p, m, [0, 0, 0], r, r * 0.93, r)
    for (let i of [-1, 1]) {
      oval(p, gilt, [i * r * 0.94, 0, 0], r * 0.137, r * 0.49, r * 0.49)
      oval(p, pearl, [i * r * 1.05, 0, 0], r * 0.092, r * 0.29, r * 0.29)
    }
    pack(p)
  }
  function limb(upper) {
    const p = group(bot)
    const sections = upper
      ? [
          [0, 0.031],
          [0.04, 0.041],
          [0.27, 0.047],
          [0.59, 0.043],
          [0.88, 0.032],
          [0.99, 0.028],
        ]
      : [
          [0, 0.028],
          [0.09, 0.033],
          [0.26, 0.038],
          [0.47, 0.033],
          [0.84, 0.023],
          [1, 0.022],
        ]
    function section(u, v, rr = 0) {
      const [h, r] = profile(sections, v),
        a = u * tau
      return [(r + rr) * sin(a), h, (r + rr) * cos(a)]
    }
    sheet(p, ivory, 32, 18, section)
    for (let v of [0.035, 0.078, 0.87, 0.925, 0.973])
      round(p, gilt, 0.003, (u) => section(u, v, 0.0011), 32)
    for (let i = 0; i < 6; i++)
      arc(
        p,
        darkgold,
        0.00091,
        Array.from({ length: 18 }, (_, k) => section(i / 6, 0.07 + 0.05 * k, 0.0006)),
        22,
      )
    if (upper) {
      const sleeve = (u, v) => {
        const a = u * tau
        const r = 0.054 + 0.02 * sin(PI * v) + 0.005 * cos(14 * a) - 0.029 * (1 - v) ** 10
        return [r * sin(a), v * 0.48 - 0.095 + 0.035 * sin(7 * a) * v, r * cos(a)]
      }
      sheet(p, silk, 70, 14, sleeve)
      for (const v of [0.84, 0.975]) round(p, gilt, 0.0028, (u) => sleeve(u, v), 96)
    } else {
      for (let i = 0; i < 6; i++) {
        round(
          p,
          gilt,
          0.001,
          (t) => section(i / 6 + 0.043 * sin(t * tau), 0.765 + 0.132 * cos(t * tau), 0.0003),
          20,
        )
      }
    }
    pack(p)
    return p
  }
  function poseBone(b, a, end) {
    b.position.copy(a)
    const d = end.clone().sub(a)
    b.scale.y = d.length()
    b.quaternion.setFromUnitVectors(Y, d.normalize())
  }
  function arm(s) {
    const upper = limb(true),
      lower = limb(false)
    const shoulder = group(bot),
      elbow = group(bot),
      wrist = group(bot)
    joint(shoulder, velvet, 0.053)
    joint(elbow, darkgold, 0.032)
    joint(wrist, gilt, 0.023)
    function solve(end, wall) {
      const start = V(s * 0.165, 1.773, -0.072).applyMatrix4(body.matrixWorld)
      const q = end.clone().sub(start),
        d = q.length()
      q.normalize()
      const pole = s === 1 ? V(0.61 + 0.06 * sin(wall), -1, -0.25) : V(-1, -0.01, 1.12)
      pole.addScaledVector(q, -pole.dot(q)).normalize()
      const l1 = s === -1 ? 0.306 : 0.279,
        l2 = s === -1 ? 0.227 : 0.244
      const k = (d * d + l1 * l1 - l2 * l2) / (2 * d)
      const mid = start
        .clone()
        .addScaledVector(q, k)
        .addScaledVector(pole, sqrt(Math.max(0.0005, l1 * l1 - k * k)))

      shoulder.position.copy(start)
      elbow.position.copy(mid)
      wrist.position.copy(end)
      poseBone(upper, start, mid)
      poseBone(lower, mid, end)
    }
    return solve
  }
  const right = arm(-1),
    left = arm(1)
  const hands = group(bot)
  const digits = automatonDigits(T, hands, ivory, gilt, darkgold, pearl)
  const aPalm = group(hands),
    bPalm = group(hands)
  oval(aPalm, ivory, [0.002, 0.002, 0], 0.055, 0.039, 0.02, 0, 0.052, 0.69, 22)
  oval(aPalm, ivory, [-0.012, 0.024, -0.009], 0.026, 0.029, 0.016, 0, 0.2, -0.82)
  oval(bPalm, ivory, [0, 0, 0], 0.037, 0.044, 0.02, 0, 0.03, 0.06, 22)
  oval(aPalm, ivory, [0.022, 0.003, -0.003], 0.025, 0.041, 0.015, 0, 0.09, 0.54, 26)
  for (const p of [aPalm, bPalm]) {
    // Fine enamel border in the brass surround.
    for (let k = 0; k < 12; k++) {
      const a = (k * tau) / 12
      arc(
        p,
        gilt,
        0.0006,
        Array.from({ length: 10 }, (_, j) => {
          const angle = a + (0.52 * j) / 9
          const r = 0.0158 + 0.0022 * sin((j * PI) / 9)
          return [r * cos(angle), r * sin(angle), 0.0186]
        }),
        10,
      )
    }

    round(p, gilt, 0.00135, (u) => [0.015 * cos(tau * u), 0.015 * sin(tau * u), 0.018], 30)
    for (let i = 0; i < 8; i++) {
      const a = (tau * i) / 8
      oval(p, gilt, [0.01 * cos(a), 0.01 * sin(a), 0.0203], 0.0029, 0.0011, 0.00095, 0, 0, a, 8)
    }
    oval(p, darkgold, [0, 0, 0.019], 0.012, 0.012, 0.002)
    oval(p, ribbon, [0, 0, 0.021], 0.006, 0.006, 0.003)
    pack(p)
  }
  let tracked = null,
    chart = null
  function score(time, events, manual) {
    if (events !== tracked) {
      chart = compile(events)
      tracked = events
    }
    return sample(chart, time, manual)
  }
  // Only the move into playing by hand is eased. The transcribed score
  // remains seekable and independent of render-frame history.
  let lastTime = 0,
    reach = 0,
    previous = null
  function update(guitar, q, t, active) {
    const dt = t - lastTime
    lastTime = t
    const snap = dt <= 0 || dt > 0.3
    reach = q.manual ? Math.min(1, reach + (snap ? 1 : dt / 0.26)) : 0
    if (q.manual && previous && !snap) {
      const ease = 1 - exp(-dt * 38)
      q.cy = previous.cy + (q.cy - previous.cy) * ease
      q.cx = previous.cx + (q.cx - previous.cx) * ease
      q.slots.forEach((v, i) => {
        for (const key of ['x', 'y', 'z', 'bar'])
          v[key] = previous.slots[i][key] + (v[key] - previous.slots[i][key]) * ease
      })
    }
    previous = q
    hands.matrix.copy(guitar.matrixWorld)
    hands.matrixAutoUpdate = false
    hands.matrixWorldNeedsUpdate = true
    const transform = (v) => v.applyMatrix4(guitar.matrixWorld)
    const pull = V(-0.128, -0.05, 0.013).multiplyScalar(smooth(reach))
    pull.z += 0.025 * sin(PI * reach)
    guitar.userData.contacts = q.contacts
    guitar.userData.releases = q.releases
    guitar.userData.stops = q.stops
    const bob = active ? q.expression * 0.004 : 0
    const settle = q.settle ?? 0
    const a = V(
      -0.06 - bob + 0.014 * settle,
      -0.1 + 0.018 * settle,
      0.077 + 0.0025 * sin(t * 1.65) + bob - 0.01 * settle,
    ).add(pull)
    a.y += q.wrist
    aPalm.position.copy(a)
    aPalm.rotation.z = 0.035 * sin(t * 1.17) + 0.045 * q.expression
    right(transform(a.clone().add(V(-0.05, -0.014, 0.004))), t)
    for (let i = 0; i < 4; i++) {
      const thumb = i === 0
      const start = a
        .clone()
        .add(thumb ? V(-0.012, 0.028, -0.008) : V(0.005 + 0.011 * i, 0.053 - 0.018 * i, -0.004))
      const p = q.picks[i]
      const tip = V(p.x, p.y, p.z + (thumb ? 0.0077 : 0.0064))
      tip.x += settle * (thumb ? 0.009 : -0.005)
      tip.y += settle * 0.012
      tip.z += settle * 0.009
      const pole = thumb ? V(-0.5, 0.93, 0.38) : V(1, 0.49 - i * 0.17, 0.42)
      const radius = thumb ? 0.0094 : 0.0078
      digits.finger(i, start, tip.add(pull), pole, radius, [0.099, 0.087, 0.091, 0.084][i])
    }
    const fifth = q.picks[4]
    const pinkyTip = a.clone().add(V(0.081 + 0.003 * sin(t * 1.7), -0.004, -0.024))
    const engaged = fifth.engage
    pinkyTip.lerp(V(fifth.x, fifth.y, fifth.z + 0.0056).add(pull), engaged)
    digits.finger(
      4,
      a.clone().add(V(0.031 + 0.005 * engaged, -0.019, -0.002 - 0.003 * engaged)),
      pinkyTip,
      V(0.87, 0.14, 0.22),
      0.0068,
      0.063 + 0.01 * engaged,
    )
    const cy = q.cy + 0.009 * (1 - ease((q.cy - 0.15) / 0.055))
    const x = 0.067 + q.cx
    bPalm.position.set(x, cy, -0.003)
    left(transform(V(x + 0.024, cy, -0.011)), t)
    for (let i = 0; i < 4; i++) {
      const point = q.slots[i]
      const r = 0.0077 - i * 0.00039
      const knuckle = V(x - 0.013, cy + 0.027 - i * 0.018, 0.009)
      const tip = V(point.x, point.y, point.z + 0.82 * r)
      digits.finger(
        i + 5,
        knuckle,
        tip,
        V(-0.11, 0.24 - i * 0.16, 1),
        r,
        [0.086, 0.091, 0.086, 0.073][i],
        ease(point.bar),
      )
    }
    // The high-position thumb slides out to the treble side of the heel.
    const high = 1 - ease((cy - 0.16) / 0.096)
    const thumbRoot = bPalm.position.clone().add(V(-0.01, 0.008, -0.006))
    // The pad rides the elliptical back of the neck and clears the heel.
    const supportY = Math.max(0.18, cy + 0.033)
    const supportX = -0.003 + 0.014 * high
    const radius = 0.031 - (0.006 * (supportY - 0.1465)) / 0.337
    const thumbTip = V(supportX, supportY, -0.017 - 0.72 * Math.sqrt(radius ** 2 - supportX ** 2))
    digits.finger(9, thumbRoot, thumbTip, V(0.02, 0.38, -1), 0.01, 0.077)
    digits.finish()
  }
  return { score, update }
}
