import * as T from '../vendor/three.module.min.js'

// A repeat from a single loom. Couch the gold onto the same piece of
// silk. Separate wire on a finely pleated surface can break up as it turns.
export function brocade(base, dark = false, bodice = false) {
  if (typeof document === 'undefined') return base.clone()
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 640
  const g = canvas.getContext('2d')
  const ground = dark ? '#490820' : '#8e031a'
  const damask = dark ? '#631127' : '#a20f20'
  const gold = '#c28341'
  const thread = '#eda952'
  const silk = dark ? '#a32c29' : '#c53629'
  const shade = dark ? '#310318' : '#62061b'
  g.scale(2, 2)
  g.fillStyle = ground
  g.fillRect(0, 0, 256, 320)
  g.translate(128, 221)
  function leaf(x, y, angle, w, h, color) {
    g.save()
    g.translate(x, y)
    g.rotate(angle)
    g.beginPath()
    g.moveTo(0, 0)
    g.bezierCurveTo(-w, -h * 0.29, -w, -h * 0.61, 0, -h)
    g.bezierCurveTo(w, -h * 0.61, w, -h * 0.29, 0, 0)
    g.fillStyle = color
    g.fill()
    g.restore()
  }
  function bead(x, y, r, color) {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fillStyle = color
    g.fill()
  }
  function sprig(x, y, color) {
    for (let i = -2; i <= 2; i++) leaf(x, y, i * 0.6, 4.5, 22 - 4 * Math.abs(i), color)
    bead(x, y + 4, 2.5, color)
  }
  function stroke(color, width, path) {
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke(new Path2D(path))
  }
  for (let y = -203; y < 99; y += 80) {
    for (let x = -128; x <= 128; x += 64) {
      sprig(x, y, damask)
      sprig(x + 32, y + 40, damask)
    }
  }
  for (const s of [-1, 1]) {
    g.save()
    g.scale(s, 1)
    if (bodice) {
      stroke(shade, 3, 'M0 99 Q93 47 0 -18 Q-80 -66 0 -120 Q108 -172 0 -221')
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 6; j++) leaf(0, 90 - i * 108 - j * 14, 0.45 + j * 0.17, 8, 31, silk)
      }
      g.restore()
      continue
    }
    // The smaller sprays sit in the valleys between peacock fans.
    stroke(shade, 6, 'M3 49 C94 54 58 -87 103 -87 S122 -46 106 -51 Q96 -54 104 -67')
    stroke(gold, 2.3, 'M3 49 C94 54 58 -87 103 -87 S122 -46 106 -51 Q96 -54 104 -67')
    bead(104, -67, 4, gold)
    for (let j = 0; j < 5; j++) {
      leaf(50 + 8 * j, 31 - j * 16, 1.26, 8, 38 - j * 3, silk)
      leaf(50 + 8 * j, 31 - j * 16, 1.3, 3, 28 - j * 3, gold)
    }
    bead(125, 26, 12, shade)
    for (let j = 0; j <= 6; j++) leaf(128, 26, (-j * Math.PI) / 6, 6, 23, gold)
    bead(128, 26, 8.5, silk)
    bead(128, 26, 4, thread)
    for (let j = 0; j < 4; j++) leaf(71 + 6 * j, -28 - j * 14, -0.59, 7, 28, damask)
    for (let j = 0; j < 6; j++) leaf(0, -53, 0.26 * j, 8, 57 - j * 5, j % 2 ? silk : gold)
    for (let j = 0; j < 9; j++)
      bead(
        62 * Math.sin((j * Math.PI) / 9),
        -59 - 66 * Math.cos((j * Math.PI) / 9),
        2.6,
        j % 2 ? silk : gold,
      )
    g.restore()
  }
  if (!bodice) {
    g.fillStyle = shade
    g.beginPath()
    g.ellipse(0, 0, 53, 53, 0, 0, Math.PI * 2)
    g.fill()
    bead(0, 0, 47, ground)
    for (let j = 0; j < 16; j++) {
      const a = (j * Math.PI) / 8
      leaf(0, 0, a, 7, j % 2 ? 37 : 44, j % 2 ? silk : gold)
      bead(Math.cos(a) * 49, Math.sin(a) * 49, 2, thread)
    }
    bead(0, 0, 16, shade)
    bead(0, 0, 12, gold)
    bead(0, 0, 8, silk)
    bead(0, 0, 4, thread)
    for (const [r, width, color] of [
      [55, 5, shade],
      [55, 2.9, gold],
      [54.4, 1, thread],
    ]) {
      g.beginPath()
      g.arc(0, 0, r, 0, 2 * Math.PI)
      g.lineWidth = width
      g.strokeStyle = color
      g.stroke()
    }
    g.fillStyle = shade
    g.fillRect(-128, 57, 256, 42)
    g.fillStyle = gold
    for (let y of [57, 60, 84, 89]) g.fillRect(-128, y, 256, y === 89 ? 1 : 3)
    g.fillStyle = thread
    g.fillRect(-128, 58, 256, 1.2)
    for (let x = -128; x < 128; x += 16) {
      leaf(x, 80, 0.88, 4, 19, gold)
      bead(x + 2, 69, 2.5, silk)
    }
  }
  // Warp, weft and the stray bright fibre. Tile continuously around the hem.
  const data = g.getImageData(0, 0, 512, 640)
  let seed = 3193
  for (let i = 0; i < data.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const x = (i >> 2) & 511,
      y = i >> 11
    const k = 1 + 0.25 * (seed / 4294967296 - 0.5) + 0.077 * Math.sin(((x + 2 * y) * Math.PI) / 4)
    for (let j = i; j < i + 3; j++) data.data[j] *= k
  }
  g.putImageData(data, 0, 0)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  map.wrapS = T.RepeatWrapping
  map.repeat.x = bodice ? 18 : 24
  if (bodice) {
    map.wrapT = T.RepeatWrapping
    map.repeat.y = 5
    map.offset.x = 0.5
  }
  const cloth = new T.MeshPhysicalMaterial({
    map,
    side: T.DoubleSide,
    roughness: 0.62,
    metalness: 0.04,
    sheen: 0.42,
    sheenColor: 0x9f1a38,
    sheenRoughness: 0.68,
    bumpMap: map,
    bumpScale: 0.00053,
  })
  // The green channel isolates the spun metal from the carmine ground.
  cloth.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float spun = smoothstep(.038,.18,sampledDiffuseColor.g);
        roughnessFactor = mix(roughnessFactor,.345,spun);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor += .51 * spun;',
      )
  }
  return cloth
}
