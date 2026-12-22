// Run with PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node tests/audio.mjs
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ channel: 'chrome' })
const path = 'private/audio/'
mkdirSync(path, { recursive: true })
try {
  const page = await browser.newPage()
  page.on('pageerror', console.error)
  let fail = false
  await page.route('**/*', async (route) => {
    const uri = new URL(route.request().url()).pathname
    if (fail && uri.endsWith('.mp3')) return route.abort()
    if (uri === '/') return route.fulfill({ body: '<body></body>', contentType: 'text/html' })
    if (['/audio.js', '/live/voice.js', '/room.js', '/music/gran-vals.mp3'].includes(uri))
      return route.fulfill({ path: 'public' + uri })
    return route.abort()
  })
  await page.goto('http://localhost/')
  const stats = {}
  for (const [name, initial, switches] of [
    ['A3', 'A3', []],
    ['F9', 'F9', []],
    ['change', 'F9', [1.12, 2.08, 3.2, 3.22, 3.24, 4.5, 6.9, 9.05, 11.35, 13.8, 58.5, 59.9]],
  ]) {
    const sr = Number(process.env.HZ || 44100)
    const result = await page.evaluate(
      async ({ sr, switches, initial }) => {
        const { room } = await import('/audio.js')
        const ctx = new OfflineAudioContext(2, 61 * sr, sr)
        const src = ctx.createBufferSource()
        src.buffer = await ctx.decodeAudioData(await (await fetch('/music/gran-vals.mp3')).arrayBuffer())
        const bus = ctx.createGain()
        bus.gain.value = 0.86
        src.connect(bus)
        const move = room(ctx, bus, ctx.destination, initial)
        switches.forEach((t, i) => move(i % 2 ? 'F9' : 'A3', t))
        src.start()
        const out = await ctx.startRendering()
        const l = out.getChannelData(0),
          r = out.getChannelData(1)
        let peak = 0,
          ll = 0,
          rr = 0,
          sum = 0,
          enc = ''
        const buf = new Float32Array(l.length * 2)
        for (let i = 0; i < l.length; i++) {
          buf[i * 2] = l[i]
          buf[i * 2 + 1] = r[i]
          peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]))
          ll += l[i] ** 2
          rr += r[i] ** 2
          sum += (l[i] + r[i]) ** 2
        }
        const b = new Uint8Array(buf.buffer)
        for (let i = 0; i < b.length; i += 3 * 4096)
          enc += btoa(String.fromCharCode(...b.subarray(i, i + 3 * 4096)))
        return {
          enc,
          peak,
          balance: 10 * Math.log10(rr / ll),
          fold: 10 * Math.log10(sum / (2 * (ll + rr))),
        }
      },
      { sr, switches, initial },
    )
    const { enc, ...values } = result
    const wav = path + name + '.wav'
    writeFileSync(wav + '.raw', Buffer.from(enc, 'base64'))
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
      wav + '.raw',
      '-c:a',
      'pcm_f32le',
      wav,
    ])
    const measure = JSON.parse(
      execFileSync('ffprobe', [
        '-loglevel',
        'quiet',
        '-f',
        'lavfi',
        '-i',
        'amovie=' + wav + ',ebur128=metadata=1:peak=true',
        '-show_entries',
        'frame_tags=lavfi.r128.I,lavfi.r128.true_peak',
        '-of',
        'json',
      ]).toString(),
    ).frames.at(-1).tags
    stats[name] = {
      ...values,
      lufs: Number(measure['lavfi.r128.I']),
      truePeak: 20 * Math.log10(measure['lavfi.r128.true_peak']),
    }
    console.log(name, stats[name])
  }
  writeFileSync(path + 'analysis.json', JSON.stringify(stats, null, 2))
  await page.evaluate(async () => {
    const { createAudio } = await import('/audio.js')
    window.events = []
    window.player = createAudio((v) => events.push(v))
    await player.play()
  })
  await page.waitForFunction(() => player.time() > 0.3, null, { timeout: 4000 })
  const at = await page.evaluate(() => {
    player.pause()
    return player.time()
  })
  assert(at > 0.18)
  await page.waitForTimeout(155)
  assert.equal(await page.evaluate(() => player.time()), at)
  await page.evaluate(() => player.play())
  await page.waitForFunction((t) => player.time() > t + 0.1, at, { timeout: 4000 })
  assert(
    (await page.evaluate(async () => {
      await player.replay()
      return player.time()
    })) < at,
  )
  await page.waitForFunction(() => player.time() > 0.1, null, { timeout: 4000 })
  const sequence = await page.evaluate(() => {
    for (let i = 0; i < 31; i++) player.select(i % 2 ? 'F9' : 'A3')
    window.dispatchEvent(new Event('pagehide'))
    return events
  })
  await page.waitForTimeout(80)
  await page.evaluate(async () => {
    await player.play()
    player.dispose()
  })
  fail = true
  const failure = await page.evaluate(async () => {
    const { createAudio } = await import('/audio.js')
    events.length = 0
    window.player = createAudio((v) => events.push(v))
    await player.play()
    return events
  })
  assert.deepEqual(failure, ['loading', 'error'])
  fail = false
  const recovery = await page.evaluate(async () => {
    await player.play()
    player.dispose()
    return events.slice(-2)
  })
  assert.deepEqual(recovery, ['loading', 'playing'])
  assert.deepEqual(sequence, ['loading', 'playing', 'paused', 'playing', 'playing', 'paused'])
  assert(Math.abs(stats.A3.lufs - stats.F9.lufs) < 0.5)
  for (const { fold, truePeak } of Object.values(stats)) {
    assert(fold > -2)
    assert(truePeak < -0.5)
  }
} finally {
  await browser.close()
}
