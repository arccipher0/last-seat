// Lumen Hall. All geometry lives in metres. The static shell, drapes, furniture
// and balcony are indexed into a handful of batches in theatre coordinates.
import { rowSize, chairX } from '../room.js'
import * as T from '../vendor/three.module.min.js'
const { sin, cos, PI, pow, min, max, abs, hypot, exp } = Math
const tau = 2 * PI,
  lin = (a, b, t) => a + (b - a) * t
function atelier(root, clock, beats, reflection) {
  let v = [],
    col = [],
    f = [],
    params = []
  const cache = new Map()
  const pigment = (color) => {
    if (!cache.has(color)) cache.set(color, new T.Color(color).toArray())
    return cache.get(color)
  }
  const mat = (color, kind = 1, k = 1) => [...pigment(color).map((x) => x * k), kind]
  const shade = (m, k) => [m[0] * k, m[1] * k, m[2] * k, m[3]]
  const gold = mat(0xd09554, 2),
    bright = mat(0xffd794, 2),
    bronze = mat(0x926037, 2),
    ebony = mat(0x1a0e13),
    red = mat(0x841a23, 0),
    light = mat(0xffce87, 3, 5)
  function point(p, m, k) {
    v.push(p[0], p[1], p[2])
    col.push(m[0], m[1], m[2])
    params.push(m[3], k)
  }
  function patch(a, b, fn, m, illum = null) {
    let off = v.length / 3
    for (let j = 0; j <= b; j++)
      for (let i = 0; i <= a; i++) {
        const u = i / a,
          w = j / b,
          p = fn(u, w)
        point(p, m, illum ? illum(u, w, p) : 1)
        if (i < a && j < b) {
          const q = off + j * (a + 1) + i
          f.push(q, q + 1, q + a + 2, q, q + a + 2, q + a + 1)
        }
      }
  }
  function box(x, y, z, w, h, d, m, rot = 0) {
    const ct = cos(rot),
      st = sin(rot)
    const pos = (u, v, t) => [x + w * u * ct + d * t * st, y + h * v, z - w * u * st + d * t * ct]
    for (const side of [-0.5, 0.5]) {
      patch(1, 1, (a, b) => pos(a - 0.5, b - 0.5, side), m)
      patch(1, 1, (a, b) => pos(side, a - 0.5, b - 0.5), m)
      patch(1, 1, (a, b) => pos(a - 0.5, side, b - 0.5), m)
    }
  }
  function arc(n, fn, r, m, sides = 6) {
    let last = [0, 0, 0],
      A,
      B,
      C
    patch(
      sides,
      n,
      (u, t) => {
        if (!u) {
          C = fn(t)
          const P = fn(max(0, t - 0.002)),
            Q = fn(min(1, t + 0.002))
          const dx = Q[0] - P[0],
            dy = Q[1] - P[1],
            dz = Q[2] - P[2],
            l = hypot(dx, dy, dz) || 1
          let x = dx / l,
            y = dy / l,
            z = dz / l
          if (t === 0) last = abs(z) > 0.94 ? [0, 1, 0] : [0, 0, 1]
          const dot = x * last[0] + y * last[1] + z * last[2]
          let ax = last[0] - x * dot,
            ay = last[1] - y * dot,
            az = last[2] - z * dot
          const w = hypot(ax, ay, az) || 1
          A = last = [ax / w, ay / w, az / w]
          B = [y * A[2] - z * A[1], z * A[0] - x * A[2], x * A[1] - y * A[0]]
        }
        const radius = typeof r === 'function' ? r(t) : r
        return C.map((x, i) => x + radius * (A[i] * cos(u * tau) + B[i] * sin(u * tau)))
      },
      m,
    )
  }
  function bead(x, y, z, w, h, d, m, n = 8, k = 5) {
    patch(
      n,
      k,
      (u, t) => [
        x + w * sin(t * PI) * cos(tau * u),
        y - h * cos(PI * t),
        z + d * sin(PI * t) * sin(u * tau),
      ],
      m,
    )
  }
  const shader = new T.ShaderMaterial({
    uniforms: { time: clock, power: beats, radiance: { value: reflection } },
    side: T.DoubleSide,
    vertexShader: `
   uniform float radiance[8];
   attribute vec3 pigment;
   attribute vec2 surface;
   varying vec3 C,N,W;
   varying float kind;
   void main(){
     vec4 pos=modelMatrix*vec4(position,1.);
     N=mat3(modelMatrix)*normal;W=pos.xyz;
     kind=surface.x;C=pigment*surface.y;
     // Small delayed glints travelling up the folds of the acoustic shell.
     if (position.z < -2.62) {
       float d=length(vec2(position.x,.88*(position.y-.85)));
       float layer=clamp((d-1.51)*4.1,0.,6.99);
       int band=int(layer);
       float glow=mix(radiance[band],radiance[band+1],fract(layer));
       C*=1.+vec3(.28,.235,.19)*glow*(kind>2.5?2.2:1.);
     }
     gl_Position=projectionMatrix*viewMatrix*pos;
   }`,
    fragmentShader: `
   uniform float time,power;
   varying vec3 C,N,W;
   varying float kind;
   float wave(float phase){
     return sin(phase)*(1.-smoothstep(.77,2.75,fwidth(phase)));
   }
   // Filter narrow highlights over the pixel footprint.
   float glint(vec3 r,vec3 l,float n){
     vec3 dx=dFdx(r),dy=dFdy(r);
     float footprint=1.+.09*n*(dot(dx,dx)+dot(dy,dy));
     return pow(max(dot(r,l),0.),n/footprint)/footprint;
   }
   float streak(float d,float n){
     float k=1.+.33*n*fwidth(d);
     return pow(max(0.,1.-abs(d)),n/k)/k;
   }
   void main(){
     vec3 V=normalize(cameraPosition-W);
     vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
     vec3 r=reflect(-V,n);
     float rim=pow(1.-clamp(dot(n,V),0.,1.),3.);
     vec3 L=normalize(vec3(-1.6,4.7,1.3)-W);
     float lit=max(dot(n,L),0.);
     float b=0.5+0.5*n.y;
     float stage=1.-smoothstep(.65,2.2,W.z);
     float fan=1.-smoothstep(-2.84,-2.15,W.z);
     float radius=length(vec2(W.x,.945*(W.y-.85)));
     float ax=abs(W.x);
     // Fresnel reflections from practicals in the lacquer, alternating
     // pools of reflected light from the fluted timber and balcony boxes.
     float arch=exp(-pow(abs(radius-2.42)*1.24,2.));
     float foot=exp(-abs(W.y-1.22)*1.82);
     float top=exp(-abs(W.y-4.27)*1.1);
     float glam=.92+.4*sin(W.x*2.42+W.y*.42)+.25*cos(W.x*.91-W.y*2.);
     float goldPool=.13+.42*arch*glam+.84*foot+.35*top;
     float legs=.086+1.11*foot+.68*top;
     float pool=mix(1.,mix(legs,goldPool,fan),stage);
     float chairs=(1.-stage)*(1.-smoothstep(1.39,1.74,W.y));
     float seatLight=.3+.38*exp(-abs(W.x+.46))+.82*exp(-abs(ax-4.36)*1.45);
     float wallD=length(vec3((ax-5.37)*1.94,(W.y-2.28)*.91,mod(W.z+3.32,1.68)-.84));
     float backD=length(vec3(mod(W.x+.64,1.28)-.64,W.y-2.4,11.59-W.z));
     float galleryD=length(vec3(mod(W.x+.25,.5)-.25,W.y-2.86,W.z-5.045-.052*W.x*W.x));
     float wallLight=exp(-2.9*min(backD,wallD))+.21*exp(-13.7*galleryD);
     float dome=length(vec3(W.x,W.y-4.52,W.z-3.8));
     float chandelier=exp(-1.45*dome);
     float house=mix(.25+.22*top+wallLight*4.6,seatLight,chairs);
     float level=mix(house+.12*exp(-abs(W.y-3.4)*1.8)+chandelier*2.65,pool,stage);
     float breath=(.012*power+.014*sin(time*.76+W.x*2.))*fan;
     level*=1.+breath;
     // Threads follow the seats. Their contrast falls as the projected
     // weave grows finer than a pixel, including during a camera cut.
     float noise=.34*wave(715.*W.x-331.*W.z+814.*W.y)*wave(762.*W.z+561.*W.x-530.*W.y);
     vec3 o=C;
     if(kind>3.5){
       float lane=abs(abs(W.x-.059)-2.071);
       float aisle=1.-smoothstep(.29,.456,lane);
       float tread=mod(W.z-2.966,1.252);
       float lip=exp(-15.*min(tread,1.252-tread));
       float edging=1.-smoothstep(.002,.015,abs(abs(lane-.279)-.021));
       float braid=1.-smoothstep(.002,.009,abs(lane-.278+.014*sin(W.z*58.)));
       float tooth=1.-smoothstep(.002,.009,abs(tread-.042));
       float lamp=exp(-length(vec2(lane-.31,min(tread,1.252-tread)))*6.);
       float runner=sin(W.z*23.+W.x*21.)*sin(W.z*23.-W.x*21.);
       float ao=smoothstep(-.02,.57,abs(tread-.696));
       o=C*(.085+.245*ao+.076*noise+.77*aisle-.064*runner+.18*lip);
       o+=vec3(.23,.094,.022)*(.44*tooth+braid*.4+edging*.48)*(.12+lamp*1.6);
       o+=vec3(.09,.016,.002)*lamp;
     }else if(kind>2.5){
       o*=1.+.014*sin(time*1.5+W.x)+.044*power;
     }else if(kind>1.5){
       float s=glint(r,L,48.)*2.3+glint(r,L,148.)*6.;
       float strip=streak(r.y-.29,34.)*.9;
       float crosslight=streak(r.x+.61,42.);
       o*=.051+.34*lit+.149*b+.21*rim+strip*.75+crosslight*.6+s;
       o*=.91*level;
       o+=vec3(.97,.63,.29)*s*.024*level;
     }else if(kind>.5){
       float g=wave(442.*W.x+237.*W.z+4.2*sin(W.y*2.2+19.*W.x));
       float coarse=wave(122.*W.x+117.*W.z+3.9*sin(W.y*2.5+7.*W.x));
       float s=glint(r,L,43.);
       o*=.13+.13*b+.74*lit+.05*g+.032*coarse+.11*noise+.26*chairs;
       o*=level;
       o+=vec3(1.,.29,.055)*(wallLight*.28+chandelier*.062);
       o+=vec3(.0068,.0021,.0048)*(1.-smoothstep(.1,1.85,radius))*fan;
       o+=vec3(1.,.6,.28)*(.011*rim+s*.045)*(.27+.73*stage);
     }else{
       float s=glint(r,L,15.);
       o*=.118+lit*.57+b*.125+rim*.56+noise*.18+chairs*.18;
       o*=level;
       o+=vec3(.84,.31,.26)*((rim*.019+s*.008+chairs*.007)*level);
     }
     float fog=1.-exp(-.004*distance(W,cameraPosition));
     o=mix(o,vec3(.055,.023,.035),fog);
     gl_FragColor=vec4(o,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`,
  })
  function finish(label, parent = root) {
    let geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    geo.setAttribute('pigment', new T.Float32BufferAttribute(col, 3))
    geo.setAttribute('surface', new T.Float32BufferAttribute(params, 2))
    geo.setIndex(f)
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo, shader)
    mesh.name = label
    parent.add(mesh)
    v = []
    col = []
    params = []
    f = []
    return mesh
  }
  return { mat, shade, gold, bright, bronze, ebony, red, light, patch, arc, box, bead, finish }
}

function shell(a) {
  const { mat, shade, gold, bright, bronze, ebony, red, light, patch, arc, box, bead, finish } = a
  box(0, 2.91, -3.79, 12, 6.32, 0.2, ebony)
  for (let y of [5.74, 5.81, 5.96]) {
    box(0, y, -3.55, 11.88, 0.042, 0.26, gold)
  }
  const pole = (r, theta, z) => {
    const lift = max(0, min(1, (3.35 - r) / 1.65))
    return [r * (1 + 0.07 * lift) * cos(theta), 0.885 + r * (1 + 0.267 * lift) * sin(theta), z]
  }
  const radial = (r, z, thick, m) => arc(96, (u) => pole(r, u * PI, z), thick, m, 8)

  const backing = mat(0x3f1e1c)
  for (let i = -68; i <= 68; i++) {
    let x = i * 0.084,
      fade = 0.25 + 0.71 * exp(-((abs(x) - 3.2) ** 2) / 0.24)
    box(x, 3.11, -3.61, 0.076, 5.75, 0.142, shade(backing, fade), x * 0.05)
  }
  const m = mat(0x180f19)
  patch(
    72,
    12,
    (u, t) => pole(0.03 + 1.72 * t, PI * u, -3.15 + 0.085 * t),
    m,
    (u, t) => 0.44 + t * 0.71,
  )
  finish('Arch backdrop')
  // The concave fan is a sequence of carved timber pipes. Each one has a
  // curved, fluted belly, a darker return and a bright edge facing its neighbour.
  const N = 25,
    wood = mat(0x884122),
    chestnut = mat(0x461613)
  for (let k = 0; k < N; k++) {
    const angle = (u) => ((u + k) * PI) / N
    for (let j = 0; j < 5; j++) {
      const end = (u) => 3.03 + 0.23 * sin(((j + u) * PI) / 5)
      const profile = (u, t) =>
        pole(
          lin(1.48, end(u), t),
          angle((j + u) / 5),
          -3.14 - 0.26 * t + 0.1 * sin(PI * u) + 0.16 * sin(PI * t) + 0.025 * cos(k),
        )
      patch(
        6,
        10,
        profile,
        shade(j % 2 ? wood : chestnut, 0.85 + 0.24 * sin(k * 77 + j * 13)),
        (u, t) => 0.22 + sin(u * PI) * (0.65 + 0.24 * sin(t * PI) * 2.3) + 0.27 * t,
      )
      arc(7, (t) => profile(0.33, t), 0.005, shade(gold, 0.74), 4)
      patch(
        6,
        1,
        (u, w) => {
          const p = profile(u, 1)
          p[2] -= 0.13 * w
          return p
        },
        ebony,
      )
    }
    const fan = (u, t) =>
      pole(
        1.52 + t * (1.5 + 0.26 * sin(u * PI)) - 0.085 * sin(t * PI),
        angle(u),
        -2.96 + 0.21 * sin(t * PI) - t * 0.23,
      )
    arc(15, (t) => fan(0, t), 0.018, gold)
    arc(18, (u) => fan(u, 1), 0.017, bright)
    for (let j of [-1, 1]) {
      arc(
        18,
        (t) => fan(0.5 + j * (0.31 * sin(t * PI) * (0.96 - 0.24 * t) + 0.01), 0.21 + 0.69 * t),
        0.008,
        gold,
        5,
      )
      arc(14, (t) => fan(0.5 + j * 0.14 * sin(t * PI), 0.62 + 0.27 * t), 0.009, bright, 5)
    }
    bead(...fan(0.5, 0.76), 0.025, 0.025, 0.032, mat(0xffc56a, 3, 0.96))
    bead(...fan(0.5, 0.17), 0.023, 0.023, 0.029, bright)
  }
  finish('Fan relief')
  for (let [r, z, w, col] of [
    [1.49, -3.03, 0.095, ebony],
    [1.42, -2.951, 0.022, gold],
    [1.47, -2.922, 0.009, bright],
    [1.495, -2.922, 0.007, gold],
    [1.51, -2.936, 0.014, bronze],
    [1.62, -2.914, 0.063, chestnut],
    [1.64, -2.853, 0.012, bright],
    [1.685, -2.88, 0.016, gold],
    [1.71, -2.902, 0.006, bright],
    [3.41, -3.33, 0.02, gold],
    [3.47, -3.32, 0.065, ebony],
    [3.54, -3.29, 0.011, bronze],
  ])
    radial(r, z, w, col)
  for (let j = 0; j < 70; j++) {
    const th = ((j + 0.5) * PI) / 70
    bead(...pole(1.559, th, -2.886), 0.017, 0.017, 0.016, j % 5 === 2 ? light : gold, 6, 4)
    arc(8, (t) => pole(1.42 - 0.091 * sin(t * PI), (PI * (j + t)) / 70, -2.965), 0.005, bronze, 4)
  }
  finish('Inner arch and brass edging')
  // Carved arch, a pair of folds tied on the bias and a chain of practical lights.
  for (const sign of [-1, 1]) {
    for (const r of [3.86, 4.53]) {
      function fold(t, w) {
        const y = 0.85 + 4.78 * w
        const bias = 0.45 * cos(PI * (w - 0.08) * 1.84) + 0.3 * sin(PI * w)
        const cx = r + 0.515 + bias * 0.68
        const x = cx + (1.26 + 0.44 * cos(w * 6.21)) * (0.5 - t) * (r > 4 ? 0.573 : 1)
        return [
          sign * x,
          y,
          -2.28 +
            0.48 * (r - 3.86) +
            0.139 * sin(t * 45 + w * 0.45) +
            0.036 * sin(92 * t + 1.4 * w) -
            0.15 * cos(w * 3),
        ]
      }
      patch(
        131,
        19,
        fold,
        shade(red, 0.71),
        (u, t) => 0.15 + 1.33 * pow(0.5 + 0.5 * sin(u * 45 + t * 0.45), 1.7),
      )
      arc(28, (t) => fold(1, t), 0.011, bronze)
      const cord = (u) => {
        const p = fold(u, 0.395)
        p[1] -= 0.133 * sin(PI * u)
        p[2] = -2.31 + 0.48 * (r - 3.86) + 0.34 * sin(PI * u)
        return p
      }
      for (const dy of [0, 0.064])
        arc(
          24,
          (u) => {
            let p = cord(u)
            p[1] += dy
            return p
          },
          0.023,
          gold,
        )
      const [x, y, z] = cord(0.54)
      for (const j of [-1, 1]) {
        const fx = x + j * 0.049,
          fy = y - 0.24 + j * 0.044
        arc(
          10,
          (t) => [x + j * 0.049 * t, lin(y, fy, t), z + 0.018 + 0.026 * sin(t * PI)],
          0.012,
          gold,
        )
        bead(fx, fy, z, 0.034, 0.049, 0.034, bright, 8, 5)
        patch(
          12,
          3,
          (u, t) => [
            fx + (0.023 + t * 0.027) * cos(tau * u),
            fy - 0.03 - 0.172 * t,
            z + (0.023 + t * 0.027) * sin(tau * u),
          ],
          gold,
          (u, t) => 0.9 - 0.4 * t,
        )
      }
    }
    for (let x of [3.43, 5.27]) {
      const z = x < 4 ? -1.94 : -0.98
      box(sign * x, 3.22, z, 0.29, 5, 0.34, chestnut)
      for (let i = -2; i <= 2; i++)
        arc(
          1,
          (t) => [sign * x + 0.061 * i, 0.85 + t * 4.6, z + 0.18],
          0.024,
          i % 2 ? bronze : gold,
        )
      for (let y of [0.96, 1.09, 3.97, 4.08, 4.14, 4.23, 5.48, 5.62])
        box(sign * x, y, z, 0.41, 0.042, 0.49, gold)
      for (let y of [1.21, 4.36]) {
        arc(
          16,
          (t) => [sign * x + 0.131 * cos(t * PI), y + 0.27 * sin(t * PI), z + 0.21],
          0.009,
          gold,
        )
        bead(sign * x, y + 0.15, z + 0.196, 0.045, 0.093, 0.035, bright)
      }
    }
    finish(sign === 1 ? 'Right velvet legs' : 'Left velvet legs')
  }
}

// The feet and hem stay planted while the waist and lap move. Trace
// their actual distance above the deck once, including the piping and the
// hollows within each fold. Store a filtered contact term in deck space.
export function hemShadow(hem) {
  const n = 384,
    px = n / 2,
    reach = 0.159
  const field = new Float32Array(n * n).fill(reach ** 2)
  for (const rim of hem) {
    let [x, y, z] = rim.at(-1)
    for (const [a, b, c] of rim) {
      const dx = a - x,
        dz = c - z,
        dy = b - y
      const k = 1 / (dx * dx + dy * dy + dz * dz)
      const x0 = Math.floor((1 + Math.min(a, x) - reach) * px)
      const x1 = Math.ceil((1 + Math.max(a, x) + reach) * px)
      const z0 = Math.floor((1 + Math.min(c, z) - reach) * px)
      const z1 = Math.ceil((1 + Math.max(c, z) + reach) * px)
      for (let j = z0; j < z1; j++) {
        const v = (j + 0.5) / px - 1 - z,
          h = 0.85 - y
        for (let i = x0; i < x1; i++) {
          const u = (i + 0.5) / px - 1 - x
          const t = Math.min(1, Math.max(0, k * (u * dx + v * dz + h * dy)))
          const d = (u - t * dx) ** 2 + (v - t * dz) ** 2 + (h - t * dy) ** 2
          const index = n * j + i
          if (d < field[index]) field[index] = d
        }
      }
      x = a
      y = b
      z = c
    }
  }
  const data = Uint8Array.from(field, (d) => {
    const falloff = 1 - Math.sqrt(d) / reach
    return (255 * falloff * falloff) / (1 + 300 * d)
  })
  const tex = new T.DataTexture(data, n, n, T.RedFormat)
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

function boards(a, root, hem) {
  const { mat, shade, gold, bright, bronze, ebony, red, light, patch, arc, box, bead, finish } = a
  const apron = (x) => 1.22 - 0.03 * x * x
  const floorGeo = new T.PlaneGeometry(12, 1, 72, 1)
  let p = floorGeo.attributes.position
  for (let i = 0; i < p.count; i++)
    p.setXYZ(i, p.getX(i), 0.85, p.getY(i) > 0 ? -3.85 : apron(p.getX(i)))
  floorGeo.computeVertexNormals()
  const map = document.createElement('canvas')
  map.width = map.height = 1024
  const ctx = map.getContext('2d')
  let seed = 78343
  const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  for (let q = 0; q < 20; q++) {
    const y = q * 51.2
    let x = -310 * rand()
    while (x < 1024) {
      const w = 322 + rand() * 260
      ctx.fillStyle = 'hsl(' + (26 + rand() * 4) + ' 59% ' + (24 + rand() * 6) + '%)'
      ctx.fillRect(x, y, w + 1, 52)
      ctx.strokeStyle = '#391c0c'
      ctx.lineWidth = 1.5
      ctx.strokeRect(x, y, w, 51.2)
      ctx.save()
      ctx.beginPath()
      ctx.rect(x, y, w, 51)
      ctx.clip()
      for (let g = 0; g < 170; g++) {
        ctx.lineWidth = 0.38 + rand() * 0.88
        ctx.strokeStyle = g % 3 ? 'rgba(65,31,12,.15)' : 'rgba(255,193,99,.17)'
        ctx.beginPath()
        let Y = y + rand() * 51
        ctx.moveTo(x, Y)
        ctx.bezierCurveTo(
          x + w * 0.35,
          Y + 5 * (rand() - 0.5),
          x + w * 0.7,
          Y + 5 * (rand() - 0.5),
          x + w,
          Y + rand() - 2,
        )
        ctx.stroke()
      }
      ctx.restore()
      x += w
    }
  }
  const texture = new T.CanvasTexture(map)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.repeat.set(3, 1.75)
  const m = new T.MeshStandardMaterial({
    map: texture,
    roughness: 0.37,
    metalness: 0.15,
    bumpMap: texture,
    bumpScale: 0.0016,
  })
  const shadow = hemShadow(hem)
  m.onBeforeCompile = (s) => {
    s.uniforms.petticoat = { value: shadow }
    s.vertexShader =
      'varying vec3 W;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nW=position;')
    s.fragmentShader =
      'uniform sampler2D petticoat; varying vec3 W;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
     float d=length(W.xz);
     float t=atan(W.x,W.z);
     float z=1.22-.03*W.x*W.x-W.z;
     float df=.5*fwidth(d);
     float dz=.5*fwidth(z);
     float trim=1.-smoothstep(.006-df,.009+df,min(abs(d-1.05),abs(d-1.092)));
     trim+=1.-smoothstep(.003-df,.005+df,abs(d-.989-.012*cos(t*48.)));
     float band=1.-smoothstep(.018,.024,abs(d-1.07));
     diffuseColor.rgb*=1.-.71*band;
     trim+=1.-smoothstep(.002-df,.004+df,abs(d-1.07-.015*sin(t*96.)));
     trim+=1.-smoothstep(.005-dz,.009+dz,min(abs(z-.034),abs(z-.071)));
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.23,.065),min(trim,1.));
     float shadow=texture2D(petticoat, .5+.5*W.xz).r;
     // The hem parts behind the player. Keep the reflections visible
     // between the feet and let each point of contact darken the wood.
     float skirt=length(vec2(W.x,.873*W.z-.087));
     float occlusion=(.71-.31*smoothstep(.0,.31,-W.z))*(1.-smoothstep(.14,.663,skirt));
     float contact=(1.-occlusion)*(1.-.864*shadow);
     diffuseColor.rgb*=mix(vec3(.36,.116,.11),vec3(1.),contact);
   `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
     outgoingLight*=(.076+.924*contact)*(.28+.72*(1.-smoothstep(1.1,3.8,d)));
     #include <opaque_fragment>
   `,
        )
  }
  const floor = new T.Mesh(floorGeo, m)
  floor.name = 'Marquetry'
  floor.receiveShadow = true
  root.add(floor)
  patch(
    72,
    1,
    (u, t) => {
      let x = 12 * u - 6
      return [x, 0.85 * t, apron(x)]
    },
    mat(0x461d16),
  )
  for (let y of [0.119, 0.708, 0.766, 0.819, 0.846])
    arc(
      72,
      (t) => [t * 12 - 6, y, apron(t * 12 - 6)],
      y === 0.766 ? 0.021 : 0.006,
      y === 0.766 ? ebony : gold,
    )
  for (let i = -74; i <= 74; i++) {
    const x = i * 0.078
    box(x, 0.42, apron(x), 0.066, 0.556, 0.018, i % 4 ? mat(0x381713) : mat(0x5a291b), 0.06 * x)
  }
  finish('Stage edge')
}

function auditorium(a, root, ceiling) {
  const { mat, shade, gold, bright, bronze, ebony, red, light, patch, arc, box, bead, finish } = a
  const wood = mat(0x5f2d21),
    dark = mat(0x2d1517),
    velvet = mat(0x60111d, 0)
  const lights = []
  for (let sign of [-1, 1]) {
    box(sign * 5.98, 1.51, 4, 0.22, 3.64, 16, ebony)
    box(sign * 5.86, 3.326, 4, 0.48, 0.062, 16, wood)
    box(sign * 5.86, 3.374, 4, 0.48, 0.018, 16, gold)
    for (let i = 0; i < 9; i++) {
      const x = sign * 5.75,
        z = i * 1.68 - 2.48
      box(x, 1.661, z, 0.14, 3.32, 1.57, dark)
      box(x - sign * 0.12, 1.669, z + 0.84, 0.19, 3.34, 0.2, wood)
      for (let y of [1.18, 1.25, 3.2, 3.26]) box(x - sign * 0.16, y, z, 0.14, 0.028, 1.68, gold)
      for (let s of [-1, 1])
        arc(
          12,
          (t) => [x - sign * 0.15, 1.25 + t * 1.96, z + s * (0.646 - 0.2 * sin(t * PI))],
          0.015,
          bronze,
        )
      arc(
        12,
        (t) => [x - sign * (0.084 + 0.215 * sin((t * PI) / 2)), 1.562 + 0.433 * t, z],
        (t) => 0.034 - 0.014 * t,
        gold,
      )
      bead(x - sign * 0.084, 1.638, z, 0.055, 0.21, 0.092, gold)
      for (let j = -1; j <= 1; j++) {
        if (j)
          arc(
            8,
            (t) => [x - sign * 0.31, 1.847 + 0.031 * t - 0.076 * sin(t * PI), z + j * 0.163 * t],
            0.021,
            bronze,
          )
        let pos = [x - sign * 0.31, 2.32 - 0.14 * abs(j), z + j * 0.163]
        bead(...pos, 0.055, 0.255, 0.055, light)
        bead(pos[0], pos[1] - 0.201, pos[2], 0.069, 0.137, 0.066, gold)
        arc(1, (t) => [pos[0], pos[1] - 0.36 + 0.31 * t, pos[2]], 0.014, gold)
        if (!j) lights.push([pos[0] - 0.1 * sign, pos[1], pos[2]])
      }
    }
    finish(sign === 1 ? 'Right wall' : 'Left wall')
  }
  box(0, 0.43, 11.98, 12.08, 1.46, 0.12, wood)
  box(0, 1.17, 11.94, 12.08, 0.035, 0.22, gold)
  box(0, -0.067, 5.9, 12, 0.1, 12.2, velvet)
  box(0, -0.256, 4, 12.16, 0.4, 16.12, wood)
  for (const y of [-0.409, -0.19, -0.074]) box(0, y, 4, 12.26, 0.037, 16.2, gold)
  finish('House')
  for (let sign of [-1, 1]) {
    box(sign * 5.98, 4.75, 4, 0.22, 2.91, 16, ebony)
    for (let i = 0; i < 9; i++) {
      const x = sign * 5.75,
        z = i * 1.68 - 2.48
      box(x, 4.75, z, 0.14, 2.84, 1.57, dark)
      box(x - sign * 0.12, 4.75, z + 0.84, 0.19, 2.84, 0.2, wood)
      for (let y of [4.97, 5.04, 5.94]) box(x - sign * 0.14, y, z, 0.16, 0.026, 1.69, gold)
    }
  }
  box(0, 3.69, 11.98, 12.08, 5, 0.12, ebony)
  for (let i = -4; i <= 4; i++) {
    const x = i * 1.28
    box(x, 2, 11.89, 1.22, 3, 0.16, dark)
    for (let b of [-0.49, 0.49]) box(x + b, 2.36, 11.76, 0.019, 1.9, 0.015, gold)
    bead(x, 2.38, 11.66, 0.047, 0.246, 0.047, light)
    bead(x, 2.16, 11.67, 0.074, 0.103, 0.074, gold)
    box(x, 2.03, 11.72, 0.044, 0.268, 0.16, gold)
  }
  finish('Walls above the boxes', ceiling)
  const gallery = (x) => 5.07 + 0.052 * x * x
  // Sounding board. Rows F–H are tucked below a carved, low arch. The
  // reverse face is visible from the listening position in row F.
  const low = (x) => 2.327 - 0.117 * sin(0.99 * (x - 0.21)) ** 2
  const underside = (x, t, d) => [x, low(x) + t, gallery(x) + d]
  for (const d of [0, 0.255])
    patch(
      96,
      1,
      (u, t) => {
        const x = u * 12 - 6
        return [x, lin(low(x), 3.41, t), gallery(x) + d]
      },
      dark,
    )
  patch(96, 1, (u, t) => underside(12 * u - 6, 0, 0.255 * t), wood)
  for (const d of [0, 0.255]) {
    for (const [y, r, col] of [
      [0, 0.026, ebony],
      [0.011, 0.006, bronze],
      [0.059, 0.012, shade(gold, 1.72)],
      [0.074, 0.006, bronze],
      [0.221, 0.026, ebony],
      [0.256, 0.011, gold],
    ]) {
      arc(84, (t) => underside(12 * t - 6, y, d + (d ? 1 : -1) * 0.012), r, col)
    }
  }
  arc(138, (t) => underside(t * 12 - 6, -0.024, 0.012), 0.0038, shade(bright, 1.75), 6)
  arc(138, (t) => underside(t * 12 - 6, -0.008, 0.142), 0.0047, shade(bright, 3.6), 6)
  finish('Sounding board', ceiling)
  for (let i = -19; i <= 19; i++) {
    const x = i * 0.29
    const path = (u, y) => underside(x + u * 0.127, y, -0.014)
    for (let k of [-1, 1]) arc(8, (t) => path(k * sin(t * PI), 0.08 + 0.15 * t), 0.007, gold, 4)
    bead(...path(0, 0.154), 0.022, 0.043, 0.021, bright, 6, 4)
  }
  const face = finish('Carving on balcony face', ceiling)
  face.userData.facesStage = true
  for (const x of [-5.36, -2.64, 0.01, 2.65, 5.36]) {
    arc(9, (t) => [x, 2.53 + 0.85 * t, gallery(x) + 0.18 + 0.72 * t * t], 0.071, wood)
    arc(9, (t) => [x, 2.53 + 0.85 * t, gallery(x) + 0.18 + 0.737 * t * t], 0.021, gold)
  }
  finish('Struts', ceiling)
  patch(36, 1, (u, t) => [12 * u - 6, 3.41 + 0.76 * t, gallery(12 * u - 6)], wood)
  patch(36, 1, (u, t) => [12 * u - 6, 3.41, lin(gallery(12 * u - 6), 12, t)], ebony)
  for (let y of [3.41, 3.49, 3.99, 4.06, 4.14]) {
    arc(48, (t) => [12 * t - 6, y, gallery(12 * t - 6)], y === 4.14 ? 0.041 : 0.017, gold)
  }
  for (let x = -5.5; x < 5.6; x += 0.5) {
    bead(x, 2.861, gallery(x) - 0.026, 0.032, 0.032, 0.032, shade(light, 0.43))
    for (const k of [-1, 1]) {
      arc(
        9,
        (t) => [
          x + k * 0.174 * sin(t * PI),
          2.545 + 0.618 * t,
          gallery(x + k * 0.174 * sin(t * PI)) - 0.016,
        ],
        0.012,
        bronze,
        4,
      )
      arc(
        8,
        (t) => [
          x + k * 0.046 * sin(t * PI),
          2.78 + 0.161 * t,
          gallery(x + k * 0.046 * sin(t * PI)) - 0.018,
        ],
        0.007,
        gold,
        4,
      )
    }
    arc(
      24,
      (t) => [
        x + 0.24 * sin(tau * t),
        3.747 + 0.227 * cos(tau * t),
        gallery(x + 0.24 * sin(tau * t)) - 0.016,
      ],
      0.013,
      gold,
    )
    for (const j of [-1, 1])
      arc(
        11,
        (t) => [
          x + j * 0.109 * sin(PI * t),
          3.551 + 0.39 * t,
          gallery(x + j * 0.109 * sin(PI * t)) - 0.025,
        ],
        0.008,
        bronze,
        4,
      )
    bead(x, 3.748, gallery(x) - 0.035, 0.024, 0.045, 0.034, bright, 6, 4)
  }
  for (let i = 0; i < 4; i++) {
    arc(34, (t) => [12 * t - 6, 3.389, gallery(12 * t - 6) + i * 0.97 + 0.12], 0.02, bronze)
  }
  const rim = finish('Balcony', ceiling)
  rim.userData.facesStage = true
  // The pendant chandelier repeats the fan's radial woodwork.
  const medallion = (rad, y, ang) => [rad * cos(ang), y, 3.79 + rad * sin(ang)]
  arc(1, (t) => medallion(0, 4.15 + 1.96 * t, 0), 0.036, gold, 12)
  for (let [r, y, col] of [
    [0.29, 4.43, bright],
    [0.61, 4.67, gold],
    [0.69, 4.76, gold],
    [0.82, 4.82, bronze],
    [0.43, 5.26, gold],
    [0.2, 5.54, bronze],
    [0.47, 6.09, gold],
    [1.8, 6.11, bronze],
    [1.92, 6.09, gold],
  ]) {
    arc(58, (t) => medallion(r, y, t * tau), 0.022, col)
  }
  for (let j = 0; j < 18; j++) {
    const theta = (j * tau) / 18
    arc(
      16,
      (t) => medallion(0.08 + 0.76 * t + 0.12 * sin(t * PI), 4.24 + 0.58 * t, theta),
      0.016,
      gold,
      5,
    )
    arc(
      14,
      (t) => medallion(0.12 + 0.72 * t - 0.11 * sin(t * PI), 5.56 - 0.74 * t, theta),
      0.013,
      gold,
      5,
    )
    bead(...medallion(0.811, 4.945, theta), 0.041, 0.15, 0.041, light, 6, 4)
    bead(...medallion(0.66, 4.52, theta), 0.027, 0.091, 0.027, bright, 5, 4)
    if (j % 2) bead(...medallion(0.26, 4.42, theta), 0.032, 0.088, 0.032, light, 6, 4)
  }
  bead(...medallion(0, 4.24, 0), 0.117, 0.153, 0.117, gold, 10, 6)
  finish('Chandelier', ceiling)
  box(0, 6.28, 4, 12, 0.3, 16, ebony)
  finish('Ceiling', ceiling)
  const cv = document.createElement('canvas')
  cv.width = 128
  cv.height = 128
  const c = cv.getContext('2d'),
    g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [t, k] of [
    [0, 1],
    [0.1, 0.62],
    [0.35, 0.23],
    [0.66, 0.047],
    [1, 0],
  ])
    g.addColorStop(t, 'rgba(255,147,57,' + k + ')')
  c.fillStyle = g
  c.fillRect(0, 0, 128, 128)
  const glow = new T.CanvasTexture(cv)
  glow.colorSpace = T.SRGBColorSpace
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(lights.flat(), 3))
  const lit = new T.Points(
    geo,
    new T.PointsMaterial({
      size: 1.31,
      map: glow,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      opacity: 0.6,
    }),
  )
  root.add(lit)
}

function rows(a, root) {
  const { mat, shade, gold, bright, bronze, ebony, red, light, patch, arc, box, bead, finish } = a
  const cv = document.createElement('canvas')
  cv.width = 2048
  cv.height = 1024
  const c = cv.getContext('2d')
  let v = [],
    uv = [],
    ix = []
  for (let row = 0; row <= 7; row++) {
    const y = 0.1 * row,
      z = 2.34 + 1.252 * row
    box(0, y - 0.074, z, 11.76, 0.148, 1.254, mat(row ? 0x581622 : 0x3e1319, row ? 4 : 0))
    if (row)
      for (const sign of [-1, 1]) {
        for (const side of [-1, 1])
          box(0.059 + sign * 2.071 + side * 0.328, y + 0.001, z - 0.588, 0.042, 0.011, 0.035, light)
      }
  }
  finish('Carpet, risers and aisle lights')
  for (let row = 0; row <= 7; row++) {
    const y = 0.1 * row,
      z = 2.34 + 1.252 * row
    for (let n = 0; n < rowSize(row); n++) {
      if (row && (n === 5 || n === 11))
        finish('Row ' + String.fromCharCode(row + 65) + (n === 5 ? ' left' : ' centre'))
      const x = chairX(row, n)
      const rot = 0.041 * x,
        ct = cos(rot),
        st = sin(rot),
        sz = z + 0.216 - 0.018 * x * x
      const M = (a, b, d) => [x + a * ct + d * st, y + b, sz + d * ct - a * st]
      const aisle =
        n === 4 || n === 5 || n === 10 || n === 11 || n === 15 || !n || (!row && n === 2)
      const lum = 0.86 + 0.21 * cos(x * 3.8) + 0.12 * cos(n * 15 + row * 8) + (aisle ? 0.32 : 0)
      const walnut = mat(0x78402b, 1, lum),
        pad = mat(0x8a1123, 0, lum),
        brass = shade(gold, 1.55 * lum)
      function back(u, t, d = 0) {
        const i = u * 2 - 1
        return M(
          i * 0.238 * (1 - 0.055 * t ** 8),
          0.392 + 0.634 * t - 0.045 * i * i * t ** 5,
          0.132 * t - 0.085 * i * i + (typeof d === 'function' ? d(u, t) : d),
        )
      }
      patch(
        8,
        5,
        (u, t) => back(u, t, 0.024),
        pad,
        (u, t) => 0.23 + 0.99 * t ** 3,
      )
      patch(
        8,
        4,
        (u, t) => back(u, t * 0.806, 0.038),
        walnut,
        (u, t) => 0.32 + t * 0.89,
      )
      patch(
        9,
        6,
        (u, t) => back(u, t, -0.105 - 0.04 * sin(u * PI) * sin(PI * t)),
        pad,
        (u, t) => 0.31 + 0.67 * t,
      )
      for (const s of [0, 1]) patch(1, 4, (u, t) => back(s, t, 0.024 - u * 0.129), pad)
      patch(
        9,
        6,
        (u, t) => back(u, 1 + 0.059 * sin(PI * t), -0.04 + 0.064 * cos(PI * t)),
        pad,
        (u, t) => 0.51 + 0.69 * sin(PI * t),
      )
      arc(9, (t) => back(t, 0.811, 0.037), 0.012, walnut, 5)
      arc(9, (t) => back(t, 0.821, 0.037), 0.0022, brass, 4)
      arc(9, (t) => back(t, 0.976, 0.026), 0.0023, shade(pad, 1.6), 4)
      patch(
        16,
        6,
        (u, t) => {
          const sx = cos(tau * u),
            sz = sin(tau * u),
            q = sin(PI * t) ** 0.4
          return M(
            0.236 * Math.sign(sx) * abs(sx) ** 0.4 * q,
            0.45 - 0.081 * cos(PI * t),
            -0.227 + 0.246 * Math.sign(sz) * abs(sz) ** 0.4 * q,
          )
        },
        pad,
        (u, t) => 0.41 + t * 0.76,
      )
      box(...M(0, 0.369, -0.205), 0.446, 0.039, 0.428, walnut, rot)
      for (let side of [-1, 1]) {
        box(...M(side * 0.256, 0.301, -0.121), 0.038, 0.598, 0.176, walnut, rot)
        box(...M(side * 0.256, 0.636, -0.127), 0.053, 0.062, 0.432, walnut, rot)
        arc(3, (t) => M(side * 0.256, 0.666, -0.341 + 0.416 * t), 0.023, ebony, 6)
        box(...M(side * 0.254, 0.024, -0.104), 0.063, 0.048, 0.382, walnut, rot)
        if (aisle) box(...M(side * 0.256, 0.356, -0.029), 0.042, 0.018, 0.011, gold, rot)
      }
      const label = String.fromCharCode(65 + row) + (n + 1)
      let tx = n * 128 + 64,
        ty = row * 128 + 64
      c.fillStyle = '#bc8a51'
      c.beginPath()
      c.arc(tx, ty, 62, 0, tau)
      c.fill()
      c.fillStyle = '#1c0e12'
      c.beginPath()
      c.arc(tx, ty, 55, 0, tau)
      c.fill()
      c.strokeStyle = '#f0b460'
      c.lineWidth = 1.7
      c.beginPath()
      c.arc(tx, ty, 51, 0, tau)
      c.stroke()
      c.fillStyle = '#ffe6a3'
      c.font = label.length > 2 ? '43px Baskerville,serif' : '55px Baskerville,serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(label, tx, ty + 3)
      let i = v.length / 3
      for (let w of [-1, 1])
        for (let s of [-1, 1]) {
          v.push(...back(0.5 + s * 0.104, 0.716 + w * 0.074, 0.0445))
          uv.push((tx + 63 * s) / 2048, 1 - (ty - 63 * w) / 1024)
        }
      ix.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
    }
    finish('Row ' + String.fromCharCode(row + 65) + (row ? ' right' : ''))
  }
  let g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(ix)
  const map = new T.CanvasTexture(cv)
  map.colorSpace = T.SRGBColorSpace
  const plaque = new T.Mesh(g, new T.MeshBasicMaterial({ map, alphaTest: 0.27, color: 0xab9183 }))
  plaque.name = 'Baskerville seat numbers'
  root.add(plaque)
}
export function createHall(scene, hem) {
  const root = new T.Group(),
    ceiling = new T.Group()
  root.name = 'Teatro'
  ceiling.name = 'Balcony and ceiling'
  root.add(ceiling)
  scene.add(root)
  const clock = { value: 0 },
    beats = { value: 0 }
  const reflection = new Float32Array(8)
  const a = atelier(root, clock, beats, reflection)
  shell(a)
  boards(a, root, hem)
  auditorium(a, root, ceiling)
  rows(a, root)
  // Bounding spheres around a long seating bank extend several rows past
  // the chairs. Test the tighter static boxes before submitting geometry.
  const batches = [],
    frustum = new T.Frustum(),
    clip = new T.Matrix4()
  root.traverse((mesh) => {
    if (!mesh.isMesh) return
    mesh.geometry.computeBoundingBox()
    batches.push(mesh)
  })
  const bounds = new T.Box3()
  function prepare(camera) {
    // Lift the gallery with the cutaway before the camera intersects it.
    // A diagonal flight to the roof can reach the balcony ahead of the
    // long F9 path, even with the orbit centre still near the instrument.
    const { y, z } = camera.position
    const cutaway = (z > 2.84 && y > 2.23) || y > 4
    ceiling.position.y =
      T.MathUtils.smoothstep(y, 1.68, 2.22) * T.MathUtils.smoothstep(z, 8, 8.56) * 1.04
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(clip)
    for (const batch of batches) {
      const facing =
        !batch.userData.facesStage || camera.position.z < 7.05 || camera.position.y > 3.35
      bounds.copy(batch.geometry.boundingBox)
      if (batch.parent === ceiling) bounds.translate(ceiling.position)
      batch.visible =
        facing && !(cutaway && batch.parent === ceiling) && frustum.intersectsBox(bounds)
    }
  }
  return {
    ceiling,
    root,
    prepare,
    update(clockTime, t, score, count, manual) {
      clock.value = clockTime
      beats.value = footlights(reflection, t, score, count, manual)
    },
  }
}

// Each row sees the same response slightly later and more diffuse.
// Evaluate it from the attack times, so a pause, a skipped display frame
// and a backwards seek all give the same light at the same note.
export function footlights(rows, t, score, count, manual) {
  rows.fill(0)
  let direct = 0
  function add(age, v) {
    for (let i = -1; i < rows.length; i++) {
      const dt = age - (i + 1) * 0.026
      if (dt <= 0) break
      const rise = 0.083 + 0.005 * i
      const energy = v * exp(-(6.7 - 0.17 * i) * dt) * T.MathUtils.smoothstep(dt, 0, rise)
      if (i < 0) direct = max(direct, energy)
      else rows[i] = max(rows[i], energy)
    }
  }
  if (manual) add(manual.age, manual.v)
  else
    for (let i = count - 1; i >= 0; i--) {
      const age = t - score[i].t
      if (age > 1.91) break
      add(age, score[i].v)
    }
  return direct
}
