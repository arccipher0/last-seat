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
    low = make(),
    wide = make(),
    haze = make()
  plate.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType)
  const quad = new T.PlaneGeometry(2, 2),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const uniforms = {
    image: { value: null },
    stepUV: { value: new T.Vector2() },
    nearGlow: { value: low.texture },
    farGlow: { value: haze.texture },
    depth: { value: plate.depthTexture },
    inv: { value: new T.Matrix4() },
    eye: { value: new T.Vector3() },
    optics: { value: new T.Vector4() },
    amount: { value: 1 },
    bar: { value: 0 },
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
  const print = shader(`
   uniform sampler2D depth;
   uniform mat4 inv;
   uniform vec3 eye;
   uniform vec4 optics;
   uniform float amount,bar;
   float dist(float d){return optics.x*optics.y/(optics.y-d*(optics.y-optics.x));}
   float coc(float z){return clamp((1.-optics.z/z)*optics.w,-18.,18.);}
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
    float radius=abs(coc(z));
    if(radius>.85){
      vec3 sum=c;
      float weight=1.;
      vec2 w=vec2(1.,0.);
      for(int i=0;i<16;i++){
        w=mat2(-.737369,.67549,-.67549,-.737369)*w;
        vec2 q=w*sqrt((float(i)+.5)/16.)*radius;
        float zz=dist(texture2D(depth,st+q*stepUV).x);
        float k=smoothstep(-1.1,.9,abs(coc(zz))-length(q));
        vec3 l=sampleAt(q);
        k*=1.+1.34*min(1.,l.g);
        sum+=l*k;weight+=k;
      }
      c=mix(c,sum/weight,smoothstep(.85,2.,radius));
    }
    vec4 wp=inv*vec4(2.*st-1.,2.*depthValue-1.,1.);
    vec3 delta=wp.xyz/wp.w-eye;
    vec3 ray=normalize(delta);
    float d=length(delta);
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
    gl_FragColor.rgb+=.017*noise+vec3(.009,.006,.022);
   }`)
  function pass(src, dest, material, r) {
    uniforms.image.value = src.texture
    uniforms.stepUV.value.set(r / src.width, r / src.height)
    renderer.setRenderTarget(dest)
    renderer.render(material, ortho)
  }
  return (scene, cam) => {
    const { width: w, height: h } = renderer.domElement
    plate.setSize(w, h)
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
    pass(plate, low, extract, 1)
    pass(low, wide, blur, 1.66)
    pass(wide, haze, blur, 1.55)
    pass(plate, null, print, 1)
  }
}
