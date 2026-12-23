// Follow a piece of wood, rather than a fixed pixel in the auditorium.
// Every point in the crop belongs to the same detail as the lamp moves
// across it. Measure flicker relative to the preceding and following frames.
import { chromium } from 'playwright'
import { boxOfficeServer } from '../server.mjs'
import { once } from 'node:events'
import assert from 'node:assert/strict'

const host = boxOfficeServer(':memory:')
host.listen(0, '127.0.0.1')
await once(host, 'listening')
const root = 'http://127.0.0.1:' + host.address().port
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage()
  const errors = []
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route(root + '/turn', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><link rel="icon" href="data:,">' }),
  )
  await p.goto(root + '/turn')
  const samples = await p.evaluate(async () => {
    const T = await import('/vendor/three.module.min.js')
    const { createPlayer } = await import('/live/player.js')
    const { portrait, readPortrait } = await import('/live/portrait.js')
    const { film } = await import('/live/film.js')
    const { lighting } = await import('/live/lighting.js')
    const { penumbra } = await import('/live/penumbra.js')
    const w = 936,
      h = 756,
      dist = 0.69
    const renderer = new T.WebGLRenderer({ antialias: true })
    renderer.setSize(w, h)
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFSoftShadowMap
    const scene = new T.Scene()
    scene.background = new T.Color(0x14090f)
    lighting(scene, renderer)
    for (const part of scene.children) if (part.isPoints) part.visible = false
    const { head } = createPlayer(new T.Scene(), new T.Group())
    scene.add(head)
    const relight = portrait(head, await readPortrait())
    penumbra(scene)
    const draw = film(renderer)
    const camera = new T.PerspectiveCamera(38, w / h, 0.037, 38)
    const gl = renderer.getContext()
    camera.userData.light = 0
    const results = []
    for (const [name, height, x, y, bw, bh] of [
      ['rose', 0.16, 270, 218, 318, 314],
      ['eye', 0.157, 304, 142, 357, 396],
      ['hair', 0.294, 298, 116, 234, 85],
    ]) {
      const rose = name === 'rose'
      const target = rose
        ? new T.Vector3(-0.067, 0.029, -0.044)
        : new T.Vector3(-0.012, -0.003, 0.046)
      const eye = new T.Vector3()
        .setFromSphericalCoords(dist, Math.PI / 2 - 0.04, rose ? -1.2 : -0.74)
        .add(target)
      camera.fov = (360 / Math.PI) * Math.atan(height / (2 * dist))
      camera.updateProjectionMatrix()
      const frames = Array.from({ length: 3 }, () => new Uint8Array(bw * bh * 4))
      let count = 0,
        power = 0,
        excursions = 0,
        energy = 0,
        change = 0,
        first
      for (let f = 0; f <= 108; ++f) {
        const t = f / 108
        head.rotation.set(0.36 - 0.267 * t, 0.34 - 0.61 * t, -0.16 + 0.12 * t, 'YXZ')
        head.position.set(0, 2.024, -0.028)
        head.updateMatrixWorld(true)
        relight()
        camera.position.copy(eye).applyMatrix4(head.matrixWorld)
        camera.up.set(0, 1, 0).transformDirection(head.matrixWorld)
        camera.lookAt(target.clone().applyMatrix4(head.matrixWorld))
        camera.updateMatrixWorld()
        draw(scene, camera)
        const d = frames[f % 3],
          prev = frames[(f + 2) % 3],
          earlier = frames[(f + 1) % 3]
        gl.readPixels(x, h - y - bh, bw, bh, gl.RGBA, gl.UNSIGNED_BYTE, d)
        if (f === 0) first = d.slice()
        if (f < 2) continue
        for (let i = 0; i < d.length; i += 4) {
          // Weight the channels toward the warm material response.
          const residual =
            (d[i] + earlier[i] - 2 * prev[i]) * 0.35 +
            (d[i + 1] + earlier[i + 1] - 2 * prev[i + 1]) * 0.125 +
            (d[i + 2] + earlier[i + 2] - 2 * prev[i + 2]) * 0.025
          count++
          power += residual * residual
          if (Math.abs(residual) > 4.5) excursions++
          energy += d[i]
          if (f === 108) change += Math.abs(d[i] - first[i])
        }
      }
      results.push({
        name,
        rms: Math.sqrt(power / count),
        excursions,
        count,
        red: energy / count,
        change: change / (bw * bh),
      })
    }
    renderer.dispose()
    return results
  })
  console.table(samples)
  assert.deepEqual(errors, [])
  for (const { name, rms, excursions, count, red, change } of samples) {
    assert.ok(red > 12 && change > 0.75, name + ' must be visible and respond to light')
    assert.ok(rms < 0.85 && excursions / count < 0.001, name + ' has unstable shading')
  }
} finally {
  await browser.close()
  host.close()
}
