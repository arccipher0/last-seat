// Concert instrument. Dimensions in metres, origin at the sound hole.
// Local +Y runs to the nut. The first string in the arrays is the wound low E.
import * as T from '../vendor/three.module.min.js'
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js'
const tau = 2 * Math.PI,
  vec = (...v) => new T.Vector3(...v)
export const stringX = (s, y) => (s - 2.5) * (0.0116 - (0.0031 * (y + 0.173)) / 0.65)
export const fretY = (n) => -0.173 + 0.65 * 2 ** (-n / 12)
function lacquer() {
  const c = document.createElement('canvas')
  c.width = 1536
  c.height = 1024
  const g = c.getContext('2d'),
    px = g.createImageData(c.width, c.height)
  let seed = 815
  const rand = () => (seed = Math.imul(48271, seed) >>> 0) / 4294967296
  const stripes = Array.from({ length: 768 }, () => rand() - 0.5)
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++) {
      const j = 4 * (y * c.width + x),
        d = Math.abs(x - 768),
        s = d + 0.002 * y + 0.64 * Math.sin(d * 0.014 + y * 0.005)
      const bend = Math.sin(d * 0.02 + y * 0.004)
      const grain =
        0.029 * Math.sin(s * 1.37 + bend) +
        0.012 * Math.sin(s * 0.33 + 0.45 * Math.sin(s * 0.19)) +
        0.017 * Math.sin(s * 0.087 + 1.74 * bend) +
        0.121 * stripes[~~s % 768] +
        0.044 * rand() -
        0.022 +
        0.035 * bend
      const sun = 1 - 0.164 * ((d / 768) ** 2 + ((y - 500) / 520) ** 2)
      const v = sun + grain - (d < 1 ? 0.22 : 0)
      px.data[j] = 219 * v
      px.data[j + 1] = 135 * v * v
      px.data[j + 2] = 62 * v * v
      px.data[j + 3] = 255
    }
  g.putImageData(px, 0, 0)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}
function inlay() {
  const c = document.createElement('canvas')
  c.width = c.height = 1536
  const g = c.getContext('2d')
  g.translate(768, 768)
  const band = (r, w, color) => {
    g.strokeStyle = color
    g.lineWidth = w
    g.beginPath()
    g.arc(0, 0, r, 0, tau)
    g.stroke()
  }
  const gold = '#e1a45b',
    cream = '#fff0b8',
    black = '#29120e',
    red = '#8e2516'
  g.fillStyle = black
  g.fillRect(-768, -768, 1536, 1536)
  for (const r of [523, 535, 551, 559, 596, 602, 718, 724, 758])
    band(r, r === 535 ? 10 : 4, r % 3 === 0 ? cream : gold)
  for (const r of [571, 739]) {
    band(r, 13, red)
    for (let i = 0; i < 336; i++) {
      g.save()
      g.rotate((i * tau) / 336)
      g.translate(0, r)
      g.rotate(0.78)
      g.fillStyle = i % 2 ? cream : black
      g.fillRect(-5, -5, 10, 10)
      g.restore()
    }
  }
  for (let i = 0; i < 48; i++) {
    g.save()
    g.rotate((i * tau) / 48)
    g.translate(0, 660)
    for (let j = 0; j < 8; j++) {
      g.rotate(tau / 8)
      g.beginPath()
      g.moveTo(0, 4)
      g.quadraticCurveTo(22, 19, 0, j % 2 ? 38 : 46)
      g.quadraticCurveTo(-22, 19, 0, 4)
      g.fillStyle = j % 2 ? cream : red
      g.fill()
      g.lineWidth = 2
      g.strokeStyle = gold
      g.stroke()
    }
    g.fillStyle = cream
    g.beginPath()
    g.arc(0, 0, 7, 0, tau)
    g.fill()
    g.restore()
  }
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}
function label() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 640
  const g = c.getContext('2d')
  const paper = g.createRadialGradient(500, 310, 25, 490, 310, 580)
  paper.addColorStop(0, '#b38b55')
  paper.addColorStop(1, '#633515')
  g.fillStyle = paper
  g.fillRect(0, 0, c.width, c.height)
  g.translate(512, 320)
  g.strokeStyle = '#38180c'
  g.fillStyle = '#33180d'
  for (const [x, y, w] of [
    [494, 305, 4],
    [481, 292, 2],
    [444, 260, 6],
    [434, 252, 2],
  ]) {
    g.beginPath()
    g.ellipse(0, 0, x, y, 0, 0, tau)
    g.lineWidth = w
    g.stroke()
  }
  for (let i = 0; i < 180; i++) {
    const a = (i * tau) / 180,
      x = Math.cos(a),
      y = Math.sin(a)
    g.save()
    g.translate(462 * x, 276 * y)
    g.rotate(a + Math.PI / 4)
    g.fillRect(-5, -5, 10, 10)
    g.restore()
  }
  g.textAlign = 'center'
  for (const [name, font, y] of [
    ['L U M E N    •    M A D R I D', '25px Georgia', -74],
    ['La Última', 'italic 99px Georgia', 35],
    ['G U I T A R R A S    D E    C O N C I E R T O', '19px Georgia', 98],
    ['Nº   1 8 1    —    2 0 2 7', '24px Georgia', 166],
  ]) {
    g.font = font
    g.fillText(name, 0, y)
  }
  for (let i = -7; i <= 7; i++) {
    g.save()
    g.translate(0, -108)
    g.rotate(i * 0.18)
    g.beginPath()
    g.moveTo(0, -8)
    g.lineTo(0, -98 + Math.abs(i) * 6)
    g.lineWidth = 5
    g.stroke()
    g.restore()
  }
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  return t
}
function shell(scale = 1) {
  const s = new T.Shape()
  const m = (x, y) => [x * scale, (y - 0.243) * scale - 0.091]
  s.moveTo(...m(0, 0))
  const path = [
    [
      [0.122, 0],
      [0.184, 0.044],
      [0.184, 0.139],
    ],
    [
      [0.184, 0.217],
      [0.11, 0.25],
      [0.112, 0.295],
    ],
    [
      [0.114, 0.337],
      [0.141, 0.345],
      [0.141, 0.394],
    ],
    [
      [0.141, 0.456],
      [0.1, 0.486],
      [0, 0.486],
    ],
  ]
  let last = [0, 0],
    back = []
  for (const [a, b, d] of path) {
    s.bezierCurveTo(...m(...a), ...m(...b), ...m(...d))
    back.unshift([b, a, last])
    last = d
  }
  for (const [a, b, d] of back) {
    const f = ([x, y]) => m(-x, y)
    s.bezierCurveTo(...f(a), ...f(b), ...f(d))
  }
  return s
}
export function createGuitar() {
  const root = new T.Group()
  root.name = 'Vihuela · 650 mm'
  root.position.set(-0.075, 1.625, 0.15)
  root.rotation.z = -1.15
  const mat = (color, r = 0.35, metalness = 0) =>
    new T.MeshStandardMaterial({ color, roughness: r, metalness, side: T.DoubleSide })
  const cedar = new T.MeshPhysicalMaterial({
    map: lacquer(),
    roughness: 0.36,
    clearcoat: 1,
    clearcoatRoughness: 0.21,
  })
  // Convex shellac catches a narrow reflected strip of the overhead silk.
  cedar.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec2 p=vMapUv-.5;
      vec3 r=reflect(-normalize(vViewPosition),normal);
      vec3 ray=inverseTransformDirection(r,viewMatrix);
      float strip=ray.x+1.32*p.x-.15*p.y+.086*sin(p.y*4.8)-.23;
      float soft=exp(-abs(strip)*11.)*(.27+.73*smoothstep(-.21,.36,p.x));
      float line=exp(-abs(strip)*67.);
      outgoingLight+=vec3(.91,.73,.54)*(.21*soft+.14*line)*smoothstep(-.5,.31,ray.z);
      #include <opaque_fragment>
    `,
    )
  }
  const ebony = mat(0x1b1010, 0.28),
    gold = mat(0xffbe60, 0.25, 0.8),
    pearl = mat(0xffe5b4, 0.32),
    silver = mat(0xd5c7ab, 0.28, 0.74),
    rose = mat(0x572116, 0.26),
    black = mat(0x110808, 0.64)
  const side = new T.MeshPhysicalMaterial({
    color: 0x57190e,
    roughness: 0.29,
    clearcoat: 1,
    clearcoatRoughness: 0.23,
    side: T.DoubleSide,
  })
  const parts = new Map()
  function put(geo, m, x = 0, y = 0, z = 0, angle = 0) {
    if (!parts.has(m)) parts.set(m, [])
    let g = geo.index ? geo.toNonIndexed() : geo
    g.rotateZ(angle)
    g.translate(x, y, z)
    parts.get(m).push(g)
  }
  const box = (x, y, z, a, b, c, m = ebony) => put(new T.BoxGeometry(a, b, c), m, x, y, z)
  const wire = (points, r, m, n = 6) => {
    const path = new T.CatmullRomCurve3(points.map((p) => vec(...p)))
    put(new T.TubeGeometry(path, Math.max(points.length, 10), r, n), m)
  }
  const rod = (a, b, r, m, n = 10) => {
    let v = vec(...b).sub(vec(...a))
    const geo = new T.CylinderGeometry(r, r, v.length(), n)
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), v.normalize()))
    put(geo, m, ...a.map((x, i) => (x + b[i]) * 0.5))
  }
  const coin = (x, y, z, r, m) =>
    put(new T.CylinderGeometry(r, r, 0.00045, 16).rotateX(1.571), m, x, y, z)
  const trim = (sc, z, r, m) => {
    const points = shell(sc)
      .getPoints(27)
      .map((p) => vec(p.x, p.y, z))
    points.pop()
    put(new T.TubeGeometry(new T.CatmullRomCurve3(points, true), 256, r, 6, true), m)
  }
  const sound = shell()
  const opening = new T.Path()
  opening.absarc(0, 0, 0.043, 0, tau, false)
  sound.holes.push(opening)
  const face = new T.ShapeGeometry(sound, 52)
  const uv = face.attributes.uv
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, 0.5 + uv.getX(i) / 0.372, (uv.getY(i) + 0.336) / 0.49)
  put(face, cedar)
  put(
    new T.CylinderGeometry(0.043, 0.043, 0.004, 96, 1, true).rotateX(Math.PI / 2),
    rose,
    0,
    0,
    -0.002,
  )
  const rim = shell()
  let wall = new T.ExtrudeGeometry(rim, {
    depth: 0.094,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.0015,
    bevelThickness: 0.0015,
    curveSegments: 23,
  })
  wall.clearGroups()
  const pos = wall.attributes.position
  const strip = new T.BufferGeometry(),
    buf = []
  for (let i = 0; i < pos.count; i += 3) {
    if (Math.abs(pos.getZ(i) - pos.getZ(i + 1)) + Math.abs(pos.getZ(i) - pos.getZ(i + 2)) > 1e-7)
      for (let j = i; j < i + 3; j++) buf.push(pos.getX(j), pos.getY(j), pos.getZ(j))
  }
  strip.setAttribute('position', new T.Float32BufferAttribute(buf, 3))
  strip.setAttribute('uv', new T.BufferAttribute(new Float32Array((buf.length * 2) / 3), 2))
  strip.computeVertexNormals()
  put(strip, side, 0, 0, -0.096)
  put(new T.ShapeGeometry(shell(), 30), black, 0, 0, -0.0975)
  trim(1, -0.0016, 0.002, ebony)
  trim(0.989, 0, 0.00085, pearl)
  trim(0.974, 0.0001, 0.00062, rose)
  trim(0.964, 0.00008, 0.00042, rose)
  trim(1, -0.096, 0.0018, ebony)
  trim(1.004, -0.005, 0.00083, gold)
  for (const x of [-1, 1])
    wire(
      [
        [0, -0.334, -0.002],
        [x * 0.005, -0.334, -0.035],
        [x * 0.005, -0.334, -0.095],
      ],
      0.0006,
      pearl,
    )
  const mosaic = mat(0xffffff, 0.37)
  mosaic.map = inlay()
  put(new T.RingGeometry(0.043, 0.064, 192), mosaic, 0, 0, 0.00021)
  for (const r of [0.0432, 0.0462, 0.061, 0.0643])
    put(new T.TorusGeometry(r, 0.00041, 6, 136), gold, 0, 0, 0.0003)
  // label within the dark interior and treble bars
  const tag = mat(0xfff2ce, 0.97)
  tag.map = label()
  put(new T.CircleGeometry(0.045, 80).scale(1, 0.63, 1).rotateZ(Math.PI / 2), tag, 0, 0, -0.096)

  box(0, 0.054, -0.01, 0.205, 0.009, 0.018, rose)
  // Neck, heel, nut and crowned frets
  const neck = new T.CylinderGeometry(0.025, 0.031, 0.337, 24).scale(1, 1, 0.72)
  put(neck, rose, 0, 0.315, -0.009)
  box(0, 0.15, -0.041, 0.044, 0.036, 0.086, rose)
  box(0, 0.27, 0.005, 0.056, 0.414, 0.01)
  box(0, 0.478, 0.011, 0.052, 0.004, 0.01, pearl)
  for (let n = 1; n <= 19; n++) {
    const y = fretY(n)
    rod([-0.0279, y, 0.0102], [0.0279, y, 0.0102], 0.00099, silver, 10)
    if ([5, 7, 9, 12, 15, 17].includes(n))
      rod([-0.0282, y + 0.009, 0.006], [-0.0278, y + 0.009, 0.006], 0.0011, pearl)
  }
  box(0, -0.175, 0.0027, 0.184, 0.026, 0.0055, rose)
  box(0, -0.173, 0.007, 0.079, 0.024, 0.009, ebony)
  box(0, -0.173, 0.012, 0.076, 0.0024, 0.007, pearl)
  box(0, -0.182, 0.011, 0.077, 0.007, 0.003, pearl)
  for (let i = -5; i <= 5; i++) box(i * 0.006, -0.182, 0.013, 0.0031, 0.0032, 0.0005, rose)
  for (const a of [-1, 1]) coin(a * 0.08, -0.175, 0.0057, 0.0025, pearl)
  // Slotted head, brass tuners, bridge knots.
  function head(u, v, h) {
    return [u, 0.479 + v, -0.002 + h - v * 0.185]
  }
  for (const x of [-0.026, 0, 0.026])
    put(new T.BoxGeometry(0.012, 0.152, 0.022).rotateX(-0.183), rose, ...head(x, 0.075, 0))
  for (const y of [0.012, 0.139])
    put(new T.BoxGeometry(0.064, 0.025, 0.022).rotateX(-0.183), rose, ...head(0, y, 0))
  for (const x of [-0.021, 0, 0.021])
    put(
      new T.CylinderGeometry(0.011, 0.011, 0.022, 18).rotateX(Math.PI / 2 - 0.183),
      rose,
      ...head(x, 0.15, 0),
    )
  for (const sign of [-1, 1]) {
    put(
      new T.BoxGeometry(0.003, 0.097, 0.016).rotateX(-0.183),
      gold,
      ...head(0.032 * sign, 0.078, 0),
    )
    for (const y of [0.043, 0.077, 0.111]) {
      rod(head(0.005 * sign, y, 0), head(0.035 * sign, y, 0), 0.0049, pearl)
      rod(head(0.034 * sign, y, 0), head(0.037 * sign, y, 0), 0.0077, gold, 20)
      rod(head(0.037 * sign, y, 0), head(0.038 * sign, y, 0), 0.003, ebony)
      rod(head(0.041 * sign, y, -0.025), head(0.041 * sign, y, 0.005), 0.002, gold)
      put(
        new T.SphereGeometry(0.008, 12, 10).scale(0.59, 1, 0.7),
        pearl,
        ...head(0.041 * sign, y, -0.026),
      )
    }
  }
  for (let s = 0; s < 6; s++) {
    const x = stringX(s, -0.173),
      r = 0.00054 - s * 0.000037,
      y = 0.043 + 0.034 * Math.min(s, 5 - s)
    const c = s < 3 ? gold : pearl
    wire(
      [
        [x, -0.173, 0.016],
        [x, -0.179, 0.012],
        [x - 0.001, -0.184, 0.013],
        [x + 0.0018, -0.181, 0.014],
        [x + 0.003, -0.185, 0.009],
        [x + 0.004, -0.188, 0.008],
      ],
      r,
      c,
    )
    const u = Math.sign(x) * 0.014
    rod([stringX(s, 0.477), 0.477, 0.016], head(u, y, 0.005), r, c)
    for (let j = 0; j < 6; j++)
      put(
        new T.TorusGeometry(0.00515, r, 5, 14).rotateY(1.571),
        c,
        ...head(u + (0.0025 - j * 0.001), y, 0),
      )
  }
  for (const [m, geos] of parts) {
    const merged = mergeGeometries(geos, false)
    const mesh = new T.Mesh(merged, m)
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
  }
  const strings = []
  for (let i = 0; i < 6; i++) {
    const m = mat(i < 3 ? 0xf1cc91 : 0xffead5, 0.28, 0.62)
    if (i < 3) {
      // Helical silver winding on the bass courses, band-limited at distance.
      m.onBeforeCompile = (shader) => {
        shader.vertexShader =
          'varying vec2 winding;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n winding=uv;',
          )
        shader.fragmentShader =
          'varying vec2 winding;\n' +
          shader.fragmentShader.replace(
            '#include <color_fragment>',
            `
        float w=winding.y*1750.+winding.x;
        float visible=1.-smoothstep(.13,.5,fwidth(w));
        diffuseColor.rgb*=1.-.53*visible*(.5+.5*cos(6.283*w));
      `,
          )
      }
    }
    const geo = new T.CylinderGeometry(
      0.00061 - i * 0.00005,
      0.00061 - i * 0.00005,
      0.65,
      7,
      144,
      true,
    )
    const base = geo.attributes.position.clone()
    geo.translate(0, 0.152, 0.016)
    const mesh = new T.Mesh(geo, m)
    mesh.frustumCulled = false
    root.add(mesh)
    strings.push({ mesh, base, m })
  }
  // A bead of light at the contact point. It travels with the string
  // in world space when the player moves the instrument.
  const flare = new T.BufferGeometry(),
    shine = new T.Float32BufferAttribute(new Float32Array(6), 1)
  const coords = new T.Float32BufferAttribute(new Float32Array(18), 3)
  flare.setAttribute('position', coords)
  flare.setAttribute('strength', shine)
  const glow = new T.Points(
    flare,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
    attribute float strength;varying float v;
    void main(){
      vec4 clip=projectionMatrix*modelViewMatrix*vec4(position,1.);
      gl_Position=clip;v=strength;
      gl_PointSize=min(128.,6.*projectionMatrix[1].y/clip.w);
    }`,
      fragmentShader: `
    varying float v;
    void main(){
      vec2 p=abs(gl_PointCoord-.5);
      float power=exp(-length(p)*12.)+.56*exp(-p.x*11.-p.y*110.)+.32*exp(-p.x*123.-p.y*14.);
      gl_FragColor=vec4(1.,.57,.12,power*v);
    }`,
    }),
  )
  glow.frustumCulled = false
  root.add(glow)
  root.userData.strings = strings
  // Standing waves on a plucked string. Project the actual triangular pull
  // onto the first six modes. Slow the oscillation for display, leaving attack,
  // travel to contact, effective length and decay on the performance clock.
  const partials = new Float32Array(6)
  root.userData.animate = (events, now, playing, manual, guide, pull) => {
    const { contacts = [], stops = [], releases = [] } = root.userData
    for (let s = 0; s < 6; s++) {
      const { mesh, base, m } = strings[s],
        pos = mesh.geometry.attributes.position
      const own = manual?.manual?.[s],
        hit = manual ? own : events[s]
      const t = hit ? Math.max(0, (manual ? manual.wall : now) - hit.t) : 20
      const pressed = stops.find((p) => p?.s === s)
      const fret = pressed?.f ?? (stops.length ? 0 : t < 0.32 ? hit?.f : 0) ?? 0
      const pressure = fret ? (pressed?.pressure ?? 1) : 0
      const end = fretY(fret)
      const v =
        hit && (manual || playing) && (!fret || hit.f === fret)
          ? (hit.v ?? 0.8) * Math.exp(-t * (4.7 + 0.4 * s))
          : 0
      const hand = manual ? null : contacts.find((p) => p?.s === s)
      const release = !manual && releases[s]?.t === hit?.t ? releases[s] : null
      const hold = pull?.s === s ? pull : hand
      const contact = T.MathUtils.clamp(
        hold?.y ?? own?.y ?? release?.y ?? (manual ? 0.006 : -0.046),
        -0.172,
        end - 0.001,
      )
      const nominal = stringX(s, contact)
      const dx = hold ? (hand ? hand.x - nominal : hold.strength) : 0
      const dz = hand ? hand.z - 0.016 : 0
      coords.setXYZ(s, nominal + dx, contact, 0.0172 + dz)
      m.color.setHex(guide >= 0 && s !== guide ? 0x896746 : s < 3 ? 0xf5cc96 : 0xffefdb)
      m.emissive.setHex(guide === s ? 0xff6812 : 0xffb23d)
      m.emissiveIntensity = (guide === s ? 4.3 : 0.034) + v * (manual ? 2 : 0.43)
      shine.setX(s, (manual ? v * 2.6 : v * 0.16) + (s === guide ? 1.24 : 0))
      const still = !hold && v < 0.0007
      if (still && mesh.userData.still && mesh.userData.f === fret && mesh.userData.p === pressure)
        continue
      Object.assign(mesh.userData, { still, f: fret, p: pressure })
      const L = end + 0.173,
        at = (contact + 0.173) / L
      const initial = own?.bend ?? (release ? release.x - nominal : (s < 3 ? 1 : -1) * 0.0025)
      const phase = t * 2 * Math.PI * (11.6 + 1.42 * s + 0.38 * fret)
      for (let k = 1; k <= partials.length; k++) {
        const omega = k * Math.PI
        partials[k - 1] =
          (2 *
            initial *
            v *
            Math.sin(omega * at) *
            Math.cos(phase * k) *
            Math.exp(-k * k * t * 0.87)) /
          (at * (1 - at) * omega ** 2)
      }
      for (let j = 0; j < pos.count; j += 8) {
        const y = base.getY(j) + 0.152,
          u = Math.min(1, (y + 0.173) / L)
        const tent = Math.max(0, Math.min(u / at, (1 - u) / (1 - at)))
        const drop = pressure * 0.0046 * Math.min(u, (0.477 - y) / Math.max(0.001, 0.477 - end))
        let displacement = 0
        if (v > 0.0007 && u < 1 && !hold) {
          const phaseU = u * Math.PI,
            step = 2 * Math.cos(phaseU)
          let a = 0,
            b = Math.sin(phaseU)
          for (const c of partials) {
            displacement += b * c
            const n = step * b - a
            a = b
            b = n
          }
        }
        const x = stringX(s, y) + dx * tent + displacement
        const z = 0.016 - drop + dz * tent + displacement * 0.13
        for (let i = j; i < j + 8; i++) pos.setXYZ(i, x + base.getX(i), y, z + base.getZ(i))
      }
      pos.needsUpdate = true
    }
    coords.needsUpdate = shine.needsUpdate = true
  }
  root.userData.animate([], 0, false, null, -1, null)
  return root
}
