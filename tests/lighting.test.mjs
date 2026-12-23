import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from '../public/vendor/three.module.min.js'
import { createPlayer } from '../public/live/player.js'
import { portrait, readPortrait } from '../public/live/portrait.js'
import { penumbra } from '../public/live/penumbra.js'
import { notes } from '../public/live/score.js'

test('the portrait carries its angular lighting through the turn, without painting the body', async () => {
  const scene = new T.Scene(),
    guitar = new T.Group()
  scene.add(guitar)
  const player = createPlayer(scene, guitar)
  const head = player.head
  const parts = head.children.filter((m) => m.userData.portrait)
  const points = parts.reduce((n, m) => n + m.geometry.attributes.position.count, 0)
  const data = await readPortrait()
  assert.equal(data.length, points * 12)
  const sample = portrait(head, data)
  for (const part of parts) {
    assert.equal(part.receiveShadow, false)
    for (const k of ['lamp0', 'lamp1', 'lamp2']) {
      const a = part.geometry.getAttribute(k)
      assert.equal(a.count, part.geometry.attributes.position.count)
      assert.equal(a.normalized, true)
    }
  }
  assert.ok(parts.some((p) => p.castShadow))
  const petal = parts.find((p) => p.material.customProgramCacheKey().includes('carmine'))
  assert.ok(petal)
  const shade = petal.geometry.getAttribute('lamp2')
  let dark = 1,
    lit = 0
  for (let i = 0; i < shade.count; i++) {
    dark = Math.min(dark, shade.getW(i))
    lit = Math.max(lit, shade.getW(i))
  }
  assert.ok(lit - dark > 0.45)
  const shader = { ...T.ShaderLib.standard, uniforms: {} }
  petal.material.onBeforeCompile(shader)
  for (const stage of [shader.vertexShader, shader.fragmentShader])
    assert.match(stage, /centroid varying vec3 opening;/)
  assert.match(shader.fragmentShader, /directLight.color \*= .075/)
  assert.match(shader.fragmentShader, /float pleat/)
  const { cone, footlight } = shader.uniforms
  const angles = []
  for (let i = 0; i <= 600; i++) {
    player.update(i / 10, true, notes, i / 10, null)
    sample()
    const weights = cone.value.elements
    assert.ok(weights.every((x) => x >= 0 && x <= 1))
    assert.ok(Math.abs(weights.reduce((a, b) => a + b, 0) - 1) < 1e-5)
    assert.ok(footlight.value >= 0 && footlight.value <= 1)
    angles.push(weights[4])
  }
  assert.ok(Math.max(...angles) - Math.min(...angles) > 0.18)
  penumbra(scene)
  let checked = 0
  scene.traverse((m) => {
    if (!m.receiveShadow || !m.material?.isMeshStandardMaterial) return
    const shader = { ...T.ShaderLib.standard, uniforms: {} }
    m.material.onBeforeCompile(shader)
    assert.match(shader.fragmentShader, /texelFetch\(depths/)
    assert.doesNotMatch(shader.vertexShader, /attribute vec4 lamp0/)
    checked++
  })
  assert.ok(checked > 10)
})
