// The chart describes sounding pitches. A score for the hands also needs
// everything that stays down while another voice moves.
import { fretY, stringX, actionZ, stringRadius, soundingZ } from './action.js'
import { before, prepare, fretPose, glide, padRadius } from './fret-hand.js'

const { exp, min, max, abs, sin, hypot } = Math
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
    if (
      last &&
      n.t - last.t <= 0.074 &&
      (n.grip === last.grip || last.t === n.t) &&
      (!last.map.has(n.s) || n.t === last.t)
    )
      last.map.set(n.s, n)
    else batches.push({ t: n.t, grip: n.grip, map: new Map([[n.s, n]]) })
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
const yAt = [-0.014, -0.037, -0.056, -0.073, -0.09]
// A player's contact point is stored as a fraction of the speaking length.
// Slide the wrist as a unit. Give each brush one position so the fingers
// keep their spacing, then reserve the last 44 ms for loading the string.
function wristPath(batches) {
  let previous = 0
  const path = batches.map(({ t, notes }) => {
    const hits = notes.filter((n) => Number.isFinite(n.position))
    const y = hits.length
      ? hits.reduce((sum, n) => sum + (fretY(n.f) + 0.173) * n.position - 0.173, 0) / hits.length
      : 0
    const position = clamp(y, -0.041, 0.061)
    const span = t - previous
    previous = t
    return { t, position, span }
  })
  // Closely spaced touches at opposite ends of the picking area share
  // the travel. Keep the recorded times and acoustic contact points intact.
  for (let j = path.length - 2; j >= 0; j--) {
    const a = path[j],
      b = path[j + 1]
    const maxStep = 0.27 * b.span
    a.position = clamp(a.position, b.position - maxStep, b.position + maxStep)
  }
  return path
}
function travel(path, t) {
  if (!path.length) return 0
  const j = before(path, t)
  if (j < 0) return path[0].position
  const a = path[j],
    b = path[j + 1]
  if (!b) return a.position
  const wait = min(0.044, 0.21 * b.span)
  const duration = min(0.26, b.span - wait)
  return lerp(a.position, b.position, ease((t - b.t + duration + wait) / duration))
}
// Keep the pick, the loaded string and the first wave on the same
// displacement. A strong attack carries farther across the finger pad.
const excursion = (v) => v * (0.00162 + 0.0011 * v)
function picks(batches, path) {
  const lanes = [[], [], [], [], []]
  const order = []
  let prev
  for (const { notes, t } of batches) {
    const bass = notes.filter((n) => n.s < 3)
    const high = notes.filter((n) => n.s >= 3)
    let pattern
    // Rapid melody passages alternate i and m. A chord retains a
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
      hit.x = stringX(n.s, hit.y) + (lane === 0 ? 1 : -1) * excursion(hit.v)
      hit.z = actionZ(n.s, hit.y, n.f, 1) - 0.00065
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
        for (const hit of n.spread) hit.x = stringX(hit.s, n.y) - excursion(hit.v)
      }
    }
  }
  return { lanes, order: order.sort((a, b) => a.t - b.t) }
}

export function compile(notes) {
  const batches = groups(notes)
  const path = wristPath(batches)
  return { path, ...picks(batches, path), ...prepare(batches, leftHand) }
}

// Pressure at the string, the stroke into the palm and the return are
// separate parts of the same arc. A fast roll uses the thumb as one sweep.
function pickingPose(score, t, manual, courses) {
  const contacts = [],
    releases = empty.slice(),
    events = score.order
  const damping = [1, 1, 1, 1, 1, 1]
  const j = before(events, t)
  for (let k = j; k >= 0; k--) {
    const note = events[k]
    if (!releases[note.s]) releases[note.s] = note
  }
  const wrist = manual ? 0 : travel(score.path, t)
  // Use a continuous phrase envelope. Replacing "next" with "previous"
  // on an attack used to send a jolt through the shoulders and guitar.
  let pulse = 0,
    voice = 0,
    stroke = 0,
    reach = 0
  if (!manual)
    for (let k = 0; k < events.length; k++) {
      const event = events[k]
      const d = (t - event.t - 0.028) / 0.165
      if (d < -3.5) break
      if (d <= 3.5) {
        // When the index takes the high E from the middle finger,
        // carry the hand across the courses ahead of the run. Overlapping
        // preparations share one movement until the last note has cleared.
        if (event.lane === 1 && event.s > 3) {
          const dt = t - event.t
          const roll = glide((dt + 0.317) / 0.211) * glide((0.333 - dt) / 0.222)
          reach += (1 - reach) * roll * (event.s === 5 ? 1 : 0.32)
        }
        const power = event.v * exp(-d * d)
        pulse += power
        // Lean toward the next voice, then follow its release. A chord
        // contributes a single centre of effort instead of four wrist kicks.
        voice += power * (event.s - 2.5) * 0.4
        const phase = (t - event.t - 0.018) / 0.122
        stroke += event.v * phase * exp(-phase * phase)
      }
    }
  const picks = score.lanes.map((lane, i) => {
    const at = before(lane, t),
      prev = lane[at],
      next = lane[at + 1]
    const since = prev ? t - prev.t : Infinity,
      until = next ? next.t - t : Infinity
    const interval = since + until
    const brush = interval < 0.066
    const attack = min(0.044, interval * (brush ? 0.28 : 0.36))
    const active = !manual && (until <= attack || since === 0)
    // The approaching finger damps the previous vibration just before
    // it takes the weight of the same course for the next stroke.
    if (!manual && next && until < attack + 0.045) {
      const gain = glide((until - attack) / min(0.045, interval - attack))
      for (const n of next.spread) damping[n.s] = min(damping[n.s], gain)
    }
    const note = since === 0 ? prev : next
    const load = active ? glide(1 - (note.t - t) / attack) : 0
    const y = yAt[i] + wrist + 0.004 * sin(t * 2.1 + i * 0.23)
    const centre = (course) => soundingZ(course, y, courses[course])
    const top = (course) => centre(course) + stringRadius(course)
    // When two notes are close, carry the finger to the next string
    // without going back to its rest position in between.
    const flight = interval - attack
    const u = prev && next ? clamp(since / flight, 0, 1) : 0
    const departs = 1 - glide(since / min(0.292, flight * 0.57))
    const arrives = 1 - glide((until - attack) / min(0.241, flight * 0.43))
    const pass = 1 - glide((flight - 0.24) / 0.235)
    const carry = glide((u - 0.08) / 0.86)
    let s = home[i]
    if (prev) s = lerp(s, prev.s, departs)
    if (next) s = lerp(s, next.s, arrives)
    if (pass && prev && next) s = lerp(s, lerp(prev.s, next.s, carry), pass)
    if (active) s = note.s
    // At release the nail continues towards the palm. The free stroke
    // clears the adjacent string before the finger settles over it again.
    const thumb = i === 0
    const direction = thumb ? ((active ? note : prev)?.direction ?? 1) : -1
    const accent = prev?.v ?? 0
    const span = min(flight, (thumb ? 0.18 : 0.139) + 0.038 * accent)
    const uKick = clamp(since / span, 0, 1)
    const kick =
      brush || !prev || active
        ? 0
        : glide((flight - 0.035) / 0.109) *
          (uKick / 0.4) ** 2 *
          ((1 - uKick) / 0.6) ** 3 *
          (0.57 + 0.43 * accent)
    const rebound = prev ? exp(-((since / 0.023) ** 2)) * (1 - arrives) : 0
    const dx =
      direction *
      ((active ? load * excursion(note.v) : rebound * excursion(accent)) +
        (thumb ? 0.011 : 0.013) * kick)
    const x = stringX(s, y) + dx
    const clear = brush ? 0 : glide(since / 0.098) * glide((until - attack) / 0.119)
    const lift = clear * (thumb ? 0.0072 : 0.0062 + i * 0.00081) + (thumb ? 0.006 : 0.0085) * kick
    const compression = active ? load : rebound
    const z = lerp(top(Math.floor(s)), top(Math.ceil(s)), s % 1) - 0.00065 * compression + lift
    if (active)
      for (const n of note.spread)
        contacts.push({
          s: n.s,
          x: stringX(n.s, y) + direction * excursion(n.v) * load,
          y,
          z: centre(n.s) - load * 0.00065,
          dt: t - n.t,
        })
    // Consecutive rolled chords share one opening of the hand.
    let engage = 1
    if (i === 4 && interval > 0.52)
      engage = 1 - (1 - glide((0.29 - until) / 0.21)) * (1 - glide((0.36 - since) / 0.247))
    return { x, y, z, s, kick, engage }
  })
  return {
    wrist,
    contacts,
    picks,
    releases,
    damping,
    reach,
    expression: 1 - exp(-1.18 * pulse),
    voice: voice / (0.53 + pulse),
    stroke: Math.tanh(1.58 * stroke),
  }
}

export function sample(score, t, manual = null) {
  const left = fretPose(score, t, manual, voicings, rest)
  const q = { ...left, ...pickingPose(score, t, manual, left.courses) }
  if (manual) q.expression = exp(-max(0, manual.age ?? 1) * 6)
  else
    for (const [i, p] of q.slots.entries()) {
      // A new stop on the vibrating length damps the old pitch. A lower
      // finger prepared behind a sounding fret can arrive silently.
      const h = p.to
      if (!h || h.touch - t > 0.09) continue
      const r = padRadius(i)
      for (const s of h.courses) {
        const note = q.releases[s]
        if (!note || note.f >= h.f || note.t >= t) continue
        const dx = p.x - stringX(h.s, p.y)
        const dz = p.z + r - soundingZ(h.s, p.y, q.courses[h.s])
        const gap = hypot(dx, dz) - r - stringRadius(h.s)
        q.damping[s] = min(q.damping[s], glide(gap / 0.00054))
      }
    }
  q.focus = q.cy * 1.96
  q.manual = manual
  q.settle = manual ? 0 : glide((t - (score.order.at(-1)?.t ?? 1000) - 1.05) / 0.965)
  if (q.settle) {
    // Let the last bass ring through the first part of the bow. Bring
    // the thumb home on the low E, the other fingers trailing loosely.
    for (const [i, p] of q.picks.entries()) {
      if (i === 0) {
        p.y += 0.017 * q.settle
        p.x = lerp(p.x, stringX(0, p.y), q.settle)
        p.z = lerp(p.z, soundingZ(0, p.y, q.courses[0]) + stringRadius(0), q.settle)
      } else if (i < 4) {
        p.x += 0.013 * q.settle
        p.y += 0.017 * q.settle
      }
    }
  }
  return q
}
