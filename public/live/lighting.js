import * as T from '../vendor/three.module.min.js'

export function lighting(scene, renderer) {
  const studio = new T.Scene()
  studio.background = new T.Color(0x28171a)
  // Large luminous panels give the carved wood and brass a common reflected room.
  for (const [x, y, z, w, h, intensity, c] of [
    [-3, 2, 3, 1, 5, 3.6, 0xffdbaa],
    [4, 2, 2, 0.55, 6, 3.6, 0xfcdbb3],
    [-1, 4, -2, 4, 2, 4, 0xffce88],
    [2, 3, -4, 1, 4, 2, 0x8da9ff],
    [0, 1, 5, 4, 0.5, 1, 0xffba76],
  ]) {
    const panel = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(intensity) }),
    )
    panel.position.set(x, y, z)
    panel.lookAt(0, 0, 0)
    studio.add(panel)
  }
  const env = new T.PMREMGenerator(renderer)
  scene.environment = env.fromScene(studio, 0.035, 0.1, 20, { size: 128 }).texture
  env.dispose()
  scene.environmentIntensity = 0.74
  scene.add(new T.HemisphereLight(0xffe8ca, 0x462736, 0.52))
  function spot(x, y, z, c, i, angle) {
    const light = new T.SpotLight(c, i, 0, angle, 0.66)
    light.position.set(x, y, z)
    light.target.position.set(0, 1.55, 0)
    scene.add(light, light.target)
    return light
  }
  const key = spot(-1.9, 5.6, 2.5, 0xffd5ac, 99, 0.34)
  key.castShadow = true
  // Fit the cone to the moving silhouette, including the train, so
  // the guitar and hands have about a millimetre per shadow texel.
  key.shadow.mapSize.set(1536, 1536)
  Object.assign(key.shadow.camera, { near: 3, far: 7 })
  Object.assign(key.shadow, { bias: -0.000175, normalBias: 0, focus: 0.56 })
  spot(1.8, 4, -1.3, 0xffaa60, 53, 0.59)
  spot(2, 2.5, 0.6, 0xadd0ff, 5, 0.8)
  const points = new T.BufferGeometry(),
    pos = []
  let seed = 45761
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 920; i++) pos.push(random() * 4 - 2, random() * 4, random() * 3 - 1.3)
  points.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  const dust = new T.Points(
    points,
    new T.ShaderMaterial({
      uniforms: { t: { value: 0 }, scale: { value: 1 } },
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
      vertexShader: `
   uniform float t,scale; varying float brightness;
   void main(){
    vec3 p=position;
    p.y=mod(p.y+t*.064,4.)+.86;
    p.x+=.2*sin(t*.54+position.y*7.);
    vec4 v=modelViewMatrix*vec4(p,1.);
    float d=length(p.xz-vec2(-.48,.61)*(p.y-1.55));
    brightness=(.28+.24*sin(t*1.4+position.x*18.))*(1.-smoothstep(.2,1.58,d))*smoothstep(.24,.86,-v.z);
    gl_PointSize=clamp(scale*projectionMatrix[1].y/(-v.z),1.,5.);
    gl_Position=projectionMatrix*v;
   }`,
      fragmentShader: `varying float brightness;
   void main(){gl_FragColor=vec4(1.,.78,.44,brightness*(1.-smoothstep(.1,.5,length(gl_PointCoord-.5))));}`,
    }),
  )
  scene.add(dust)
  return (t) => {
    dust.material.uniforms.t.value = t
    dust.material.uniforms.scale.value = renderer.domElement.height * 0.0027
  }
}
