// The chart describes sounding pitches. A score for the hands also needs
// everything that stays down while another voice moves.
import { fretY, stringX } from './guitar.js'

const { exp, min, max, abs, sin, PI, hypot, sqrt } = Math
const clamp = (x, a, b) => min(b, max(a, x))
export function ease(x) {
  const v = clamp(x, 0, 1)
  return v * v * (3 - 2 * v)
}
const lerp = (x, y, u) => x + (y - x) * u
const fingers = [0, 1, 2, 3]
const dx = [0.026, 0.009, -0.009, -0.026]
const empty = Array.from({ length: 6 }, () => null)
const sameNote = (a, b) => a && b && a.s === b.s && a.f === b.f
const same = (a, b) => sameNote(a, b) && a.bar === b.bar && a.y === b.y

// Enumerate ordered subsets of the four fingers. The cost of using any
// particular subset depends on what precedes and follows this chord.
const choices = Array.from({ length: 5 }, (_, size) =>
  Array.from({ length: 16 }, (_, mask) => fingers.filter((i) => mask & (1 << i))).filter(
    (a) => a.length === size,
  ),
)

function voicings(notes) {
  const sorted = notes.filter((n) => n.f).sort((a, b) => a.f - b.f || a.s - b.s)
  if (!sorted.length) return []
  const low = sorted[0]
  const group = sorted.filter((n) => n.f === low.f)
  const canBar = group.length > 1 && !notes.some((n) => n.s > low.s && n.f === 0)
  const results = []
  for (const bar of canBar ? [false, true] : [false]) {
    const stops = bar ? sorted.filter((n) => n === low || n.f !== low.f) : sorted
    if (stops.length > 4) continue
    for (const order of choices[stops.length]) {
      if (bar && order[0]) continue
      let cy = 0,
        cx = 0,
        penalty = bar ? (group.length === 2 ? 0.85 : 0.16) : 0
      const slots = [null, null, null, null]
      for (let j = 0; j < stops.length; j++) {
        const { s, f } = stops[j],
          finger = order[j]
        // Stagger adjacent fingertips behind a fret without crossing the
        // preceding one. The space is much narrower high on the neck.
        const neighbours = stops.slice(j + 1).filter((v) => v.f === f).length
        const stagger = neighbours || stops[j - 1]?.f === f ? 0.0035 + 0.011 * neighbours : 0.007
        const y = fretY(f) + min(fretY(f - 1) - fretY(f) - 0.004, stagger)
        const x = stringX(s, y)
        const shared = bar && j === 0
        const spec = {
          s,
          f,
          y,
          x,
          bar: shared ? group.at(-1).s - s : 0,
          courses: shared ? group.map((n) => n.s) : [s],
        }
        slots[finger] = spec
        cy += y - dx[finger]
        cx += x
        if (j > 0) {
          const span = f - low.f
          const reach = finger - order[0]
          penalty += 0.3 * abs(reach - span)
          if (span >= 3 && reach < 3) penalty += 1.2
        }
        if (finger === 3 && s === 0) penalty += 0.9
        if (finger === 3 && j === 0) penalty += 0.35
      }
      cy /= stops.length
      cx = (cx / stops.length) * 0.43
      const center = clamp(cy, 0.156, 0.433)
      for (const [i, n] of slots.entries()) {
        if (!n) continue
        const dy = n.y - center - dx[i]
        const stretch = hypot(0.056 + cx - n.x, dy)
        penalty += 0.15 * (dy / 0.018) ** 2 + 2 * (max(0, stretch - 0.071) / 0.012) ** 2
        // The index belongs to the nut side, even if another string is open.
        if (i === 0 && n.f === 1) penalty -= 0.32
      }
      results.push({ cy: center, cx, slots, penalty })
    }
  }
  return results
}

function change(a, b) {
  let cost = abs(a.cy - b.cy) * 26 + abs(a.cx - b.cx) * 34
  for (const i of fingers) {
    const p = a.slots[i],
      q = b.slots[i]
    if (p && q) {
      if (same(p, q)) cost -= 0.76
      else cost += 0.4 + min(1.4, hypot(p.y - q.y, p.x - q.x) * 16)
    } else if (p || q) cost += 0.16
    if (q && a.slots.some((v) => sameNote(v, q)) && !sameNote(p, q)) cost += 1.45
  }
  return cost
}

// Collapse a quick brush into one left-hand grip but preserve the original
// attack time of every course for the picking hand.
function groups(notes) {
  const batches = []
  for (const n of notes) {
    if (!Number.isFinite(n.t)) continue
    const last = batches.at(-1)
    if (last && n.t - last.t <= 0.074 && (!last.map.has(n.s) || n.t === last.t))
      last.map.set(n.s, n)
    else batches.push({ t: n.t, map: new Map([[n.s, n]]) })
  }
  return batches.map(({ t, map }) => ({ t, notes: [...map.values()].sort((a, b) => a.s - b.s) }))
}

const rest = { cy: 0.366, cx: 0, slots: [null, null, null, null], penalty: 0 }

function leftHand(batches) {
  let last = [{ ...rest, cost: 0 }]
  const held = empty.slice(),
    layers = []
  for (const { t, notes } of batches) {
    // Sustains can cross bass changes. A new note or an open attack on the
    // same course ends the previous stop before the new one is sounded.
    const sounding = notes.slice()
    const old = held
      .filter((n) => n && t - n.t < 0.84 && !notes.some((m) => m.s === n.s))
      .sort((a, b) => b.t - a.t)
    for (const n of old) {
      const positions = [...sounding, n].filter((q) => q.f).map((q) => q.f)
      if (!n.f || (positions.length <= 4 && max(...positions) - min(...positions) <= 3))
        sounding.push(n)
    }
    held.fill(null)
    for (const note of sounding) held[note.s] = note
    let shapes = voicings(sounding)
    if (!shapes.length && sounding.some((n) => n.f)) {
      shapes = voicings(notes)
      if (!shapes.length) shapes = voicings(notes.filter((n) => n.f).slice(0, 4))
    }
    if (!shapes.length) {
      // Dampen old notes while the hand floats to its next position.
      shapes = last.map(({ cy, cx }) => ({ ...rest, cy, cx }))
    }
    for (const b of shapes) {
      b.t = t
      b.cost = Infinity
      for (const a of last) {
        const candidate = a.cost + b.penalty + (layers.length ? change(a, b) : 0)
        if (candidate < b.cost) {
          b.cost = candidate
          b.prev = a
        }
      }
    }
    layers.push(shapes)
    last = shapes
  }
  const result = []
  let shape = last.reduce((a, b) => (a.cost < b.cost ? a : b))
  for (let j = layers.length - 1; j >= 0; j--) {
    result[j] = shape
    shape = shape.prev
    delete result[j].prev
  }
  // Use the time when all the strings are open to approach the next position.
  for (let j = result.length - 2; j >= 0; j--) {
    const e = result[j],
      b = result[j + 1]
    if (!e.slots.some(Boolean)) {
      e.cy = lerp(e.cy, b.cy, 0.55)
      e.cx = lerp(e.cx, b.cx, 0.55)
    }
  }
  return result
}

const home = [1, 3, 4, 5, 5]
const yAt = [-0.014, -0.039, -0.056, -0.072, -0.09]
// A player's contact point is stored as a fraction of the speaking length.
// Slide the wrist as a unit. Give each brush one position so the fingers
// keep their spacing, then reserve the last 44 ms for loading the string.
function wristPath(batches) {
  let previous = 0
  return batches.map(({ t, notes }) => {
    const hits = notes.filter((n) => Number.isFinite(n.position))
    const y = hits.length
      ? hits.reduce((sum, n) => sum + (fretY(n.f) + 0.173) * n.position - 0.173, 0) / hits.length
      : 0
    const position = clamp(y, -0.041, 0.061)
    const span = t - previous
    previous = t
    return { t, position, span }
  })
}
function travel(path, t) {
  if (!path.length) return 0
  const j = before(path, t)
  if (j < 0) return path[0].position
  const a = path[j],
    b = path[j + 1]
  if (!b) return a.position
  const duration = clamp(b.span - 0.044, 0.012, 0.26)
  return lerp(
    a.position,
    b.position,
    ease((t - b.t + duration + min(0.044, b.span * 0.26)) / duration),
  )
}
function picks(batches, path) {
  const lanes = [[], [], [], [], []]
  const order = []
  let prev
  for (const { notes, t } of batches) {
    const bass = notes.filter((n) => n.s < 3)
    const high = notes.filter((n) => n.s >= 3)
    let pattern
    // Rapid melody passages use i–m rest alternation. A chord retains a
    // distinct finger for each treble voice. P rolls the lowest courses.
    if (high.length === 1) {
      const n = high[0]
      let lane = n.s === 3 ? 1 : n.s === 4 ? 2 : 3
      if (prev && n.t - prev.t < 0.34 && abs(n.s - prev.s) <= 1) lane = prev.lane === 2 ? 1 : 2
      else if (!bass.length && n.s === 5) lane = 2
      pattern = [lane]
      prev = { ...n, lane }
    } else {
      pattern = high.map((n) => n.s - 2)
      if (high.length) prev = null
    }
    if (bass.length > 1 && high.length <= 2) pattern = high.map((_, i) => i + 4 - high.length)
    // Some five-note chords skip a bass course. Recruit the little finger
    // for the top E so the thumb never sounds an unwanted adjacent course.
    const five = notes.length >= 5 && notes.every((n) => n.t === t)
    for (const [j, n] of notes.entries()) {
      const lane = five
        ? max(0, j + 5 - notes.length)
        : j < bass.length
          ? j === bass.length - 1 && bass.length > 1 && high.length < 3 && !pattern.includes(1)
            ? 1
            : 0
          : pattern[j - bass.length]
      const hit = { ...n, lane, y: yAt[lane], t: n.t, v: n.v ?? 0.78 }
      hit.y = yAt[lane] + travel(path, n.t) + 0.004 * sin(n.t * 2.1 + lane * 0.23)
      hit.x = stringX(n.s, hit.y) + (lane === 0 ? 1 : -1) * 0.0017 * hit.v
      hit.z = 0.01535
      const prevHit = lanes[lane].at(-1)
      if (prevHit && hit.t === prevHit.t) {
        prevHit.spread.push(hit)
        prevHit.s = (prevHit.spread[0].s + n.s) / 2
      } else lanes[lane].push({ ...hit, spread: [hit] })
      order.push(hit)
    }
  }
  for (const lane of lanes) {
    lane.sort((a, b) => a.t - b.t)
    // A recorded reverse thumb stroke displaces the courses in the opposite direction.
    for (const [i, n] of lane.entries()) {
      if (n.lane !== 0) continue
      const right = lane[i + 1],
        left = lane[i - 1]
      if (
        (right && right.t - n.t < 0.066 && right.s < n.s) ||
        (left && n.t - left.t < 0.066 && left.s > n.s)
      ) {
        n.direction = -1
        for (const hit of n.spread) hit.x = stringX(hit.s, n.y) - 0.0017 * hit.v
      }
    }
  }
  return { lanes, order: order.sort((a, b) => a.t - b.t) }
}

export function compile(notes) {
  const batches = groups(notes)
  const path = wristPath(batches)
  return { path, ...picks(batches, path), left: leftHand(batches) }
}

function before(frames, t) {
  let a = -1,
    b = frames.length
  while (b > a + 1) {
    const mid = (a + b) >> 1
    if (frames[mid].t <= t) a = mid
    else b = mid
  }
  return a
}

function fretPose(score, t, manual) {
  let a, b
  if (manual) {
    const chord = manual.frets?.map((f, s) => ({ s, f })) ?? [manual]
    a = b = voicings(chord)[0] || rest
  } else {
    const i = before(score.left, t)
    a = score.left[max(0, i)] || rest
    b = score.left[i + 1] || a
  }
  const lead = min(0.244, b.t - a.t, 0.096 + abs(a.cy - b.cy) * 0.77)
  const u = lead > 0 ? clamp((t - b.t + lead) / lead, 0, 1) : 0
  const mix = ease(u * 1.1)
  const cy = lerp(a.cy, b.cy, mix),
    cx = lerp(a.cx, b.cx, mix)
  const stops = []
  function hover(frame, i) {
    const slots = frame.slots
    if (slots[i]) return slots[i]
    let y = frame.cy + dx[i] * 1.19
    for (let j = 0; j < i; j++) if (slots[j]) y = min(y, slots[j].y - (i - j) * 0.016)
    for (let j = 3; j > i; j--) if (slots[j]) y = max(y, slots[j].y + (j - i) * 0.016)
    y = clamp(y, frame.cy + dx[i] - 0.023, frame.cy + dx[i] + 0.023)
    return { x: 0.011 + frame.cx + 0.0028 * i, y }
  }
  const slots = fingers.map((i) => {
    const p = a.slots[i],
      q = b.slots[i]
    const start = hover(a, i),
      end = hover(b, i)
    const z = 0.034 + 0.001 * i
    const active = sameNote(p, q) && p.bar === q.bar
    const w = active
      ? 1
      : p && q
        ? u < 0.5
          ? 1 - ease(u / 0.27)
          : ease((u - 0.65) / 0.27)
        : p
          ? 1 - ease(u / 0.38)
          : q
            ? ease((u - 0.56) / 0.36)
            : 0
    const stop = u < 0.5 ? p : q
    if (stop && w > 0) for (const s of stop.courses) stops.push({ s, f: stop.f, pressure: w })
    const v = ease((u - 0.09) / 0.73)
    const lift = active ? 0 : sin(PI * u) ** 2 * (0.003 + i * 0.002) * (1 - w)
    return {
      x: lerp(start.x, end.x, v),
      y: lerp(start.y, end.y, v),
      z: lerp(z, 0.0114, w) + lift,
      pressure: w,
      bar: lerp(p?.bar || 0, q?.bar || 0, mix),
    }
  })
  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 4; j++) {
      const p = slots[i],
        q = slots[j]
      const r = 0.014 - 0.00036 * (i + j)
      const gap = Math.max(0, r * r - (p.x - q.x) ** 2 - (p.z - q.z) ** 2)
      if (!gap) continue
      const dy = max(0, sqrt(gap) - (p.y - q.y))
      const freeA = 1 - p.pressure,
        freeB = 1 - q.pressure
      const shift = dy / max(1, freeA + freeB)
      p.y += freeA * shift
      q.y -= freeB * shift
    }
  }
  return { cy, cx, slots, stops }
}

function pickingPose(score, t, manual, stops) {
  const contacts = [],
    releases = empty.slice()
  const events = score.order
  for (let j = before(events, t); j >= 0; j--) {
    const note = events[j]
    if (!releases[note.s]) releases[note.s] = note
  }
  const wrist = manual ? 0 : travel(score.path, t)
  let expression = 0
  const picks = score.lanes.map((lane, i) => {
    const j = before(lane, t),
      previous = lane[j],
      next = lane[j + 1]
    const since = previous ? t - previous.t : Infinity,
      until = next ? next.t - t : Infinity
    let s = home[i]
    const old = previous ? ease(1 - since / 0.31) : 0
    const future = next ? ease(1 - until / 0.25) : 0
    if (previous) s = lerp(s, previous.s, old)
    if (next) s = lerp(s, next.s, future)
    const depart = min(0.155, (since + until) * 0.58)
    const leave = previous ? ease(since / max(0.001, depart)) : 1
    if (previous && next && since + until < 0.32) {
      s = lerp(previous.s, next.s, ease((since / (since + until) - 0.22) / 0.53))
    }
    const interval = since + until
    // During an actual brush the thumb travels across the face in a single
    // motion. Reserve the end of each interval for loading the next string.
    const brush = interval < 0.066
    const kick = brush ? 0 : sin(PI * leave) * (0.64 + 0.36 * (previous?.v ?? 1))
    const note = since === 0 ? previous : next
    const attack = brush ? interval * 0.28 : 0.044
    const active = !manual && (until <= attack || since === 0)
    const load = active ? ease(1 - (note.t - t) / attack) : 0
    if (since < 0.06) s = lerp(previous.s, s, ease(since / 0.06))
    if (until < 0.15) s = lerp(s, next.s, ease((0.15 - until) / 0.106))
    if (brush) s = lerp(previous.s, next.s, ease(since / (interval - attack)))
    if (active) s = note.s
    const y = yAt[i] + wrist + 0.004 * sin(t * 2.1 + i * 0.23)
    const sign = i === 0 ? ((active ? note : previous)?.direction ?? 1) : -1
    const tension = load + (since > 0 ? (1 - load) * exp(-since * 80) : 0)
    const dx = sign * (0.0017 * (active ? note.v : (previous?.v ?? 1)) * tension + 0.011 * kick)
    const x = stringX(s, y) + dx
    const z = active
      ? 0.016 - load * 0.00065
      : 0.016 + 0.016 * min(ease((until - 0.044) / 0.081), leave) + 0.013 * kick
    if (active)
      for (const n of note.spread)
        contacts.push({
          s: n.s,
          x: stringX(n.s, y) + sign * 0.0017 * n.v * load,
          y,
          z,
          dt: t - n.t,
        })
    const stop = stops.find((n) => n.s === Math.round(s))
    const drop = (stop?.pressure * 0.0046 * (y + 0.173)) / (fretY(stop?.f ?? 0) + 0.173) || 0
    if (!manual) {
      expression +=
        (previous?.v ?? 0) * exp(-((since - 0.067) ** 2) / 0.026) * 0.5 +
        (next?.v ?? 0) * exp(-((until + 0.067) ** 2) / 0.026) * 0.5
    }
    const engage = i === 4 ? max(ease((0.29 - until) / 0.21), ease((0.36 - since) / 0.247)) : 1
    return { x, y, z: z - drop, kick, s, engage }
  })
  return { wrist, contacts, picks, releases, expression: min(1, expression) }
}
export function sample(score, t, manual = null) {
  const left = fretPose(score, t, manual)
  const q = { ...left, ...pickingPose(score, t, manual, left.stops) }
  if (manual) q.expression = exp(-max(0, manual.age ?? 1) * 6)
  q.focus = q.cy * 1.96
  q.manual = manual
  q.settle = manual ? 0 : ease((t - (score.order.at(-1)?.t ?? 1000) - 1.18) / 1.04)
  return q
}
