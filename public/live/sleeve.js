// Pleated silk gathered into a round socket at the shoulder. Open out
// the folds outside the binding, then turn the lining back to the wood.
export function sleeve(T, arm, length, sheet, round, gilt, velvet) {
  const { sin, cos, PI } = Math
  const { smoothstep } = T.MathUtils
  const silk = new T.MeshPhysicalMaterial({
    roughness: 0.454,
    vertexColors: true,
    side: T.DoubleSide,
    metalness: 0.03,
    sheen: 0.35,
    sheenColor: 0xd3362b,
    sheenRoughness: 0.622,
  })
  function cut(u, v, turn = 0) {
    const a = 2 * PI * u
    const gathers = smoothstep(v, 0.052, 0.274)
    const lip = smoothstep(v, 0.62, 1)
    const cap = 0.054 + 0.0197 * sin(PI * v) - 0.0202 * (1 - v) ** 11
    const r = cap + gathers * (0.005 * cos(14 * a) + 0.00112 * cos(7 * a + 0.84) * sin(PI * v))
    const radius = r + turn * (0.0392 - r)
    const h = -0.036 + (length * 0.385 + 0.036) * v + 0.035 * length * sin(7 * a) * v * gathers
    return [radius * sin(a), (h - 0.0055 * turn * lip) / length, radius * cos(a)]
  }
  const drape = sheet(arm, silk, 154, 26, (u, v) => cut(u, v))
  const uv = drape.geometry.attributes.uv
  const tint = new T.BufferAttribute(new Float32Array(uv.count * 3), 3)
  const dye = new T.Color(),
    wine = new T.Color(0x6d061e),
    red = new T.Color(0xc61029)
  // A darker warp in the valleys keeps the scale of the folds legible
  // under the raking light, even when seen from the upper balcony.
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i)
    const fold = 0.5 + 0.5 * cos(28 * PI * u)
    const value = (0.49 + 0.41 * fold + 0.09 * sin(14 * PI * u)) * smoothstep(v, 0.0, 0.225)
    dye.copy(wine).lerp(red, value)
    tint.setXYZ(i, dye.r, dye.g, dye.b)
  }
  drape.geometry.setAttribute('color', tint)
  sheet(arm, velvet, 154, 4, (u, v) => cut(u, 1, v))
  for (const [v, r] of [
    [0.008, 0.0026],
    [0.048, 0.0015],
    [0.843, 0.00154],
    [0.981, 0.00267],
  ]) {
    round(arm, gilt, r, (u) => cut(u, v), v < 0.1 ? 64 : 154, 7)
  }
  silk.customProgramCacheKey = () => 'damask'
  silk.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 fold;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfold=uv;')
    shader.fragmentShader =
      'varying vec2 fold;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      // A running stitch caught in the trough between the two cords.
      float warp=fold.x*14., v=fold.y;
      float yarn=warp*38.+v*47.;
      float fill=cos(yarn)*(1.-smoothstep(.71,2.65,fwidth(yarn)));
      float seam=abs(v-.915-.023*cos(12.56637*warp));
      float f=max(.002,fwidth(seam));
      float line=(1.-smoothstep(.005-.5*f,.005+.5*f,seam))*min(1.,.011/f);
      diffuseColor.rgb*=vec3(1.+.046*fill);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.316,.104),line);
    `,
      )
  }
}
