import * as T from '../vendor/three.module.min.js'

// Carry the outline of the ribs through the arch of the back. The
// radial parameter also gives the millimetres to the edge, measured
// along its normal, so the binding keeps its width at the waist.
export function back(put, shape) {
  const rim = shape.getPoints(32)
  rim.pop()
  const n = rim.length,
    rows = 16
  const position = [0, -0.091, -0.1008],
    uv = [0.13, 0],
    tri = []
  for (let i = 0; i < n; i++) tri.push(0, 1 + ((i + 1) % n), 1 + i)
  for (let k = 1; k <= rows; k++) {
    const t = 1 - (1 - k / rows) ** 1.58
    for (let i = 0; i < n; i++) {
      const p = rim[i],
        a = rim[(i + n - 1) % n],
        b = rim[(i + 1) % n]
      const x = b.x - a.x,
        y = b.y - a.y,
        r = p.y + 0.091
      const distance = (p.x * y - r * x) / Math.hypot(x, y)
      position.push(p.x * t, r * t - 0.091, -0.0975 - 0.0033 * (1 - t * t))
      uv.push((1 - t) * distance, t)
      if (k > 1) {
        const j = 1 + n * (k - 2) + i,
          l = 1 + n * (k - 2) + ((i + 1) % n)
        tri.push(j, l, l + n, j, l + n, j + n)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(tri)
  geo.computeVertexNormals()
  const wood = new T.MeshPhysicalMaterial({
    roughness: 0.34,
    clearcoat: 0.73,
    clearcoatRoughness: 0.268,
    side: T.FrontSide,
  })
  wood.name = 'Bookmatched rosewood'
  wood.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 board;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nboard=vec3(position.xy,uv.x)*1000.;',
      )
    shader.fragmentShader =
      `
      varying vec3 board;
      float fibre(float x){return cos(x)*(1.-smoothstep(.66,2.78,fwidth(x)));}
      float line(float x,float halfWidth){
        float w=max(.045,fwidth(x));
        return (1.-smoothstep(halfWidth-.54*w,halfWidth+.54*w,abs(x)))*min(1.,halfWidth*2./w);
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      float u=abs(board.x), y=board.y, edge=board.z;
      // Each leaf came from the same cut. Follow the cathedrals of
      // the figure with narrow, filtered pores through the shellac.
      float ax=u+3.45*sin(.013*y+.021*u)+1.09*sin(y*.032-u*.067)+.28*sin(.086*y+.24*u);
      float q=length(vec2(ax-23.,.16*(y+201.)));
      float burl=length(vec2(ax-93.,.103*(y+51.)));
      float growth=q+.24*ax+2.7*sin(.074*ax+y*.012)+.34*sin(.34*q+.53);
      float figure=1.6*sin(.025*q-.042*burl)+1.87*sin(.079*ax)+cos(.162*growth-.19*ax);
      float grain=.146*fibre(growth*.134+figure)+.182*fibre(growth*1.28+figure*1.68)
             +.126*fibre(growth*2.73+.88*ax+1.08*sin(.73*growth))+.099*fibre(5.82*growth+1.83*sin(.44*ax+.031*y));
      float pores=fibre(ax*11.16+.497*sin(.087*y+ax));
      float streak=fibre(.167*ax+.081*q+figure+.42*cos(.74*growth));
      float band=.106*fibre(1.24*ax+figure)+.041*fibre(2.76*ax-1.922*figure)+.137*fibre(.086*ax+y*.007);
      vec3 tint=mix(vec3(.118,.028,.014),vec3(.047,.009,.011),.53*smoothstep(.12,.994,streak));
      tint*=1.+.83*grain+band+.103*pores;
      // Ebony purfling and maple slip. The fine feathered centre join
      // ends in a lozenge of mother of pearl above the heel of the bout.
      vec3 ebony=vec3(.024,.006,.006);
      vec3 maple=vec3(.62,.327,.142);
      float inlay=max(line(edge,4.24),line(u,3.62));
      tint=mix(tint,ebony,inlay);
      float rule=max(line(edge-3.09,.43),line(edge-5.96,.26));
      float fillet=line(u,1.92)*(.59+.39*fibre((y-1.18*u)*1.39));
      float join=max(line(u-2.59,.31),line(u,.294));
      float gem=u*.8+.39*abs(y+295.);
      tint=mix(tint,maple,max(rule,max(join,fillet)));
      tint=mix(tint,ebony,line(gem,5.7));
      tint=mix(tint,vec3(.73,.56,.347),max(line(gem,2.35),line(gem-4.46,.46)));
      diffuseColor.rgb=tint;
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.038*grain+.016*pores+.025*band,.3,.62);
    `,
        )
  }
  put(geo, wood)
}

// Sweep the same outline between the two bindings. The tangent is shared
// across joins, so a lamp travels around the waist as a single reflection.
// The grain follows distance along the bent rib from the end block.
export function ribs(put, shape) {
  const rim = shape.getPoints(54)
  rim.pop()
  const n = rim.length
  const p = [],
    normal = [],
    uv = [],
    tri = []
  const section = []
  for (let i = 0; i <= 4; i++) section.push([-0.096, (Math.PI * (i - 4)) / 8])
  for (let i = 0; i <= 4; i++) section.push([-0.002, (Math.PI * i) / 8])
  let s = 0
  for (let i = 0; i <= n; i++) {
    const v = rim[i % n],
      a = rim[(i + n - 1) % n],
      b = rim[(i + 1) % n]
    if (i) s += v.distanceTo(a)
    const t = b.clone().sub(v).normalize().add(v.clone().sub(a).normalize()).normalize()
    const x = t.y,
      y = -t.x
    for (let j = 0; j < section.length; j++) {
      const [z, angle] = section[j]
      const nx = x * Math.cos(angle),
        ny = y * Math.cos(angle),
        nz = Math.sin(angle)
      p.push(v.x + 0.0015 * nx, v.y + 0.0015 * ny, z + 0.0015 * nz)
      normal.push(nx, ny, nz)
      uv.push(s, -z - 0.0015 * nz)
      if (i && j) {
        const k = i * section.length + j,
          h = k - section.length
        tri.push(h - 1, k - 1, k, h - 1, k, h)
      }
    }
  }
  // Both halves meet at the heel.
  for (let i = 0; i < uv.length; i += 2) uv[i] = Math.min(uv[i], s - uv[i])
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(tri)
  const side = new T.MeshPhysicalMaterial({
    roughness: 0.34,
    clearcoat: 0.88,
    clearcoatRoughness: 0.242,
    side: T.DoubleSide,
  })
  side.name = 'Bent rosewood'
  side.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 rib;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nrib=uv*1000.;',
      )
    shader.fragmentShader =
      `
      varying vec2 rib;
      float pore(float x){return cos(x)*(1.-smoothstep(.48,2.7,fwidth(x)));}
      float binding(float d,float r) {
        float w=max(.036,.55*fwidth(d));
        return (1.-smoothstep(r-w,r+w,abs(d)))*min(1.,r/w);
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      float x=rib.x,y=rib.y;
      float split=y+.89*sin(.038*y+.036*x)+.38*sin(x*.047-y*.13);
      float cut=split+.71*sin(split*.29+.026*x)+2.7*sin(x*.022-.049*y);
      float band=pore(.348*cut+.4*sin(y*.23));
      float fibre=pore(1.67*split+.4*cos(.73*cut))+.49*pore(5.33*cut+.05*x);
      float wave=pore(8.7*split+2.4*sin(.41*cut));
      vec3 timber=mix(vec3(.131,.031,.017),vec3(.061,.009,.008),.47+.28*band);
      timber*=1.+.135*fibre+.099*wave+.118*pore(.114*y+.73*sin(.017*x));
      float edge=min(y-.5,97.5-y);
      vec3 ebony=vec3(.016,.004,.007), maple=vec3(.543,.253,.091);
      vec3 bone=vec3(.768,.622,.394);
      float mount=4.97-.034*y;
      timber=mix(timber,ebony,max(binding(edge,4.91),binding(x,mount+1.03)));
      timber=mix(timber,maple,max(binding(edge-3.92,.48),binding(edge-5.84,.225)));
      timber=mix(timber,bone,max(binding(x,mount),binding(x-mount-1.27,.347)));
      diffuseColor.rgb=timber;
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor+=.016*band+.021*fibre;
    `,
        )
  }
  put(g, side)
}
