import * as T from '../vendor/three.module.min.js'
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js'

// A miniature theatre inside the theatre. Each line of roofs is a separate
// fret-cut flat. Lanterns, moon and stars hang in front of the cyclorama.
const { PI, sin, cos } = Math,
  TAU = PI * 2
export function night(scene) {
  const group = new T.Group()
  scene.add(group)
  group.name = 'Nocturne'
  let seed = 4732
  const next = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  const hour = { value: 0.24 },
    clock = { value: 0 }
  const sky = new T.Mesh(
    new T.PlaneGeometry(3.18, 1.86),
    new T.ShaderMaterial({
      uniforms: { hour, clock },
      vertexShader: `
  varying vec2 v;
  void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
   varying vec2 v;uniform float hour,clock;
   float hash(vec2 p){vec3 s=fract(p.xyx*vec3(.1031,.1137,.1073));s+=dot(s,s.yzx+19.19);return fract((s.x+s.y)*s.z);}
   float cloud(vec2 p){
     vec2 u=fract(p);u=u*u*(3.-2.*u);
     vec2 a=floor(p);
     return mix(mix(hash(a),hash(a+vec2(1,0)),u.x),mix(hash(a+vec2(0,1)),hash(a+1.),u.x),u.y);
   }
   void main(){
    vec2 p=v+vec2(0.,.877);p.x+=.01;
    if(length(p*vec2(.94,.785))>1.437)discard;
    float g=cloud(v*vec2(4.,23.)+vec2(.015*clock,0.))*.45+.26*cloud(v*vec2(9.,55.))+.15*cloud(v*vec2(26.,136.))+.14*cloud(v*vec2(104.,450.));
    vec3 c=mix(vec3(.011,.044,.119),vec3(.001,.004,.024),smoothstep(.55,1.72,p.y));
    float line=p.y-.247+.075*g-.018*sin(7.*p.x);
    c+=mix(vec3(.27,.062,.033),vec3(.73,.191,.041),hour)*exp(-abs(line)*5.44)*(.38+g);
    c+=vec3(.015,.028,.085)*g;
    c+=vec3(.29,.16,.083)*exp(-7.*distance(p,vec2(.825,1.06)));
    c*=(.5+.73*hour)*(1.-.68*smoothstep(1.1,1.61,length(p*vec2(.94,.785))));
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
    }),
  )
  sky.position.set(0, 1.762, -3.041)
  group.add(sky)
  const packs = new Map()
  function put(geo, color, x, y, z, a = 0) {
    geo.rotateZ(a)
    geo.translate(x, y, z)
    const col = new T.Color(color)
    if (!packs.has(color)) packs.set(color, [])
    packs.get(color).push(geo.index ? geo.toNonIndexed() : geo)
  }
  const gold = 0xebac65,
    lit = 0xffd797
  const box = (x, y, z, w, h, c) => put(new T.BoxGeometry(w, h, 0.012), c, x, y, z)
  const lamps = [],
    positions = [],
    rates = [],
    kinds = []
  for (let i = 0; i < 3; i++) {
    const color = [0x392d3e, 0x201930, 0x100e21][i]
    let x = -1.54
    const z = -2.975 + i * 0.115
    while (x < 1.53) {
      const w = 0.056 + next() * 0.142,
        t = 0.937 + 0.16 * next() + 0.13 * (2 - i) * 0.5
      box(x, t - 0.196, z, w + 0.012, 0.392, color)
      const spire = next() < 0.086
      if (spire) {
        box(x, t + 0.037, z, w * 0.5, 0.175, color)
        put(new T.ConeGeometry(w * 0.4, 0.124, 8), color, x, t + 0.183, z)
        box(x, t + 0.246, z, 0.003, 0.067, gold)
      } else {
        put(
          new T.ConeGeometry(w * 0.7, 0.04 + next() * 0.073, 4).rotateY(0.785),
          color,
          x,
          t + 0.013,
          z,
        )
        if (next() < 0.4) box(x + w * 0.25, t + 0.037, z, 0.014, 0.046, color)
      }
      for (let a = -w * 0.38; a < w * 0.4; a += 0.025)
        for (let b = 0; b < 3; b++) {
          if (next() < 0.7) continue
          lamps.push([x + a, t - 0.026 - 0.044 * b, z + 0.009])
        }
      x += w + 0.009
    }
  }
  for (const [x, y, z] of lamps) {
    box(x, y, z, 0.008, 0.015, next() < 0.5 ? 0xf18232 : 0xffc979)
  }
  // Chased brass lunar disc. Its dark side is cut out, not painted on.
  const r = 0.186
  const moon = new T.Shape()
  moon.moveTo(0, r)
  moon.bezierCurveTo(-1.42 * r, 0.96 * r, -1.28 * r, -1.12 * r, 0.34 * r, -0.92 * r)
  moon.bezierCurveTo(-0.575 * r, -0.675 * r, -0.63 * r, 0.56 * r, 0, r)
  const mx = 0.813,
    my = 1.946
  const m = new T.Mesh(
    new T.ExtrudeGeometry(moon, {
      depth: 0.016,
      bevelSegments: 3,
      bevelSize: 0.004,
      bevelThickness: 0.005,
      curveSegments: 48,
    }),
    new T.MeshStandardMaterial({
      color: 0xffdc9e,
      metalness: 0.62,
      roughness: 0.34,
      emissive: 0xffba5f,
      emissiveIntensity: 1.1,
    }),
  )
  m.position.set(mx, my, -2.868)
  m.rotation.z = 0.39
  group.add(m)
  for (const radius of [0.263, 0.272]) {
    put(new T.TorusGeometry(radius, 0.00145, 6, 96), 0xde9f60, mx, my, -2.899)
  }
  for (let i = 0; i < 54; i++) {
    const a = (i / 54) * TAU
    put(
      new T.BoxGeometry(i % 3 ? 0.009 : 0.032, 0.0023, 0.002),
      0xf5b675,
      mx + 0.292 * cos(a),
      my + 0.292 * sin(a),
      -2.9,
      a,
    )
  }
  function star(x, y, z, size, kind = 1) {
    positions.push(x, y, z)
    rates.push(next() * TAU, 0.58 + next() * 0.64, size)
    kinds.push(kind)
  }
  for (let j = 0; j < 244; j++) {
    const a = PI * next(),
      d = 1.35 * Math.sqrt(next()),
      x = 1.04 * d * cos(a),
      y = 0.885 + 1.24 * d * sin(a)
    if (y < 1.18 || Math.hypot(x - mx, y - my) < 0.28) continue
    star(x, y, -2.95 + next() * 0.071, 0.008 + next() ** 4 * 0.052)
  }
  for (let i = 0; i < 12; i++) {
    const a = 0.134 + i * 0.261,
      y = 0.885 + 1.725 * sin(a),
      x = 1.443 * cos(a)
    const drop = 0.113 + next() * 0.272
    if (y < 1.42 || Math.hypot(x - mx, y - drop - my) < 0.32) continue
    box(x, y - drop * 0.5, -2.694, 0.00144, drop, 0x956038)
    const shape = new T.Shape()
    for (let k = 0; k < 16; k++) {
      const r = k % 2 ? 0.009 : k % 4 ? 0.028 : 0.053
      shape[k ? 'lineTo' : 'moveTo'](cos((k * PI) / 8) * r, sin((k * PI) / 8) * r)
    }
    put(new T.ShapeGeometry(shape), lit, x, y - drop, -2.682)
    star(x, y - drop, -2.665, 0.133)
  }
  for (const [color, arr] of packs) {
    const merged = mergeGeometries(arr)
    const mat = new T.MeshBasicMaterial({ color, side: T.DoubleSide })
    if (color < 0x500000) mat.color.multiplyScalar(0.55)
    group.add(new T.Mesh(merged, mat))
  }
  for (const [x, y, z] of lamps) star(x, y, z + 0.001, 0.056, 0)
  const stars = new T.BufferGeometry()
  stars.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  stars.setAttribute('params', new T.Float32BufferAttribute(rates, 3))
  stars.setAttribute('kind', new T.Float32BufferAttribute(kinds, 1))
  const px = { value: 800 }
  group.add(
    new T.Points(
      stars,
      new T.ShaderMaterial({
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        uniforms: { clock, hour, px },
        vertexShader: `
   attribute vec3 params;attribute float kind;
   varying float intensity;uniform float clock,hour,px;
   void main(){
    intensity=(.71+.29*sin(clock*params.y+params.x))*(.4+.7*hour)*mix(.39,1.,kind);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    gl_PointSize=clamp(.5*px*projectionMatrix[1].y*params.z/gl_Position.w,2.,120.);
   }`,
        fragmentShader: `varying float intensity;
   void main(){
    vec2 p=abs(gl_PointCoord-.5);
    float a=exp(-length(p)*10.)+.3*exp(-min(p.x,p.y)*100.-max(p.x,p.y)*9.);
    gl_FragColor=vec4(vec3(3.6,1.97,.76),intensity*a);
   }`,
      }),
    ),
  )
  return (time, t, active, height) => {
    clock.value = t
    px.value = height
    hour.value = 0.34 + active * (0.24 + 0.32 * sin(0.29 * time - 0.9))
    m.material.emissiveIntensity = 0.86 + 0.57 * hour.value
  }
}
