// The paint belongs to the surface of the maple. Project in local
// millimetres, keeping a pixel-wide transition even at grazing angles.
const goldDust = Array.from({ length: 18 }, (_, i) => {
  const x = 34 + 13 * Math.sin(i * 5.43) * Math.sin(i * 1.45) + 10 * Math.sin(i * 0.35)
  const y = -23 - 5 * Math.cos(i * 4.66) - 4 * Math.sin(i * 3.18)
  const r = 0.17 + 0.29 * (0.5 + 0.5 * Math.cos(i * 6.87))
  return `dust += spot(vec2(${x.toFixed(3)},${y.toFixed(3)}),${r.toFixed(3)},${i % 5 ? 'vec2(1.,0.)' : 'vec2(0.,1.)'},cheek,pixel);`
}).join('\n')

export const brush = `
  vec2 spot(vec2 centre,float r,vec2 pigment,vec2 p,float pixel){
    float cover=1.-smoothstep(max(0.,r-.5*pixel),r+.5*pixel,length(p-centre));
    return cover*pigment*min(1.,3.1*r*r/(pixel*pixel));
  }
  vec3 stain(vec3 base, vec3 p){
    vec2 cheek = vec2(abs(p.x),p.y);
    vec2 dp = max(fwidth(cheek),vec2(.015));
    float pixel = .64*length(dp);
    vec2 dust=vec2(0.);
    float a = clamp((cheek.x-13.)/44.,0.,1.);
    float arch = 17.5 + 6.2*sin((a-.06)*3.07876) - 9.5*a + sign(p.x)*.8*(1.-a);
    float thick = 4.3*(1.-pow(a,1.7))*(.3+.7*sin(1.5708*min(1.,a*7.)));
    float dist = max(13.-cheek.x,abs(cheek.y-arch-.5*thick)-.5*thick);
    float aa = max(.01,.51*fwidth(dist));
    float brow = (1.-smoothstep(-aa,aa,dist))*min(1.,.85*thick/aa);
    float t = clamp((cheek.x-15.)/35.,0.,1.);
    float y = cheek.y+1.-5.38*sin(3.14159*t);
    float height=.41*sin(3.14159*t);
    float dy = max(.01,.52*fwidth(y));
    float crease = (1.-smoothstep(-dy,dy,abs(y)-height))*min(1.,height/dy);
    // A trace of gold leaf just along the closed lid. Like the brow it is
    // bound to the maple, so a grazing angle cannot draw a second lash.
    float fillet=-10.3-3.9*sin(3.14159*a)+6.*a*a*a+4.*(.024+sin(a*2.963));
    float leaf=cheek.y-fillet-.23;
    float shoulder=max(.025,.54*fwidth(leaf));
    float ridge=.435*pow(max(0.,sin(3.14159*clamp((a-.061)*1.073,0.,1.))),.9);
    float line=(1.-smoothstep(-shoulder,shoulder,abs(leaf)-ridge))*min(1.,ridge/shoulder);
    if(p.z<=12.)return base;
    base=mix(base,vec3(.946,.485,.131),.91*line);
    if(cheek.y < -10. && cheek.y > -36. && cheek.x<62.){
      ${goldDust}
      base=mix(base, vec3(.32,.077,.024), clamp(.76*dust.x,0.,1.));
      base=mix(base, vec3(1.,.67,.28), clamp(.92*dust.y,0.,1.));
    }
    float mark=spot(vec2(-42.,-48.),1.05,vec2(1.,0.),p.xy,pixel).x;
    base=mix(base,vec3(.05,.008,.011),mark);
    base=mix(base, vec3(.38,.124,.054),.58*crease);
    return mix(base, vec3(.045,.010,.017),brow);
  }
`
