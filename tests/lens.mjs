// Exercise the production lens on an isolated, moving depth discontinuity.
// Compare two otherwise identical passes, one with the lamps blacked out.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chromium } from 'playwright'
import { boxOfficeServer } from '../server.mjs'

const host = boxOfficeServer(':memory:')
host.listen(0, '127.0.0.1')
await once(host, 'listening')
const root = 'http://127.0.0.1:' + host.address().port
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.route(root + '/optics', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><link rel="icon" href="data:,">' }),
  )
  await page.goto(root + '/optics')
  const results = await page.evaluate(async () => {
    const T = await import('/vendor/three.module.min.js')
    const { film } = await import('/live/film.js')
    const renderer = new T.WebGLRenderer({ antialias: true })
    const gl = renderer.getContext()
    const canvas = renderer.domElement
    const scene = new T.Scene()
    const cam = new T.PerspectiveCamera(43, 1, 0.032, 38)
    const render = film(renderer)
    renderer.toneMapping = T.ACESFilmicToneMapping
    const walnut = new T.Mesh(
      new T.SphereGeometry(0.25, 72, 36),
      new T.MeshBasicMaterial({ color: 0x50240e }),
    )
    walnut.position.set(0, 0, -1)
    scene.add(walnut)
    const lamps = new T.Mesh(new T.PlaneGeometry(22, 12), new T.MeshBasicMaterial())
    lamps.position.z = -5
    scene.add(lamps)
    // All of the centre rays hit the foreground with room for a full
    // circle of confusion. In the corner, the lamp must be visible.
    const data = new Uint8Array(5 * 5 * 4)
    function sample(x, y) {
      gl.readPixels(x | 0, y | 0, 5, 5, gl.RGBA, gl.UNSIGNED_BYTE, data)
      return Array.from(data).filter((_, i) => i % 4 !== 3)
    }
    function capture(value) {
      lamps.material.color.setRGB(0, value, 0)
      render(scene, cam, [walnut])
      return [sample(canvas.width * 0.5 - 2, canvas.height * 0.5 - 2), sample(4, 4)]
    }
    const runs = []
    for (const [w, h] of [
      [612, 360],
      [319, 535],
      [575, 431],
    ]) {
      renderer.setSize(w, h, false)
      cam.aspect = w / h
      cam.updateProjectionMatrix()
      cam.userData.iris = 16
      cam.userData.light = 0
      const base = capture(0)
      let leak = 0,
        visible = 255,
        worst = 0
      for (let i = 0; i <= 90; i++) {
        cam.userData.focus = 0.755 + 1.56 * (i / 90) ** 2
        walnut.position.x = 0.011 * Math.sin(i * 0.07)
        const [front, back] = capture(0),
          [lit, lamp] = capture(1.7)
        const spill = Math.max(...lit.map((x, j) => Math.abs(x - front[j])))
        if (spill > leak) {
          leak = spill
          worst = i
        }
        visible = Math.min(visible, lamp[1] - back[1])
      }
      runs.push({ w, h, leak, worst, visible, wood: base[0][0] })
    }
    renderer.dispose()
    return runs
  })
  console.table(results)
  assert.deepEqual(errors, [])
  for (const r of results) {
    assert.ok(r.wood > 28, 'missing foreground')
    assert.ok(r.visible > 100, 'missing lamp')
    assert.ok(r.leak < 5, 'background showing inside the silhouette at ' + r.w + '×' + r.h)
  }
} finally {
  await browser.close()
  host.close()
}
