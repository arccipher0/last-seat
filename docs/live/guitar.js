// Concert instrument. Dimensions in metres, origin at the sound hole.
// Local +Y runs to the nut. The first string in the arrays is the wound low E.
import * as T from '../vendor/three.module.min.js'
import { winding, peghead } from './headstock.js'
import { back as rosewoodBack, ribs } from './rosewood.js'
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js'
const tau = 2 * Math.PI,
  vec = (...v) => new T.Vector3(...v)
import {
  stringX,
  fretY,
  actionZ,
  soundingZ,
  stringRadius,
  wireFloor,
  halfWidth,
  crownZ,
  boardZ,
  nutZ,
  saddleZ,
  nutY,
  saddleY,
  boardEnd,
  sections,
} from './action.js'
export { stringX, fretY }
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
export function shell(scale = 1) {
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
// The theatre shadow map cannot resolve a sub-millimetre lift. Work in
// instrument space, using the same moving spheres as the ten-digit rig.
// The index casts a longer footprint only as the barré rolls down.
function contactLight() {
  const pads = Array.from({ length: 9 }, () => new T.Vector4(0, 0, 1, 0))
  const barre = { value: 0 }
  return {
    place(matrices, spread) {
      for (let i = 0; i < 9; i++) {
        const n = i * 16
        pads[i].set(
          matrices[n + 12],
          matrices[n + 13],
          matrices[n + 14],
          Math.hypot(matrices[n], matrices[n + 1], matrices[n + 2]),
        )
      }
      barre.value = spread
    },
    apply(material, kind) {
      const prev = material.onBeforeCompile
      material.customProgramCacheKey = () => 'overtones-' + kind
      material.onBeforeCompile = (shader, renderer) => {
        prev.call(material, shader, renderer)
        shader.uniforms.pads = { value: pads }
        shader.uniforms.barre = barre
        shader.vertexShader =
          'varying vec3 onGuitar;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n onGuitar=position;',
          )
        shader.fragmentShader =
          `
          varying vec3 onGuitar;
          uniform vec4 pads[9];
          uniform float barre;
          float underPad(vec4 pad,float span) {
            vec3 d=onGuitar-pad.xyz;
            d.x-=clamp(d.x,0.,span);
            float h=max(0.,-d.z-pad.w);
            vec2 xy=d.xy-vec2(.34,-.15)*(h+.002);
            float r=pad.w*1.34+h*.67;
            return (1.-smoothstep(.09,2.5,dot(xy,xy)/(r*r+.000001)))*.78/(1.+h*115.);
          }
        ` +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
          float shelter=0.;
          if(onGuitar.y>.061) {
            shelter=underPad(pads[5],barre);
            for(int i=6;i<9;i++) shelter=max(shelter,underPad(pads[i],0.));
          } else {
            for(int i=0;i<5;i++) shelter=max(shelter,underPad(pads[i],0.));
          }
          outgoingLight*=1.-shelter*vec3(.94,.99,1.02);
          #include <opaque_fragment>
        `,
          )
      }
    },
  }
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
    rose = mat(0x572116, 0.377),
    black = mat(0x110808, 0.64)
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
  ribs(put, shell())
  // Matte lining inside the sound box, an arched pair of boards outside.
  put(new T.ShapeGeometry(shell(), 30), black, 0, 0, -0.0955)
  rosewoodBack(put, shell())
  trim(1, -0.0016, 0.002, ebony)
  trim(0.989, 0, 0.00085, pearl)
  trim(0.974, 0.0001, 0.00062, rose)
  trim(0.964, 0.00008, 0.00042, rose)
  trim(1, -0.096, 0.0018, ebony)
  const mosaic = mat(0xffffff, 0.37)
  mosaic.map = inlay()
  put(new T.RingGeometry(0.043, 0.064, 192), mosaic, 0, 0, 0.00021)
  for (const r of [0.0432, 0.0462, 0.061, 0.0643])
    put(new T.TorusGeometry(r, 0.00041, 6, 136), gold, 0, 0, 0.0003)
  // label within the dark interior and treble bars
  const tag = mat(0xfff2ce, 0.97)
  tag.map = label()
  put(new T.CircleGeometry(0.045, 80).scale(1, 0.63, 1).rotateZ(Math.PI / 2), tag, 0, 0, -0.0952)

  box(0, 0.054, -0.01, 0.205, 0.009, 0.018, rose)
  // Neck, heel, nut and crowned frets
  // D profile, with a flat gluing surface under the tapered ebony.
  const neck = new T.CylinderGeometry(1, 1, 0.337, 48)
  const back = neck.attributes.position
  for (let i = 0; i < back.count; i++) {
    const w = halfWidth(back.getY(i) + 0.315) - 0.00015
    back.setX(i, back.getX(i) * w)
    back.setZ(i, back.getZ(i) > 0.001 ? 0.0091 : back.getZ(i) * w * 0.72)
  }
  neck.computeVertexNormals()
  put(neck, rose, 0, 0.315, -0.009)
  box(0, 0.15, -0.041, 0.044, 0.036, 0.086, rose)
  const board = new T.BoxGeometry(2, nutY - boardEnd, boardZ)
  board.translate(0, (nutY + boardEnd) / 2, boardZ / 2)
  const surface = board.attributes.position
  for (let i = 0; i < surface.count; i++)
    surface.setX(i, surface.getX(i) * halfWidth(surface.getY(i)))
  const fingerboard = mat(0x291719, 0.39)
  fingerboard.name = 'Ebony'
  // Small contact shadows are below the resolution of the stage light.
  // Let the varnish darken at the foot of each wire and under each course.
  const clearances = Array.from({ length: 6 }, () => new T.Vector2())
  fingerboard.onBeforeCompile = (shader) => {
    shader.uniforms.bearings = { value: clearances }
    shader.vertexShader =
      'varying vec3 timber; varying float flank;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n timber=position; flank=step(.9,abs(normal.x));',
      )
    shader.fragmentShader =
      'uniform vec2 bearings[6]; varying vec3 timber; varying float flank;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      // A flush maple purfling on either side. Convolve its actual width
      // with the screen footprint, even when a whole fret is a few pixels.
      float w=max(.000012,fwidth(timber.z));
      float d=abs(timber.z-.0023);
      float cover=clamp((.00036-d)/w+.5,0.,1.)-clamp((-.00036-d)/w+.5,0.,1.);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.638,.358),cover*flank);
      float cut=timber.x*4200.+sin(timber.y*28.+timber.x*67.)*.72;
      float fibre=0.16*sin(cut)+0.17*sin(cut*0.47)+0.23*cos(cut*.198);
      diffuseColor.rgb*=1.+fibre*(1.-smoothstep(.7,3.,fwidth(cut)));
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      float span=(timber.y+.173)/.65;
      float pitch=.0116-.0031*span;
      float nearest=clamp(floor(timber.x/pitch+3.),0.,5.);
      vec2 seat=bearings[int(nearest)];
      float contact=min(span/seat.x,(1.-span)/max(1.-seat.x,.001));
      float above=mix(.01625,.01202,span)-seat.y*contact-.01;
      float dist=abs(timber.x-pitch*(nearest-2.5)-.18*above);
      float width=.00052+.32*above;
      float floorShadow=exp(-dist*dist/(width*width))*(.52-46.*above);
      float index=-12.*log2(span);
      float wire=abs(index-clamp(floor(index+.5),1.,19.))*span*.03755;
      float foot=1.-smoothstep(.00044,.0021,wire);
      float keep=1.-smoothstep(.00035,.003,fwidth(timber.x)+fwidth(timber.y));
      outgoingLight*=1.-keep*(floorShadow+.44*foot);
      #include <opaque_fragment>
    `,
        )
  }
  put(board, fingerboard)
  // Sloped bone behind the bearing edges leaves room for the break angle.
  function bearing(y, height, width, depth, fall, bottom) {
    const g = new T.BoxGeometry(width, Math.abs(depth), height - bottom)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) * depth > 0 && p.getZ(i) > 0) p.setZ(i, p.getZ(i) - fall)
    g.computeVertexNormals()
    put(g, pearl, 0, y + depth / 2, (height + bottom) / 2)
  }
  bearing(nutY, nutZ, 0.052, 0.0032, 0.00138, 0)
  silver.name = 'Fret wire'
  for (let n = 1; n <= 19; n++) {
    const y = fretY(n),
      w = halfWidth(y) - 0.00083,
      r = 0.00089
    rod([-w, y, crownZ - r], [w, y, crownZ - r], r, silver, 16)
    for (const side of [-1, 1]) put(new T.SphereGeometry(r, 12, 8), silver, side * w, y, crownZ - r)
    if ([5, 7, 9, 12, 15, 17].includes(n)) {
      const m = (y + fretY(n - 1)) / 2
      for (const h of n === 12 ? [0.0049, 0.008] : [0.0064])
        rod([-halfWidth(m) - 0.00012, m, h], [-halfWidth(m) + 0.00012, m, h], 0.001, pearl, 16)
    }
  }
  box(0, -0.175, 0.0027, 0.184, 0.026, 0.0055, rose)
  box(0, -0.173, 0.007, 0.079, 0.024, 0.009, ebony)
  bearing(saddleY, saddleZ, 0.076, -0.002, 0.0006, 0.009)
  box(0, -0.182, 0.011, 0.077, 0.007, 0.003, pearl)
  for (let i = -5; i <= 5; i++) box(i * 0.006, -0.182, 0.013, 0.0031, 0.0032, 0.0005, rose)
  for (const a of [-1, 1]) coin(a * 0.08, -0.175, 0.0057, 0.0025, pearl)
  peghead(put, rod, { pearl, gold, ebony })
  for (let s = 0; s < 6; s++) {
    const x = stringX(s, -0.173),
      r = stringRadius(s)
    const c = s < 3 ? gold : pearl
    wire(
      [
        [x, saddleY, saddleZ + r],
        [x, saddleY - 0.002, saddleZ + r - 0.00047],
        [x, -0.179, 0.0134],
        [x - 0.001, -0.184, 0.014],
        [x + 0.0018, -0.181, 0.014],
        [x + 0.003, -0.185, 0.009],
        [x + 0.004, -0.188, 0.008],
      ],
      r,
      c,
    )
    const { start, coil } = winding(s)
    rod(start, coil.getPoint(0).toArray(), r, c)
    put(new T.TubeGeometry(coil, 66, r, 7), c)
  }
  for (const [m, geos] of parts) {
    const merged = mergeGeometries(geos, false)
    const mesh = new T.Mesh(merged, m)
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
  }
  const shade = contactLight()
  root.userData.padShadows = shade.place
  shade.apply(fingerboard, 'ebony')
  shade.apply(silver, 'crown')
  shade.apply(cedar, 'cedar')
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
    shade.apply(m, i < 3 ? 'wound' : 'plain')
    const radius = stringRadius(i)
    const geo = new T.CylinderGeometry(radius, radius, nutY - saddleY, 8, sections.length - 1, true)
    const base = geo.attributes.position.clone()
    for (let j = 0; j < geo.attributes.uv.count; j++)
      geo.attributes.uv.setY(j, (sections[Math.floor(j / 9)] - saddleY) / (nutY - saddleY))
    geo.attributes.position.setUsage(T.DynamicDrawUsage)
    geo.attributes.normal.setUsage(T.DynamicDrawUsage)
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
  const partials = new Float32Array(6),
    xs = new Float64Array(sections.length),
    zs = new Float64Array(sections.length)
  root.userData.animate = (events, now, playing, manual, guide, pull) => {
    const { contacts = [], stops = [], releases = [], damping } = root.userData
    for (let s = 0; s < 6; s++) {
      const { mesh, base, m } = strings[s],
        pos = mesh.geometry.attributes.position
      const own = manual?.manual?.[s],
        hit = manual ? own : events[s]
      const t = hit ? Math.max(0, (manual ? manual.wall : now) - hit.t) : 20
      const grip = stops.filter((p) => p?.s === s)
      const pressed = grip[0]
      const fret = pressed?.f ?? 0
      const pressure = fret ? (pressed?.pressure ?? 1) : 0
      const end = fretY(fret)
      clearances[s].set(
        (end - saddleY) / (nutY - saddleY),
        actionZ(s, end) - soundingZ(s, end, grip),
      )
      const decay =
        hit && (manual || playing) && (hit.f ?? 0) === fret
          ? Math.exp(-t * (4.7 + 0.4 * s)) * (damping?.[s] ?? 1) * (fret ? pressure : 1)
          : 0
      const v = decay * (hit?.v ?? 0.8)
      const hand = manual ? null : contacts.find((p) => p?.s === s)
      const release = !manual && releases[s]?.t === hit?.t ? releases[s] : null
      const hold = pull?.[s] ?? hand
      const contact = T.MathUtils.clamp(
        hold?.y ?? own?.y ?? release?.y ?? (manual ? 0.006 : -0.046),
        -0.172,
        end - 0.001,
      )
      const nominal = stringX(s, contact)
      const dx = hold ? (hand ? hand.x - nominal : hold.strength) : 0
      const rest = soundingZ(s, contact, grip)
      const dz = hand ? hand.z - rest : 0
      coords.setXYZ(s, nominal + dx, contact, rest + stringRadius(s) + dz)
      m.color.setHex(guide >= 0 && s !== guide ? 0x896746 : s < 3 ? 0xf5cc96 : 0xffefdb)
      m.emissive.setHex(guide === s ? 0xff6812 : 0xffb23d)
      m.emissiveIntensity = (guide === s ? 4.3 : 0.034) + v * (manual ? 2 : 0.43)
      shine.setX(s, (manual ? v * 2.6 : v * 0.16) + (s === guide ? 1.24 : 0))
      const still = !hold && v < 0.0007 && grip.length <= 1
      if (still && mesh.userData.still && mesh.userData.f === fret && mesh.userData.p === pressure)
        continue
      Object.assign(mesh.userData, { still, f: fret, p: pressure })
      const L = end + 0.173,
        at = (contact + 0.173) / L
      const initial = own?.bend ?? (release ? release.x - nominal : (s < 3 ? 1 : -1) * 0.0025)
      // Both axes start at the last finger displacement. Blend out the
      // missing high modes at the apex over the first few milliseconds.
      const onset = T.MathUtils.smoothstep(t, 0, 0.009)
      const vertical = release ? release.z - actionZ(s, contact, fret, 1) : initial * 0.13
      const phase = t * 2 * Math.PI * (7.4 + 0.59 * s + 0.128 * fret)
      for (let k = 1; k <= partials.length; k++) {
        const omega = k * Math.PI
        partials[k - 1] =
          (2 * decay * Math.sin(omega * at) * Math.cos(phase * k) * Math.exp(-k * k * t * 0.87)) /
          (at * (1 - at) * omega ** 2)
      }
      for (let j = 0; j < sections.length; j++) {
        const y = sections[j],
          u = Math.min(1, (y + 0.173) / L)
        const tent = Math.max(0, Math.min(u / at, (1 - u) / (1 - at)))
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
        if (!hold && v > 0.0007) displacement = tent * (1 - onset) + onset * displacement
        xs[j] = stringX(s, y) + dx * tent + displacement * initial
        zs[j] = Math.max(wireFloor(s), soundingZ(s, y, grip) + dz * tent + displacement * vertical)
      }
      // The specular line turns with the bend. The seam shares its normal.
      const normal = mesh.geometry.attributes.normal,
        r = stringRadius(s)
      for (let j = 0; j < sections.length; j++) {
        const lo = Math.max(0, j - 1),
          hi = Math.min(sections.length - 1, j + 1)
        const dy = sections[hi] - sections[lo],
          tx = (xs[hi] - xs[lo]) / dy,
          tz = (zs[hi] - zs[lo]) / dy
        for (let i = j * 9; i < j * 9 + 9; i++) {
          const x = base.getX(i),
            z = base.getZ(i)
          pos.setXYZ(i, xs[j] + x, sections[j], zs[j] + z)
          const ny = -(x * tx + z * tz),
            inv = 1 / Math.sqrt(r * r + ny * ny)
          normal.setXYZ(i, x * inv, ny * inv, z * inv)
        }
      }
      normal.needsUpdate = true
      pos.needsUpdate = true
    }
    coords.needsUpdate = shine.needsUpdate = true
  }
  root.userData.animate([], 0, false, null, -1, null)
  return root
}
