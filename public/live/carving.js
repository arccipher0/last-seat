// Maple carved across a slightly eccentric growth axis. Use original object
// coordinates so the varnish stays fixed as the joint rotates. The fine lines
// fade before their projected spacing falls below one screen pixel.
export function varnish(material, variant) {
  material.customProgramCacheKey = () => 'turning-' + variant
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 grainP;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n grainP=position;',
      )
    shader.fragmentShader =
      'varying vec3 grainP;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 p = grainP;
      ${variant === 'limb' ? 'p.y *= .29;' : ''}
      // Side grain gently arcs around the nose, fingers and chin.
      float wav = .002*sin(p.y*22.+p.x*56.)+.00032*sin(p.y*107.+p.z*61.);
      float r = length(vec2(p.x+.115+wav,p.z*.73-.072));
      float phase=r*1560.+3.*sin(230.*r)+1.8*sin(121.*r)+.3*sin(857.*r);
      float fibre=.045*cos(phase)+.074*pow(max(0.,sin(phase)),8.);
      fibre*=1.-smoothstep(1.,4.,fwidth(phase));
      float streak=6550.*r+sin(89.*p.y+933.*r);
      fibre+=.045*sin(streak)*(1.-smoothstep(.8,3.9,fwidth(streak)));
      float age=.029*cos(r*173.+sin(p.y*41.))+.032*sin(p.z*105.+r*462.);
      float shade=(fibre+age)*${variant === 'face' ? '.82' : '1.18'};
      diffuseColor.rgb*=1.-vec3(.65,1.,1.37)*shade;
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.36*shade,.19,.65);
      `,
        )
  }
}
