import * as T from '../vendor/three.module.min.js'

// The varnish sees the player and the night scenery through a second,
// reflected perspective. The hall itself is already lit in the deck material.
export function reflection(renderer, hall, letter) {
  const floor = hall.root.getObjectByName('Marquetry'),
    m = floor.material
  const reflected = new T.PerspectiveCamera(),
    flip = new T.Matrix4().makeScale(1, -1, 1)
  const mirror = new T.Matrix4().makeScale(1, -1, 1).setPosition(0, 1.7, 0)
  const rt = new T.WebGLRenderTarget(1, 1)
  const dims = { value: new T.Vector2() },
    amount = { value: 0 }
  const setup = m.onBeforeCompile
  m.onBeforeCompile = (shader) => {
    setup(shader)
    Object.assign(shader.uniforms, { deck: { value: rt.texture }, screen: dims, glaze: amount })
    shader.fragmentShader =
      'uniform sampler2D deck; uniform vec2 screen;uniform float glaze;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    vec2 uvScreen=gl_FragCoord.xy/screen;
    uvScreen.y=1.-uvScreen.y;
    vec2 drift=vec2(.0006,.0016)*sin(W.z*152.+.66*sin(W.x*6.));
    vec2 off=vec2(.0019,.0046);
    vec3 sky=texture2D(deck,uvScreen+drift).rgb*.32;
    sky+=texture2D(deck,uvScreen+drift+off).rgb*.17;
    sky+=texture2D(deck,uvScreen+drift-off).rgb*.17;
    off.x*=-1.;
    sky+=texture2D(deck,uvScreen+drift+off).rgb*.17;
    sky+=texture2D(deck,uvScreen+drift-off).rgb*.17;
    float a=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
    outgoingLight+=glaze*(.093+.42*pow(1.-a,3.))*sky*(.24+.76*contact)*vec3(1.,.82,.74);
    #include <opaque_fragment>
   `,
      )
  }
  return (scene, camera) => {
    amount.value = 0
    if (!floor.visible || camera.position.y < 0.855 || camera.userData.focus < 0.69) return
    const { width: w, height: h } = renderer.domElement
    dims.value.set(w, h)
    rt.setSize(Math.ceil(w / 5), Math.ceil(h / 5))
    reflected.matrixAutoUpdate = false
    reflected.matrix.multiplyMatrices(mirror, camera.matrixWorld).multiply(flip)
    reflected.matrixWorldNeedsUpdate = true
    reflected.projectionMatrix.copy(camera.projectionMatrix)
    reflected.projectionMatrix.elements[9] *= -1
    // Keep lens shift and invert the projected y, leaving geometry right-handed.
    reflected.projectionMatrixInverse.copy(reflected.projectionMatrix).invert()
    hall.root.visible = letter.visible = false
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(rt)
    renderer.render(scene, reflected)
    renderer.setRenderTarget(null)
    renderer.shadowMap.autoUpdate = true
    hall.root.visible = letter.visible = true
    amount.value = T.MathUtils.smoothstep(camera.userData.focus, 0.69, 1.39)
  }
}
