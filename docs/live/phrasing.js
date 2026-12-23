// The score for the seated figure. Times are in the recording's clock,
// including the little rallentando on the way out of the second turn.
// The three tracks have different knots. Weight, breath and gaze rarely
// change direction together.
const { min, max, sin, exp, tanh, PI } = Math
const clamp = (x) => max(0, min(1, x))
function soften(t) {
  const v = clamp(t)
  return v * v * v * (10 + v * (6 * v - 15))
}
const D = PI / 180

// Inhale, crest, release, rest, depth. The suspended final intake breaks
// in two, then the last note takes the weight out of the shoulders.
const breaths = [
  [-1.52, -0.27, 0.009, 2.97, 0.77],
  [2.76, 3.81, 4.013, 6.507, 0.86],
  [6.335, 7.79, 7.94, 10.43, 0.63],
  [10.221, 11.16, 11.35, 13.89, 0.89],
  [13.862, 15.47, 15.62, 17.53, 0.64],
  [17.42, 18.58, 18.71, 20.39, 0.53],
  [20.21, 21.538, 21.733, 24.895, 0.965],
  [24.647, 25.98, 26.12, 29.18, 0.71],
  [29.033, 30.456, 30.714, 32.74, 0.838],
  [32.579, 33.505, 33.622, 35.248, 0.52],
  [35.39, 36.644, 36.76, 38.01, 0.64],
  [37.829, 38.976, 39.353, 42.391, 0.863],
  [42.583, 43.789, 44.147, 46.857, 0.53],
  [46.749, 48.63, 48.739, 50.732, 0.855],
  [50.491, 51.492, 51.575, 52.683, 0.48],
  [52.541, 53.195, 53.325, 54.014, 0.562],
  [53.575, 54.473, 54.71, 56.973, 0.91],
  [56.831, 57.654, 57.843, 59.627, 0.654],
]
function breath(t) {
  let v = 0.087
  for (const [start, peak, hold, end, depth] of breaths) {
    if (t < start) break
    if (t > end) continue
    v += depth * soften((t - start) / (peak - start)) * soften((end - t) / (end - hold))
  }
  return v
}

// C1 Hermite curves. The tangent at an extremum is horizontal, and
// elsewhere follows the duration of the neighbouring musical gestures.
function curve(keys) {
  const slopes = keys.map((b, i) =>
    b.map((_, j) => {
      if (!i || i === keys.length - 1) return 0
      const a = keys[i - 1],
        c = keys[i + 1]
      const l = (b[j] - a[j]) / (b[0] - a[0]),
        r = (c[j] - b[j]) / (c[0] - b[0])
      return l * r > 0 ? (2 * l * r) / (l + r) : 0
    }),
  )
  return (t, j) => {
    const k = j + 1
    let lo = 0,
      hi = keys.length - 1
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1
      if (t >= keys[m][0]) lo = m
      else hi = m
    }
    const a = keys[lo],
      b = keys[hi]
    const d = b[0] - a[0],
      u = clamp((t - a[0]) / d)
    const shift = u * (1 - u) * d * ((1 - u) * slopes[lo][k] - u * slopes[hi][k])
    return a[k] + u * u * (3 - 2 * u) * (b[k] - a[k]) + shift
  }
}

// Across and forwards at the collar, in centimetres. Positive across
// brings her weight over the fretting elbow. Turn is around the spine.
const weight = curve([
  [-1, -0.35, 0.34, 0.1],
  [0, 0.29, 0.91, 0.24],
  [1.31, -1.11, 2.04, -0.32],
  [2.78, 1.26, 2.46, 0.56],
  [3.937, 0.58, 0.12, 0.18],
  [5.439, -0.91, 1.57, 0.32],
  [6.87, -0.178, 1.95, 0.51],
  [7.78, 1.18, 0.91, 0.73],
  [9.42, 1.61, 2.45, 0.49],
  [10.517, -0.194, 2.92, -0.11],
  [11.367, -1.785, 0.05, -0.869],
  [12.51, -0.87, 0.784, -0.33],
  [13.747, 1.815, 2.312, 0.79],
  [14.683, 2.016, 2.621, 0.65],
  [15.712, 0.884, 1.88, 0.41],
  [16.857, -0.826, 2.39, 0.14],
  [18.615, -1.61, 0.916, -0.53],
  [19.593, -0.48, 1.91, -0.14],
  [20.671, 0.92, 2.574, 0.27],
  [21.83, -0.55, -0.221, -0.58],
  [22.794, -1.86, 1.68, -0.61],
  [24.42, -0.721, 2.843, 0.03],
  [25.918, 0.832, 0.48, -0.23],
  [27.17, -0.636, 1.74, -0.72],
  [28.403, -1.552, 2.87, -0.264],
  [29.31, 0.59, 1.714, 0.332],
  [30.66, 1.014, 0.024, -0.41],
  [31.54, -1.408, 1.71, -0.734],
  [32.911, -1.73, 2.29, -0.194],
  [34.38, 1.347, 2.742, 0.737],
  [35.54, 1.829, 2.245, 0.624],
  [36.504, 0.479, 1.001, 0.091],
  [37.223, -0.676, 1.481, -0.031],
  [38.197, -0.841, 0.597, -0.164],
  [39.06, -1.201, -0.705, -0.442],
  [40.134, -1.712, -0.012, -0.688],
  [41.623, -2.084, 0.951, -0.826],
  [43.573, -0.854, 0.348, -0.528],
  [45.682, 1.054, 1.953, 0.34],
  [47.275, -0.861, 2.54, -0.29],
  [48.84, -1.547, 0.355, -0.53],
  [50.162, 1.295, 1.846, 0.347],
  [51.676, 0.829, 0.829, -0.127],
  [53.14, -0.71, 1.289, -0.277],
  [53.856, -0.919, 1.839, -0.314],
  [54.713, -1.171, 0.213, -0.487],
  [56.074, -0.617, 2.312, -0.397],
  [57.312, -0.355, 2.438, -0.317],
  [58.073, -0.737, 0.464, -0.782],
  [58.289, -0.73, 0.525, -0.832],
  [59.87, -0.232, 1.373, -0.535],
])

// Angle in degrees of the finished pose. The ball at the top of the
// spindle supplies only the balance left after the back and collar turn.
const gaze = curve([
  [-1, 13, 6, -5],
  [0.148, 15.6, 8.4, -6.2],
  [1.35, 19.15, 10, -8.87],
  [2.729, 16.16, 18.4, -6.2],
  [3.286, 12.81, 17.1, -4.4],
  [3.938, 4.51, -2.1, -1.4],
  [5.512, 17.59, 9.8, -6.1],
  [6.577, 21.7, 16.88, -9.15],
  [7.743, 14.27, 18.67, -7.8],
  [8.805, 18.585, 14.72, -6.86],
  [9.679, 22.369, 10.47, -5.07],
  [10.27, 20.13, 6.29, -4.89],
  [11.234, 6.81, -4.32, -1.281],
  [12.41, 13.114, 1.447, -6.76],
  [13.655, 22.25, 17.82, -8.914],
  [15.125, 17.42, 15.24, -5.71],
  [15.963, 21.29, 14.91, -6.47],
  [17.327, 18.745, 8.84, -8.74],
  [18.523, 12.65, 1.27, -3.71],
  [20.283, 22.74, 16.128, -7.12],
  [20.92, 21.24, 13.452, -7.66],
  [21.666, 5.37, -3.29, -1.58],
  [23.21, 20.42, 1.06, -6.4],
  [24.335, 21.728, 8.356, -5.14],
  [25.966, 8.122, 1.25, -3.35],
  [27.186, 19.21, 7.52, -6.22],
  [28.235, 23.18, 4.09, -10.05],
  [29.694, 16.73, 10.25, -4.672],
  [30.516, 4.69, -5.27, -1.839],
  [31.835, 16.94, 3.83, -5.71],
  [32.732, 20.71, 6.96, -9.68],
  [34.273, 21.4, 18.76, -6.9],
  [35.682, 14.82, 14.43, -5.07],
  [36.769, 14.77, 8.394, -5.022],
  [37.372, 15.662, 9.81, -6.987],
  [38.204, 7.197, 6.027, -5.44],
  [39.235, -0.821, -1.052, -1.143],
  [40.389, 6.827, -7.61, -0.513],
  [41.683, 13.47, -9.531, -2.765],
  [43.247, 11.17, -19.46, 1.393],
  [44.561, 14.338, -17.41, 0.712],
  [46.87, 21.028, 6.15, -7.896],
  [48.785, 8.56, -5.67, -2.138],
  [50.343, 17.92, 9.34, -5.69],
  [51.78, 12.2, 4.291, -5.403],
  [52.665, 16.721, -0.177, -5.029],
  [53.309, 12.483, -3.783, -4.103],
  [53.843, 14.778, -3.931, -4.613],
  [54.713, 7.689, -6.539, -2.212],
  [55.386, 11.144, -6.95, -3.534],
  [56.328, 19.128, -4.251, -5.793],
  [56.971, 21.882, -4.525, -6.381],
  [57.319, 22.137, -5.175, -6.129],
  [58.081, 10.562, -16.072, -2.936],
  [58.383, 11.427, -18.81, -2.976],
  [59.923, 18.47, -20.37, -4.03],
])

// Accents travel through a planted arm much more slowly than a pluck.
// The bass carries weight, high treble anticipates a release, and the
// left clavicle opens ahead of a reach. A held chord is a single impulse.
function line(notes) {
  const groups = []
  for (const n of notes) {
    if (n.t !== groups.at(-1)?.t)
      groups.push({ t: n.t, v: 0, low: 0, high: 0, y: n.grip?.centre ?? null })
    const g = groups.at(-1)
    g.low = max(g.low, n.s < 3 ? n.v : 0)
    g.high = max(g.high, n.s > 3 ? n.v : 0)
    g.v = max(g.v, n.v)
    if (!n.grip && n.f > 0) g.y = 650 * 2 ** (-n.f / 12) - 177
  }
  let centre = 300
  for (const g of groups) {
    centre = g.y ?? centre
    g.reach = tanh((centre - 316) / 106)
  }
  return (t) => {
    let a = 0,
      b = groups.length
    while (a < b) {
      const i = (a + b) >> 1
      if (groups[i].t < t - 1.76) a = i + 1
      else b = i
    }
    let beat = 0,
      harmony = 0,
      reach = 0,
      mass = 0
    for (let i = a; i < groups.length; i++) {
      const g = groups[i],
        dt = t - g.t
      if (dt < -1.75) break
      const k = exp(-(((dt + 0.18) / 0.421) ** 2))
      reach += g.reach * k
      mass += k
      beat += (g.low + 0.17 * g.v) * exp(-(((dt - 0.124) / 0.296) ** 2))
      harmony += g.high * exp(-(((dt + 0.108) / 0.268) ** 2))
    }
    return { beat: tanh(beat), harmony: tanh(harmony), reach: reach / (mass + 0.043) }
  }
}

function pose(t, accents, bow = 0) {
  const volume = breath(t)
  const v = volume - 0.43
  const { beat, harmony, reach } = accents
  const side = weight(t, 0) + 0.23 * reach - 0.13 * beat
  const turn = weight(t - 0.084, 2)
  const twist = 0.74 * turn + 0.28 * reach
  const load = 0.892 + 0.25 * beat + 0.074 * weight(t, 1) + 0.23 * bow
  const lean = 0.0197 * weight(t - 0.062, 1) - 0.0118 * v + 0.0068 * beat + 0.129 * bow
  const pitch = (gaze(t, 0) - 1.84 * v + 1.21 * beat - 0.48 * harmony) * D + 0.208 * bow
  const yaw = (gaze(t + 0.031, 1) + 1.54 * reach) * D
  const roll = (gaze(t - 0.047, 2) - 0.94 * beat + 0.41 * harmony) * D - 0.062 * bow
  return {
    volume,
    bow,
    reach,
    twist,
    load,
    lean,
    pitch,
    yaw,
    roll,
    side: side * 0.01,
    turn: 0.054 * twist,
    tilt: -0.0177 * side + 0.0028 * beat,
    neck: 0.22 * (pitch - 0.252 - lean) - 0.038 * v,
    rock:
      -0.0066 * weight(t - 0.196, 0) + 0.011 * v + 0.005 * harmony - 0.0035 * beat - 0.013 * bow,
    weight: beat,
    sway: 0.72 * weight(t - 0.112, 0) + 0.17 * reach,
    pluck: 0.38 * turn - 0.3 * beat + 0.21 * harmony,
    time: t,
  }
}

const resting = () => ({ beat: 0, harmony: 0, reach: 0 })

function other(t, accents, bow, quiet) {
  const { beat, reach, harmony } = accents
  const swing = sin(0.842 * t + 0.49 * sin(t * 0.496))
  const breath = 0.5 + 0.365 * sin(t * 1.36 + 0.243 * sin(t * 0.81)) - 0.057 * sin(t * 2.73)
  const scale = quiet ? 0.45 : 1
  const turn = 0.018 * swing + 0.029 * reach
  const side = 0.009 * swing * scale + 0.006 * reach
  return {
    volume: breath,
    bow,
    reach,
    twist: turn / 0.054,
    load: 0.91 + 0.23 * beat + 0.17 * bow,
    lean: 0.023 + 0.018 * beat - 0.014 * breath + 0.116 * bow,
    pitch:
      0.296 + 0.061 * beat - 0.077 * breath - 0.032 * harmony + 0.016 * swing * scale + 0.249 * bow,
    yaw: 0.091 * scale + 0.154 * reach + 0.068 * swing * scale - 0.179 * bow,
    roll: -0.091 - 0.043 * swing * scale + 0.025 * breath - 0.058 * bow,
    side,
    turn,
    tilt: -1.62 * side,
    neck: 0.008 - 0.024 * breath + 0.035 * bow,
    rock: 0.009 * (breath - 0.46) - 0.76 * side - 0.011 * bow,
    weight: beat,
    sway: side * 77,
    pluck: 0.24 * swing - 0.34 * beat,
    time: t,
  }
}

const waiting = (t) => other(t, resting(), 0, true)

export function phrasing() {
  let source,
    accents,
    previous,
    was,
    from,
    since,
    checkpoint = 0,
    pulse = 0,
    concert,
    take
  return (notes, t, musicTime, wall, kind, manual, mapTime, cut = false) => {
    const dt = wall - checkpoint
    checkpoint = wall
    if (notes !== source) {
      source = notes
      accents = line(notes)
      const final = notes.at(-1)?.t ?? 60
      const bow = (s) => soften((s - final - 0.453) / 1.552)
      concert = (s, mark = mapTime?.(s) ?? s) => pose(mark, accents(s), bow(s))
      take = (s) => other(s, accents(s), bow(s), false)
    }
    let now
    const running = kind === 'concert' || kind === 'take'
    if (kind === 'concert') now = concert(t, musicTime)
    else if (kind === 'take') now = take(t)
    else {
      const f = resting()
      if (manual) {
        const a = manual.age ?? 1
        const force = (1 - exp(-a * 21)) * exp(-a * 3.53) * (manual.v || 0)
        pulse += (force - pulse) * (1 - exp(-max(0, dt) * 13))
        f.beat = pulse
      }
      now = other(wall, f, 0, true)
    }
    // Freeze the whole pose with the transport, even during the first
    // half second of playing. Only the idle / manual handover uses wall time.
    if (cut) from = null
    else if (previous && was !== kind && dt > 0 && dt < 0.4) {
      from = previous
      since = running ? min(t, 0) : wall
    }
    const clock = running ? t : wall
    if ((!running && (dt < 0 || dt > 0.4)) || clock - since > 0.48 || clock < since) from = null
    if (from) {
      const u = soften((clock - since) / 0.48)
      for (const k in now) if (k !== 'time') now[k] = from[k] + u * (now[k] - from[k])
    }
    now.time = clock
    now.history = kind === 'concert' ? concert : kind === 'take' ? take : waiting
    previous = now
    was = kind
    return now
  }
}
