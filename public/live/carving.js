import { brush } from './stain.js'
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
    if (variant === 'digit') {
      // Instanced spheres and turned blanks are unit sized. Keep the
      // grain in actual millimetres as the wooden pieces rotate.
      shader.vertexShader =
        'varying vec3 touchP;\n' +
        shader.vertexShader.replace(
          'grainP=position;',
          `
        grainP=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        touchP=(instanceMatrix*vec4(position,1.)).xyz;
      `,
        )
      shader.fragmentShader =
        'varying vec3 touchP;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float neck=smoothstep(.038,.068,touchP.y)*(1.-smoothstep(.025,.04,abs(touchP.x)));
        float proximity=1.-smoothstep(.001,.019,touchP.z-.011);
        outgoingLight*=1.-neck*proximity*vec3(.43,.51,.56);
        #include <opaque_fragment>
      `,
        )
    }
    shader.fragmentShader =
      'varying vec3 grainP;\n' +
      (variant === 'face' ? brush : '') +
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
      float foot = fwidth(phase);
      float fibre=.044*cos(phase)*(1.-smoothstep(.62,2.7,foot));
      fibre+=.063*(pow(max(0.,sin(phase)),8.)-.13672)*(1.-smoothstep(.19,1.09,foot));
      float streak=6550.*r+sin(89.*p.y+933.*r);
      fibre+=.045*sin(streak)*(1.-smoothstep(.7,2.85,fwidth(streak)));
      float ring=r*173.+sin(p.y*41.);
      float turn=p.z*105.+r*462.;
      float age=.029*cos(ring)*(1.-smoothstep(.85,2.89,fwidth(ring)))+.032*sin(turn)*(1.-smoothstep(.85,2.89,fwidth(turn)));
      float shade=(fibre+age)*${variant === 'face' ? '.73' : '1.18'};
      diffuseColor.rgb*=1.-vec3(.65,1.,1.37)*shade;
      ${variant === 'face' ? 'diffuseColor.rgb=stain(diffuseColor.rgb,p*1000.);' : ''}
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

// Chased walnut. Two fine sienna inlays lie along the actual carved
// channels. Integrate their width as the lock recedes or turns edge on.
function finish(material, name, surface) {
  material.customProgramCacheKey = () => name
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 veinUV;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nveinUV=uv;')
    shader.fragmentShader =
      'varying vec2 veinUV;\n' +
      shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\n' + surface,
      )
  }
}

export function walnut(material) {
  finish(
    material,
    'walnut',
    `
    float u = veinUV.x, v = veinUV.y;
    float g = .04*sin(10.56*u);
    vec2 d = vec2(v-g-.225,v+g-.57);
    vec2 s = max(fwidth(d), vec2(.001));
    vec2 w = vec2(.019,.011);
    vec2 line = (1.-smoothstep(w*.24,w*1.39+s*.49,abs(d)))*min(w*1.7/s,vec2(1.));
    float grain = v*108.+1.72*sin(u*13.+8.*v);
    float streak = sin(grain)*(1.-smoothstep(.36,2.68,fwidth(grain)));
    diffuseColor.rgb*=1.+.067*streak;
    diffuseColor.rgb+=vec3(.059,.014,.005)*(line.x+.75*line.y);
    roughnessFactor+=.014*streak-.05*line.x;
  `,
  )
}

export function petals(material) {
  finish(
    material,
    'carmine',
    `
    float u = veinUV.x, v = veinUV.y;
    float phase = 91.*u+2.4*sin(12.*u+v*2.);
    float pleat = cos(phase) * (1.-smoothstep(.41,2.76,fwidth(phase)));
    diffuseColor.rgb *= vec3(.76,.68,.84)*(1.+.049*pleat);
    float edge = smoothstep(.938,1.,v);
    diffuseColor.rgb += vec3(.048,.004,.003)*edge;
    roughnessFactor+=.035+.059*(1.-v)+.014*pleat-.05*edge;
  `,
  )
}
