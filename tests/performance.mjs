import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { once } from 'node:events'
import { strict as assert } from 'node:assert'
import { boxOfficeServer } from '../server.mjs'
const server = boxOfficeServer(':memory:')
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const dir = 'private/live/test'
mkdirSync(dir, { recursive: true })
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
})
const errors = []
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  })
  p.on('pageerror', (err) => errors.push(String(err)))
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().startsWith('3D unavailable'))
      errors.push(m.text().slice(0, 200))
  })
  await p.goto('http://127.0.0.1:' + server.address().port + '/')
  p.setDefaultTimeout(8000)
  const wait = (t) => p.waitForTimeout(t)
  const shot = async (id, ms = 130) => {
    await wait(ms)
    await p.screenshot({ path: dir + '/' + id + '.jpg', quality: 93 })
  }
  const resize = (width, height) => p.setViewportSize({ width, height })
  const tap = (selector) => p.tap(selector)
  const go = (id) => tap('[data-go=' + id + ']')
  const is = (s) => p.waitForSelector(s)
  await is('.live')
  const state = () => p.getAttribute('body', 'data-audio')
  const title = () => p.innerText('h1')
  const prompt = () => p.innerText('#promptNote')
  console.log(
    'WebGL ready in',
    await p.evaluate(() => performance.getEntriesByName('stage-ready')[0].startTime),
  )
  const pos = (sel) => p.locator(sel).boundingBox()
  const buttonY = async (n) => {
    let r = await pos('[data-string="' + n + '"]')
    return r.y + r.height / 2
  }
  assert.equal(await p.locator('#plan circle').count(), 122)
  await shot('f9')
  await tap('#listen')
  await is('[data-audio=playing]')
  await tap('[data-seat=A3]')
  await shot('switch', 415)
  await shot('a3', 660)
  await resize(844, 390)
  await shot('landscape', 340)
  await resize(390, 844)
  await go('orbit')
  await wait(1180)
  await tap('[data-focus=bridge]')
  await shot('finger', 1260)
  await tap('[data-focus=neck]')
  await shot('fret', 1260)
  await go('trace')
  await shot('rise', 740)
  await shot('trace', 917)
  await tap('[data-part=room]')
  await tap('.listener:has-text("F9")')
  assert.equal(await p.getAttribute('body', 'data-current'), 'F9')
  await tap('[data-part=direct]')
  await tap('[data-part=all]')
  await go('strings')
  await shot('transition', 631)
  await shot('strings', 1050)
  assert.equal(await state(), 'paused')
  const melody = [5, 5, 4, 4, 5, 5, 3, 4, 5, 5, 4, 5, 3]
  for (const [i, n] of melody.entries()) {
    assert.equal(await p.getAttribute('#edgeNotes .target', 'data-string'), String(n))
    await p.touchscreen.tap(190, await buttonY(n))
    await wait(94)
  }
  await shot('solve')
  assert.match(await prompt(), /Nokia/)
  await tap('#perform')
  await wait(1300)
  assert.match(await title(), /Your take/i)
  assert.equal(await state(), 'playing')
  await shot('recital')
  await tap('#original')
  await is('body[data-audio=playing]')
  assert.match(await title(), /Gran Vals/i)
  await resize(375, 667)
  await go('strings')
  await wait(1300)
  await tap('#free')
  await tap('[data-chord=Am]')
  await shot('free')
  const cd = await p.context().newCDPSession(p)
  async function swipe(x, y, z) {
    for (let i = 0; i <= 8; i++)
      await cd.send('Input.dispatchTouchEvent', {
        type: i ? 'touchMove' : 'touchStart',
        touchPoints: [{ x, y: y + ((z - y) * i) / 8 }],
      })
    await cd.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await swipe(160, (await buttonY(0)) - 44, (await buttonY(5)) + 46)
  console.log('strum from wood', await prompt())
  assert.match(await prompt(), /^6 notes/)
  await resize(320, 568)
  await shot('free-tiny')
  await tap('#again')
  await p.keyboard.press('1')
  await p.keyboard.press('4')
  assert.match(await prompt(), /^2 notes/)
  await tap('#tune')
  await shot('lesson-tiny')
  for (const s of [0, 1, 2, 3, 4, 5]) {
    const b = p.locator('[data-string="' + s + '"]')
    assert.equal(await b.getAttribute('aria-keyshortcuts'), String(6 - s))
    assert.ok((await b.getAttribute('aria-label')).startsWith('String ' + (6 - s) + ', '))
  }
  await p.keyboard.press('6')
  assert.match(await prompt(), /1 \/ 13/)
  await p.keyboard.press('1')
  assert.match(await prompt(), /2 \/ 13/)
  await p.keyboard.press('Escape')
  await wait(1250)
  await shot('seat-tiny')
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await go('orbit')
  await shot('stage-tiny')
  await go('seat')
  await tap('[data-seat=A3]')
  await shot('a3-tiny')
  await resize(1360, 875)
  await wait(320)
  // The plan dots share the state and availability of the large seat cards.
  await p.click('#plan [data-marker=F9]')
  assert.equal(await p.getAttribute('body', 'data-current'), 'F9')
  const spot = await pos('#plan [data-marker=A3]')
  await p.touchscreen.tap(spot.x + spot.width + 6, spot.y + spot.height / 2)
  assert.equal(await p.getAttribute('body', 'data-current'), 'A3')
  assert.equal(await p.getAttribute('[data-seat=A3]', 'aria-pressed'), 'true')
  assert.equal(await p.getAttribute('#plan [data-marker=A3]', 'data-location'), 'active')
  await go('orbit')
  await p.mouse.move(420, 402)
  await p.mouse.down()
  await p.mouse.move(1180, 395, { steps: 16 })
  await p.mouse.up()
  await shot('rear')
  await go('strings')
  await wait(300)
  await tap('#free')
  const start = (await buttonY(0)) - 58,
    end = (await buttonY(5)) + 53
  await p.mouse.move(624, start)
  await p.mouse.down()
  await p.mouse.move(624, end, { steps: 20 })
  await p.mouse.up()
  console.log('desktop strum', await prompt())
  assert.match(await prompt(), /^6 notes/)
  await go('seat')
  await tap('#program')
  await p.locator('#info').evaluate((el) => (el.scrollTop = el.scrollHeight))
  await shot('program')
  await tap('#info .close')
  await tap('#review')
  await tap('#confirm')
  await is('#receipt[open]')
  await shot('receipt')
  assert.match(await p.innerText('#received'), /A3/)
  // The ticket restores the listening seat the server actually confirmed,
  // even after another comparison. A film must not create another booking.
  await tap('#receipt .close')
  await tap('[data-seat=F9]')
  await tap('#review')
  await tap('#watch')
  await is('body[data-mode=dedication][data-audio=playing]')
  assert.equal(await p.getAttribute('body', 'data-current'), 'A3')
  assert.equal(await p.innerText('#ear'), 'A3')
  await tap('#chairs')
  await tap('#review')
  assert.match(await p.innerText('#received'), /A3/)
  assert.deepEqual(errors, [])
  await p.click('#reset')
  await p.evaluate(() =>
    document
      .querySelector('#live')
      .getContext('webgl2')
      .getExtension('WEBGL_lose_context')
      .loseContext(),
  )
  await is('.flat')
  await tap('[data-seat=A3]')
  await tap('#review')
  assert.equal(await p.innerText('#summary .number'), 'A3')
  console.log(
    '3D, close-ups, trace, guided touch, strum, custom playback, keyboard, reduced motion, ticket and context loss passed',
  )
} finally {
  if (errors.length) console.error(errors)
  await b.close()
  server.close()
}
