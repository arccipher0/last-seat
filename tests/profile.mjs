import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
const b = await chromium.launch({ channel: 'chrome' })
const report = []
mkdirSync('private/qa', { recursive: true })
for (const [width, height, deviceScaleFactor] of [
  [390, 844, 2],
  [1440, 900, 1],
  [320, 568, 2],
]) {
  const p = await b.newPage({
    viewport: { width, height },
    deviceScaleFactor,
    isMobile: width < 600,
    hasTouch: true,
  })
  await p.addInitScript(() => {
    ;((window.trace = []), (window.framesAt = []))
    new PerformanceObserver((l) =>
      l.getEntries().forEach((e) => trace.push([e.name, e.startTime, e.duration])),
    ).observe({ type: 'longtask', buffered: true })
    function f(t) {
      framesAt.push(t)
      requestAnimationFrame(f)
    }
    requestAnimationFrame(f)
    new MutationObserver(() => trace.push([document.body.dataset.audio, performance.now()])).observe(
      document.documentElement || document,
      { subtree: true, attributes: true, attributeFilter: ['data-audio'] },
    )
    addEventListener(
      'click',
      (e) => trace.push([e.target.closest('button')?.id || 'change', performance.now()]),
      true,
    )
  })
  await p.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' })
  await p.waitForSelector('.live')
  await p.tap('#listen')
  await p.waitForSelector('[data-audio=playing]')
  await p.waitForTimeout(400)
  for (let i = 0; i < 8; i++) {
    await p.tap(i % 2 ? '[data-seat=F9]' : '[data-seat=A3]')
    await p.waitForTimeout(210)
  }
  await p.waitForTimeout(360)
  const summary = await p.evaluate(() => {
    const at = trace.find(([event]) => event === 'listen')[1]
    const frames = framesAt.map((x, i) => [x, x - framesAt[i - 1]]).filter(([x]) => x >= at)
    const intervals = frames.map((f) => f[1]).sort((a, b) => a - b)
    const assets = performance
      .getEntriesByType('resource')
      .concat(performance.getEntriesByType('navigation'))
    return {
      width: innerWidth,
      height: innerHeight,
      dpr: devicePixelRatio,
      bytes: assets.reduce((a, b) => a + b.encodedBodySize, 0),
      stageMs: performance.getEntriesByName('stage-ready')[0].startTime,
      controlsMs: performance.getEntriesByName('controls-ready')[0].startTime,
      paintMs: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
      playMs: trace.find(([event]) => event === 'playing')[1] - at,
      medianMs: intervals[Math.floor(intervals.length * 0.5)],
      p95Ms: intervals[Math.floor(intervals.length * 0.95)],
      maxMs: intervals.at(-1),
      slow: frames.filter(([x, d]) => d > 32),
      trace,
    }
  })
  console.log(JSON.stringify(summary))
  report.push(summary)
  await p.close()
}
writeFileSync('private/qa/' + (process.argv[2] || 'profile') + '.json', JSON.stringify(report, null, 2))
await b.close()
