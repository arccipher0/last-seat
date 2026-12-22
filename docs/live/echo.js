import * as T from '../vendor/three.module.min.js'

// A wire in each carved petal carries a glint from the inner arch to the lens
// at its tip. The two octaves of the shell are pitched E3–E5; bass folds up.
export function echo(scene) {
  const geometry = new T.BufferGeometry(),
    coords = [],
    phase = [],
    faces = []
  const N = 25,
    steps = 32,
    events = new Float32Array(N).fill(-10),
    force = new Float32Array(N)
  const uniforms = { age: { value: events }, power: { value: force } }
  for (let k = 0; k < N; k++) {
    for (let i = 0; i <= steps; i++) {
      const t = 0.143 + (0.805 * i) / steps
      for (const sign of [-1, 1]) {
        const angle = (Math.PI * (k + 0.5 + 0.011 * sign)) / N
        const r = 1.52 + t * 1.76 - 0.085 * Math.sin(t * Math.PI)
        const l = Math.min(1, (3.35 - r) / 1.65)
        coords.push(
          r * (1 + 0.07 * l) * Math.cos(angle),
          0.885 + r * (1 + 0.267 * l) * Math.sin(angle),
          -2.916 + 0.21 * Math.sin(t * Math.PI) - 0.23 * t,
        )
        phase.push(k, t)
      }
      if (i) {
        const a = coords.length / 3 - 4
        faces.push(a, a + 1, a + 3, a, a + 3, a + 2)
      }
    }
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(phase, 2))
  geometry.setIndex(faces)
  const common = `
  uniform float age[25];uniform float power[25];
  varying float energy;
  void main(){
    int k=int(uv.x);
    float dt=age[k]-(uv.y-.14)*.46;
    energy=power[k]*smoothstep(-.026,.0,dt)*exp(-max(0.,dt)*11.);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`
  const settings = {
    side: T.DoubleSide,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: common,
    fragmentShader: `varying float energy;void main(){gl_FragColor=vec4(2.7,1.35,.36,energy);}`,
  }
  const wires = new T.Mesh(geometry, new T.ShaderMaterial(settings))
  wires.name = 'Sympathetic wires'
  scene.add(wires)
  const gems = new T.BufferGeometry(),
    centres = []
  for (let i = 0; i < 25; i++) {
    let x = (i * (steps + 1) + 24) * 6
    centres.push(...coords.slice(x, x + 3))
  }
  gems.setAttribute('position', new T.Float32BufferAttribute(centres, 3))
  gems.setAttribute(
    'uv',
    new T.Float32BufferAttribute(Array.from({ length: N }, (_, i) => [i, 0.76]).flat(), 2),
  )
  const lights = new T.Points(
    gems,
    new T.ShaderMaterial({
      ...settings,
      vertexShader: common
        .replace('*11.', '*4.3')
        .replace('gl_Position=', 'gl_PointSize=60.;gl_Position='),
      fragmentShader: `varying float energy;void main(){float d=length(gl_PointCoord-.5);
  gl_FragColor=vec4(4.,1.65,.39,energy*exp(-15.*d));}`,
    }),
  )
  scene.add(lights)
  return (time, playing, last, reduced) => {
    wires.visible = lights.visible = playing && !reduced
    if (!wires.visible) return
    events.fill(10)
    for (const n of last) {
      if (!n) continue
      const note = [-12, -7, -2, 3, 7, 12][n.s] + n.f
      const slot = 24 - (note < 0 ? note + 12 : Math.min(note, 24))
      if (time - n.t < events[slot]) {
        events[slot] = time - n.t
        force[slot] = n.v
      }
    }
  }
}
