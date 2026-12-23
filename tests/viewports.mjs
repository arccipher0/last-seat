import { chromium } from 'playwright'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { boxOfficeServer } from '../server.mjs'

const server = boxOfficeServer(':memory:')
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  const cd = await page.context().newCDPSession(page)
  const sizes = [
    [320, 450],
    [320, 568],
    [360, 640],
    [375, 667],
    [375, 636, 44, 0, 34, 0],
    [390, 844, 47, 0, 34, 0],
    [420, 480],
    [430, 788, 59, 0, 34, 0],
    [568, 320],
    [812, 375, 0, 44, 21, 44],
    [844, 390, 0, 44, 21, 44],
    [650, 590],
    [768, 1024],
    [852, 560],
    [1024, 768],
    [390, 844],
  ]
  await page.goto('http://127.0.0.1:' + server.address().port)
  await page.waitForSelector('body.live')
  await page.evaluate(() => document.fonts.ready)
  let checks = 0
  async function audit(mode) {
    for (const [width, height, top = 0, right = 0, bottom = 0, left = 0] of sizes) {
      await cd.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left } })
      await page.setViewportSize({ width, height })
      const issues = await page.evaluate(async () => {
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
        const errors = []
        const selector =
          'button,.brand,.intro h1,.intro .eyebrow,.intro .date,#promptNote,#phrase,.caption,#duetName,#cinemaTime,#seek,#cue'
        const visible = (el) =>
          !el.closest('dialog') &&
          el.offsetWidth > 0 &&
          el.offsetHeight > 0 &&
          getComputedStyle(el).visibility === 'visible'
        const rect = (el) => el.getBoundingClientRect()
        const label = (el) =>
          el.id || el.dataset.focus || el.dataset.go || el.innerText.trim().split('\n')[0]
        const boxes = [...document.querySelectorAll(selector)].filter(visible)
        if (
          document.body.dataset.mode === 'seat' &&
          document.querySelector('#original').hidden &&
          !visible(document.querySelector('.date'))
        )
          errors.push('no date')
        for (const [i, el] of boxes.entries()) {
          const a = rect(el)
          if (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1)
            errors.push(label(el) + ' outside the window')
          for (const other of boxes.slice(0, i)) {
            const b = rect(other)
            const dx = Math.min(a.right, b.right) - Math.max(a.left, b.left)
            const dy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
            if (dx > 1 && dy > 1) errors.push(label(el) + ' covers ' + label(other))
          }
        }
        for (const mark of [...document.querySelectorAll('.radio')].filter(visible)) {
          const a = rect(mark),
            b = rect(mark.parentElement.querySelector('.price'))
          if (a.left < b.right + 1 && a.bottom > b.top - 2)
            errors.push('selection too close to price')
        }
        return errors
      })
      assert.deepEqual(issues, [], mode + ' at ' + width + '×' + height + ' ' + issues.join(', '))
      checks++
    }
  }
  async function tap(selector) {
    await page.tap(selector)
    await page.waitForTimeout(310)
  }
  await audit('balcony')
  await tap('#listen')
  await page.waitForSelector('body[data-audio=playing]')
  await tap('[data-seat=A3]')
  await audit('front')
  await tap('[data-go=orbit]')
  await audit('stage')
  await tap('[data-focus=portrait]')
  await audit('portrait')
  await tap('[data-go=trace]')
  await audit('paths')
  await tap('[data-go=strings]')
  await audit('lesson')
  await tap('#free')
  await audit('free play')
  await tap('#tune')
  for (let i = 0; i < 13; i++) await page.tap('#edgeNotes .target')
  await audit('duet actions')
  await tap('#dedication')
  await tap('#pauseFilm')
  await audit('timeline')
  console.log(checks + ' control layouts clear')
} finally {
  await browser.close()
  server.close()
}
