import * as T from '../vendor/three.module.min.js'
import { mergeVertices } from '../vendor/BufferGeometryUtils.js'

import { stringX, stringRadius, nutY, nutZ } from './action.js'

const slope = 0.185,
  tau = Math.PI * 2
// Station and height are measured in the same plane as the rollers.
const head = (x, y, z) => [x, 0.479 + y, -0.002 + z - y * slope]

const rollers = [0.043, 0.077, 0.111]
const rollerRadius = 0.0049
// Independent run to the tangent of each roller, then three full turns.
export function winding(s) {
  const sign = s < 3 ? -1 : 1,
    lane = Math.min(s, 5 - s),
    y = rollers[lane],
    r = stringRadius(s)
  const u = sign * (0.0178 - 0.0048 * lane)
  const start = [stringX(s, nutY), nutY, nutZ + r]
  const [, cy, cz] = head(u, y, 0),
    radius = rollerRadius + r
  const angle =
    Math.atan2(start[2] - cz, cy - nutY) - Math.asin(radius / Math.hypot(cy - nutY, start[2] - cz))
  const coil = new T.Curve()
  coil.getPoint = (t, out = new T.Vector3()) => {
    const a = angle + t * tau * 3
    return out.set(
      u + (lane === 0 ? -sign : sign) * t * 6.4 * r,
      cy + radius * Math.sin(a),
      cz + radius * Math.cos(a),
    )
  }
  return { start, coil }
}

// The two slots flare out behind the nut to clear the outer strings.
function blank() {
  const outline = new T.Shape()
  outline.moveTo(-25.62, 0)
  outline.lineTo(25.62, 0)
  outline.bezierCurveTo(25.62, 4, 27.8, 6, 30.12, 7.25)
  outline.quadraticCurveTo(31.28, 8.15, 31.28, 10.92)
  outline.lineTo(31.28, 119)
  outline.bezierCurveTo(31.28, 127, 34.72, 132, 33.62, 142.4)
  outline.bezierCurveTo(33.1, 149.7, 29.72, 154.47, 23.15, 154.47)
  outline.bezierCurveTo(17.39, 154.47, 16.51, 151.99, 13.55, 151.99)
  outline.bezierCurveTo(9.18, 151.99, 7.48, 160.8, 0, 160.8)
  outline.bezierCurveTo(-7.48, 160.8, -9.18, 151.99, -13.55, 151.99)
  outline.bezierCurveTo(-16.51, 151.99, -17.39, 154.47, -23.15, 154.47)
  outline.bezierCurveTo(-29.72, 154.47, -33.1, 149.7, -33.62, 142.4)
  outline.bezierCurveTo(-34.72, 132, -31.28, 127, -31.28, 119)
  outline.lineTo(-31.28, 10.92)
  outline.quadraticCurveTo(-31.28, 8.15, -30.12, 7.25)
  outline.bezierCurveTo(-27.8, 6, -25.62, 4, -25.62, 0)
  for (const s of [-1, 1]) {
    const cut = new T.Path()
    cut.moveTo(2.85 * s, 17)
    cut.quadraticCurveTo(2.85 * s, 7.75, 10.1 * s, 7.75)
    cut.lineTo(19.27 * s, 7.75)
    cut.quadraticCurveTo(23.71 * s, 7.75, 23.71 * s, 13.05)
    cut.lineTo(23.71 * s, 116)
    cut.bezierCurveTo(23.71 * s, 129.32, 2.85 * s, 129.32, 2.85 * s, 116)
    cut.lineTo(2.85 * s, 17)
    outline.holes.push(cut)
  }
  const shell = new T.ExtrudeGeometry(outline, {
    depth: 20.002,
    bevelThickness: 0.847,
    bevelSize: 0.72,
    bevelSegments: 7,
    steps: 1,
    curveSegments: 13,
  })
  shell.deleteAttribute('uv')
  shell.deleteAttribute('normal')
  const wood = mergeVertices(shell, 0.0015)
  shell.dispose()
  const p = wood.attributes.position
  const normal = new T.Vector3(0, slope, 1).normalize()
  const front = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i) - 10.001
    p.setXYZ(i, ...head(x * 0.001, y * 0.001, z * 0.001))
    if (Math.abs(z) > 10.847) front.push([i, Math.sign(z)])
  }
  wood.computeVertexNormals()
  for (const [i, s] of front) wood.attributes.normal.setXYZ(i, 0, s * normal.y, s * normal.z)
  return wood
}

function veneer() {
  const material = new T.MeshStandardMaterial({ roughness: 0.459, color: 0x571d12 })
  material.name = 'Slotted peghead'
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 peg;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     float y=(position.y-.479)*1000.;
     peg=vec3(position.x*1000.,y,position.z*1000.+2.+.185*y);
   `,
      )
    shader.fragmentShader =
      `
    varying vec3 peg;
    float grain(float phase){
      return cos(phase)*(1.-smoothstep(.83,2.94,fwidth(phase)));
    }
    float border(float d,float r){
      float w=max(.023,fwidth(d));
      return clamp(.5+(r-abs(d))/w,0.,1.)-clamp(.5-(r+abs(d))/w,0.,1.);
    }
   ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
    #include <color_fragment>
    float x=abs(peg.x);
    float y=peg.y;
    float z=peg.z;
    float t=x+.83*sin(y*.043+.221*x)+.546*sin(.14*x-.089*y)+.224*sin(.77*x+.013*y);
    float figure=1.+.173*grain(.434*t+.047*y)+.216*grain(1.114*t+.11*sin(.172*y))+
                   .118*grain(3.16*t-.04*y)+.14*grain(7.66*t+.062*y);
    vec3 rose=vec3(.106,.022,.011)*figure;
    vec3 gold=vec3(.63,.353,.124);
    vec3 shell=vec3(.81,.654,.423);
    float leaf=length(vec2(x-13.29,max(0.,y-116.)));
    float fillet=border(leaf-11.76,.31)*smoothstep(10.,13.,y);
    float rail=border(x-30.17,.286)*(1.-smoothstep(124.,130.,y))*smoothstep(10.,15.,y);
    float front=smoothstep(10.36,10.847,z);
    float slip=border(z-9.12,.318);
    vec2 tip=vec2(x,y-129.);
    float radius=length(tip);
    float theta=atan(tip.x,max(.001,tip.y));
    float sector=.212;
    float a=clamp(floor(.5+theta/sector),0.,5.);
    float ray=(theta-sector*a)*radius;
    float reach=22.1-2.74*sin(theta*2.65);
    float dome=smoothstep(124.,129.,y);
    float arch=1.-smoothstep(1.08,1.16,theta);
    float top=dome*arch;
    float trim=max(border(radius-reach-1.48,.48),border(radius-7.7,.27))*top;
    float frond=sin(3.14159*clamp((radius-5.)/(reach-5.),0.,1.));
    float spine=border(ray,.22)*smoothstep(3.1,4.4,radius)*(1.-smoothstep(reach,reach+.63,radius));
    float peacock=border(ray,1.12*frond)*frond;
    float fan=max(trim,max(spine,.907*peacock)*top);
    float rim=border(radius-3.64,.37);
    float dotIn=border(radius,1.96);
    vec3 inlay=mix(shell,gold,.5+.48*cos(a*3.14159));
    rose=mix(rose,vec3(.031,.0053,.006),.5*front);
    rose=mix(rose,gold,slip*.64);
    rose=mix(rose,shell,(.61*rail+.78*fillet)*front);
    rose=mix(rose,inlay,fan*front);
    rose=mix(rose,gold,rim*front);
    rose=mix(rose,vec3(.32,.008,.012),dotIn*front);
    diffuseColor.rgb=rose;
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.06*(figure-1.)-.077*front*fan,.359,.56);
   `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
    // A satin rubbed surface on the flat of the head. Keep the blue
    // sidelight, with its return coloured by the pores of the veneer.
    vec3 mirror=reflectedLight.directSpecular+reflectedLight.indirectSpecular;
    float power=dot(mirror,vec3(.24,.58,.18));
    float peak=0.037*(.34+.75*figure)+.129*max(fan,max(rail,fillet))*front;
    vec3 bloom=vec3(1.,.68,.54)*power;
    vec3 patina=mix(mirror,bloom,0.68*smoothstep(.017,.23,power));
    outgoingLight=outgoingLight-mirror+patina*peak/(peak+power);
    #include <opaque_fragment>
   `,
        )
  }
  return material
}

export function peghead(put, rod, { pearl, gold, ebony }) {
  put(blank(), veneer())
  const brass = new T.MeshStandardMaterial({
    color: 0xc48643,
    roughness: 0.423,
    metalness: 0.755,
    side: T.DoubleSide,
  })
  brass.name = 'Brushed brass'
  const ring = (point, r, wire, material) =>
    put(new T.TorusGeometry(r, wire, 5, 24).rotateY(Math.PI / 2), material, ...point)
  const sidePlate = new T.Shape()
  sidePlate.moveTo(0, 21.39)
  for (const side of [1, -1]) {
    const y = (v) => (side > 0 ? v : 154 - v)
    sidePlate.bezierCurveTo(0, y(24), 7.24 * side, y(24.1), 7.24 * side, y(29))
    sidePlate.lineTo(7.24 * side, y(125))
    sidePlate.bezierCurveTo(7.24 * side, y(129.9), 0, y(130), 0, y(132.61))
  }
  // The button turns a screw along the side of the wheel. Mount it on
  // two bearings, one on either side of the teeth, with a short collar.
  for (const sign of [-1, 1]) {
    const point = (x, y, z = 0) => head(sign * x * 0.001, y * 0.001, z * 0.001)
    const axle = (a, b, y, z, r, metal, n = 14) =>
      rod(point(a, y, z), point(b, y, z), r * 0.001, metal, n)
    const plate = new T.ExtrudeGeometry(sidePlate, {
      depth: 1.32,
      steps: 1,
      bevelSize: 0.318,
      bevelThickness: 0.21,
      bevelSegments: 3,
      curveSegments: 8,
    })
    const p = plate.attributes.position
    for (let i = 0; i < p.count; i++) p.setXYZ(i, ...point(32.02 + p.getZ(i), p.getY(i), p.getX(i)))
    plate.computeVertexNormals()
    put(plate, brass)
    for (const y of [28.7, 64, 98, 126.75]) {
      axle(33.26, 34.31, y, 0, 1.73, gold)
      rod(point(34.285, y - 0.72, 0.82), point(34.285, y + 0.72, -0.82), 0.000184, ebony, 5)
    }
    for (const station of rollers) {
      const y = station * 1000
      axle(3.01, 32.4, y, 0, rollerRadius * 1000, pearl, 32)
      axle(33.31, 34.31, y, 0, 6.48, ebony, 24)
      // Eighteen teeth. The spokes and the screw share the roller axle.
      const gear = new T.CylinderGeometry(0.00744, 0.00744, 0.00368, 72)
      const pos = gear.attributes.position
      for (let j = 0; j < pos.count; j++) {
        const x = pos.getX(j),
          z = pos.getZ(j)
        const k = Math.round((Math.atan2(x, z) * 72) / tau)
        const scale = k & 2 ? 1 : 0.926
        pos.setX(j, x * scale)
        pos.setZ(j, z * scale)
      }
      gear.computeVertexNormals()
      gear.rotateZ(Math.PI / 2)
      put(gear, brass, ...point(35.84, y))
      axle(37.64, 37.89, y, 0, 5.38, ebony, 24)
      ring(point(37.85, y), 0.00563, 0.00039, gold)
      axle(37.69, 38.35, y, 0, 3.05, brass, 18)
      for (let j = 0; j < 6; j++) {
        const a = (tau * j) / 6
        const ray = (r) =>
          point(37.94, y + Math.cos(a) * r, (Math.sin(a) + slope * Math.cos(a)) * r)
        rod(ray(2.83), ray(5.35), 0.00041, brass, 6)
      }
      axle(38.19, 38.93, y, 0, 1.92, gold)
      rod(point(38.93, y - 1, 0.81), point(38.93, y + 1, -0.81), 0.00021, ebony, 6)
      const stem = (z) => point(35.84, y + 9.2, z)
      for (const end of [-6.19, 6.1]) axle(32.84, 38.46, y + 9.2, end, 2.59, brass)
      const collar = (a, b, r, metal) => rod(stem(a), stem(b), r * 0.001, metal, 16)
      collar(-24, 8.27, 1.52, brass)
      collar(-13.13, -8.72, 2.07, brass)
      collar(-19.4, -12.9, 2.74, gold)
      for (const end of [-14.1, -16.2, -18.53, 7.62]) collar(end - 0.34, end + 0.34, 3, brass)
      const spiral = new T.Curve()
      spiral.getPoint = (t, out = new T.Vector3()) => {
        const a = t * 4.5 * tau
        return out.set(
          ...point(35.84 + 1.67 * Math.sin(a), y + 9.2 + 1.67 * Math.cos(a), -3.96 + 7.92 * t),
        )
      }
      put(new T.TubeGeometry(spiral, 45, 0.00046, 5), gold)
      const key = new T.LatheGeometry(
        [
          [0, -31.88],
          [3.36, -31.45],
          [5.87, -30.47],
          [7.36, -29.12],
          [7.99, -27.5],
          [7.94, -25.08],
          [6.73, -22.7],
          [4.27, -20.59],
          [3.7, -19.37],
          [0, -19.27],
        ].map(([r, z]) => new T.Vector2(r * 0.001, z * 0.001)),
        20,
      )
      key.scale(0.648, 1, 1).rotateX(Math.PI / 2)
      put(key, pearl, ...stem(0))
      collar(-32.59, -31.37, 1.56, brass)
    }
  }
}
