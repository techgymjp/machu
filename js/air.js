// 空、太陽、空気の遠近、谷の霧
import * as THREE from '../vendor/three.module.min.js';
const NOISE = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.5+vn(p*2.03+7.)*.25+vn(p*4.1+3.)*.125+vn(p*8.3+1.)*.0625;}`;
export const U = { sunDir: { value: new THREE.Vector3(0, 1, 0) }, haze: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, zen: { value: new THREE.Color() }, sunCol: { value: new THREE.Color() }, mist: { value: 0.5 }, veil: { value: 0 }, time: { value: 0 },
  fogOn: { value: 0 }, fogTop: { value: 0 }, fogBox: { value: new THREE.Vector4(0, 0, 1, 1) }, fogCol: { value: new THREE.Color(1, 1, 1) }, clearTex: { value: null } };   // 町をおおう霧（ゲーム用）
const AIR = `uniform vec3 sunDir,haze,glow; uniform float mist,veil,fogOn,fogTop; uniform vec4 fogBox; uniform vec3 fogCol; uniform sampler2D clearTex; varying vec3 vWp;
vec3 airMix(vec3 c){ vec3 r=vWp-cameraPosition; float d=length(r); vec3 v=r/d; float s=max(0.,dot(v,sunDir));
  float f=1.-exp(-d*(.00005+.00011*mist)); float y0=cameraPosition.y,y1=vWp.y,k=.0062;            // 谷ほど濃い霧
  float a=exp(-(y0+190.)*k),b=exp(-(y1+190.)*k),dy=(y1-y0)*k; float m=abs(dy)<.001?a:(a-b)/dy; f=1.-(1.-f)*exp(-m*d*.00125*mist);
  f=1.-(1.-f)*exp(-max(0.,d-13.)*veil);   // 走るゲームで、近くまで包む霧
  c=mix(c,haze+glow*(pow(s,6.)*.55+pow(s,40.)*.6),clamp(f,0.,1.));
  if(fogOn>0.){ float cl=smoothstep(0.,.55,texture2D(clearTex,(vWp.xz-fogBox.xy)/fogBox.zw).r); c=mix(c,fogCol*vec3(.76,.81,.87),(1.-cl)*smoothstep(fogTop+12.,fogTop-10.,vWp.y)*fogOn*.985); }
  return c; }`;
export function air(mat, extra) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      w=instanceMatrix*w;
      #endif
      vWp=(modelMatrix*w).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + AIR).replace('#include <opaque_fragment>', 'outgoingLight=airMix(outgoingLight);\n#include <opaque_fragment>');
    extra?.(s);
  };
  mat.customProgramCacheKey = () => 'air' + (extra ? extra.toString() : '');   // 中身のちがう素材が、混ざらないように
  return mat;
}
export function sky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(16000, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U, vertexShader: `varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 sunDir,haze,glow,zen,sunCol; uniform float time,mist,veil; varying vec3 d; ${NOISE} void main(){ vec3 v=normalize(d); float h=max(0.,v.y),s=max(0.,dot(v,sunDir));
      vec3 c=mix(haze,zen,1.-exp(-h*4.2)); c+=glow*(pow(s,6.)*.5*exp(-h*1.6)+pow(s,60.)*.8);
      vec2 q=v.xz/(v.y+.13); float n=fbm(q*1.15+time*.004+fbm(q*2.2)*.9), n2=fbm(q*1.15+sunDir.xz*.09+time*.004+fbm(q*2.2)*.9);
      float cl=smoothstep(.44,.70,n)*smoothstep(.0,.16,h)*.85; vec3 cc=haze*1.05+sunCol*.10+glow*.25*pow(s,3.)+sunCol*clamp((n-n2)*1.3,-.05,.22); c=mix(c,cc,cl);
      c+=sunCol*1.6*smoothstep(.99985,.99995,dot(v,sunDir))*(1.-cl*.8); c=mix(c,haze,min(1.,veil*24.)); gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  m.frustumCulled = false; m.renderOrder = -10; return m;
}
// 谷からわく雲。[東, 北, 高さ, 大きさ]
export function mists() {
  const L = [], r = i => { const a = Math.sin(i * 91.7) * 43758.5; return a - Math.floor(a); };
  for (let i = 0; i < 9; i++) L.push([-330 - r(i) * 330, -250 + i * 125 + r(i + 9) * 60, -165 - r(i + 3) * 150, 300 + r(i + 5) * 240]);
  for (let i = 0; i < 9; i++) L.push([330 + r(i + 20) * 380, -150 + i * 125, -170 - r(i + 23) * 150, 300 + r(i + 25) * 260]);
  for (let i = 0; i < 5; i++) L.push([-260 + r(i + 40) * 330, 480 + r(i + 43) * 160, -95 + r(i + 41) * 70, 170 + r(i + 44) * 130]);
  for (let i = 0; i < 6; i++) L.push([-900 + i * 380, 1250 + r(i + 60) * 700, -60 + r(i + 61) * 190, 620 + r(i + 62) * 400]);
  const g = new THREE.PlaneGeometry(1, 1), m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U,
    vertexShader: `varying vec2 q; varying float id,di; uniform float time; void main(){ q=uv; vec4 c=instanceMatrix*vec4(0.,0.,0.,1.); float s=length(instanceMatrix[0].xyz); id=fract(c.x*.013+c.z*.017); c.x+=sin(time*.02+id*40.)*45.; c.y+=sin(time*.031+id*70.)*12.; vec4 v=viewMatrix*c; di=-v.z; v.xy+=position.xy*vec2(s*1.7,s*.62); gl_Position=projectionMatrix*v; }`,
    fragmentShader: `varying vec2 q; varying float id,di; uniform float time,mist; uniform vec3 haze,glow,sunCol; ${NOISE} void main(){ vec2 p=(q-.5)*2.; float e=1.-dot(p,p); if(e<=0.) discard; float n=fbm(q*vec2(4.2,2.4)+id*50.+vec2(time*.013,-time*.006)+fbm(q*3.+id*9.)*.8);
      float a=smoothstep(.30,.78,n*.95+e*.42-.12)*smoothstep(0.,.45,e)*smoothstep(60.,330.,di); vec3 c=haze*1.04+sunCol*.13*smoothstep(-.7,.8,p.y+n-.4); gl_FragColor=vec4(c,a*clamp(mist*1.15,0.,.93));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }), L.length), o = new THREE.Object3D();
  L.map(l => l).sort((a, b) => b[1] - a[1]).forEach(([x, y, h, z], i) => { o.position.set(x, h, -y); o.scale.setScalar(z); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false; m.renderOrder = 8; return m;
}
// 南緯13.16度の太陽。h は時刻（太陽の正中を12時とする）、decl は季節（6月21日ごろ 23.44、12月21日ごろ −23.44）
export function sunAt(h, decl = 23.44) {
  const la = -13.163 * Math.PI / 180, de = decl * Math.PI / 180, H = (h - 12) * 15 * Math.PI / 180;
  const up = Math.sin(la) * Math.sin(de) + Math.cos(la) * Math.cos(de) * Math.cos(H), east = -Math.cos(de) * Math.sin(H), north = Math.cos(la) * Math.sin(de) - Math.sin(la) * Math.cos(de) * Math.cos(H);
  return new THREE.Vector3(east, up, -north);
}

// 町をおおう霧の層。なでた所は、見る人の目から地面までが晴れる
export function fogLayers(gm, n = 4) {
  const g = new THREE.Group(), geo = new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2);
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, gm: { value: gm }, lay: { value: i / (n - 1) }, ty: g.ty ||= { value: 0 } },
    vertexShader: `varying vec3 w; void main(){ w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform sampler2D gm,clearTex; uniform float lay,ty,time,fogOn; uniform vec4 fogBox; uniform vec3 fogCol,sunCol,glow; varying vec3 w;
      float puffs(vec2 p){ float a=texture2D(gm,p/120.+lay*.37).a, b=texture2D(gm,p.yx/64.-lay*.61+a*.06).a, c=texture2D(gm,p/21.+lay*.2+b*.05).b; return a*.5+b*.36+c*.2; }
      void main(){
      vec3 v=w-cameraPosition; vec3 q=v.y<-.01?w+v*((w.y-ty)/-v.y):w; float c=texture2D(clearTex,(q.xz-fogBox.xy)/fogBox.zw).g;
      vec2 p=w.xz+vec2(time*1.6,-time*.7)*(1.+lay); vec2 e=vec2(5.5,-5.5);
      float n=puffs(p),lit=clamp(.5+(n-puffs(p+e))*8.,0.,1.);
      float d=(1.-c)*1.25-.12+(n-.5)*1.1*smoothstep(0.,.35,c)*smoothstep(1.02,.6,c); float al=smoothstep(.05,.75,d)*mix(.22,.98,smoothstep(.22,.7,n))*mix(1.,.72,lay)*fogOn;
      al*=smoothstep(700.,300.,length(v.xz)); gl_FragColor=vec4(fogCol*mix(vec3(.33,.40,.50),vec3(1.12,1.04,.93),clamp(lit*.8+(n-.5)*.7+.12,0.,1.)),clamp(al,0.,1.));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); m.position.y = 2 + i * 3.6; m.renderOrder = 10 + i; m.frustumCulled = false; g.add(m); }
  return g;
}
