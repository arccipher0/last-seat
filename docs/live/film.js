import * as T from '../vendor/three.module.min.js'

// The same multisample plate feeds the lens, the air in the follow spot,
// and both radii of halation. The physical focal plane travels with the rig.
export function film(renderer) {
  const gl = renderer.getContext()
  if (
    !gl.getExtension('EXT_color_buffer_float') ||
    !gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES).includes(4)
  ) {
    return (scene, cam) => renderer.render(scene, cam)
  }
  const make = (samples = 0) =>
    new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples, depthBuffer: !!samples })
  const plate = make(4),
    auditorium = new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType,
      depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    }),
    field = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, count: 2, depthBuffer: false }),
    sizes = new T.WebGLRenderTarget(1, 1, { format: T.RedFormat, depthBuffer: false }),
    extent = sizes.clone(),
    veil = make(),
    low = make(),
    wide = make(),
    haze = make()
  for (const t of [...field.textures, auditorium.texture]) {
    t.generateMipmaps = true
    t.minFilter = T.LinearMipmapLinearFilter
  }
  plate.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType)
  const quad = new T.PlaneGeometry(2, 2),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const uniforms = {
    image: { value: null },
    stepUV: { value: new T.Vector2() },
    nearGlow: { value: low.texture },
    diffuse: { value: field.texture },
    nearPlate: { value: field.textures[1] },
    foreground: { value: veil.texture },
    sizeMap: { value: extent.texture },
    bounds: { value: sizes.texture },
    farGlow: { value: haze.texture },
    depth: { value: plate.depthTexture },
    inv: { value: new T.Matrix4() },
    eye: { value: new T.Vector3() },
    optics: { value: new T.Vector4() },
    amount: { value: 1 },
    bar: { value: 0 },
    stalls: { value: auditorium.texture },
    stallsDepth: { value: auditorium.depthTexture },
    rack: { value: 0 },
  }
  function shader(source) {
    const mesh = new T.Mesh(
      quad,
      new T.ShaderMaterial({
        uniforms,
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:
          `
     varying vec2 st;
     uniform sampler2D image,nearGlow,farGlow;
     uniform vec2 stepUV;
     vec3 sampleAt(vec2 d){return texture2D(image,st+d*stepUV).rgb;}
     ` + source,
      }),
    )
    mesh.frustumCulled = false
    return mesh
  }
  const extract = shader(`
  vec3 hot(vec2 d){
   vec3 c=min(sampleAt(d),vec3(5.));
   return c*smoothstep(.19,1.1,max(c.r,max(c.g,c.b)));
  }
  void main(){gl_FragColor=vec4(.25*(hot(vec2(-1,-1))+hot(vec2(1,-1))+hot(vec2(1,1))+hot(vec2(-1,1))),1.);}`)
  const blur = shader(`
  void main(){
   vec3 c=sampleAt(vec2(0.))*.25;
   c+=.125*(sampleAt(vec2(1,0))+sampleAt(vec2(-1,0))+sampleAt(vec2(0,1))+sampleAt(vec2(0,-1)));
   c+=.0625*(sampleAt(vec2(1,1))+sampleAt(vec2(-1,1))+sampleAt(vec2(-1,-1))+sampleAt(vec2(1,-1)));
   gl_FragColor=vec4(c,1.);
  }`)
  // Integrate each point of defocused light over its actual area before
  // sampling the aperture. Premultiplication keeps the sharp plane out of
  // distant highlights, including at eyelashes and fine edges of the comb.
  const lens = `
   uniform sampler2D depth;
   uniform vec4 optics;
   float dist(float d){return optics.x*optics.y/(optics.y-d*(optics.y-optics.x));}
   float coc(float z){return clamp((1.-optics.z/z)*optics.w,-19.,19.);}
  `
  const aperture = shader(
    lens +
      `
    uniform sampler2D stallsDepth;
    uniform bool rack;
    layout(location=1) out highp vec4 front;
    void light(ivec2 p, inout vec4 base, inout vec4 layers){
      vec3 c=min(texelFetch(image,p,0).rgb,vec3(5.));
      float z=dist(texelFetch(depth,p,0).x);
      float r=coc(z);
      float a=smoothstep(2.,3.82,-r);
      float w=.045+smoothstep(.7,3.2,r)*(1.+.81*min(1.,c.g));
      base+=vec4(c,1.)*((1.-a)*w);
      // A change of focus cannot make the wood transparent. During the
      // pull, compare the two depth plates to measure the silhouette.
      // Elsewhere establish full coverage before switching lenses.
      float cover=rack ? step(z+.009,dist(texelFetch(stallsDepth,p/2,0).x))
                       : smoothstep(.61,1.69,-r);
      layers+=vec4(c,1.)*cover;
    }
    void main(){
      ivec2 p=min(ivec2(gl_FragCoord.xy)*2,textureSize(image,0)-2);
      vec4 base=vec4(0.),layers=vec4(0.);
      light(p,base,layers);
      light(p+ivec2(1,0),base,layers);
      light(p+ivec2(0,1),base,layers);
      light(p+ivec2(1,1),base,layers);
      gl_FragColor=base*.25;
      front=layers*.25;
    }
  `,
  )
  // Carry foreground coverage past the mesh outline. First find the
  // nearest surface in each 4-pixel tile, then integrate its circle of
  // confusion on the premultiplied plate at half resolution.
  const coverage = shader(
    lens +
      `
    void main(){
      ivec2 p=min(ivec2(gl_FragCoord.xy)*4,textureSize(image,0)-4);
      float z=1.;
      for(int y=0;y<4;y++)
        for(int x=0;x<4;x++)
          z=min(z,texelFetch(depth,p+ivec2(x,y),0).x);
      gl_FragColor=vec4(max(0.,-coc(dist(z)))/19.);
    }
  `,
  )
  // Dilate in tiles. A nine-tap sparse search missed the entire rim of
  // the fan and produced a moving set of square cutouts during the rack.
  const horizontal = shader(`
    uniform sampler2D bounds;
    void main(){
      float r=0.;
      for(int i=-6;i<=6;i++){
        float d=abs(float(i))*4.;
        float zone=19.*texture2D(bounds,st+vec2(float(i)*stepUV.x,0.)).x;
        r=max(r,zone*smoothstep(d-10.,d-5.,zone));
      }
      gl_FragColor=vec4(r/19.);
    }
  `)
  const spread = shader(`
    uniform sampler2D sizeMap,nearPlate;
    void main(){
      float r=0.;
      for(int i=-6;i<=6;i++){
        float d=abs(float(i))*4.;
        float zone=19.*texture2D(sizeMap,st+vec2(0.,float(i)*stepUV.y*4.)).x;
        r=max(r,zone*smoothstep(d-10.,d-5.,zone));
      }
      if(r<1.88){gl_FragColor=vec4(0.);return;}
      float level=max(0.,log2(.225*r));
      vec2 w=vec2(.851,.525);
      vec4 sum=textureLod(nearPlate,st,level);
      for(int i=0;i<16;i++){
        w=mat2(-.737369,.67549,-.67549,-.737369)*w;
        vec2 q=w*sqrt((float(i)+1.1)/16.3)*r*.959;
        sum+=textureLod(nearPlate,st+stepUV*q,level);
      }
      gl_FragColor=sum/17.;
    }
  `)
  const print = shader(
    lens +
      `
   uniform sampler2D diffuse,foreground,nearPlate,sizeMap,stalls,stallsDepth;
   uniform bool rack;
   uniform mat4 inv;
   uniform vec3 eye;
   uniform float amount,bar;
   // The MSAA resolve is linear. A tiny piece of gold can carry a whole
   // lamp in one of the four samples. Integrate that highlight over a
   // pixel in approximately perceptual light, retaining smooth gradients,
   // the bloom from the original plate and the gaps between strings.
   vec3 printLight(vec3 c){return sqrt(max(c,vec3(0.)));}
   vec3 integrate(vec3 c){
     vec3 n=printLight(sampleAt(vec2(0.,1.)));
     vec3 s=printLight(sampleAt(vec2(0.,-1.)));
     vec3 e=printLight(sampleAt(vec2(1.,0.)));
     vec3 w=printLight(sampleAt(vec2(-1.,0.)));
     vec3 lo=min(min(n,s),min(e,w)),hi=max(max(n,s),max(e,w));
     vec3 centre=printLight(c),mean=.25*(n+s+e+w);
     vec3 px=mix(centre,mean,.38*smoothstep(.023,.18,length(centre-mean)));
     vec3 d=px-hi;
     float single=.63*smoothstep(.04,.9,max(d.r,max(d.g,d.b)));
     px=mix(px,clamp(px,lo-.067,hi+.092),single);
     return px*px;
   }
   vec3 atFocus(vec3 c,float r){
     // Near the focal plane keep the individual samples of the MSAA plate.
     vec4 sum=vec4(c,1.);
     vec2 w=vec2(1.,0.);
     for(int i=0;i<7;i++){
       w=mat2(-.737369,.67549,-.67549,-.737369)*w;
       vec2 q=w*sqrt((float(i)+.61)/7.)*r*.91;
       float z=dist(texture2D(depth,st+q*stepUV).x);
       float k=smoothstep(-.72,1.12,abs(coc(z))-length(q));
       sum+=vec4(sampleAt(q),1.)*k;
     }
     return sum.rgb/sum.a;
   }
   vec3 defocus(vec3 c,float r){
     // Each tap covers a patch of the aperture. The continuous optical
     // footprint hides the sample pattern even on the night sky pinholes.
     float level=max(0.,log2(.241*r));
     vec4 sum=textureLod(diffuse,st,level);
     vec2 w=vec2(.92388,.382683);
     for(int i=0;i<12;i++){
       w=mat2(-.737369,.67549,-.67549,-.737369)*w;
       vec2 q=w*sqrt((float(i)+1.1)/12.3)*r*.959;
       sum+=textureLod(diffuse,st+stepUV*q,level);
     }
     return (sum.rgb+.002*c)/(sum.a+.002);
   }
   // Closest approach to the light axis with a smooth aperture at the stage.
   float beam(vec3 ray,float len,vec3 origin,vec3 dir,float size){
     vec3 d=eye-origin;
     float k=dot(ray,dir);
     float sin2=max(.034,1.-k*k);
     float t=(k*dot(d,dir)-dot(d,ray))/sin2;
     vec3 q=d+t*ray;
     float h=dot(q,dir);
     float r=size*clamp(h,.1,6.);
     float u=length(q-dir*h)/r;
     float span=r*inversesqrt(sin2);
     float gate=smoothstep(-span,span,len-t)*smoothstep(-span,span,t);
     gate*=smoothstep(0.,1.4,h)*(1.-smoothstep(4.85,5.94,h));
     return gate*min(2.,span)*(1.-smoothstep(.18,1.12,u))*(.74+.21*sin(u*18.+.32*bar)+.05*cos(u*57.));
   }
   void main(){
    float depthValue=texture2D(depth,st).x;
    float z=dist(depthValue);
    vec3 c=sampleAt(vec2(0.));
    float circle=coc(z);
    float radius=abs(circle);
    if(radius<1.91)
      c=mix(c,integrate(c),1.-smoothstep(1.08,1.91,radius));
    if(radius>.69 && radius<3.82)
      c=mix(c,atFocus(c,radius),smoothstep(.69,1.86,radius));
    if(circle>2.41)
      c=mix(c,defocus(c,radius),smoothstep(2.41,3.4,radius));
    vec4 layer=texture2D(foreground,st);
    // Reconstruct the uncovered background from colour on the far side
    // of the focus plane. Fully defocused edges need the same estimate on
    // both sides of the MSAA silhouette, including gaps between comb teeth.
    vec3 sharp=c;
    float foot=0.,edge=0.,gate=0.;
    float under=z;
    if(layer.a>.0001){
      vec2 off=vec2(0.,5.)*stepUV;
      foot=max(texture2D(sizeMap,st).r,max(texture2D(sizeMap,st-off).r,texture2D(sizeMap,st+off).r))*19.;
      gate=smoothstep(2.,3.82,foot);
      edge=max(smoothstep(.0001,.19,layer.a),smoothstep(.012,.21,textureLod(nearPlate,st,0.).a));
    }
    if(rack && edge>0.){
      under=dist(texture2D(stallsDepth,st).x);
      float r=abs(coc(under));
      vec3 base=textureLod(stalls,st,max(0.,log2(max(.05,r*.233)))).rgb;
      if(r>1.5){
        vec2 w=vec2(1.,0.);
        for(int i=0;i<9;i++){
          w=mat2(-.737369,.67549,-.67549,-.737369)*w;
          vec2 q=w*sqrt((float(i)+1.)/9.3)*r*.888;
          base+=textureLod(stalls,st+stepUV*q,max(0.,log2(r*.233))).rgb;
        }
        base*=.1;
      }
      c=mix(c,base,edge);
    }
    else if(edge>0. && layer.a<.9999){
      float level=max(0.,log2(.188*foot));
      vec2 q=stepUV*foot*.432;
      vec4 bg=textureLod(diffuse,st,level)*1.5;
      bg+=textureLod(diffuse,st+vec2(q.x,0.),level);
      bg+=textureLod(diffuse,st-vec2(q.x,0.),level);
      bg+=textureLod(diffuse,st+vec2(0.,q.y),level);
      bg+=textureLod(diffuse,st-vec2(0.,q.y),level);
      bg+=textureLod(diffuse,st,level+1.35)*.074;
      c=mix(c,(bg.rgb+.00005*c)/(bg.a+.00005),edge);
    }
    // Blend two complete exposures. Only gaps and contours can reveal
    // the stalls, even as the focus plane goes through the chignon.
    c=mix(sharp,c*(1.-layer.a)+layer.rgb,gate);
    vec4 wp=inv*vec4(2.*st-1.,2.*depthValue-1.,1.);
    vec3 delta=wp.xyz/wp.w-eye;
    vec3 ray=normalize(delta);
    float d=length(delta);
    // A beam of light does not share the sharp contour of a blurred edge.
    if(edge>0.){
      float dd=optics.z/(1.+foot/max(.001,optics.w));
      d*=mix(1.,mix(under,dd,layer.a)/z,edge*gate);
    }
    vec3 amber=vec3(-1.9,5.6,2.5);
    float g=beam(ray,d,amber,normalize(vec3(0.,1.29,.1)-amber),.174);
    vec3 blue=vec3(2.8,5.45,-1.67);
    float h=beam(ray,d,blue,normalize(vec3(-.23,.96,-.47)-blue),.164);
    c+=amount*(g*vec3(.053,.028,.010)+h*vec3(.026,.042,.088));
    vec3 b=texture2D(farGlow,st).rgb;
    vec3 n=texture2D(nearGlow,st).rgb;
    c+=vec3(1.,.79,.69)*(.166*b+.033*n);
    c*=1.0-.39*dot(st-.5,st-.5);
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
    gl_FragColor.rgb+=.008*noise+vec3(.009,.006,.022);
   }`,
  )
  function pass(src, dest, material, r) {
    uniforms.image.value = src.texture
    uniforms.stepUV.value.set(r / src.width, r / src.height)
    renderer.setRenderTarget(dest)
    renderer.render(material, ortho)
  }
  return (scene, cam, occluders) => {
    const { width: w, height: h } = renderer.domElement
    plate.setSize(w, h)
    field.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
    veil.setSize(field.width, field.height)
    sizes.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
    extent.setSize(sizes.width, sizes.height)
    low.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
    wide.setSize(Math.ceil(w / 10), Math.ceil(h / 10))
    haze.setSize(wide.width, wide.height)
    const { focus = 0, iris = 0, light = 1, clock = 0 } = cam.userData
    uniforms.eye.value.copy(cam.position)
    uniforms.inv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse)
    uniforms.optics.value.set(cam.near, cam.far, focus, (iris * h) / 960)
    uniforms.amount.value = light
    uniforms.bar.value = clock
    renderer.setRenderTarget(plate)
    renderer.render(scene, cam)
    // For the long focus pull, render what the opening iris actually
    // reveals between the comb teeth. No animation is sampled twice.
    uniforms.rack.value = !!occluders
    if (occluders) {
      auditorium.setSize(field.width, field.height)
      for (const item of occluders) item.visible = false
      renderer.setRenderTarget(auditorium)
      renderer.render(scene, cam)
      for (const item of occluders) item.visible = true
    }
    pass(plate, field, aperture, 1)
    pass(plate, sizes, coverage, 1)
    pass(sizes, extent, horizontal, 1)
    pass(plate, veil, spread, 1)
    pass(plate, low, extract, 1)
    pass(low, wide, blur, 1.66)
    pass(wide, haze, blur, 1.55)
    pass(plate, null, print, 1)
  }
}
