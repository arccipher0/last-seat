import * as T from '../vendor/three.module.min.js'

const { sin, cos, sqrt, PI } = Math
const { smoothstep, lerp } = T.MathUtils

// A shallow lens of water on the maple. Work in millimetres. Keep a
// section through the cheek every quarter millimetre, including the
// hollow immediately below the lower lid. The track misses the mole.
function surface(faceZ) {
  const path = []
  for (let i = 0; i <= 280; i++) {
    const t = i / 280
    const x =
      -29.65 -
      4.25 * sin(2.76 * t) -
      1.11 * sin(6.17 * t) -
      0.34 * sin(15.4 * t + 0.56) -
      0.087 * sin(34.2 * t)
    const y = -12.75 - i / 4
    const at = (d) => 1000 * faceZ(0.001 * (x + d), 0.001 * y)
    const a = at(-2.6),
      b = at(0),
      c = at(2.6)
    path.push([x, y, b, (c - a) / 5.2, (a + c - 2 * b) / 13.52])
  }
  return (j, out) => {
    const k = Math.min(279, Math.floor(j)),
      f = j - k
    const a = path[k],
      b = path[k + 1]
    for (let i = 0; i < 5; i++) out[i] = lerp(a[i], b[i], f)
  }
}

const N = 24,
  M = 104
function meniscus() {
  const g = new T.BufferGeometry()
  const idx = []
  for (let j = 0; j < M; j++)
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i
      idx.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1)
    }
  g.setIndex(idx)
  const buf = (n) =>
    new T.BufferAttribute(new Float32Array((N + 1) * (M + 1) * n), n).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position', buf(3))
  g.setAttribute('normal', buf(3))
  g.setAttribute('uv', buf(2))
  g.boundingSphere = new T.Sphere(new T.Vector3(-0.033, -0.045, 0.069), 0.048)
  return g
}

const fragmentShader = `
  varying vec3 P,N;
  varying vec2 surface;
  uniform float water;
  void main(){
    vec3 n=normalize(N);
    vec3 v=normalize(cameraPosition-P);
    vec3 key=normalize(vec3(-1.9,5.6,2.5)-P);
    vec3 R=reflect(-v,n);
    vec3 H=normalize(key+v);
    float x=surface.x, t=surface.y;
    float f=clamp(dot(v,n),0.,1.);
    float fresnel=.0204+.9796*pow(1.-f,5.);
    // A broad reflection of the warm lamp passes over the curvature.
    // Integrate the smallest hot spot at the projected sample footprint.
    vec3 delta=H-n;
    float area=dot(dFdx(delta),dFdx(delta))+dot(dFdy(delta),dFdy(delta));
    float w=.0082+.28*min(2.,area);
    float reflection=.012/w*exp(-dot(delta,delta)/w);
    float rim=1.-smoothstep(.04,.24,abs(R.x+.44));
    float window=rim*smoothstep(.1,.67,R.y)*smoothstep(.03,.35,R.z);
    float cupping=1.-smoothstep(.53,.9,t);
    // A second, dimmer strip of light comes from the front of the balcony.
    vec3 front=normalize(vec3(-2.18,1.97,5.)-P);
    vec3 r=normalize(front+v)-n;
    float ww=.0076+.21*min(2.,area);
    float box=.0076/ww*exp(-dot(r,r)/ww);
    float border=1.-smoothstep(.7,1.,abs(x));
    float throat=smoothstep(.002,.088,t);
    float a=(t-.127-.094*x*x+.045*x)/(.092+.016*x);
    float light=exp(-a*a)*border*(.94-.23*x);
    float cover=water*throat*mix(.27*(1.-.59*smoothstep(.72,5.6,t)),.91,cupping)*(1.-smoothstep(.78,1.,abs(x)));
    float spine=1.-smoothstep(.02,.63,abs(x+.18+.13*sin(4.3*t)));
    vec3 shadow=vec3(.062,.013,.006);
    vec3 room=mix(vec3(.096,.029,.035),vec3(.76,.76,.91),smoothstep(-.04,.53,R.y));
    vec3 radiance=shadow+room*(.15+fresnel*.86);
    radiance+=vec3(.804,.568,.386)*light;
    radiance+=vec3(3.55,3.23,2.45)*reflection+vec3(.22,.17,.15)*window;
    radiance+=vec3(3.33,3.02,2.83)*box*(.2+.8*cupping);
    radiance+=vec3(.345,.266,.155)*spine*(1.-cupping);
    float alpha=cover*(.38+.52*max(light,max(.9*box,reflection)));
    gl_FragColor=vec4(radiance,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function tear(head, faceZ) {
  const section = surface(faceZ)
  const row = []
  const geo = meniscus()
  const { position, uv } = geo.attributes
  const water = { value: 0 }
  const glass = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: { water },
      vertexShader: `
      varying vec3 P,N;
      varying vec2 surface;
      void main(){
        surface=uv;
        vec4 world=modelMatrix*vec4(position,1.);
        P=world.xyz;
        N=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*world;
      }
    `,
      fragmentShader,
      transparent: true,
      depthWrite: false,
    }),
  )
  glass.name = 'Tear'
  head.add(glass)
  let last
  return (time) => {
    glass.visible = time > 53.13 && time < 58.88
    if (!glass.visible || last === time) return
    last = time
    const fill = smoothstep(time, 53.13, 54.81)
    const release = smoothstep(time, 54.783, 55.7)
    const slide =
      0.276 * smoothstep(time, 54.827, 56.125) + 0.724 * smoothstep(time, 55.663, 57.868)
    const fade = 1 - smoothstep(time, 57.156, 58.88)
    const swell = sin(slide * PI)
    water.value = fill * fade
    const width = (1.388 + 1.226 * fill - 0.366 * release - 0.297 * slide) * (0.83 + 0.17 * fade)
    const length = 1.07 + 2.71 * fill + 1.87 * release + 2.37 * swell
    const tip = length + 57 * slide
    for (let j = 0; j <= M; j++) {
      // Keep more rings where the lower edge curls back into the wood.
      const t =
        j < 40 ? 1 - cos((0.5 * PI * j) / 40) : 1 + ((tip / length - 1) * (j - 40)) / (M - 40)
      const distance = Math.max(0, tip - length * t)
      section(4 * distance, row)
      const [x, y, z, slope, curve] = row
      const cap = t < 1 ? 3.228 * sqrt(t) * (1 - t) ** 1.64 : 0
      const film = smoothstep(t, 0, 0.46) * smoothstep(distance, 0, 1.86)
      const r =
        width * cap +
        0.883 * film * (0.952 + 0.081 * sin(1.03 * distance) + 0.132 * sin(0.4 * distance))
      const bell =
        t < 0.744 ? sqrt(Math.sin((PI * t) / 0.744)) * (1 - smoothstep(t, 0.36, 0.744)) : 0
      const depth =
        (0.68 * bell + 0.32 * cap) * (0.23 + 1.76 * fill - 0.29 * slide) * fade + 0.085 * film
      for (let i = 0; i <= N; i++) {
        const u = sin((i / N - 0.5) * PI),
          dx = u * r
        const h = 0.089 + depth * (1 - u * u) ** 0.72
        const k = j * (N + 1) + i
        position.setXYZ(k, (x + dx) * 0.001, y * 0.001, (z + dx * (slope + curve * dx) + h) * 0.001)
        uv.setXY(k, u, t)
      }
    }
    position.needsUpdate = uv.needsUpdate = true
    geo.computeVertexNormals()
  }
}
