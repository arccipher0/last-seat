import { sleeve } from './sleeve.js'
import { fretRadius, glide, handover, padScale } from './fret-hand.js'
import { halfWidth } from './action.js'
import { compile, sample, ease } from './fingering.js'
import { automatonDigits } from './fingering-joints.js'
// Two-bone IK, plus linked phalanges. Fingers are evaluated in the
// instrument's moving reference frame; the elbows are solved in world space.
export function makeHands({
  shoulders,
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
  ribbon,
  velvet,
}) {
  const { sin, cos, sqrt, PI } = Math,
    tau = PI * 2
  const V = (...a) => new T.Vector3(...a),
    Y = V(0, 1, 0),
    smooth = (n) => {
      let v = Math.max(0, Math.min(1, n))
      return v * v * (3 - 2 * v)
    }
  function joint(p, m, r) {
    oval(p, m, [0, 0, 0], r, r * 0.93, r, 0, 0, 0, 26)
    for (let i of [-1, 1]) {
      oval(p, gilt, [i * r * 0.94, 0, 0], r * 0.137, r * 0.49, r * 0.49)
      oval(p, pearl, [i * r * 1.05, 0, 0], r * 0.092, r * 0.29, r * 0.29)
    }
    pack(p)
  }
  function limb(upper, length) {
    const p = group(bot)
    const sections = upper
      ? [
          [0, 0.031],
          [0.04, 0.041],
          [0.25, 0.046],
          [0.49, 0.035],
          [0.66, 0.034],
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
      sleeve(T, p, length, sheet, round, gilt, velvet)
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
  function poseBone(b, a, end, vertical = false) {
    b.position.copy(a)
    const d = end.clone().sub(a)
    b.scale.y = d.length()
    d.normalize()
    if (vertical) {
      // The fretting arm hangs almost straight down. Aim the sleeve seam
      // outwards to keep it from spinning when the arm crosses vertical.
      const z = V()
        .crossVectors(V(1, 0, 0), d)
        .normalize()
      b.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(V().crossVectors(d, z), d, z))
    } else b.quaternion.setFromUnitVectors(Y, d)
  }
  function arm(s) {
    const l1 = s === -1 ? 0.328 : 0.279,
      l2 = s === -1 ? 0.221 : 0.244
    const upper = limb(true, l1),
      lower = limb(false, l2)
    const shoulder = group(bot),
      elbow = group(bot),
      wrist = group(bot)
    oval(shoulder, velvet, [0, 0, 0], 0.05, 0.05, 0.05, 0, 0, 0, 32)
    pack(shoulder)
    joint(elbow, darkgold, 0.032)
    joint(wrist, gilt, 0.023)
    upper.name = s === 1 ? 'Fretting upper arm' : 'Picking upper arm'
    lower.name = s === 1 ? 'Fretting forearm' : 'Picking forearm'
    shoulder.name = s === 1 ? 'Fretting shoulder' : 'Picking shoulder'
    elbow.name = s === 1 ? 'Fretting elbow' : 'Picking elbow'
    wrist.name = s === 1 ? 'Fretting wrist' : 'Picking wrist'
    function solve(end, lead, pose) {
      const start = shoulders[+(s === 1)].clone().applyMatrix4(body.matrixWorld)
      const q = end.clone().sub(start),
        d = q.length()
      q.normalize()
      const pole =
        s === 1
          ? V(0.61 + 0.03 * pose.sway + 0.135 * lead, -1, -0.25 + 0.036 * pose.reach)
          : V(
              -1,
              -0.003 +
                lead +
                0.024 * pose.pluck +
                0.91 * pose.lean +
                0.121 * pose.tilt +
                0.112 * pose.bow,
              0.57 + 0.016 * pose.sway,
            )
      pole.addScaledVector(q, -pole.dot(q)).normalize()
      const k = (d * d + l1 * l1 - l2 * l2) / (2 * d)
      const mid = start
        .clone()
        .addScaledVector(q, k)
        .addScaledVector(pole, sqrt(Math.max(0.0005, l1 * l1 - k * k)))

      shoulder.position.copy(start)
      elbow.position.copy(mid)
      wrist.position.copy(end)
      poseBone(upper, start, mid, s === 1)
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
  aPalm.name = 'Picking palm'
  bPalm.name = 'Fretting palm'
  oval(aPalm, ivory, [0.002, 0.002, 0], 0.055, 0.039, 0.02, 0, 0.052, 0.69, 36)
  oval(aPalm, ivory, [-0.012, 0.024, -0.009], 0.026, 0.029, 0.016, 0, 0.2, -0.82, 28)
  oval(bPalm, ivory, [0, 0, 0], 0.037, 0.044, 0.02, 0, 0.03, 0.06, 40)
  oval(aPalm, ivory, [0.022, 0.003, -0.003], 0.025, 0.041, 0.015, 0, 0.09, 0.54, 32)
  for (const p of [aPalm, bPalm]) {
    // Fit the wire to the actual carved palm before batching it. A planar
    // bezel sinks into the high side and floats away on the opposite edge.
    const maple = p.children.slice()
    p.updateWorldMatrix(true, true)
    const ray = new T.Raycaster()
    const direction = V(0, 0, -1).transformDirection(p.matrixWorld)
    function surface(x, y) {
      ray.set(V(x, y, 0.045).applyMatrix4(p.matrixWorld), direction)
      const hit = ray.intersectObjects(maple, false)[0]
      return p.worldToLocal(hit.point)
    }
    // Shift the flower clear of the opening knuckles. Seat its setting
    // on the tangent of the wood and bend the outer wire over the dome.
    const x = p === bPalm ? 0.01 : 0,
      y = p === bPalm ? -0.0017 : 0
    const mount = group(p)
    mount.userData.fixed = true
    mount.position.copy(surface(x, y))
    const across = surface(x + 0.006, y)
      .sub(surface(x - 0.006, y))
      .normalize()
    const along = surface(x, y + 0.006).sub(surface(x, y - 0.006))
    const up = V().crossVectors(across, along).normalize()
    mount.quaternion.setFromRotationMatrix(
      new T.Matrix4().makeBasis(across, along.crossVectors(up, across), up),
    )
    mount.scale.setScalar(p === bPalm ? 0.887 : 1)
    mount.updateMatrix()
    function seat(r, a, lift) {
      const point = V(r * cos(a), r * sin(a), 0).applyMatrix4(mount.matrix)
      const local = surface(point.x, point.y)
      local.z += lift
      return local.toArray()
    }
    for (let k = 0; k < 12; k++) {
      const a = (k * tau) / 12
      arc(
        p,
        gilt,
        0.00058,
        Array.from({ length: 10 }, (_, j) => {
          const angle = a + (tau * j) / 108
          const r = 0.01575 + 0.0022 * sin((j * PI) / 9)
          return seat(r, angle, 0.00032)
        }),
        10,
        7,
      )
      oval(p, gilt, seat(0.0157, a, 0.00055), 0.00086, 0.00086, 0.00086, 0, 0, 0, 8)
    }
    round(p, gilt, 0.0011, (u) => seat(0.0149, tau * u, 0.00047), 60, 8)
    // The eight gilt leaves are inlaid in a dark, gently domed disk.
    oval(mount, darkgold, [0, 0, -0.0016], 0.01335, 0.01335, 0.00325, 0, 0, 0, 36)
    for (let i = 0; i < 8; i++) {
      const a = (tau * i) / 8
      oval(
        mount,
        gilt,
        [0.00993 * cos(a), 0.00993 * sin(a), 0.00078],
        0.00304,
        0.0011,
        0.0008,
        0,
        0,
        a,
        16,
      ).rotateY(0.23)
    }
    round(
      mount,
      gilt,
      0.00066,
      (u) => [0.00655 * cos(tau * u), 0.00655 * sin(tau * u), 0.0013],
      40,
      8,
    )
    oval(mount, ribbon, [0, 0, 0.00126], 0.0061, 0.0061, 0.0036, 0, 0, 0, 32)
    pack(p)
  }
  let tracked,
    chart,
    lastTime = 0,
    reach = 0,
    previous,
    source,
    begin = 0,
    duration = 0,
    shape = null
  function score(time, events, manual, wall, cut) {
    if (events !== tracked) {
      chart = compile(events)
      tracked = events
    }
    const q = sample(chart, time, manual)
    const dt = wall - lastTime
    lastTime = wall
    const snap = cut || dt <= 0 || dt > 0.3
    const next = manual ? manual.grip || manual.frets?.join(',') || manual.s + '/' + manual.f : null
    if (snap) source = null
    else if (previous && next !== shape) {
      source = previous
      begin = wall - Math.min(dt, 0.022)
      const across = !!shape !== !!next
      duration = across ? 0.24 : Math.min(0.196, 0.106 + Math.abs(previous.cy - q.cy) * 0.62)
    }
    shape = next
    if (source) {
      const u = (wall - begin) / duration
      if (u >= 1) source = null
      else handover(source, q, u)
    }
    reach = T.MathUtils.clamp(reach + (manual ? 1 : -1) * (snap ? 1 : dt / 0.24), 0, 1)
    previous = q
    return q
  }
  function update(guitar, q, pose) {
    hands.matrix.copy(guitar.matrixWorld)
    hands.matrixAutoUpdate = false
    hands.matrixWorldNeedsUpdate = true
    const transform = (v) => v.applyMatrix4(guitar.matrixWorld)
    const pull = V(-0.128, -0.05, 0.013).multiplyScalar(smooth(reach))
    pull.z += 0.025 * sin(PI * reach)
    guitar.userData.contacts = reach > 0 || source ? [] : q.contacts
    guitar.userData.releases = q.releases
    guitar.userData.damping = q.damping
    guitar.userData.stops = q.stops
    guitar.userData.positionY = q.cy
    guitar.userData.phraseY = q.framing
    guitar.userData.pickY = q.wrist
    const engaged = q.picks[4].engage
    const settle = q.settle
    const { voice, stroke } = q
    const treble = q.reach * (1 - engaged)
    // Keep the picking wrist near its bearing on the rim. Roll the
    // maple hand from thumb to fingers around this fixed brass hinge.
    const a = V(
      -0.054 -
        0.0014 * q.expression +
        0.013 * settle +
        0.009 * engaged +
        0.0026 * voice +
        0.0093 * treble,
      -0.095 + 0.017 * settle + 0.002 * engaged + q.wrist + 0.0013 * stroke + 0.0015 * treble,
      0.074 +
        0.00142 * (pose.volume - 0.42) +
        0.0014 * q.expression -
        0.008 * settle -
        0.004 * engaged -
        0.0014 * treble,
    ).add(pull)
    const hinge = V(-0.042, -0.023, 0.002)
    const pivot = a.clone().add(hinge)
    aPalm.rotation.set(
      -0.067 * voice + 0.04 * stroke - 0.05 * settle,
      -0.036 * voice - 0.053 * stroke + 0.056 * settle + 0.045 * treble,
      0.016 * pose.sway +
        0.041 * q.expression +
        0.057 * voice -
        0.05 * stroke -
        0.08 * settle -
        0.069 * treble,
      'ZXY',
    )
    a.copy(pivot).sub(hinge.applyQuaternion(aPalm.quaternion))
    aPalm.position.copy(a)
    const picking = (x, y, z) => V(x, y, z).applyQuaternion(aPalm.quaternion).add(a)
    right(transform(pivot), 0.07 * glide(-q.wrist / 0.041) + 0.25 * glide(q.wrist / 0.061), pose)
    for (let i = 0; i < 4; i++) {
      const thumb = i === 0
      const start = thumb
        ? picking(-0.01, 0.031, -0.008)
        : picking(0.008 + 0.011 * i, 0.053 - 0.018 * i, -0.006)
      const p = q.picks[i]
      const radius = thumb ? 0.0094 : 0.0078
      const tip = V(p.x, p.y, p.z + padScale * radius)
      // The middle finger makes room for the index as it comes
      // across to the first string, keeping both knuckles rounded.
      const pole = thumb
        ? V(-0.5, 0.93, 0.38)
        : V(1, 0.8 - i * 0.17 - treble * [0, 0.28, 0.33, 0.18][i], 0.42)
      digits.finger(i, start, tip.add(pull), pole, radius, [0.099, 0.087, 0.091, 0.084][i])
    }
    const fifth = q.picks[4]
    // The little finger closes sympathetically with the ring finger,
    // except when it has its own high E in a five-voice chord.
    const curl = q.picks[3].kick + 0.24 * q.picks[2].kick
    const pinkyTip = picking(
      0.081 - 0.006 * curl - 0.004 * settle,
      -0.011 - 0.002 * curl,
      -0.024 + 0.003 * curl,
    )
    pinkyTip.lerp(V(fifth.x, fifth.y, fifth.z + 0.0068 * padScale).add(pull), engaged)
    digits.finger(4, picking(0.035, -0.022, -0.007), pinkyTip, V(0.87, 0.04, 0.22), 0.0068, 0.07)
    const raw = q.cy + 0.006 * (1 - ease((q.cy - 0.15) / 0.055))
    const flat = q.slots[0].flat
    const speed = T.MathUtils.clamp(q.velocity, -0.52, 0.52)
    const weight = q.expression * (1 - settle)
    const support = q.slots[0].support ?? raw + 0.026
    const cy = raw + 0.00146 * q.rock + flat * 0.014 * Math.tanh((support - 0.026 - raw) / 0.018)
    // Pivot around the index as the outer fingers reach over the
    // bass strings. Blend the roll out before the hand shifts away.
    const stretch = q.turn
    const x = 0.068 + q.cx + 0.004 * flat - 0.0012 * weight + 0.003 * settle - 0.0025 * stretch
    // Curl over the upper bout as the palm reaches the heel.
    const above = 0.0275 * (1 - glide((cy - 0.161) / 0.066)) + 0.0026 * q.arc
    // The wrist leads, then the thumb catches up. Every knuckle shares
    // the palm's rotation around the neck while the loaded pads stay put.
    bPalm.position.set(x, cy, -0.003 + above - 0.00085 * weight)
    bPalm.rotation.set(
      0.065 - (cy - 0.25) * 0.32 + 0.047 * speed,
      0.105 - 6.5 * q.cx - 0.046 * weight + 0.07 * flat - 0.06 * stretch,
      0.034 +
        0.305 * speed +
        0.063 * flat +
        0.048 * q.rock -
        0.044 * weight -
        0.16 * settle -
        0.208 * stretch,
      'ZXY',
    )
    const inPalm = (dx, dy, dz) =>
      V(dx, dy, dz).applyQuaternion(bPalm.quaternion).add(bPalm.position)
    left(transform(inPalm(0.034, 0.002, -0.013 + 0.12 * above)), speed, pose)
    for (let i = 0; i < 4; i++) {
      const point = q.slots[i]
      const r = fretRadius(i)
      const knuckle = inPalm(-0.013, 0.027 - i * 0.018 - (i ? 0.0026 * flat : 0), 0.012)
      const tip = V(point.x, point.y, point.z + padScale * r)
      if (!point.hold) {
        tip.x += settle * (0.006 + 0.001 * i)
        tip.y -= settle * (0.002 + 0.001 * i)
        tip.z -= settle * 0.002
      }
      digits.finger(
        i + 5,
        knuckle,
        tip,
        V(-0.11, 0.424 - i * 0.269, 1),
        r,
        [0.086, 0.091, 0.086, 0.073][i],
        point.flat,
        point.bar > 3 * point.flat,
      )
    }
    // The high-position thumb slides out to the treble side of the heel.
    const high = 1 - ease((cy - 0.16) / 0.096)
    const thumbRoot = inPalm(-0.012, 0.01, -0.0135)
    // Place the spherical pad one radius out along the ellipse normal.
    const slide = cy + 0.026 + 0.006 * flat - 0.01 * speed - 0.18
    const supportY = 0.18 + 0.5 * (slide + Math.hypot(slide, 0.012))
    const supportX = -0.001 + 0.013 * high + 0.23 * q.cx
    const radius = halfWidth(supportY) - 0.00015
    const w = sqrt(radius ** 2 - supportX ** 2)
    const offset = 0.0082 / Math.hypot(0.72 * supportX, w)
    const thumbTip = V(
      supportX + 0.72 * supportX * offset,
      supportY,
      -0.009 - 0.72 * w - w * offset,
    )
    digits.finger(9, thumbRoot, thumbTip, V(0.02, 0.38, -1), 0.01, 0.077)
    digits.finish(guitar.userData.padShadows, 0.0095 * q.slots[0].bar * flat ** 3)
  }
  return { score, update }
}
