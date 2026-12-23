import { ShaderChunk } from '../vendor/three.module.min.js'

// The moving limbs and their surroundings share a spotlight. Each tap is
// evaluated on the receiver's tangent plane. A single reference depth at
// all taps makes a tipped board or a thin sleeve shadow its own surface.
// Use actual texel centres with a C1 reconstruction kernel so the weights
// tend to zero continuously as a point crosses a texel boundary.
const filter = `
float getShadow(sampler2D depths, vec2 size, float intensity, float bias,
                float radius, vec4 clip) {
  vec3 p=clip.xyz/clip.w;
  p.xy=p.xy*size-.5;
  vec3 ax=dFdx(p), ay=dFdy(p);
  vec3 n=cross(ax,ay);
  vec2 slope=clamp(-n.xy*sign(n.z)/max(abs(n.z),1.e-8),vec2(-.00165),vec2(.00165));
  if(any(lessThan(p.xy,vec2(2.))) || any(greaterThanEqual(p.xy,size-3.)) || p.z>=1. || p.z<=0.) return 1.;
  vec2 origin=floor(p.xy);
  float light=0., sum=0.;
  float width=.000081+.000044*min(1.,length(slope)*1100.);
  for(int j=-2;j<=3;++j){
    for(int i=-2;i<=3;++i){
      vec2 centre=origin+vec2(i,j);
      vec2 s=centre-p.xy;
      vec2 kernel=1.-s*s/9.;
      float w=kernel.x*kernel.y;
      w*=w;
      float sampleZ=unpackRGBAToDepth(texelFetch(depths,ivec2(centre),0));
      float z=p.z+bias+dot(slope,s);
      light+=w*smoothstep(-width,width,sampleZ-z);
      sum+=w;
    }
  }
  return mix(1.,light/sum,intensity);
}
`

const shadow = ShaderChunk.shadowmap_pars_fragment.replace(
  /float getShadow\([\s\S]*?(?=vec2 cubeToUV\()/,
  filter,
)

export function penumbra(scene) {
  const done = new Set()
  scene.traverse((o) => {
    const m = o.material
    if (!o.receiveShadow || !m?.isMeshStandardMaterial || done.has(m)) return
    done.add(m)
    const compile = m.onBeforeCompile
    const key = m.customProgramCacheKey()
    m.customProgramCacheKey = () => key + '-penumbra'
    m.onBeforeCompile = (shader, renderer) => {
      compile.call(m, shader, renderer)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <shadowmap_pars_fragment>',
        shadow,
      )
    }
  })
}
