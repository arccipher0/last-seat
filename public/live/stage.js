import { reflection } from './reflection.js'
import { letter } from './letter.js'
import { direct } from './dedication.js'
import { night } from './night.js'
import { echo } from './echo.js'
import { film } from './film.js'
import * as T from '../vendor/three.module.min.js'
import { createGuitar } from './guitar.js'
import { createPlayer } from './player.js'
import { createHall } from './hall.js'
import { notes } from './score.js'
import { penumbra } from './penumbra.js'
import { portrait, readPortrait } from './portrait.js'
import { lighting } from './lighting.js'
import { cameraRig } from './camera.js'
import { seats } from '../room.js'
import { strings } from './strings.js'
import { trace } from './trace.js'
const $ = (s) => document.querySelector(s)
export async function perform({ music, state, current, select, fallback }) {
  const stage = $('.stage'),
    canvas = $('#live'),
    main = $('main')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  // The first pass (sometimes the floor mirror) generates this frame's
  // shadow map. Every view of the stage then sees the very same gesture.
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const lightData = readPortrait().catch(() => null)
  const render = film(renderer)
  const scene = new T.Scene()
  scene.background = new T.Color(0x14090f)
  const cam = new T.PerspectiveCamera(36, 1, 0.05, 38)
  const illuminate = lighting(scene, renderer),
    resonate = echo(scene)
  const guitar = createGuitar()
  scene.add(guitar)
  const player = createPlayer(scene, guitar),
    hall = createHall(scene, player.hem)
  const occluders = [player.body.parent, guitar]
  const reflect = reflection(renderer, hall, letter(scene))
  const twilight = night(scene)
  const relight = portrait(player.head, await lightData)
  penumbra(scene)
  const cinema = direct({ cam, music, state, to, reduced, stage, select, current })
  const rig = cameraRig(cam, stage, guitar, reduced)
  let mode = 'seat',
    disposed = false,
    seat = current()
  const instrument = strings({ stage, guitar, cam, music, to })
  const beams = trace({ scene, cam, stage, select, to, music })
  const lenses = document.querySelectorAll('[data-focus]')
  for (const lens of lenses)
    lens.onclick = () => {
      for (const el of lenses) el.setAttribute('aria-pressed', el === lens)
      rig.to('orbit', seat, lens.dataset.focus)
    }
  const pointers = new Map()
  let moved = false,
    duet = false
  function to(next, id = current()) {
    if (disposed) return
    if (mode === 'dedication' && next !== mode) cinema.leave()
    if (mode === 'strings' && next !== mode) instrument.leave()
    if (mode === 'trace' && next !== mode) beams.leave()
    if (next === 'strings' && next !== mode) {
      music.pause(true)
      instrument.enter()
    }
    if (next !== mode) {
      document.body.classList.toggle('travelling', !reduced.matches)
    }
    mode = next
    seat = id
    rig.to(next, id)
    for (const lens of lenses) lens.setAttribute('aria-pressed', lens.dataset.focus === 'wide')
    document.body.dataset.mode = mode
    if (next === 'dedication') cinema.enter()
    for (const el of document.querySelectorAll('[data-go]'))
      el.setAttribute('aria-pressed', el.dataset.go === mode)
    $('#cue').textContent =
      mode === 'seat'
        ? 'Drag the stage to explore'
        : mode === 'trace'
          ? 'Early reflections · slow motion'
          : 'Drag to orbit · pinch or scroll to zoom'
  }
  function seatChange(id) {
    if (mode === 'trace' || mode === 'dedication' || seat === id) seat = id
    else if (mode !== 'seat' || seat !== id) to('seat', id)
  }
  for (const btn of document.querySelectorAll('[data-go]'))
    btn.onclick = () => {
      const next = btn.dataset.go
      to(next === mode ? 'seat' : next)
      if (next === 'trace' && mode === next && state() === 'idle') music.play()
    }
  function resize() {
    let w = main.clientWidth,
      h = main.clientHeight
    cam.aspect = w / h
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2.6, Math.sqrt(3200000 / (w * h))))
    renderer.setSize(w, h, false)
  }
  resize()
  const watcher = new ResizeObserver(resize)
  watcher.observe(main)
  // The theatre tabs wrap below the masthead on narrow screens. Include
  // both rows, phone safe areas and any user font scaling in the clearance.
  const header = $('header'),
    tabs = $('.modes')
  const measure = () => {
    const edge = Math.max(
      header.getBoundingClientRect().bottom,
      tabs.getBoundingClientRect().bottom,
    )
    if (edge > 0)
      stage.style.setProperty(
        '--header-end',
        Math.ceil(edge - stage.getBoundingClientRect().top) + 'px',
      )
  }
  const masthead = new ResizeObserver(measure)
  for (const el of [stage, header, tabs]) masthead.observe(el, { box: 'border-box' })
  const span = () => {
    const [a, b] = [...pointers.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  canvas.onpointerdown = (e) => {
    if (mode === 'dedication' || e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    if (!pointers.size) {
      moved = false
      duet = false
    } else duet = true
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, dist: 0 })
    if (mode === 'strings' && !rig.arriving) instrument.down(e)
  }
  canvas.onpointermove = (e) => {
    const p = pointers.get(e.pointerId)
    if (!p) return
    if (mode === 'strings') {
      instrument.move(e)
      return
    }
    const before = duet && pointers.size === 2 ? span() : 0
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y
    p.x = e.clientX
    p.y = e.clientY
    p.dist += Math.hypot(dx, dy)
    if (p.dist > 4 || duet) {
      moved = true
      if (mode === 'seat') to('orbit')
      if (before) rig.zoom(before / Math.max(span(), 1))
      else rig.drag(dx / stage.clientWidth, dy / stage.clientHeight)
    }
  }
  canvas.onlostpointercapture =
    canvas.onpointercancel =
    canvas.onpointerup =
      (e) => {
        if (!pointers.delete(e.pointerId)) return
        if (mode === 'strings') instrument.up(e)
        else if (!moved && !duet && e.type === 'pointerup' && mode === 'seat') to('orbit')
      }
  canvas.onwheel = (e) => {
    if (mode === 'dedication' || mode === 'strings' || (e.ctrlKey && e.deltaY === 0)) return
    e.preventDefault()
    if (mode === 'seat') to('orbit')
    rig.zoom(Math.exp(e.deltaY * 0.0015))
  }
  function key(e) {
    if (disposed || $('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Escape') to('seat')
    if (mode === 'strings') {
      if (!e.repeat && /^[1-6]$/.test(e.key)) instrument.strike(6 - Number(e.key))
      return
    }
    if (mode === 'orbit' || mode === 'trace') {
      const d = {
        ArrowRight: [0.05, 0],
        ArrowLeft: [-0.05, 0],
        ArrowUp: [0, 0.05],
        ArrowDown: [0, -0.05],
      }[e.key]
      if (d && !e.defaultPrevented) {
        rig.drag(...d)
        e.preventDefault()
      }
      if (['+', '=', '-'].includes(e.key)) rig.zoom(e.key === '-' ? 1.1 : 0.91)
    }
  }
  document.addEventListener('keydown', key)
  to('seat')
  let score = notes
  const last = new Array(6)
  let prev = -1,
    offset = 0,
    rehearsing = false,
    idx = 0,
    first = true
  function animate(ms) {
    if (disposed || document.hidden) return
    const time = mode === 'dedication' ? cinema.time() : music.time(),
      playing = state() === 'playing',
      wall = ms / 1000
    const performanceTime = time === 0 && mode !== 'strings' ? music.leadIn() : time
    const events = music.score?.() || notes
    if (performanceTime < prev || score !== events) {
      score = events
      last.fill(null)
      idx = 0
    }
    prev = performanceTime
    while (idx < score.length && score[idx].t <= performanceTime) {
      const n = score[idx++]
      last[n.s] = n
    }
    const m = mode === 'strings' ? instrument.update(wall) : null
    const tick = reduced.matches ? 0 : wall
    const part = m
      ? 'manual'
      : !playing && !time && ['idle', 'error'].includes(state())
        ? 'wait'
        : score === notes || music.joined()
          ? 'concert'
          : 'take'
    // Pausing freezes the entire image. The score also drives string phase,
    // lamp response and the painted sky while the timeline is being dragged.
    const recital = !m && (playing || time > 0 || state() === 'paused')
    const mark = music.phraseTime(time)
    if (recital && !rehearsing) offset = tick
    rehearsing = recital
    const air = reduced.matches ? 0 : mode === 'dedication' ? mark : recital ? offset + time : tick
    player.update(
      performanceTime,
      playing,
      score,
      tick,
      m,
      mark,
      part,
      music.phraseTime,
      mode === 'dedication',
    )
    relight()
    guitar.userData.animate(
      last,
      performanceTime,
      recital,
      m,
      m ? instrument.guide() : -1,
      instrument.pull(),
    )
    hall.update(
      air,
      recital ? performanceTime : 0,
      score,
      reduced.matches || !recital ? 0 : idx,
      reduced.matches ? null : m,
    )
    const active =
      recital && !reduced.matches
        ? T.MathUtils.smoothstep(time, 0, 0.47) *
          T.MathUtils.smoothstep(music.duration() - time, 0, 1.327)
        : 0
    twilight(mark, air, active, renderer.domElement.height)
    illuminate(air)
    resonate(time, recital, last, reduced.matches)
    const pose = mode === 'dedication' ? cinema.frame(time) : rig.update(ms)
    if (!rig.arriving) document.body.classList.remove('travelling')
    if (m && !rig.arriving) instrument.align()
    if (mode === 'dedication' || mode === 'trace' || mode === 'strings')
      music.pose(seats[seat].eye, [0, 1.625, 0])
    else music.pose(...pose)
    hall.ceiling.visible = mode === 'dedication' || !rig.high
    hall.prepare?.(cam)
    beams.update(mode === 'trace', seat, time, playing, rig.arriving, reduced.matches)
    cam.userData.clock = air
    cam.userData.light =
      T.MathUtils.smoothstep(
        mode === 'dedication' ? cam.userData.beamDistance : cam.userData.focus,
        0.48,
        2.5,
      ) * (mode === 'trace' ? 0.22 : 1)
    renderer.shadowMap.needsUpdate = true
    reflect(scene, cam)
    render(scene, cam, mode === 'dedication' && cam.userData.rack ? occluders : null)
    if (first) {
      performance.mark('stage-ready')
      $('#scene').setAttribute('aria-hidden', 'true')
      document.body.classList.add('live')
      $('#viewnote').textContent = ''
      first = false
    }
  }
  function fail(e) {
    if (disposed) return
    disposed = true
    renderer.setAnimationLoop(null)
    watcher.disconnect()
    masthead.disconnect()
    document.removeEventListener('keydown', key)
    instrument.leave()
    beams.leave()
    fallback(e)
  }
  canvas.addEventListener('webglcontextlost', fail)
  await renderer.compileAsync(scene, cam)
  if (current() !== seat) seatChange(current())
  animate(performance.now())
  renderer.setAnimationLoop((ms) => {
    try {
      animate(ms)
    } catch (err) {
      fail(err)
    }
  })
  return {
    seatChange,
    exitStrings() {
      if (mode === 'strings') to('seat')
    },
  }
}
