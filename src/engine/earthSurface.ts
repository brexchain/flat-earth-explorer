/** The Earth mesh: one lat/lon grid, morphed on the GPU, with the ten inspection modes in one shader. */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial, Vector3, type Texture } from 'three';
import { TERRAIN_MODES, type SharedUniforms, type TerrainMode } from '../types/earth';
import { PROJECTION_GLSL, RELIEF_EXAGGERATION, KM_PER_UNIT } from './projection';

const VERT = /* glsl */ `
attribute vec2 ll; uniform float uMorph, uExag; uniform sampler2D uRelief; varying vec2 vLL; varying vec2 vUv2; varying float vDist;
${PROJECTION_GLSL}
void main(){
  vLL = ll; vUv2 = vec2((ll.y+180.)/360., (ll.x+90.)/180.); vec3 t = texture2D(uRelief, vUv2).rgb;
  float h = t.r*t.r*8849. - t.g*t.g*10935.*.55;
  vec4 mv = modelViewMatrix*vec4(earthProject(ll, h*uExag, uMorph),1.); vDist = length(mv.xyz); gl_Position = projectionMatrix*mv;
}`;
const FRAG = /* glsl */ `
uniform sampler2D uRelief,uDay,uNight,uClouds; uniform vec3 uSunDir,uNpc,uHazeCol; uniform float uNightFloor,uHaze,uHorizon,uTime;
varying vec2 vLL; varying vec2 vUv2; varying float vDist;
${PROJECTION_GLSL}
vec3 ramp(float t, vec3 a, vec3 b, vec3 c){ return t<.5?mix(a,b,t*2.):mix(b,c,t*2.-1.); }
float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float line(float v){ float w=max(fwidth(v),1e-5), d=abs(fract(v-.5)-.5)/w; return (1.-min(d,1.))*(1.-smoothstep(.12,.35,w)); }
void main(){
  vec3 r = texture2D(uRelief,vUv2).rgb; float land=r.r*r.r, sea=r.g*r.g, hM=land*8849.-sea*10935.; bool isLand = land>.0002&&sea<.0006;
  vec3 raw=texture2D(uDay,vUv2).rgb, N=earthNormal(vLL,1.); float cz=dot(N,uSunDir), day=smoothstep(-.14,.12,cz), sh=.5+r.b, decl=degrees(asin(uSunDir.y));
  vec3 nat = 1.-exp(-raw*1.9*(.45+1.1*r.b)); float lum=dot(nat,vec3(.3,.59,.11));
  vec3 col=nat; bool under=!gl_FrontFacing, lit=true;
  #ifdef DETAIL
  if(vDist<14.){ float k=1.-smoothstep(4.,14.,vDist); float n=noise(N*900.)*.5+noise(N*2600.)*.3+noise(N*8000.)*.2; col*=1.+(n-.5)*(isLand?.55:.16)*k; }
  #endif
  if(uMode==3||under){ lit=false;
    col = isLand? vec3(.30,.27,.22)*sh : ramp(clamp(sqrt(sea)*1.02,0.,1.),vec3(.42,.86,.80),vec3(.03,.28,.60),vec3(.10,.01,.22))*(.35+1.3*r.b);
    if(!isLand){ float c=line(hM/1000.); col+=c*vec3(.10,.22,.28)*.6; if(hM<-6500.) col=mix(col,vec3(.95,.15,.45),smoothstep(6500.,9500.,-hM)*.75); }
  } else if(uMode==1){ // seasons: snow line and vegetation follow the solar declination
    float s = cos(radians(vLL.x-decl)); float t = s*46.-20.-land*46.; float w = noise(N*40.)*6.;
    float snow = smoothstep(1.,-7.,t+w-3.);
    vec3 veg = lum<.12&&!isLand?nat: mix(vec3(.42,.29,.12),vec3(.09,.24,.06),smoothstep(2.,17.,t+w)); float arid=smoothstep(.02,.16,raw.r-raw.b);
    col = isLand? mix(mix(veg*(.45+1.1*r.b),nat,arid*.75),vec3(.93,.96,1.)*(.45+r.b),snow) : mix(nat+vec3(0.,.02,.05),vec3(.75,.86,.95),smoothstep(-4.,-12.,t+w));
  } else if(uMode==2){ lit=false; // lidar x-ray
    float slope=clamp(length(vec2(dFdx(r.b),dFdy(r.b)))*9.,0.,1.); vec3 g=isLand?ramp(sqrt(land),vec3(0.,.22,.26),vec3(0.,.85,.72),vec3(.95,1.,.85)):vec3(0.,.04,.09)*(1.+2.*r.b);
    col=g*(.25+1.3*r.b)+slope*vec3(.35,1.,.85)*(isLand?.7:.12); col*=1.-.22*(.5-.5*sin(vLL.x*18.))*(1.-smoothstep(.5,2.,fwidth(vLL.x*18.))); 
  } else if(uMode==4){ lit=false;
    float slope=clamp(abs(r.b-.5)*2.6,0.,1.); col = isLand? mix(ramp(sqrt(land),vec3(.10,.38,.20),vec3(.72,.58,.22),vec3(1.)),vec3(.90,.18,.10),slope*.75)*(.45+1.1*r.b) : vec3(.03,.08,.16)*(.5+r.b);
    if(isLand) col*=1.-.35*line(hM/500.);
  } else if(uMode==5){ lit=false; // modelled surface temperature
    float t=cos(radians(vLL.x-decl*.7))*48.-20.-land*52.+(isLand?day*12.-5.:0.)+(isLand?0.:2.); float q=clamp((t+45.)/85.,0.,1.);
    col = q<.33?mix(vec3(.05,0.,.22),vec3(.45,.02,.55),q*3.):q<.66?mix(vec3(.45,.02,.55),vec3(.98,.35,.08),q*3.-1.):mix(vec3(.98,.35,.08),vec3(1.,.97,.6),q*3.-2.); col*=.6+.75*r.b;
  } else if(uMode==6){ // what the observer can see
    float a=acos(clamp(dot(N,uNpc),-1.,1.)); float in1=1.-smoothstep(uHorizon*.98,uHorizon*1.02,a); float ring=1.-smoothstep(0.,.006+uHorizon*.03,abs(a-uHorizon));
    col=mix(vec3(lum)*vec3(.20,.24,.34),nat*1.15,in1)+ring*vec3(1.,.75,.2); float w=line(degrees(a)/10.); col+=w*vec3(.12,.16,.22)*(1.-in1);
  } else if(uMode==7){ lit=false; col=isLand?vec3(.09,.11,.16)*(.5+r.b):vec3(.02,.03,.06)*(.6+r.b); }
  else if(uMode==8){ float t=cos(radians(vLL.x-decl*.7))*50.-20.-land*50.; vec3 band=ramp(clamp((t+25.)/55.,0.,1.),vec3(.25,.45,.95),vec3(.3,.75,.6),vec3(.95,.55,.2)); col=mix(vec3(lum),band,.45)*(.6+.8*r.b); float c=line(t/10.); col=mix(col,vec3(1.),c*.35); }
  else if(uMode==9){ lit=false; float a=degrees(asin(clamp(cz,-1.,1.)));
    vec3 z = a>-.833?vec3(1.,.93,.72):a>-6.?vec3(1.,.52,.22):a>-12.?vec3(.62,.22,.55):a>-18.?vec3(.22,.16,.55):vec3(.05,.06,.18);
    col = mix(z,vec3(lum),.28)*(.45+.8*lum+.35*r.b); float c=max(max(line((a+.833)/200.),line((a+6.)/200.)),max(line((a+12.)/200.),line((a+18.)/200.))); col=mix(col,vec3(1.),c*.8); if(a<-18.) col+=texture2D(uNight,vUv2).rgb*.5; }
  if(lit){ vec3 n=texture2D(uNight,vUv2).rgb; float l=smoothstep(.02,.35,dot(n,vec3(.33))); vec3 dark=col*vec3(.50,.62,1.)*uNightFloor+l*vec3(1.4,.95,.45)*(uNightFloor*.6+.55); col=mix(dark,col*1.08,day); }
  #ifdef GRATICULE
  { vec2 g=abs(fract(vLL/15.-.5)-.5)/fwidth(vLL/15.); float eq=1.-min(abs(vLL.x)/fwidth(vLL.x)/1.5,1.); col=mix(col,vec3(.7,.85,1.),.35*(1.-min(min(g.x,g.y),1.))); col=mix(col,vec3(1.,.75,.3),eq*.7); }
  #endif
  if(uHaze>0.) col=mix(uHazeCol,col,exp(-vDist*uHaze));
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`;
function grid(nx: number): BufferGeometry {
  const ny = nx / 2, ll = new Float32Array((nx + 1) * (ny + 1) * 2), idx = new Uint32Array(nx * ny * 6);
  for (let y = 0, i = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) { ll[i++] = 90 - (y / ny) * 180; ll[i++] = -180 + (x / nx) * 360; }
  for (let y = 0, i = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const a = y * (nx + 1) + x, b = a + nx + 1; idx[i++] = a; idx[i++] = b; idx[i++] = a + 1; idx[i++] = b; idx[i++] = b + 1; idx[i++] = a + 1; }
  const geo = new BufferGeometry(); geo.setAttribute('ll', new BufferAttribute(ll, 2)); geo.setIndex(new BufferAttribute(idx, 1)); return geo;
}
export function createEarthSurface(tex: { relief: Texture; day: Texture; night: Texture; clouds?: Texture }, shared: SharedUniforms, mobile: boolean) {
  // Relief shading comes from the texture, so the overview gets by with a coarse grid; close-ups swap in the dense one
  const coarse = grid(mobile ? 256 : 400); let fine: BufferGeometry | null = null;
  const u = {
    ...shared, uRelief: { value: tex.relief }, uDay: { value: tex.day }, uNight: { value: tex.night }, uClouds: { value: tex.clouds ?? tex.relief }, uExag: { value: RELIEF_EXAGGERATION / 1000 / KM_PER_UNIT },
    uNightFloor: { value: 0.45 }, uHaze: { value: 0 }, uHazeCol: { value: new Color(0.5, 0.65, 0.85) }, uNpc: { value: new Vector3(0, 1, 0) }, uHorizon: { value: 0.05 },
  };
  // One compiled variant per mode/graticule/detail: far cheaper per pixel than branching on uniforms
  const cache = new Map<number, ShaderMaterial>(); let mode = 0, grat = false, detail = false;
  const variant = (): ShaderMaterial => {
    const key = mode * 4 + (grat ? 2 : 0) + (detail ? 1 : 0); let m = cache.get(key);
    if (!m) { const defines: Record<string, number> = { uMode: mode }; if (grat) defines['GRATICULE'] = 1; if (detail) defines['DETAIL'] = 1; m = new ShaderMaterial({ side: DoubleSide, uniforms: u, defines, vertexShader: VERT, fragmentShader: FRAG }); cache.set(key, m); }
    return m;
  };
  const mesh = new Mesh(coarse, variant()); mesh.frustumCulled = false; mesh.name = 'earth';
  return { mesh, uniforms: u, setMode(m: TerrainMode) { mode = TERRAIN_MODES.indexOf(m); mesh.material = variant(); }, setGraticule(on: boolean) { grat = on; mesh.material = variant(); },
    /** Close-up ground noise; only worth its cost when the camera is within ~14 units of the ground */
    setDetail(on: boolean) { if (on !== detail) { detail = on; mesh.material = variant(); mesh.geometry = on ? (fine ??= grid(mobile ? 512 : 900)) : coarse; } }, dispose() { coarse.dispose(); fine?.dispose(); for (const m of cache.values()) m.dispose(); } };
}
