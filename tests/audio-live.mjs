import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ channel: 'chrome' })
const path = 'private/live/sound/'
mkdirSync(path, { recursive: true })
try {
  const page = await browser.newPage()
  page.on('pageerror', console.error)
  await page.route('**/*', async (route) => {
    const uri = new URL(route.request().url()).pathname
    if (uri === '/') return route.fulfill({ body: '<body></body>', contentType: 'text/html' })
    if (
      ['/audio.js', '/live/voice.js', '/room.js', '/live/score.js', '/music/gran-vals.mp3'].includes(uri)
    )
      return route.fulfill({ path: 'public' + uri })
    return route.abort()
  })
  await page.goto('http://localhost/')
  const sr = Number(process.env.HZ || 44100)
  const decomposition = await page.evaluate(async (sr) => {
    const { room } = await import('/audio.js')
    const receipts = []
    for (const id of ['A3', 'F9']) {
      const ctx = new OfflineAudioContext(2, 4 * sr, sr)
      const click = ctx.createBufferSource()
      click.buffer = ctx.createBuffer(1, 4 * sr, sr)
      const route = room(ctx, click, ctx.destination, id)
      for (const [i, part] of ['all', 'direct', 'room'].entries()) {
        route.isolate(part, i)
        click.buffer.getChannelData(0)[i * sr + (sr >> 1)] = 0.12
      }
      click.start()
      const field = (await ctx.startRendering()).getChannelData(0)
      let error = 0,
        direct = 0,
        reflections = 0
      for (let i = sr >> 1; i < sr; i++) {
        const d = field[i + sr],
          r = field[i + 2 * sr]
        error = Math.max(error, Math.abs(field[i] - d - r))
        direct += d * d
        reflections += r * r
      }
      receipts.push({ id, error, direct, reflections })
    }
    return receipts
  }, sr)
  console.log(decomposition)
  for (const m of decomposition) assert(m.error < 0.0001 && m.direct > 0 && m.reflections > 0)
  assert(decomposition[1].reflections > decomposition[0].reflections)
  // Compare controlled attacks before the room so that brightness, dynamics
  // and preservation of a particular take are independent of listener pose.
  const touch = await page.evaluate(async (sr) => {
    const { stringVoice } = await import('/audio.js')
    async function strike(v, position, variation, extra = false) {
      const ctx = new OfflineAudioContext(1, Math.ceil(sr * 0.4), sr)
      const pluck = stringVoice(ctx, ctx.destination)
      if (extra) pluck(1, 0, v, 0.5, position)
      const seed = pluck(3, 2, v, 0, position, variation)
      const x = (await ctx.startRendering()).getChannelData(0)
      let power = 0,
        diff = 0
      for (let i = 1; i < x.length; i++) {
        power += x[i] * x[i]
        diff += (x[i] - x[i - 1]) ** 2
      }
      return { seed, x, rms: Math.sqrt(power / x.length), edge: Math.sqrt(diff / power) }
    }
    function error(a, b) {
      let power = 0
      for (let i = 0; i < a.x.length; i++) power += (a.x[i] - b.x[i]) ** 2
      return Math.sqrt(power / a.x.length) / a.rms
    }
    const near = await strike(0.87, 0.12)
    const far = await strike(0.87, 0.43, near.seed)
    const soft = await strike(0.33, 0.12, near.seed)
    const again = await strike(0.87, 0.12, undefined, true)
    const replay = await strike(0.87, 0.12, again.seed)
    return {
      attack: near.edge / far.edge,
      dynamics: near.rms / soft.rms,
      variation: error(near, again),
      replay: error(again, replay),
    }
  }, sr)
  console.log(touch)
  assert(touch.attack > 1.25 && touch.dynamics > 2 && touch.variation > 0.01 && touch.replay < 0.0001)
  const { enc, stats } = await page.evaluate(async (sr) => {
    const { room, stringVoice } = await import('/audio.js')
    const { seats } = await import('/room.js')
    const { notes } = await import('/live/score.js')
    const ctx = new OfflineAudioContext(2, 18 * sr, sr)
    const bus = ctx.createGain()
    bus.gain.value = 0.86
    const pose = room(ctx, bus, ctx.destination, 'A3').pose
    const pluck = stringVoice(ctx, bus)
    const times = []
    function hit(s, f, v, t) {
      const start = performance.now()
      pluck(s, f, v, t)
      times.push(performance.now() - start)
    }
    for (const { s, f, v, t } of notes) if (t < 4.5) hit(s, f, v, t)
    for (let i = 0; i < 6; i++) hit(i, 0, 0.81, 5 + 0.6 * i)
    for (let i = 0; i < 6; i++) hit(i, 0, 0.94, 9 + 0.022 * i)
    for (let i = 0; i < 6; i++) hit(i, [0, 2, 2, 1, 0, 0][i], 1, 10 + 0.014 * (5 - i))
    for (let i = 0; i < 8; i++) hit(5, 3, 0.8, 12 + 0.5 * i)
    // All six strikes on a single sample are harsher than a strum.
    for (let i = 0; i < 6; i++) hit(i, [0, 2, 2, 1, 0, 0][i], 1, 16.6)
    const eye = seats.A3.eye
    for (let i = 0; i < 240; i++) {
      const angle = 1.2 - (2.4 * i) / 240 + 0.57
      pose(eye, [eye[0] + Math.sin(angle), 1.6, eye[2] - Math.cos(angle)], 11.75 + i / 60)
    }
    const out = await ctx.startRendering()
    const l = out.getChannelData(0),
      r = out.getChannelData(1)
    let enc = '',
      peak = 0
    const both = new Float32Array(l.length * 2)
    for (let i = 0; i < l.length; i++) {
      both[2 * i] = l[i]
      both[2 * i + 1] = r[i]
      peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]))
    }
    const bal = (sec) => {
      let L = 0,
        R = 0
      for (let i = (sec * sr) | 0; i < (sec + 0.32) * sr; i++) {
        L += l[i] ** 2
        R += r[i] ** 2
      }
      return 10 * Math.log10(R / L)
    }
    const bytes = new Uint8Array(both.buffer)
    for (let i = 0; i < bytes.length; i += 12288)
      enc += btoa(String.fromCharCode(...bytes.subarray(i, i + 12288)))
    return {
      enc,
      stats: {
        peak,
        left: bal(12),
        right: bal(15.5),
        medianMs: times.sort((a, b) => a - b)[times.length >> 1],
      },
    }
  }, sr)
  const raw = path + 'manual.raw'
  writeFileSync(raw, Buffer.from(enc, 'base64'))
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-f',
    'f32le',
    '-ar',
    String(sr),
    '-ac',
    '2',
    '-i',
    raw,
    '-c:a',
    'pcm_f32le',
    path + 'manual.wav',
  ])
  console.log(stats)
  assert(stats.peak < 0.94)
  assert(stats.left < -4 && stats.right > 4)
  await page.evaluate(async () => {
    const { createAudio } = await import('/audio.js')
    window.historyLog = []
    window.engine = createAudio((state) => historyLog.push(state))
    engine.pluck(2, 1, 0.5)
    await engine.playFrom(4.164)
  })
  await page.waitForFunction(() => engine.time() > 4.23, null, { timeout: 4000 })
  const at = await page.evaluate(() => {
    engine.pause()
    engine.pluck(3, 2, 0.63)
    return engine.time()
  })
  assert(at < 5)
  await page.waitForTimeout(180)
  assert.equal(await page.evaluate(() => engine.time()), at)
  await page.evaluate(() => engine.play())
  await page.waitForFunction((t) => engine.time() > t + 0.15, at, { timeout: 4000 })
  assert.deepEqual(
    await page.evaluate(() => {
      engine.dispose()
      return historyLog
    }),
    ['loading', 'playing', 'paused', 'playing'],
  )
  const custom = await page.evaluate(async () => {
    const { createAudio } = await import('/audio.js')
    historyLog.length = 0
    window.engine = createAudio((state) => historyLog.push(state))
    const variation = engine.pluck(5, 3, 0.6, 0.38)
    const notes = [
      { s: 5, f: 3, t: 0.7, v: 0.6, position: 0.38, variation },
      { s: 0, f: 0, t: 0.2, v: 0.8 },
      { s: 4, f: 1, t: 0.2, v: 0.74 },
    ]
    const started = engine.recital(notes)
    notes[0].t = 99
    await started
    return {
      notes: engine.score(),
      variation,
      duration: engine.duration(),
      frozen: Object.isFrozen(engine.score()) && Object.isFrozen(engine.score()[0]),
    }
  })
  assert(custom.frozen)
  assert.equal(custom.notes[2].position, 0.38)
  assert(Number.isInteger(custom.variation))
  assert.equal(custom.notes[2].variation, custom.variation)
  assert.deepEqual(
    custom.notes.map((n) => n.s),
    [0, 4, 5],
  )
  assert(custom.notes[0].t === 0 && Math.abs(custom.notes[2].t - 0.5) < 0.001)
  assert(Math.abs(custom.duration - 3.99) < 0.001)
  await page.waitForFunction(() => engine.time() > 0.15)
  const mark = await page.evaluate(() => {
    engine.pose([-0.3, 1.7, 8.6], [0, 1.63, 0])
    engine.pause()
    return engine.time()
  })
  await page.waitForTimeout(200)
  assert.equal(await page.evaluate(() => engine.time()), mark)
  await page.evaluate(() => engine.play())
  await page.waitForFunction((t) => engine.time() > t + 0.1, mark)
  await page.evaluate(() => engine.replay())
  assert((await page.evaluate(() => engine.time())) < mark)
  await page.evaluate(() => engine.playFrom(engine.duration() - 0.2))
  await page.waitForFunction(() => historyLog.at(-1) === 'ended', null, { timeout: 2000 })
  assert.deepEqual(
    await page.evaluate(() => {
      engine.original()
      return [engine.score(), engine.time(), historyLog.at(-1)]
    }),
    [null, 0, 'idle'],
  )
  await page.evaluate(() => engine.playFrom(1.95))
  await page.waitForFunction(() => engine.time() > 2 && historyLog.at(-1) === 'playing')
  assert.deepEqual(
    await page.evaluate(async () => {
      const interrupted = engine.recital([{ s: 4, f: 2, v: 0.8, t: 0 }])
      engine.original()
      await interrupted
      engine.dispose()
      return [engine.score(), engine.time(), historyLog.at(-1)]
    }),
    [null, 0, 'idle'],
  )
  console.log(
    'Custom recital, immutable notes, exact pause, resume, replay, seek, end, restore, cancellation passed.',
  )
} finally {
  await browser.close()
}
