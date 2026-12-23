// Left-hand phrasing, in guitar coordinates. Compile a continuous grip into
// one hold per finger. The planted pad constrains the rest of the hand.
import { actionZ, fretY, stringRadius, stringX, soundingZ } from './action.js'

const { abs, min, max, hypot } = Math
const clamp = (x, a = 0, b = 1) => min(b, max(a, x))
const mix = (x, y, w) => x + (y - x) * w
const fingers = [0, 1, 2, 3]
const centres = [0.028, 0.009, -0.01, -0.029]

// Use the same taper to fit the rigid links, load the strings, and
// keep neighbouring fingertips apart. All radii are in metres.
export const padScale = 0.82
export const fretRadius = (i) => 0.0077 - i * 0.00039
export const padRadius = (i) => fretRadius(i) * padScale

export function glide(x) {
  x = clamp(x)
  return x * x * x * (10 + x * (-15 + 6 * x))
}

export function before(frames, t) {
  let a = -1,
    b = frames.length
  while (b > a + 1) {
    const mid = (a + b) >> 1
    if (frames[mid].t <= t) a = mid
    else b = mid
  }
  return a
}

// A longer, steadier middle section for direct changes. The integral
// of a smoothstep keeps both velocity and acceleration zero on contact.
function transfer(u) {
  const ramp = 0.336,
    v = min(u, 1 - u),
    k = min(1, v / ramp)
  const p = (v < ramp ? ramp * k * k * k * (1 - 0.5 * k) : v - 0.5 * ramp) / (1 - ramp)
  return u < 0.5 ? p : 1 - p
}

function direction({ centre, fingering }, t) {
  const codes = fingering.split(' ')
  const slots = fingers.map((i) => {
    const code = codes[i]
    if (!code || code === '-') return null
    const s = 'EADGBe'.indexOf(code[0]),
      f = parseInt(code.slice(1), 10)
    const bar = code.endsWith('*') ? 5 - s : 0
    return { s, f, bar, courses: Array.from({ length: 1 + bar }, (_, j) => s + j) }
  })
  const x = slots.filter(Boolean).map((a) => stringX(a.s, centre * 0.001))
  const avg = x.reduce((sum, n) => sum + n, 0) / max(1, x.length)
  const bass = min(0, ...x)
  return { t, slots, cy: centre * 0.001, cx: clamp(0.34 * avg + 0.39 * bass, -0.015, 0.008) }
}
const same = (a, b) => a && b && a.s === b.s && a.f === b.f && a.bar === b.bar

// A leap over an open bass leaves enough time to gather the hand
// before ascending to the heel. Keep one guide ahead of the others.
function toHeel(frames, i) {
  const a = frames[i - 1],
    b = frames[i],
    c = frames[i + 1]
  return (
    a && b && c && !b.slots.some(Boolean) && a.cy - c.cy > 0.13 && c.cy < 0.195 && c.t - a.t > 0.54
  )
}

function tracks(frames, batches) {
  const lanes = fingers.map(() => [])
  for (const [j, frame] of frames.entries()) {
    const prev = frames[j - 1]
    for (const [i, n] of frame.slots.entries()) {
      if (!n) continue
      const last = prev?.slots[i]
      let hold = last
      if (!same(last, n)) {
        hold = {
          s: n.s,
          f: n.f,
          bar: n.bar,
          courses: n.courses,
          first: j,
          offset: n.bar ? 0.006 : 0.004,
        }
        lanes[i].push(hold)
      }
      frame.slots[i] = hold
      hold.last = j
    }
  }
  // Reserve enough room behind the wire for neighbours that will join
  // later. The plant does not slide sideways as a chord fills out.
  for (let i = 3; i >= 0; i--) {
    for (const h of lanes[i]) {
      const wire = fretY(h.f)
      for (let j = h.first; j <= h.last; j++) {
        for (let k = i + 1; k < 4; k++) {
          const n = frames[j].slots[k]
          if (!n || n.f !== h.f) continue
          const dx = stringX(h.s, wire) - n.x
          const gap = max(
            h.f >= 9 ? 0.0085 : 0.01148,
            Math.sqrt(max(0, (padRadius(i) + padRadius(k) + 0.00055) ** 2 - dx * dx)),
          )
          h.offset = max(h.offset, n.offset + gap)
        }
      }
      // In the three-finger stack at IX there is less than 23 mm of
      // working length. Let the first pad borrow one millimetre of
      // margin on the nut side so the last two can still land separately.
      const room = h.offset > 0.0205 && h.f >= 9 ? 0.00188 : 0.003
      h.y = wire + min(fretY(h.f - 1) - wire - room, h.offset)
      h.x = stringX(h.s, h.y)
      h.t = h.touch = h.down = -Infinity
      h.up = h.out = Infinity
    }
  }
  for (let j = 1; j < frames.length; j++) {
    const a = frames[j - 1],
      b = frames[j]
    const leaving = toHeel(frames, j),
      landing = toHeel(frames, j - 1)
    const lastHit = max(...batches[j - 1].notes.map((n) => n.t))
    const span = b.t - lastHit,
      dy = b.cy - a.cy
    // Wide shifts start in the forearm. A silent finger goes early, a
    // departing melody note stays under the pad until the last useful moment.
    for (const i of fingers) {
      const p = a.slots[i],
        q = b.slots[i]
      if (p === q) continue
      const length = p && q ? hypot(q.x - p.x, q.y - p.y) : abs(dy)
      const legato =
        p &&
        b.slots.some(
          (n) =>
            n &&
            n.s === p.s &&
            n.f < p.f &&
            a.slots.includes(n) &&
            batches[j].notes.some((note) => note.s === n.s && note.f === n.f),
        )
      const wasPlayed =
        p && batches[j - 1].notes.some((n) => p.courses.includes(n.s) && n.f === p.f)
      const ready = q && !batches[j].notes.some((n) => q.courses.includes(n.s) && n.f === q.f)
      const large = clamp(abs(dy) / 0.085)
      const leading = (dy > 0 ? 3 - i : i) / 3
      const path = (p?.bar || q?.bar ? 0.3 : 0.15) + length * 1.18 + 0.07 * large
      const wide = p && !q && abs(dy) > 0.089
      // A lower note can already be waiting. Lift the higher finger
      // just before the next attack. Give a crossing or a long return
      // time to clear the other three fingers first.
      const pressure = min(0.031, span * 0.114)
      const passes =
        p &&
        b.slots.some((v, k) => v && k !== i && v !== a.slots[k] && (i - k) * (p.y - v.y) > -0.014)
      const delay = p && !q && !passes && !p.bar
      const behind = p ? max(0, Math.sign(dy) * (a.cy + centres[i] - p.y) - 0.006) : 0
      const releaseLead = legato
        ? 0.055
        : 0.064 +
          0.014 * leading +
          abs(dy) * (wide ? 2.23 : dy > 0 ? 1.89 : 2.08) +
          behind * 2.6 +
          0.074 * glide((abs(dy) - 0.048) / 0.055)
      const advance =
        (legato && !passes) || (wasPlayed && delay)
          ? min(span * (wide ? 0.804 : mix(0.733, 0.81, glide(behind / 0.025))), releaseLead)
          : min(
              span * (wasPlayed ? (wide ? 0.86 + 0.038 * leading : 0.81) : 0.94),
              path + 0.02 * leading + (wasPlayed ? 0 : 0.047),
            )
      // A full barre can keep ringing into a nearby open chord.
      // Shorten the landing since the finger is already over the neck.
      const opening = p?.bar > 2 && q && !q.bar && abs(dy) < 0.052
      if (p) {
        p.fast = 1 - glide((span - 0.067) / 0.106)
        p.up = b.t - min(span * (leaving ? 0.4 : opening ? 0.66 : 0.95), advance)
        p.out = p.up + min(pressure, 0.36 * (b.t - p.up))
      }
      if (q) {
        // Crossing from a treble to a lower string, get the more distant
        // pad into its lane first. The index then closes the shape.
        const crossing = i > 0 && b.slots[i - 1]?.s > q.s && !p
        const arrive = min(
          span * (opening ? 0.028 : crossing ? 0.17 : 0.079),
          (crossing ? 0.026 : 0) + 0.011 + 0.004 * (3 - i) + (ready ? 0.018 : 0) + 0.006 * leading,
        )
        q.rush = 1 - glide((span - 0.067) / 0.106)
        q.down = b.t - arrive - (landing && ready ? min(0.05, span * 0.15) : 0)
        q.t = q.touch = q.down - pressure
        if (p && p.out > q.touch - 0.15 * span) {
          const gap = min(0.04, 0.21 * span)
          const mid = (p.out + q.touch) / 2
          p.out = mid - gap / 2
          q.t = q.touch = mid + gap / 2
        }
      }
    }
  }
  return lanes
}

// An outer finger reaching for a bass string turns the palm around
// the index. Move the wrist into that angle as the chord approaches.
function swivel(frame) {
  if (!frame) return 0
  const [, , ring, little] = frame.slots
  const over = frame.slots[0]?.bar ? 1 : 0.73
  return max(little && little.s < 3 ? over : 0, ring && ring.s < 2 ? 0.43 : 0)
}

function wristCurve(frames) {
  const path = []
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1],
      previous = frames[i - 2]
    // Keep travelling through an open bass. An intermediate target would
    // brake the hand just as it should be flowing through the midpoint.
    while (
      i + 1 < frames.length &&
      !frames[i].slots.some(Boolean) &&
      frames[i + 1].t - a.t < 0.94 &&
      abs(frames[i + 1].cy - a.cy) > 0.036 &&
      (frames[i + 1].cy - frames[i].cy) * (frames[i].cy - a.cy) >= 0
    )
      i++
    const b = frames[i],
      dx = b.cx - a.cx,
      dy = b.cy - a.cy
    const span = b.t - a.t
    const duration = min(span + 0.126, 0.3 + abs(dy) * 1.84)
    // A listener can play much faster than the recording. Shorten the
    // overlap in proportion so a whole string of shifts cannot pile up.
    const room = glide((span - 0.038) / 0.138)
    // The palm settles into a long reach a little after the melody lands.
    const after = room * 0.032 * glide((abs(dy) - 0.024) / 0.044)
    // An uneven take can place the next attack inside this overlap.
    // Keep start and end times ordered even on a very short interval.
    const next = frames[i + 1]
    const trail = after + mix(span * 0.09, mix(0.086, 0.032, clamp(abs(dy) / 0.065)), room)
    const lead = mix(span * 0.14, 0.06, room) - after
    const end = b.t + min(trail, next ? 0.49 * (next.t - b.t) : Infinity)
    const start = a.t - min(lead, previous ? 0.49 * (a.t - previous.t) : Infinity)
    path.push({
      t: max(start, end - duration),
      end,
      gather: toHeel(frames, i - 1),
      dx,
      dy,
      x: b.cx,
      y: b.cy,
      turn: swivel(b),
      delta: swivel(b) - swivel(a),
    })
  }
  return path
}

export function prepare(batches, fallback) {
  const marked = batches.every((b) => b.notes[0].grip)
  const automatic = marked ? null : fallback(batches)
  const left = batches.map(({ t, notes }, j) =>
    notes[0].grip ? direction(notes[0].grip, t) : automatic[j],
  )
  const lanes = tracks(left, batches)
  const shifts = wristCurve(left)
  const score = { left, holds: lanes, shifts, climbs: shifts.filter((s) => s.gather) }
  for (const lane of lanes)
    for (const p of lane) {
      p.takeoff = wrist(score, p.out)
      p.landing = wrist(score, p.touch)
    }
  return score
}

function wrist(score, t) {
  const { left, shifts } = score
  let x = left[0]?.cx || 0,
    y = left[0]?.cy ?? 0.366
  let velocity = 0,
    arc = 0,
    turn = swivel(left[0])
  for (let j = 0; j < shifts.length; j++) {
    const s = shifts[j]
    if (t >= s.end) {
      x = s.x
      y = s.y
      turn = s.turn
      continue
    }
    if (t <= s.t) break
    const u = (t - s.t) / (s.end - s.t),
      w = glide(u)
    x += w * s.dx
    y += w * s.dy
    turn += w * s.delta
    velocity += (s.dy * 30 * u * u * (1 - u) * (1 - u)) / (s.end - s.t)
    arc += Math.min(1, abs(s.dy) / 0.062) * 16 * u * u * (1 - u) * (1 - u)
  }
  return { cx: x, cy: y, arc, velocity, turn }
}

// Give the close-up its own, longer movement. It anticipates changes of
// position without chasing the independent lifts of individual fingertips.
function phrasing(score, t) {
  let y = score.left[0]?.cy ?? 0.293
  const margin = 0.538
  for (const p of score.shifts) {
    if (t >= p.end + margin) {
      y = p.y
      continue
    }
    if (t <= p.t - margin) break
    y += p.dy * glide((t - p.t + margin) / (p.end - p.t + 2 * margin))
  }
  return y
}

const atString = (a, pressure) => actionZ(a.s, a.y, a.f, pressure) + stringRadius(a.s)
function plant(h, pressure) {
  return {
    x: h.x,
    y: h.y,
    z: atString(h, pressure),
    bar: h.bar,
    flat: h.bar ? 1 : 0,
    support: h.y,
    pressure,
    hold: h,
  }
}

function finger(lane, i, t, palm) {
  const j = before(lane, t),
    a = lane[j],
    b = lane[j + 1]
  if (a && t <= a.out) {
    const w =
      t < a.down
        ? glide((t - a.touch) / (a.down - a.touch))
        : t > a.up
          ? 1 - glide((t - a.up) / (a.out - a.up))
          : 1
    return plant(a, w)
  }
  const gap = a && b ? b.touch - a.out : Infinity
  const since = a ? t - a.out : Infinity,
    until = b ? b.touch - t : Infinity
  const distance = a && b ? hypot(b.x - a.x, b.y - a.y) : 0
  // Carry a released pad with the forearm. Ease its local offset back to
  // the relaxed fan, then open the fan to meet the next grip in advance.
  let out = 1 - glide(since / min(a?.bar ? 0.306 : 0.25, gap * 0.49)),
    early = 1 - glide(until / min(b?.bar ? 0.426 : 0.32, gap * 0.51))
  let bump = 0,
    guide = false
  if (gap < 0.48) {
    const u = since / gap
    const direct = 1 - glide((gap - 0.28) / 0.2)
    out = mix(out, 1 - transfer(u), direct)
    early = mix(early, transfer(u), direct)
    guide = gap < 0.34 && a.s === b.s && !a.bar && !b.bar && distance > 0.018
    const lift = guide ? 0.00016 : min(0.012, 0.003 + distance * 0.11)
    bump = direct * 16 * u * u * (1 - u) * (1 - u) * lift
  }
  const floating = 1 - out - early
  // Start folding a long barre while the fingertip is still travelling.
  const curl = a?.bar > 2 ? out * (1 - 0.46 * early) : out
  const x = 0.008 + palm.cx * 0.78 + i * 0.0034 - (i === 3 ? 0.0062 : 0)
  const y = palm.cy + centres[i] * 1.12 - (i === 3 ? 0.0025 : 0)
  const z = [0.023, 0.024, 0.0245, 0.02][i] + 0.002 * palm.arc
  let free = glide(min(since, until) / min(guide ? 0.097 : 0.117, gap * 0.48))
  const carry =
    glide(min(since / min(0.108, gap * 0.49), until / min(0.138, gap * 0.49))) *
    mix(0.17, 0.8, glide((gap - 0.28) / 0.2))
  // A quick succession of taps may take a released finger across
  // several positions before it returns to the strings.
  const rapid = Math.max((a?.fast || 0) * out, (b?.rush || 0) * early)
  const follow = (h) => (h ? glide(Math.abs(palm.cy - h.cy) / 0.022) : 0)
  free = max(free, rapid * max(follow(a?.takeoff), follow(b?.landing)))
  const depart = mix(carry, 1, (a?.fast || 0) * glide((gap - 0.084) / 0.12))
  const arrive = mix(carry, 1, (b?.rush || 0) * glide((gap - 0.084) / 0.12))
  let position =
    y * floating +
    (a ? (a.y + depart * (palm.cy - a.takeoff.cy)) * out : 0) +
    (b ? (b.y + arrive * (palm.cy - b.landing.cy)) * early : 0)
  if (guide) position = mix(position, y, glide((distance - 0.043) / 0.045) * free)
  return {
    x:
      x * floating +
      (a ? (a.x + depart * (palm.cx - a.takeoff.cx)) * out : 0) +
      (b ? (b.x + arrive * (palm.cx - b.landing.cx)) * early : 0),
    y: position,
    z: z * floating + (a ? atString(a, 0) * out : 0) + (b ? atString(b, 0) * early : 0) + bump,
    guide,
    from: a,
    to: b,
    out,
    early,
    support: a?.bar && b?.bar ? mix(a.y, b.y, glide(since / gap)) : a?.bar ? a.y : b?.y,
    pressure: 0,
    bar: (a?.bar || 0) * curl + (b?.bar || 0) * early,
    flat: (a?.bar ? curl : 0) + (b?.bar ? early : 0),
    free,
  }
}

function resolve(slots) {
  // Preserve the order of the knuckles with a rounded separation envelope.
  // A planted finger has zero mobility. Its free neighbours take the slack.
  for (let k = 0; k < 5; k++)
    for (let i = 0; i < 3; i++) {
      const a = slots[i],
        b = slots[i + 1],
        r = padRadius(i) + padRadius(i + 1) + 0.001
      const dx = b.x - a.x,
        dz = b.z - a.z
      const u = a.free || 0,
        v = b.free || 0
      const spacing = mix(
        max(0.007, r - ((dx * dx + dz * dz) * 0.5) / r),
        0.0169 - 0.00055 * i,
        1 - (1 - u) * (1 - v),
      )
      const d = spacing - (a.y - b.y)
      const soft = 0.0045
      const push = (d > soft ? d : d < -soft ? 0 : (d + soft) ** 2 / (4 * soft)) / (1 + u * v)
      a.y += u * push
      b.y -= v * push
      // Keep loose fingers within reach of one another in flight. A guide
      // finger may yield along a string but cannot cross to another one.
      const span = a.y - b.y - 0.036
      const slack = span > 0.008 ? span : span < -0.008 ? 0 : (span + 0.008) ** 2 / 0.032
      a.y -= u * u * slack * (v * 0.224 + 0.04)
      b.y += v * v * slack * (u * 0.224 + 0.04)
    }
  // When two planted fingers bracket one travelling finger there is
  // too little room to open a full fan. Share that space between both
  // gaps instead of letting the order of constraint visits decide.
  for (const i of [1, 2]) {
    const a = slots[i - 1],
      b = slots[i],
      c = slots[i + 1]
    if (!b.free || b.guide) continue
    const narrow = glide((0.033 - a.y + c.y) / 0.0065)
    const strength =
      narrow * (1 - a.flat) * b.free * b.free * (1 - (a.free || 0)) * (1 - (c.free || 0))
    b.y = mix(b.y, (a.y + c.y) * 0.5 - 0.00038, strength)
  }
}

// The five chord buttons and the thirteen lesson notes share the
// fingering and geometry of their recorded versions.
const ready = new WeakMap()
function shapeFor(manual, voicings, rest) {
  if (!manual.grip) {
    const chord = manual.frets?.map((f, s) => ({ s, f })) ?? [manual]
    return voicings(chord).sort((a, b) => a.penalty - b.penalty)[0] || rest
  }
  if (!ready.has(manual.grip)) {
    const frame = direction(manual.grip, 0)
    tracks([frame])
    ready.set(manual.grip, frame)
  }
  return ready.get(manual.grip)
}

export function fretPose(score, t, manual, voicings, rest) {
  let palm, slots
  if (manual) {
    const pose = shapeFor(manual, voicings, rest)
    palm = { cx: pose.cx, cy: pose.cy, velocity: 0, arc: 0, turn: swivel(pose) }
    slots = pose.slots.map((h, i) => (h ? plant(h, 1) : finger([], i, t, palm)))
  } else {
    palm = wrist(score, t)
    slots = score.holds.map((lane, i) => finger(lane, i, t, palm))
    // Curl the free fingers in sequence before the palm crosses the body.
    // The first two digits settle at different times. The other two
    // remain lifted, ready to drop onto the treble line.
    for (const shift of score.climbs) {
      const elapsed = t - shift.t,
        left = shift.end - t
      if (elapsed < -0.155 || left < -0.26) continue
      for (let i = 0; i < 4; i++) {
        const p = slots[i]
        if (p.hold || p.guide) continue
        const open = glide((elapsed + 0.155 - (3 - i) * 0.044) / 0.29)
        const close = glide((left + [0.007, 0.086, 0.26, 0.208][i]) / 0.32)
        const free = open * close * p.free
        p.x += free * [0.001, 0.01, 0.0104, 0.016][i]
        p.z += free * [0.002, 0.01075, 0.0125, 0.010375][i]
        p.y += free * [0, -0.007, 0.001, 0.006][i]
      }
    }
  }
  if (slots[0].flat && !slots[1].hold) slots[1].z += 0.0032 * slots[0].flat * slots[1].free
  let rock = 0
  if (!manual) {
    // Let a solitary, sustained melody note settle around its stopped
    // fingertip. No sideways bend, pitch change or motion on open notes.
    const j = before(score.left, t)
    const a = score.left[j],
      b = score.left[j + 1]
    if (a && b && b.t - a.t > 0.58 && a.slots.filter(Boolean).length === 1) {
      const dt = t - a.t
      rock =
        glide((dt - 0.055) / 0.2) *
        glide((b.t - t) / 0.19) *
        Math.sin(2 * Math.PI * 4.14 * (dt - 0.06))
    }
  }
  return { ...palm, framing: manual ? palm.cy : phrasing(score, t), rock, ...seat(slots) }
}

// During a handover the notes can change in the middle of the move.
// Start at the pose that is actually on screen. Release the old grip,
// lift and travel, then lay the incoming fingers down independently.
export function handover(from, to, u) {
  const w = glide(u)
  const slots = to.slots.map((b, i) => {
    const a = from.slots[i]
    if (same(a.hold, b.hold) && abs(a.y - b.y) < 1e-6)
      return plant(b.hold, mix(a.pressure, b.pressure, w))
    const release = 0.16 + 0.017 * i
    const land = 0.84 - 0.014 * i
    if (u <= release && a.hold) return plant(a.hold, a.pressure * (1 - glide(u / release)))
    if (u >= land && b.hold) return plant(b.hold, b.pressure * glide((u - land) / (1 - land)))
    const v = clamp((u - release) / (land - release)),
      travel = transfer(v)
    const lift = 16 * v * v * (1 - v) * (1 - v)
    const start = a.hold ? atString(a.hold, 0) : a.z,
      end = b.hold ? atString(b.hold, 0) : b.z
    return {
      x: mix(a.x, b.x, travel),
      y: mix(a.y, b.y, travel),
      z: mix(start, end, travel) + 0.012 * lift,
      bar: mix(a.bar, b.bar, travel),
      flat: mix(a.flat, b.flat, travel),
      pressure: 0,
      support:
        a.flat && b.flat ? mix(a.support, b.support, travel) : a.flat ? a.support : b.support,
      free: lift,
      from: a.hold,
      to: b.hold,
      out: 1 - travel,
      early: travel,
    }
  })
  for (const key of [
    'cx',
    'cy',
    'velocity',
    'arc',
    'rock',
    'turn',
    'settle',
    'wrist',
    'framing',
    'voice',
    'stroke',
    'reach',
  ])
    to[key] = mix(from[key], to[key], w)
  to.picks.forEach((p, i) => {
    for (const key of ['x', 'y', 'z', 'engage']) p[key] = mix(from.picks[i][key], p[key], w)
  })
  to.focus = to.cy * 1.96
  return Object.assign(to, seat(slots))
}

function seat(slots) {
  resolve(slots)
  const stops = []
  for (const p of slots) {
    if (p.pressure > 0)
      for (const s of p.hold.courses) stops.push({ s, f: p.hold.f, pressure: p.pressure })
  }
  stops.sort((a, b) => b.f - a.f)
  const courses = Array.from({ length: 6 }, () => [])
  for (const stop of stops) courses[stop.s].push(stop)
  for (const p of slots) {
    if (p.hold) {
      const s = p.hold.s
      p.z = soundingZ(s, p.y, courses[s]) + stringRadius(s)
    } else {
      // A prepared pad approaches the current string, even if the note
      // beneath it is already stopped by a different finger.
      if (p.guide) {
        const s = p.from.s
        p.x = stringX(s, p.y)
        p.z = soundingZ(s, p.y, courses[s]) + stringRadius(s) + 0.00018 * p.free
        continue
      }
      for (const h of [p.from, p.to])
        if (h) {
          const s = h.s
          p.z +=
            (h === p.from ? p.out : p.early) * (soundingZ(s, h.y, courses[s]) - actionZ(s, h.y))
        }
    }
  }
  return { slots, stops, courses }
}
