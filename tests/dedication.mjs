import { chromium } from 'playwright'
import { once } from 'node:events'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { boxOfficeServer } from '../server.mjs'

const dir = 'private/qa/dedication/'
mkdirSync(dir, { recursive: true })
const server = boxOfficeServer(':memory:')
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  const errors = []
  p.on('pageerror', (err) => errors.push(String(err)))
  p.setDefaultTimeout(12000)
  // Tap the existing speaker output. No input device or test hook in the product.
  await p.addInitScript(() => {
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (target, ...args) {
      if (target === this.context.destination && this.context instanceof AudioContext) {
        const bus = this.context.createMediaStreamDestination()
        connect.call(this, bus)
        const rec = new MediaRecorder(bus.stream, {
          mimeType: 'audio/webm;codecs=opus',
          audioBitsPerSecond: 240000,
        })
        const chunks = []
        rec.ondataavailable = (e) => chunks.push(e.data)
        window.record = () => rec.start()
        window.finish = () =>
          new Promise((resolve) => {
            rec.onstop = () => {
              const r = new FileReader()
              r.onload = () => resolve(r.result.split(',')[1])
              r.readAsDataURL(new Blob(chunks))
            }
            rec.stop()
          })
      }
      return connect.call(this, target, ...args)
    }
  })
  const click = (s) => p.tap(s),
    wait = (ms) => p.waitForTimeout(ms)
  const shot = (name) => p.screenshot({ path: dir + name + '.jpg', quality: 93 })
  const audio = (s) => p.waitForSelector('body[data-audio=' + s + ']')
  const mode = (s) => p.waitForSelector('body[data-mode=' + s + ']')
  await p.goto('http://127.0.0.1:' + server.address().port)
  await p.waitForSelector('.live')
  for (const w of [320, 375, 390, 667, 975, 1024, 1171, 1440]) {
    await p.setViewportSize({ width: w, height: w === 320 ? 568 : w === 667 ? 375 : 844 })
    await wait(90)
    assert.ok(
      await p.evaluate(() => {
        const buttons = [...document.querySelectorAll('header button,header .brand')].map((el) =>
          el.getBoundingClientRect(),
        )
        return buttons.every(
          (a, i) =>
            a.x >= 0 &&
            a.right <= innerWidth &&
            !buttons.some(
              (b, j) =>
                j !== i &&
                a.x < b.right - 1 &&
                a.right > b.x + 1 &&
                a.y < b.bottom - 1 &&
                a.bottom > b.y + 1,
            ),
        )
      }),
      'header at ' + w,
    )
  }
  await p.setViewportSize({ width: 390, height: 844 })
  await click('[data-go=strings]')
  await wait(1260)
  for (let i = 0; i < 13; i++) {
    await click('#edgeNotes .target')
    await wait(i % 4 < 2 ? 136 : 248)
  }
  await shot('duet-button')
  await p.evaluate(() => window.record())
  await click('#continue')
  await mode('dedication')
  await audio('playing')
  await wait(1300)
  const first = Number(await p.inputValue('#seek'))
  await click('#ear')
  await wait(280)
  assert.equal(await p.innerText('#ear'), 'A3')
  assert.ok(+(await p.inputValue('#seek')) > first)
  await wait(7890)
  writeFileSync(
    dir + 'handoff.webm',
    Buffer.from(await p.evaluate(() => window.finish()), 'base64'),
  )
  await p.touchscreen.tap(193, 360)
  await click('#pauseFilm')
  await audio('paused')
  await wait(100)
  const at = await p.inputValue('#seek')
  await wait(180)
  assert.equal(await p.inputValue('#seek'), at)
  await shot('pause')
  const seek = async (u) => {
    const box = await p.locator('#seek').boundingBox()
    await p.touchscreen.tap(box.x + 8 + (box.width - 16) * u, box.y + box.height * 0.5)
    await wait(280)
  }
  await seek(0.828)
  await audio('paused')
  assert.match(await p.textContent('#inscription'), /Mamá/)
  await shot('rose')
  await click('#pauseFilm')
  await audio('playing')
  await seek(0.99)
  await audio('ended')
  await shot('end')
  await click('#response')
  await mode('strings')
  await p.keyboard.press('Escape')
  await mode('seat')
  await click('#dedication')
  await audio('playing')
  await wait(420)
  assert.ok(+(await p.inputValue('#seek')) < 2)
  await p.keyboard.press('Escape')
  await mode('seat')
  await p.waitForSelector('body:not(.travelling) h1')
  assert.match(await p.innerText('h1'), /Gran Vals/)
  assert.deepEqual(errors, [])
  console.log(
    'Header fit, 13 notes, handoff, live seat switch, time, pause and seek, bow, response, original and Escape passed',
  )
} finally {
  await b.close()
  server.close()
}
