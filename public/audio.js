import { excite, soundbox } from './live/voice.js'
import { guitar, seats } from './room.js'

const names = ['F9', 'A3']
const tail = 1.14
const distance = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]))
const yaw = ([x, , z], [u, , w]) => Math.atan2(u - x, z - w)
const bearing = ({ eye, aim }, point) => Math.sin(yaw(eye, point) - yaw(eye, aim))
function gain(ctx, value) {
  const g = ctx.createGain()
  g.gain.value = value
  return g
}
function eq(ctx, type, hz, db = 0) {
  const f = ctx.createBiquadFilter()
  f.type = type
  f.frequency.value = hz
  f.gain.value = db
  f.Q.value = -1
  return f
}
function pan(ctx, value) {
  const p = ctx.createStereoPanner()
  p.pan.value = value
  return p
}

// Diffuse field of one hall. Independent seeded noise, eased in after the first
// specular returns. Unit energy per ear so IR duration / sample rate need no trim.
function diffuse(ctx) {
  const sr = ctx.sampleRate
  const base = 44100 // fixed acoustic fingerprint, even on 48 kHz devices
  const buffer = ctx.createBuffer(2, Math.ceil(tail * sr), sr)
  let seed = 1853
  for (let ear = 0; ear < 2; ear++) {
    const x = buffer.getChannelData(ear)
    let power = 0
    for (let i = 0; i < base * tail; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const t = i / base - 0.029
      const v =
        (seed / 2147483648 - 1) * Math.min(1, Math.max(0, t / 0.039)) * Math.exp((-6.91 * t) / 1.26)
      const j = (i * sr) / base
      const k = Math.floor(j)
      if (k + 1 >= x.length) break
      x[k] += v * (1 - j + k)
      x[k + 1] += v * (j - k)
      power += v ** 2
    }
    const scale = 1 / Math.sqrt(power)
    for (let i = 0; i < x.length; i++) x[i] *= scale
  }
  const conv = ctx.createConvolver()
  conv.normalize = false
  conv.buffer = buffer
  return conv
}

// Direct arrivals are time-aligned across seats. The image sources are delayed
// relative to that common attack, so moving cannot play a second copy of a note.
export function room(ctx, input, output, initial = 'F9') {
  // Six full-strength, sample-coincident plucks can add constructively.
  // Preserve a linear path below the knee, with no look-ahead latency on
  // interaction. Scale before the shaper, since its input domain is ±1.
  const headroom = gain(ctx, 1 / 3)
  const knee = ctx.createWaveShaper()
  knee.curve = Float32Array.from({ length: 4097 }, (_, i) => {
    const x = 3 * (i / 2048 - 1)
    return Math.abs(x) <= 0.73
      ? x
      : Math.sign(x) * (0.73 + 0.19 * Math.tanh((Math.abs(x) - 0.73) / 0.19))
  })
  headroom.connect(knee).connect(output)
  const field = diffuse(ctx)
  input
    .connect(eq(ctx, 'highpass', 145))
    .connect(eq(ctx, 'lowpass', 4600))
    .connect(field)
  const switches = {}
  const directions = []
  const dry = gain(ctx, 1)
  const bounces = gain(ctx, 1)
  const diffuseReturn = gain(ctx, 1)
  field.connect(diffuseReturn)
  input.connect(bounces)
  // Treble projects forward from the top. Around the rim and behind
  // the performer's shoulder, direct sound is darker than the room return.
  const face = eq(ctx, 'highshelf', 980)
  input.connect(dry).connect(face)
  function image(pose, point) {
    const panner = pan(ctx, bearing(pose, point))
    directions.push({ panner, point })
    return panner
  }
  for (const id of names) {
    const pose = seats[id]
    const d = distance(pose.eye, guitar)
    const far = pose.under
    const mix = gain(ctx, far ? 1.165 : 1)
    const level = (switches[id] = gain(ctx, +(id === initial)))
    mix.connect(level).connect(headroom)

    // Partly compensate distance here, then level-match the complete perspectives.
    const direct = Math.pow(2.79 / d, 0.37)
    face
      .connect(eq(ctx, 'highshelf', 1670, far ? -5.5 : 3.7))
      .connect(image(pose, guitar))
      .connect(gain(ctx, direct))
      .connect(mix)
    const [x, y, z] = guitar
    const returns = [
      [[-11.8 - x, y, z], 0.28],
      [[11.8 - x, y, z], 0.24],
      [[x, y, -7.7 - z], 0.22],
      [[x, y, 23 - z], 0.13],
    ]
    if (far) returns.push([[x, 2 * 3.05 - y, z], 0.165]) // soffit y=3.05
    const bounce = eq(ctx, 'lowpass', far ? 3100 : 4800)
    bounces.connect(bounce)
    for (const [point, strength] of returns) {
      const path = distance(pose.eye, point)
      const delay = ctx.createDelay(0.2)
      delay.delayTime.value = (path - d) / 343
      bounce
        .connect(delay)
        .connect(image(pose, point))
        .connect(gain(ctx, (strength * d) / path))
        .connect(mix)
    }
    diffuseReturn.connect(gain(ctx, far ? 0.455 : 0.066)).connect(mix)
  }
  const select = (id, when = ctx.currentTime) => {
    previous = undefined
    for (const name of names) switches[name].gain.setTargetAtTime(+(name === id), when, 0.024)
  }
  select.isolate = (part, when = ctx.currentTime) => {
    dry.gain.setTargetAtTime(+(part !== 'room'), when, 0.018)
    bounces.gain.setTargetAtTime(+(part !== 'direct'), when, 0.018)
    diffuseReturn.gain.setTargetAtTime(+(part !== 'direct'), when, 0.018)
  }
  // Keep the room returns at the two calibrated delays. Interpolating
  // energies avoids changing pitch as the camera travels between the seats.
  const near = distance(seats.A3.eye, guitar)
  const span = distance(seats.F9.eye, guitar) - near
  let previous
  select.pose = (eye, aim, at = ctx.currentTime) => {
    const facing = yaw(eye, aim)
    if (
      previous &&
      Math.abs(previous.facing - facing) < 0.0005 &&
      distance(previous.eye, eye) < 0.002
    )
      return
    previous = { eye: [...eye], facing }
    for (const { panner, point } of directions) {
      panner.pan.setTargetAtTime(Math.sin(yaw(eye, point) - facing), at, 0.018)
    }
    const d = Math.max(0.05, distance(eye, guitar))
    const shadow = Math.min(1, Math.max(0, (0.7 - (eye[2] - guitar[2]) / d) / 1.7))
    face.gain.setTargetAtTime(-9 * shadow, at, 0.035)
    const far = Math.min(1, Math.max(0, (d - near) / span))
    switches.A3.gain.setTargetAtTime(1 - far, at, 0.024)
    switches.F9.gain.setTargetAtTime(far, at, 0.024)
  }
  return select
}

export function stringVoice(ctx, bus) {
  const strings = []
  const rate = 24000
  let sequence = 1743
  const body = eq(ctx, 'highpass', 58)
  body.connect(bus)
  // A brief, dry impulse of the shared wooden box. Its modes continue to
  // vibrate even when a finger immediately damps the string that drove it.
  const resonance = ctx.createConvolver()
  resonance.normalize = false
  resonance.buffer = soundbox(ctx)
  body.connect(resonance).connect(bus)

  const stop = (last, at) => {
    if (!last) return
    last.send.gain.setTargetAtTime(0, at, 0.016)
    last.note.stop(at + 0.119)
  }
  const pluck = (s, f, v = 0.8, at = ctx.currentTime, position, variation) => {
    if (!Number.isInteger(s) || s < 0 || s > 5 || !Number.isFinite(f)) return
    const fret = Math.min(19, Math.max(0, f))
    const velocity = Math.min(1, Math.max(0.02, Number.isFinite(v) ? v : 0.8))
    const previous = strings[s]
    // Save the shift as well as the touch. A rejected practice note may
    // have moved the finger just before an accepted strike. The low 32
    // bits hold the random seed and the signed upper bits hold the shift.
    const shift = previous && at - previous.at < 0.75 ? Math.round(fret - previous.fret) : 0
    sequence = (sequence + 0x9e3779b9) >>> 0
    const chosen = Number.isSafeInteger(variation) ? variation : sequence + shift * 2 ** 32
    const slide = Math.floor(chosen / 2 ** 32)
    let seed = chosen >>> 0
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1
    const b = ctx.createBuffer(1, Math.ceil(rate * (s < 3 ? 3.8 : 2.7)), rate)
    excite(b.getChannelData(0), s, fret, velocity, position, random, slide)
    const note = ctx.createBufferSource()
    note.buffer = b
    const send = gain(ctx, 1)
    note.connect(send).connect(body)
    stop(previous, at)
    note.detune.setValueAtTime(4 * velocity, at)
    note.detune.setTargetAtTime(0, at, 0.035)
    note.detune.setTargetAtTime(-2.5, at + 0.19, 0.29)
    note.start(at)
    strings[s] = { note, send, at, fret }
    note.onended = () => {
      note.disconnect()
      send.disconnect()
      if (strings[s]?.note === note) strings[s] = null
    }
    return chosen
  }
  pluck.damp = () => strings.forEach((voice) => stop(voice, ctx.currentTime))
  return pluck
}

// The plucks in a recital are dry. Render them once, before the spatial graph.
// This preserves overlapping releases when seeking, keeps attacks together
// during a busy frame, and leaves the listener free to move on every replay.
const release = 2.35
async function renderScore(notes, active, duet, recording) {
  const hz = duet ? recording.sampleRate : 24000
  const seconds = duet ? recording.duration + duet.shift : notes.at(-1).t + release
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext
  const render = new Offline(1, Math.ceil(seconds * hz), hz)
  const trim = gain(render, 1)
  trim.connect(render.destination)
  // Let the player's last note ring under the first live answer. Both are
  // printed into the same dry take before the room, even when seeking.
  if (duet) {
    const join = duet.handoff
    const answer = render.createBufferSource()
    answer.buffer = recording
    const breath = gain(render, 0)
    breath.gain.setValueAtTime(0, join - 0.088)
    breath.gain.linearRampToValueAtTime(1, join - 0.011)
    answer.connect(breath).connect(render.destination)
    answer.start(join - 0.088, 4.164 - 0.088)
    trim.gain.setValueAtTime(1, join - 0.169)
    trim.gain.linearRampToValueAtTime(0, join + 0.49)
  } else {
    trim.gain.setValueAtTime(1, seconds - 0.22)
    trim.gain.linearRampToValueAtTime(0, seconds)
  }
  const play = stringVoice(render, trim)
  let frame = performance.now()
  for (const { s, f, t, v, position, variation } of notes) {
    if (!active()) return
    play(s, f, v, t, position, variation)
    if (performance.now() - frame > 10) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      frame = performance.now()
    }
  }
  return render.startRendering()
}

export function createAudio(onState = () => {}) {
  let ctx, bus, master, change, src, data, bytes, pickup, timer, manual, lastPose
  let duet = null,
    score = null,
    recitalBuffer = null,
    part = 'all'
  let seat = 'F9',
    state = 'idle',
    token = 0,
    offset = 0,
    origin = 0,
    closed = false
  const path = new URL('./music/gran-vals.mp3', import.meta.url)
  const emit = (next) => {
    state = next
    onState(next)
  }
  const duration = () =>
    duet
      ? (data?.duration ?? 58.86) + duet.shift + tail
      : score
        ? score.at(-1).t + release + tail
        : data
          ? data.duration + tail
          : 60
  const time = () =>
    state === 'playing' ? Math.min(duration(), Math.max(0, ctx.currentTime - origin)) : offset
  const preload = () =>
    fetch(path, { signal: globalThis.AbortSignal?.timeout?.(15000) })
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null)
  bytes = preload()

  function stopSource(yieldInstrument = false) {
    if (!src) return
    const at = ctx.currentTime
    pickup.gain.setTargetAtTime(0, at, yieldInstrument ? 0.046 : 0.005)
    src.stop(at + (yieldInstrument ? 0.29 : 0.034))
    timer.stop()
    src = null
  }
  function pause(yieldInstrument = false) {
    if (!['playing', 'loading'].includes(state)) return
    token++
    offset = time()
    stopSource(yieldInstrument === true)
    emit('paused')
  }
  function visibility() {
    if (document.hidden) {
      manual?.damp()
      pause()
    }
  }
  document.addEventListener('visibilitychange', visibility)
  document.addEventListener('freeze', pause)
  window.addEventListener('pagehide', pause)
  function context() {
    return new (window.AudioContext || window.webkitAudioContext)()
  }

  // The first device open can block a cold Chromium process. Warm a suspended
  // context only during idle time after first paint. Create the playback graph
  // and resume synchronously inside the deliberate gesture on every platform.
  let prepared
  if (
    navigator.userAgentData?.brands?.some((b) => b.brand === 'Chromium') &&
    window.requestIdleCallback
  ) {
    requestAnimationFrame(() =>
      requestIdleCallback(() => {
        if (closed || ctx || document.hidden || state !== 'idle') return
        try {
          ctx = context()
          ctx.suspend().catch(() => {})
          prepared = bytes.then((raw) => raw && ctx.decodeAudioData(raw.slice(0))).catch(() => null)
        } catch {
          ctx = null
        }
      }),
    )
  }
  function init() {
    ctx ??= context()
    master = gain(ctx, 1)
    bus = gain(ctx, 0.86)
    change = room(ctx, bus, master, seat)
    change.isolate(part)
    if (lastPose) change.pose(...lastPose)
    master.connect(ctx.destination)
    ctx.onstatechange = () => {
      if (ctx.state === 'interrupted' || (ctx.state === 'suspended' && state === 'playing')) pause()
    }
  }

  async function start(rewind, from = 0, delay = 0) {
    if (closed || (!rewind && ['playing', 'loading'].includes(state))) return
    const ticket = ++token
    const resume = !rewind && state === 'paused'
    if (!resume) offset = Number.isFinite(from) ? Math.max(0, Math.min(from, duration())) : 0
    try {
      if (!master) init()
      const wake = ctx.resume()
      if ((!score || duet) && !data) {
        emit('loading')
        const [, raw] = await Promise.all([wake, (bytes ||= preload())])
        if (token !== ticket) return
        if (!raw) throw Error('Audio unavailable')
        const decoded = (await prepared) || (await ctx.decodeAudioData(raw.slice(0)))
        if (token !== ticket) return
        data = decoded
        prepared = null
        bytes = null
      }
      if (score && !recitalBuffer) {
        emit('loading')
        const [, rendered] = await Promise.all([
          wake,
          renderScore(duet?.opening ?? score, () => ticket === token, duet, data),
        ])
        if (ticket !== token) return
        recitalBuffer = rendered
      } else await wake
      if (token !== ticket) return
      stopSource()
      manual?.damp()
      const at = ctx.currentTime
      pickup = gain(ctx, 0)
      src = ctx.createBufferSource()
      src.buffer = score ? recitalBuffer : data
      src.connect(pickup).connect(bus)
      origin = at + delay - offset
      src.start(at + delay, Math.min(offset, src.buffer.duration))
      // One silent clock node accounts for late energy after the file ends.
      timer = ctx.createBufferSource()
      timer.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
      timer.connect(master)
      const current = src,
        gate = pickup,
        end = timer
      end.onended = () => {
        end.disconnect()
        if (!closed && current === src) {
          src = null
          offset = duration()
          emit('ended')
        }
      }
      current.onended = () => {
        current.disconnect()
        gate.disconnect()
      }
      timer.start(origin + duration())
      pickup.gain.setTargetAtTime(1, at, 0.004)
      emit('playing')
    } catch {
      if (ticket !== token) return
      bytes = null
      src?.stop()
      src = null
      offset = 0
      emit('error')
    }
  }
  return {
    score: () => score,
    // Map the visitor's tempo to the cuts, leaving the played notes, their
    // pressure and the remaining recording on an unwarped audio clock.
    phraseTime: (t) =>
      duet ? (t < duet.handoff ? (t * 4.164) / duet.handoff : t - duet.shift) : t,
    joined: () => !!duet,
    recital(notes, delay = 0, continuation = null) {
      if (closed || !notes?.length) return
      const events = notes
        .map(({ s, f, t, v, position, variation, grip }) => ({
          s,
          f,
          t,
          v,
          position,
          variation,
          grip,
        }))
        .sort((a, b) => a.t - b.t)
      const zero = events[0].t
      for (const note of events) {
        note.t -= zero
        Object.freeze(note)
      }
      stopSource()
      duet = null
      if (continuation) {
        const handoff = events.at(-1).t + 0.75
        const shift = handoff - 4.164
        duet = { handoff, shift, opening: events }
        score = Object.freeze([
          ...events,
          ...continuation.map((n) => Object.freeze({ ...n, t: n.t + shift })),
        ])
      } else score = Object.freeze(events)
      recitalBuffer = null
      return start(true, 0, delay)
    },
    original() {
      token++
      stopSource()
      offset = 0
      duet = score = recitalBuffer = null
      emit('idle')
    },
    play: () => start(false),
    replay: () => start(true),
    playFrom: (seconds, delay = 0) => start(true, seconds, delay),
    pause,
    time,
    // The transport and its timeline start at zero. Let the hands use
    // the silent lead-in to a visitor's take to prepare the first stroke.
    leadIn: () =>
      state === 'loading' && score
        ? -0.4
        : state === 'playing'
          ? Math.min(0, ctx.currentTime - origin)
          : 0,
    duration,
    isolate(next = 'all') {
      part = next
      change?.isolate(part)
    },
    pose(eye, aim) {
      lastPose = [eye, aim]
      change?.pose(eye, aim)
    },
    pluck(s, f, v, position) {
      if (closed) return
      try {
        if (!master) init()
        if (ctx.state !== 'running') ctx.resume().catch(() => {})
        manual ??= stringVoice(ctx, bus)
        return manual(s, f, v, ctx.currentTime, position)
      } catch {
        if (state !== 'playing') emit('error')
      }
    },
    select(id) {
      if (names.includes(id) && id !== seat) {
        seat = id
        change?.(id)
      }
    },
    dispose() {
      closed = true
      token++
      document.removeEventListener('visibilitychange', visibility)
      document.removeEventListener('freeze', pause)
      window.removeEventListener('pagehide', pause)
      ctx?.close()
    },
  }
}
