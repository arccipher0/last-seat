import * as T from '../vendor/three.module.min.js'
import { notes, chords, melody as phrase } from './score.js'
import { stringX } from './guitar.js'
const $ = (s) => document.querySelector(s)
const pitch = (s, f) => {
  const key = [40, 45, 50, 55, 59, 64][s] + f
  return 'C C♯ D D♯ E F F♯ G G♯ A A♯ B'.split(' ')[key % 12] + (Math.floor(key / 12) - 1)
}
export function strings({ stage, guitar, cam, music, to }) {
  const panel = $('#lesson'),
    pulls = Array(6),
    active = new Map()
  const clock = () => performance.now() / 1000
  let guided = true,
    chord = 'Open',
    at = 0,
    take = [],
    first = 0,
    last = 0,
    manual = [],
    stroke,
    done = false
  panel.innerHTML = `
   <div class="trainer"><div class="lesson-nav"><button id="tune">Opening phrase</button><button id="free">Free play</button></div>
   <div id="promptNote" role="status"></div></div>
   <div id="frets">${Object.keys(chords)
     .map((c) => '<button data-chord="' + c + '">' + c + '</button>')
     .join('')}</div>
   <div id="phrase"></div>
   <div id="actions"><button id="again" aria-label="Clear and start again"><svg><use href="#repeat"/></svg></button>
   <button id="perform">Hear my take</button><button id="continue">Hear our duet <svg><use href="#arrow"/></svg></button></div>
   <div id="edgeNotes">${Array.from({ length: 6 }, (_, i) => '<button data-string="' + i + '"></button>').join('')}</div>`
  const hitButtons = [...panel.querySelectorAll('[data-string]')]
  function guide() {
    return guided && !done ? phrase[at].s : -1
  }
  function fret(s) {
    return guided ? (s === guide() ? phrase[at].f : 0) : chords[chord].frets[s]
  }
  function display() {
    $('#tune').setAttribute('aria-pressed', guided)
    $('#free').setAttribute('aria-pressed', !guided)
    $('#frets').hidden = guided
    $('#phrase').hidden = !guided
    $('#again').disabled = !take.length
    $('#perform').disabled = !take.length
    $('#continue').hidden = !(guided && done)
    for (const b of panel.querySelectorAll('[data-chord]'))
      b.setAttribute('aria-pressed', b.dataset.chord === chord)
    $('#promptNote').textContent = guided
      ? done
        ? 'Nokia melody · Add Elena’s bass'
        : 'Pluck the lit string  ·  ' + (at + 1) + ' / ' + phrase.length
      : done
        ? 'Take complete'
        : take.length
          ? take.length + ' notes recorded  ·  ' + chord
          : matchMedia('(pointer: coarse)').matches
            ? 'Tap a string or swipe across all six'
            : 'Strum or press 1–6, high to low'
    $('#phrase').innerHTML = phrase
      .map(
        ({ s, f }, i) =>
          '<span class="' +
          (at > i ? 'struck' : at === i ? 'next' : '') +
          '">' +
          pitch(s, f) +
          '</span>',
      )
      .join('')
    hitButtons.forEach((b, s) => {
      b.classList.toggle('target', guide() === s)
      b.setAttribute('aria-keyshortcuts', String(6 - s))
      b.textContent = pitch(s, fret(s))
      b.setAttribute(
        'aria-label',
        'String ' + (6 - s) + ', ' + b.textContent + (guide() === s ? ', next' : ''),
      )
    })
  }
  function clear() {
    at = 0
    take = []
    done = false
    manual = []
    stroke = null
    first = 0
    active.clear()
    display()
  }
  $('#tune').onclick = () => {
    if (!guided) {
      guided = true
      clear()
    }
  }
  $('#free').onclick = () => {
    if (guided) {
      guided = false
      clear()
    }
  }
  $('#again').onclick = clear
  $('#perform').onclick = () => {
    if (!take.length) return
    const performance = take.map((n) => ({ ...n }))
    to('seat')
    music.recital(performance, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.93)
  }
  $('#continue').onclick = () => {
    if (!guided || !done) return
    // Elena supplies the lower voice to the thirteen notes in the visitor's hand.
    const together = take.flatMap((note, i) => [
      ...notes
        .filter((n) => n.t === phrase[i].t && n.s !== note.s)
        .map((n) => ({ ...n, t: note.t, v: n.v * 0.8 })),
      { ...note, grip: phrase[i].duet },
    ])
    to('dedication')
    music.recital(
      together,
      0.32,
      notes.filter((n) => n.t >= 4.164),
    )
  }
  for (const b of panel.querySelectorAll('[data-chord]'))
    b.onclick = () => {
      chord = b.dataset.chord
      display()
    }
  hitButtons.forEach((b, s) => (b.onclick = () => strike(s)))
  // Intersect a pointer with the plane of the strings in the moving instrument's local frame.
  const ray = new T.Raycaster(),
    plane = new T.Plane(new T.Vector3(0, 0, 1), -0.016)
  const inverse = new T.Matrix4()
  function project(e) {
    const box = stage.getBoundingClientRect()
    ray.setFromCamera(
      {
        x: ((e.clientX - box.left) / box.width) * 2 - 1,
        y: 1 - ((e.clientY - box.top) / box.height) * 2,
      },
      cam,
    )
    ray.ray.applyMatrix4(inverse.copy(guitar.matrixWorld).invert())
    const hit = ray.ray.intersectPlane(plane, new T.Vector3())
    if (!hit) return null
    return { i: hit.x / stringX(3, hit.y) / 2 + 2.5, y: hit.y }
  }
  function strike(s, v = 0.92, y = 0, strength = 0) {
    if (s < 0 || s > 5 || done) return
    if (guided && s === guide()) v *= 0.41 + 0.63 * phrase[at].v
    // A quiet tap and a fast brush should not have the same nail pressure.
    if (s >= 4) v *= 0.948
    const f = fret(s),
      t = clock()
    const position = T.MathUtils.clamp((0.173 + y) / (0.65 * 2 ** (-f / 12)), 0.04, 0.89)
    const bend =
      Math.abs(strength) > 0.00035 ? T.MathUtils.clamp(strength, -0.0038, 0.0038) : 0.0025
    const variation = music.pluck(s, f, v, position)
    const grip = guided ? (s === guide() ? phrase[at].grip : null) : chords[chord]
    manual[s] = stroke = { s, f, t, v, y, bend, grip }
    hitButtons[s].animate(
      [
        { transform: 'translateY(-50%) scale(1.25)', color: '#ffdf85' },
        { transform: 'translateY(-50%)' },
      ],
      { duration: 260 },
    )
    if (guided && s !== guide()) return
    if (!take.length) first = t
    else first += Math.max(0, t - last - (guided ? 1.2 : 3))
    last = t
    take.push({ s, f, v, position, variation, grip, t: t - first })
    if (guided) done = ++at === phrase.length
    else done = take.length >= 128 || t - first >= 27
    display()
  }
  function down(e) {
    const p = project(e)
    if (!p) return
    const s = Math.round(p.i)
    active.set(e.pointerId, {
      ...p,
      s,
      start: p.i,
      down: clock(),
      pull: s >= 0 && s <= 5 ? { s, y: p.y, strength: 0 } : undefined,
      t: clock(),
    })
  }
  function move(e) {
    const a = active.get(e.pointerId),
      b = project(e)
    if (!a || !b) return
    const t = clock(),
      speed = Math.abs(b.i - a.i) / Math.max(0.01, t - a.t)
    if (a.pull) {
      a.pull.strength = (b.i - a.start) * 0.011
      if (Math.abs(b.i - a.start) < 0.38) return
      strike(a.s, Math.min(1, 0.48 + speed * 0.018), a.y, a.pull.strength)
      a.pull = undefined
    }
    if (!guided || a.s < 0 || a.s > 5) {
      let dir = Math.sign(b.i - a.i)
      for (let s = 0; s < 6; s++) {
        const n = dir > 0 ? s : 5 - s
        if (n !== a.s && (a.i - n) * dir < 0 && (b.i - n) * dir >= 0) {
          strike(n, Math.min(1, 0.55 + speed * 0.011), b.y)
          a.s = n
          if (guided) break
        }
      }
    }
    Object.assign(a, b, { t })
  }
  function up(e) {
    if (e.type === 'pointerup') move(e)
    const a = active.get(e.pointerId)
    if (a?.pull && e.type === 'pointerup') {
      const speed = 0.94 - 0.41 * T.MathUtils.smoothstep(clock() - a.down, 0.045, 0.61)
      strike(a.s, speed, a.y, a.pull.strength)
    }
    active.delete(e.pointerId)
  }
  // On the same course, show the newest touch until it lifts. Each pointer
  // retains its own release direction even while another one plays.
  function pull() {
    pulls.fill(undefined)
    for (const p of active.values()) if (p.pull) pulls[p.s] = p.pull
    return pulls
  }
  function update(wall) {
    const dt = stroke ? Math.max(wall - stroke.t, 0) : 99
    const next = guide() >= 0 ? phrase[at] : { s: 3, f: 0 }
    const cue = dt < 0.27 ? stroke : next
    return {
      ...cue,
      age: dt,
      v: stroke?.v || 0,
      manual,
      wall,
      grip: guided ? cue.grip : chords[chord],
    }
  }
  function align() {
    const x = stage.clientWidth,
      h = stage.clientHeight
    const near = new T.Vector3(-0.03, 0, 0.016),
      far = new T.Vector3(0.03, 0, 0.016)
    guitar.localToWorld(near).project(cam)
    guitar.localToWorld(far).project(cam)
    const p = (0.5 - near.y * 0.5) * h,
      q = (0.5 - far.y * 0.5) * h
    const edge = stage.clientWidth < 741 ? 31 : 41
    const y = (edge / x - 0.5) * 0.129 * (x / h)
    for (let s = 0; s < 6; s++)
      hitButtons[s].style.top = (p + q) * 0.5 + ((q - p) * stringX(s, y)) / 0.06 + 'px'
  }
  return {
    enter: clear,
    leave() {
      active.clear()
    },
    guide,
    pull,
    down,
    move,
    up,
    update,
    strike,
    align,
  }
}
