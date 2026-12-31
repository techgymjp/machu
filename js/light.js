// すき間から漏れる光。横1列ごとに、すき間の広さだけで太さと強さが決まる
import * as THREE from '../vendor/three.module.min.js';
import { CFG } from './config.js';
import { lightOf } from './gap.js';
import { GLSL_NOISE } from './stone.js';

const VERT = `attribute float aI; varying float vI; varying float vV; varying vec3 vP; void main(){ vP=position; vI=aI; vV=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const FRAG = {
  slit: `float a=min(1.,vI*3.); vec3 c=mix(vec3(1.,.72,.36),vec3(1.,.97,.86),min(1.,vI*1.6));`,
  glow: `float d=(vV-.5)*2.; float a=vI*.2*exp(-d*d*7.)*(1.-d*d); vec3 c=vec3(1.,.62,.27);`,
  beam: `float haze=.45+1.1*fbm(vec2(vP.x*.02+time*.05,vP.z*.012-time*.09)); float a=vI*.62*pow(1.-vV,1.35)*haze*smoothstep(0.,.03,vV); vec3 c=mix(vec3(1.,.8,.5),vec3(1.,.55,.25),vV);`,
  floor: `float d=(vV-.5)*2.; float a=vI*(.5+.9*fbm(vP.xz*.09))*.9*exp(-d*d*3.5)*(1.-d*d); vec3 c=vec3(1.,.66,.32);`,
};

export class Leak {
  constructor(joint, scene, groundY) {
    this.joint = joint; this.groundY = groundY; this.group = new THREE.Group(); scene.add(this.group);
    this.sun = new THREE.Vector3(25, 640, -330);   // 光の筋の向きを決める、朝日の位置
    this.strips = {}; this.time = { value: 0 };
    this.half = new Uint16Array(joint.nx * 4); this.tex = new THREE.DataTexture(this.half, joint.nx, 1, THREE.RGBAFormat, THREE.HalfFloatType); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
    for (const name in FRAG) {
      const n = joint.nx, geo = new THREE.BufferGeometry(), idx = [], uv = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { uv.set([0, 0, 0, 1], i * 4); if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); }
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setAttribute('aI', new THREE.BufferAttribute(new Float32Array(n * 2), 1)); geo.setIndex(idx);
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { time: this.time }, vertexShader: VERT, fragmentShader: `uniform float time; varying float vI; varying float vV; varying vec3 vP; ${GLSL_NOISE} void main(){ ${FRAG[name]} gl_FragColor=vec4(c*a,a); }`, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: name === 'slit' ? THREE.NormalBlending : THREE.AdditiveBlending, premultipliedAlpha: name === 'slit' }));
      m.frustumCulled = false; m.renderOrder = name === 'slit' ? 3 : 2; this.group.add(m); this.strips[name] = geo;
    }
  }
  // lift = 石が浮いている高さ（ミリ）。戻り値は光の合計（0〜1）
  update(lift, dim = 1) {
    const { joint: J, groundY } = this, E = CFG.gapScale, zf = CFG.depth / 2, row = (J.nz - 1) * J.nx, S = this.strips;
    let sum = 0;
    for (let i = 0; i < J.nx; i++) {
      const g = J.colMax[i] + lift, I = lightOf(g); sum += I;
      const x = i * CFG.cell - CFG.width / 2, y0 = J.lower[row + i] * E, h = Math.min(g, 26) * E, ym = y0 + h / 2;
      const set = (n, x1, y1, z1, x2, y2, z2, a) => { const P = S[n].attributes.position, A = S[n].attributes.aI; P.setXYZ(i * 2, x1, y1, z1); P.setXYZ(i * 2 + 1, x2, y2, z2); A.setX(i * 2, a); A.setX(i * 2 + 1, a); };
      const far = Math.max(0, 1 - Math.max(0, lift - 12) / 14);   // 大きく上げた時は、空がそのまま見える
      set('slit', x, y0, zf + 1, x, y0 + h, zf + 1, I * far);
      const H = THREE.DataUtils.toHalfFloat; this.half[i * 4] = H(I * far); this.half[i * 4 + 1] = H(ym); this.half[i * 4 + 2] = H(h);
      const r = 10 + Math.min(g, 12) * 7;
      set('glow', x, ym - r, zf + 16, x, ym + r, zf + 16, I * dim);
      const s = this.sun, t = (ym - groundY) / (s.y - ym), gx = x + (x - s.x) * t, gz = zf + (zf - s.z) * t;
      set('beam', x, ym, zf + 2, gx, groundY, gz, I * dim * (0.35 + 0.65 * far));
      const p = 6 + Math.min(g, 12) * 5;
      set('floor', gx, groundY + 1, gz - p, gx, groundY + 1, gz + p, I * dim);
    }
    for (const n in S) S[n].attributes.position.needsUpdate = S[n].attributes.aI.needsUpdate = true;
    this.tex.needsUpdate = true; return sum / J.nx;
  }
}
