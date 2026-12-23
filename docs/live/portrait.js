import * as T from '../vendor/three.module.min.js'
import { key, rim, dx, dy, arc } from './apertures.js'
import { counts, visibility } from './portrait-data.js'

// Twelve scalar readings of visibility are stored on each vertex of the
// rigid portrait. No screen coordinates or previous frames are involved.
export async function readPortrait() {
  const input = Uint8Array.from(atob(visibility), (c) => c.charCodeAt(0))
  const stream = new Blob([input]).stream().pipeThrough(new DecompressionStream('deflate'))
  const n = counts.reduce((a, b) => a + b)
  const residuals = new Uint8Array(await new Response(stream).arrayBuffer())
  if (residuals.length !== n * 12) throw Error('Portrait lighting length mismatch')
  const bytes = new Uint8Array(n * 12)
  for (let k = 0; k < 12; k++) {
    const start = k === 0 || k === 9 || k === 11
    let d = 0
    for (let i = 0; i < n; i++) {
      d += residuals[k * n + i]
      bytes[12 * i + k] = (d + (start ? 0 : bytes[12 * i + k - 1])) & 63
    }
  }
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.round((255 * bytes[i]) / 63)
  return bytes
}

function shade(material, window, edge) {
  const variant = material.customProgramCacheKey()
  const old = material.onBeforeCompile
  const m = material.clone()
  m.customProgramCacheKey = () => variant + '-portrait'
  m.onBeforeCompile = (shader, renderer) => {
    old.call(m, shader, renderer)
    shader.uniforms.cone = { value: window }
    shader.uniforms.footlight = edge
    shader.vertexShader =
      `
      attribute vec4 lamp0,lamp1,lamp2;
      uniform mat3 cone;
      uniform float footlight;
      // Choose a covered point on a thin tooth or petal. At its edge
      // the pixel centre can lie far outside the illuminated triangle.
      centroid varying vec3 opening;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float sun=dot(lamp0.xyz,cone[0])+dot(vec3(lamp0.w,lamp1.xy),cone[1])+dot(vec3(lamp1.zw,lamp2.x),cone[2]);
      opening=vec3(sun,mix(lamp2.y,lamp2.z,footlight),lamp2.w);
    `,
      )
    if (variant === 'walnut') {
      shader.defines = { ...shader.defines, WOOD_LOCK: 1 }
    }
    const lights = T.ShaderChunk.lights_fragment_begin.replace(
      'getSpotLightInfo( spotLight, geometryPosition, directLight );',
      `getSpotLightInfo( spotLight, geometryPosition, directLight );
      #if UNROLLED_LOOP_INDEX == 0
        directLight.color *= .075+.925*opening.x;
      #elif UNROLLED_LOOP_INDEX == 1
        directLight.color *= .16+.84*opening.y;
        #ifdef WOOD_LOCK
          // Near a grazing angle the bright edge of a lock is narrower
          // than one sample. Blend into a wider lobe for this lamp only.
          float eyeCos=abs(dot(geometryViewDir,geometryNormal));
          float span=max(fwidth(eyeCos),geometryRoughness);
          float coat=smoothstep(0.205,0.71+.56*span,eyeCos);
          vec3 halfway=normalize(geometryViewDir+directLight.direction);
          float nh=max(0.,dot(geometryNormal,halfway));
          float broad=pow(nh,16./(1.+span*2.));
          reflectedLight.directSpecular+=directLight.color*(0.21*broad*(1.-coat)/(1.+span*2.));
          directLight.color*=mix(0.006,1.,coat);
        #endif
      #else
        directLight.color *= .23+.77*opening.z;
      #endif
      `,
    )
    shader.fragmentShader =
      'centroid varying vec3 opening;\n' +
      shader.fragmentShader.replace('#include <lights_fragment_begin>', lights).replace(
        '#include <aomap_fragment>',
        `
        #include <aomap_fragment>
        float sky = clamp(opening.z,0.,1.);
        reflectedLight.indirectDiffuse*=mix(vec3(.29,.19,.16),vec3(1.),sky);
        reflectedLight.indirectSpecular*=.15+.85*sky;
      `,
      )
  }
  return m
}

// Interpolate in the local tangent frame of each lamp. A turn through a
// pool of light moves the shade along a cheek without re-rasterising it.
export function portrait(head, data) {
  const parts = head.children.filter((o) => o.userData.portrait)
  const ok =
    data &&
    parts.length === counts.length &&
    parts.every((m, i) => m.geometry.attributes.position.count === counts[i])
  const window = new T.Matrix3()
  const edge = { value: 0 }
  let offset = 0
  for (const m of parts) {
    m.receiveShadow = false
    if (!ok) continue
    const n = m.geometry.attributes.position.count
    const buffer = new T.InterleavedBuffer(data.subarray(offset, offset + n * 12), 12)
    for (let i = 0; i < 3; i++)
      m.geometry.setAttribute('lamp' + i, new T.InterleavedBufferAttribute(buffer, 4, 4 * i, true))
    m.material = shade(m.material, window, edge)
    offset += 12 * n
  }
  if (!ok) return () => {}
  const inverse = new T.Matrix4(),
    d = new T.Vector3()
  const ramp = (x) => Math.min(1, Math.max(0, x))
  const tap = (u, i) => Math.max(0, 1 - Math.abs(u - i))
  return () => {
    inverse.copy(head.matrixWorld).invert()
    d.set(-1.9, 5.6, 2.5).applyMatrix4(inverse)
    const z = Math.max(0.01, d.dot(key.centre))
    const x = 2 * ramp(0.5 + (0.5 * d.dot(key.right)) / (dx * z)) - 1
    const y = 2 * ramp(0.5 + (0.5 * d.dot(key.up)) / (dy * z)) - 1
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) window.elements[4 + 3 * j + i] = tap(x, i) * tap(y, j)
    d.set(1.8, 4, -1.3).applyMatrix4(inverse)
    edge.value = ramp(
      0.5 + (0.25 * (d.dot(rim.right) - d.dot(rim.up))) / (arc * Math.max(0.01, d.dot(rim.centre))),
    )
  }
}
