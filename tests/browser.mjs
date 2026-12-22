// npm run check:browser. No test endpoints in the server. The browser is the
// fault boundary. Both clients use the production app and a private SQLite DB.
import { chromium } from 'playwright'
import { boxOfficeServer } from '../server.mjs'
import { once } from 'node:events'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const out = 'private/qa/'
mkdirSync(out, { recursive: true })
const server = boxOfficeServer(':memory:')
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const url = 'http://127.0.0.1:' + server.address().port + '/'
const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-webgl'] })
const errors = [],
  results = { chrome: browser.version() }
const viewport = { width: 390, height: 844 }
const data = (p) => p.evaluate(() => JSON.parse(sessionStorage.getItem('last-seat.v1')))
const ready = (p) =>
  p.waitForFunction(() => JSON.parse(sessionStorage.getItem('last-seat.v1'))?.showId)
const waitState = (p, s) => p.waitForFunction((s) => document.body.dataset.audio === s, s)
const shot = (p, id) => p.screenshot({ path: out + id + '.png' })
async function page(opts = {}) {
  const p = await browser.newPage({
    viewport,
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
    ...opts,
  })
  p.on('pageerror', (e) => errors.push(String(e)))
  p.setDefaultTimeout(6000)
  return p
}
try {
  const p = await page()
  await p.goto(url)
  await ready(p)
  await p.evaluate(() => document.fonts.ready)
  assert.equal(await p.evaluate(() => !!document.createElement('canvas').getContext('webgl')), false)
  await p.waitForLoadState('networkidle')
  results.cold = await p.evaluate(() => ({
    controls: performance.getEntriesByName('controls-ready')[0].startTime,
    paint: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
    bytes: performance
      .getEntriesByType('resource')
      .reduce(
        (a, x) => a + x.encodedBodySize,
        performance.getEntriesByType('navigation')[0].encodedBodySize,
      ),
  }))
  await p.evaluate(() => {
    window.times = []
    function f(t) {
      times.push(t)
      if (times.length < 400) requestAnimationFrame(f)
    }
    requestAnimationFrame(f)
  })
  await p.tap('#listen')
  await waitState(p, 'playing')
  await p.waitForTimeout(480)
  const progress = () => p.evaluate(() => +document.querySelector('#progress').style.strokeDashoffset)
  const initial = await progress()
  for (let n = 0; n < 10; n++) await p.tap('[data-seat=' + (n % 2 ? 'F9' : 'A3') + ']')
  assert((await progress()) < initial)
  await p.tap('#replay')
  await p.waitForTimeout(120)
  assert((await progress()) > initial)
  await p.tap('[data-seat=A3]')
  await p.waitForTimeout(650)
  results.frames = await p.evaluate(() => {
    const t = times
      .slice(1)
      .map((x, i) => x - times[i])
      .sort((a, b) => a - b)
    return {
      n: t.length,
      median: t[Math.floor(t.length * 0.5)],
      p95: t[Math.floor(t.length * 0.95)],
      max: t.at(-1),
    }
  })
  await shot(p, 'listening')
  await p.setViewportSize({ width: 844, height: 390 })
  await p.waitForTimeout(300)
  assert.equal(await p.getAttribute('body', 'data-current'), 'A3')
  await shot(p, 'rotated')
  await p.setViewportSize(viewport)
  // Freeze the renderer via the browser protocol to exercise real visibility events.
  await p.evaluate(() => {
    window.tr = []
    for (const e of ['freeze', 'resume', 'visibilitychange'])
      document.addEventListener(e, () => tr.push([e, document.visibilityState]))
  })
  const cd = await p.context().newCDPSession(p)
  await cd.send('Page.setWebLifecycleState', { state: 'frozen' })
  await p.waitForTimeout(250)
  await cd.send('Page.setWebLifecycleState', { state: 'active' })
  const lifecycle = await p.evaluate(() => tr)
  if (!lifecycle.length)
    await p.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })),
    )
  await waitState(p, 'paused')
  await p.tap('#listen')
  await waitState(p, 'playing')
  await p.tap('#listen')
  await waitState(p, 'paused')
  results.background = lifecycle.length
    ? lifecycle
    : 'Simulated pagehide, deliberate resume. Headless freeze did not dispatch.'
  await p.keyboard.press('Tab')
  assert(await p.evaluate(() => document.activeElement.matches(':focus-visible')))
  await p.focus('[data-seat=A3]')
  await p.keyboard.press('ArrowRight')
  assert.equal(await p.getAttribute('body', 'data-current'), 'F9')
  await shot(p, 'focus')
  await p.keyboard.press('Tab')
  await p.keyboard.press('Enter')
  assert(await p.isVisible('#summary'))
  await p.keyboard.press('Escape')
  const q = await page({ reducedMotion: 'reduce' })
  const showId = (await data(p)).showId
  await q.addInitScript((showId) => {
    if (!sessionStorage.getItem('last-seat.v1'))
      sessionStorage.setItem('last-seat.v1', JSON.stringify({ showId }))
  }, showId)
  await q.goto(url)
  await Promise.all([p.tap('#review'), q.tap('#review')])
  const responses = await Promise.all(
    [p, q].map(async (c) => {
      const result = c.waitForResponse((r) => r.url().endsWith('/reservations'))
      await c.tap('#confirm')
      return (await result).status()
    }),
  )
  assert.deepEqual([...responses].sort(), [201, 409])
  const [winner, loser] = responses[0] === 201 ? [p, q] : [q, p]
  await winner.waitForSelector('#receipt[open]')
  await loser.waitForSelector('#boxTitle:has-text("sold")')
  await shot(loser, 'sold')
  await loser.tap('#confirm')
  assert.equal(await loser.getAttribute('body', 'data-current'), 'A3')
  await shot(loser, 'alternative')
  await loser.tap('#review')
  await loser.tap('#confirm')
  await loser.waitForSelector('#receipt[open]')
  assert.equal((await data(loser)).ticket.seat, 'A3')
  assert.equal(
    await q.evaluate(() => getComputedStyle(document.querySelector('.print')).animationName),
    'none',
  )
  const save = winner.waitForEvent('download')
  await winner.click('#save')
  await (await save).saveAs(out + 'download.png')
  const before = await data(winner)
  await winner.reload()
  await winner.waitForSelector('#receipt[open]')
  assert.deepEqual((await data(winner)).ticket, before.ticket)
  await winner.tap('#reset')
  await ready(winner)
  assert.notEqual((await data(winner)).showId, showId)
  assert.deepEqual((await (await fetch(url + 'api/shows/' + showId)).json()).available, [])
  results.race = responses
  await p.close()
  await q.close()
  const lost = await page()
  let original, recovered, key
  await lost.route('**/reservations', async (route) => {
    const response = await route.fetch()
    const req = route.request().postDataJSON()
    if (!original) {
      original = (await response.json()).ticket
      key = req.key
      return route.abort()
    }
    assert.equal(key, req.key)
    assert.equal(response.status(), 200)
    recovered = (await response.json()).ticket
    await route.fulfill({ response })
  })
  await lost.goto(url)
  await lost.tap('#review')
  await lost.tap('#confirm')
  await lost.waitForSelector('#boxTitle:has-text("interrupted")')
  await shot(lost, 'interrupted')
  assert.equal((await data(lost)).pending.key, key)
  await lost.reload()
  await lost.waitForSelector('#receipt[open]')
  assert.deepEqual(recovered, original)
  assert.deepEqual((await data(lost)).ticket, original)
  results.recovered = original.id
  await lost.close()
  const f = await page({ viewport: { width: 320, height: 568 } })
  await f.route('**/*.webp', (route) => route.abort())
  await f.route('**/*.mp3', (route) => route.abort())
  await f.goto(url)
  await f.tap('#listen')
  await waitState(f, 'error')
  await f.tap('[data-seat=A3]')
  await shot(f, 'unavailable')
  await f.unroute('**/*.mp3')
  await f.tap('#listen')
  await waitState(f, 'playing')
  await f.tap('#review')
  await f.tap('#confirm')
  await f.waitForSelector('#receipt[open]')
  assert.equal((await data(f)).ticket.seat, 'A3')
  await f.close()
  const slow = await page()
  await slow.route('**/*.mp3', async (route) => {
    await new Promise((r) => setTimeout(r, 1400))
    await route.continue()
  })
  await slow.goto(url, { waitUntil: 'domcontentloaded' })
  await slow.tap('#listen')
  await waitState(slow, 'loading')
  await slow.tap('[data-seat=A3]')
  await waitState(slow, 'playing')
  assert.equal(await slow.getAttribute('body', 'data-current'), 'A3')
  assert.deepEqual(errors, [])
  results.passed =
    'touch, rotation, rapid switches, replay, keyboard, focus, page interruption, reduced motion, race, alternative, download, reload, isolated reset, lost response, missing media, audio retry, slow audio, no WebGL'
  console.log(results)
  writeFileSync(out + 'browser.json', JSON.stringify(results, null, 2))
} finally {
  await browser.close()
  server.close()
}
