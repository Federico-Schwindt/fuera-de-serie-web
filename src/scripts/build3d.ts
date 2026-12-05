// "Cómo se construye": escena Three.js en tiempo real, guiada por el scroll.
// Un frasco de 5 ml de vidrio grueso que se llena por capas (fondo → corazón → salida), macera en la
// oscuridad junto al resto del lote y termina con atomizador, tubo y etiqueta escrita a máquina.
// Sin assets descargados: geometría por torno, entorno de estudio procedural (PMREM), piso reflectante,
// líquido volumétrico por shader, bloom + grano. Calidad adaptativa para sostener 60 fps.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export type BuildScene = {
  setProgress(p: number, jump?: boolean): void;
  setActive(on: boolean): void;
  resize(): void;
  dispose(): void;
  stats(): { ms: number; dpr: number; fps: number };
  snap(clockAt?: number): string;
};

// ───────────────────────────── helpers
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const win = (t: number, a: number, b: number, c: number, d: number) => ss(a, b, t) * (1 - ss(c, d, t));
const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
const col = (hex: string) => new THREE.Color(hex);

// ───────────────────────────── dimensiones del frasco (1 unidad ≈ 6.5 cm)
const R = 0.132;      // radio exterior del cuerpo
const RI = 0.113;     // radio interior
const RN = 0.087;     // radio exterior del cuello
const RNI = 0.069;    // radio interior del cuello
const BASE = 0.15;    // espesor del fondo macizo
const SH0 = 0.872, SH1 = 0.9, TOP = 1.0;
const LY0 = BASE + 0.004;      // piso del líquido
const RL = R - 0.003;          // radio aparente del líquido (la pared lo magnifica)
const LY1 = 0.86;              // altura máxima del líquido
const fillY = (f: number) => lerp(LY0, LY1, f);
// atomizador: virola + pulsador (perfiles de torno)
const CAP_COLLAR_PTS: [number, number, number?][] = [[RN + 0.004, -0.004], [RN + 0.017, -0.004, 0.003], [RN + 0.017, 0.054, 0.003], [RN + 0.006, 0.058, 0.002], [RN + 0.006, 0.064], [0, 0.064]];
const CAP_ACT_PTS: [number, number, number?][] = [[0, 0.07], [RN + 0.009, 0.07, 0.003], [RN + 0.009, 0.262, 0.016], [0, 0.27]];
const CAP_ALL_PTS: [number, number, number?][] = [[RN + 0.004, -0.004], [RN + 0.017, -0.004, 0.003], [RN + 0.017, 0.054, 0.003], [RN + 0.006, 0.06], [RN + 0.009, 0.07, 0.002], [RN + 0.009, 0.262, 0.016], [0, 0.27]];

/** redondea las esquinas internas de una polilínea (perfil de torno) */
function roundPath(pts: [number, number, number?][], seg = 6): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [x, y, r = 0] = pts[i];
    if (i === 0 || i === pts.length - 1 || r <= 0) { out.push(new THREE.Vector2(x, y)); continue; }
    const p = new THREE.Vector2(x, y);
    const a = new THREE.Vector2(pts[i - 1][0], pts[i - 1][1]);
    const b = new THREE.Vector2(pts[i + 1][0], pts[i + 1][1]);
    const da = a.clone().sub(p); const db = b.clone().sub(p);
    const ra = Math.min(r, da.length() * 0.49); const rb = Math.min(r, db.length() * 0.49);
    const p0 = p.clone().add(da.normalize().multiplyScalar(ra));
    const p2 = p.clone().add(db.normalize().multiplyScalar(rb));
    for (let k = 0; k <= seg; k++) {
      const t = k / seg; const it = 1 - t;
      out.push(new THREE.Vector2(it * it * p0.x + 2 * it * t * p.x + t * t * p2.x, it * it * p0.y + 2 * it * t * p.y + t * t * p2.y));
    }
  }
  return out;
}

/** torno con uv.y = altura normalizada (para el mapa de espesor) */
function lathe(points: THREE.Vector2[], segs: number, hNorm = 1) {
  const g = new THREE.LatheGeometry(points, segs);
  const pos = g.attributes.position; const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setY(i, clamp(pos.getY(i) / hNorm));
  uv.needsUpdate = true;
  return g;
}

// ───────────────────────────── GLSL compartido
const NOISE = /* glsl */`
vec4 fdsPerm(vec4 x){ return mod(((x*34.0)+1.0)*x, 289.0); }
vec4 fdsTis(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0); const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy)); vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz); vec3 l = 1.0 - g; vec3 i1 = min(g.xyz, l.zxy); vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx; vec3 x2 = x0 - i2 + C.yyy; vec3 x3 = x0 - D.yyy;
  i = mod(i, 289.0);
  vec4 p = fdsPerm(fdsPerm(fdsPerm(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 1.0/7.0; vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z); vec4 x_ = floor(j * ns.z); vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy; vec4 y = y_ * ns.x + ns.yyyy; vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy); vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0)*2.0 + 1.0; vec4 s1 = floor(b1)*2.0 + 1.0; vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy; vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x); vec3 p1 = vec3(a0.zw, h.y); vec3 p2 = vec3(a1.xy, h.z); vec3 p3 = vec3(a1.zw, h.w);
  vec4 nr = fdsTis(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= nr.x; p1 *= nr.y; p2 *= nr.z; p3 *= nr.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0); m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), u.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), u.x), u.y); }
float fbm2(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
`;

// haz de luz volumétrico (maceración): distancia mínima entre el rayo de vista y el eje del haz
const BEAM = /* glsl */`
uniform vec3 uBeamC; uniform vec3 uBeamD; uniform float uBeam; uniform float uBeamW;
float beamHaze(vec3 ro, vec3 pw){
  vec3 rd = pw - ro; float len = length(rd); rd /= len;
  vec3 w0 = ro - uBeamC; float b = dot(rd, uBeamD); float d = dot(rd, w0); float e = dot(uBeamD, w0);
  float den = max(1.0 - b*b, 1e-4);
  float s = clamp((b*e - d) / den, 0.0, len); float u = (e - b*d) / den;
  vec3 pa = ro + rd*s; vec3 pb = uBeamC + uBeamD*(b*s + e);
  float dist = length(pa - pb);
  float fall = smoothstep(-3.2, -1.2, dot(pa - uBeamC, -uBeamD)) * (0.55 + 0.45 * smoothstep(-1.0, 1.5, dot(pa - uBeamC, -uBeamD)));
  return exp(-dist*dist/(uBeamW*uBeamW)) * fall;
}
`;

// ───────────────────────────── materiales
type LiquidU = Record<string, THREE.IUniform>;
const beamU = {
  uBeamC: { value: new THREE.Vector3(1.4, 1.4, -0.9) },
  uBeamD: { value: new THREE.Vector3(-1.0, -0.66, 0.16).normalize() },
  uBeam: { value: 0 }, uBeamW: { value: 0.17 },
};
/** luz del haz sobre materiales estándar (estante, tapas) */
function beamLit(m: THREE.MeshStandardMaterial, k: number, tint = '#ffb060') {
  const tintU = { uBeamTint: { value: col(tint).multiplyScalar(k) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, beamU, tintU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBW;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vec4 bwp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          bwp = instanceMatrix * bwp;
        #endif
        vBW = (modelMatrix * bwp).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vBW; uniform vec3 uBeamC; uniform vec3 uBeamD; uniform float uBeam; uniform float uBeamW; uniform vec3 uBeamTint;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 bw = vBW - uBeamC; float bal = dot(bw, uBeamD); float bd = length(bw - uBeamD * bal);
          totalEmissiveRadiance += uBeamTint * diffuseColor.rgb * 8.0 * exp(-bd*bd/(uBeamW*uBeamW*0.9)) * uBeam; }`);
  };
  m.customProgramCacheKey = () => 'fds-beamlit-' + k;
  return m;
}

function liquidMaterial(opts: { vial?: boolean; color: string; density?: number; back?: number }) {
  const u: LiquidU = {
    uLevel: { value: -1 }, uCenter: { value: new THREE.Vector2() }, uTilt: { value: new THREE.Vector2() },
    uRadius: { value: RL }, uY0: { value: LY0 }, uY1: { value: LY1 },
    uB1: { value: 0.17 }, uB2: { value: 0.46 },
    uC0: { value: col('#8e3a08') }, uC1: { value: col('#e08a1a') }, uC2: { value: col('#e9a844') },
    uCMix: { value: col(opts.color) }, uHomog: { value: opts.vial ? 0 : 1 },
    uCSwirl: { value: col('#8c0905') }, uSwirl: { value: 0 }, uSwLo: { value: 0.15 }, uSwHi: { value: 0.46 },
    uBack: { value: opts.back ?? 0.8 }, uTime: { value: 0 }, uRip: { value: 10 }, uRipP: { value: new THREE.Vector2() },
    uDensity: { value: opts.density ?? 4.5 }, uVial: { value: opts.vial ? 1 : 0 }, uTube: { value: 0 }, uTubeY0: { value: 9 }, uFlat: { value: 0 }, uModelOff: { value: opts.vial ? 1 : 0 }, ...beamU,
  };
  const m = new THREE.MeshPhysicalMaterial({
    color: 0x020100, roughness: 0.06, metalness: 0, envMapIntensity: 0.14, specularIntensity: 0.25,
    side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLW;\nvarying vec3 vIP;\nuniform float uModelOff;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vec4 lwp = vec4(transformed, 1.0);
        vIP = modelMatrix[3].xyz * uModelOff;
        #ifdef USE_INSTANCING
          lwp = instanceMatrix * lwp;
          vIP += instanceMatrix[3].xyz;
        #endif
        vLW = (modelMatrix * lwp).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLW; varying vec3 vIP;
        uniform vec3 uBeamC; uniform vec3 uBeamD; uniform float uBeam; uniform float uBeamW;
        uniform float uLevel, uRadius, uY0, uY1, uB1, uB2, uHomog, uSwirl, uSwLo, uSwHi, uBack, uTime, uRip, uDensity, uVial, uTube, uTubeY0, uFlat;
        uniform vec2 uCenter, uTilt, uRipP;
        uniform vec3 uC0, uC1, uC2, uCMix, uCSwirl;
        ${NOISE}
        vec3 liqCol(float y){
          float h = (y - uY0) / (uY1 - uY0);
          vec3 c = mix(uC0, uC1, smoothstep(uB1 - 0.03, uB1 + 0.05, h));
          c = mix(c, uC2, smoothstep(uB2 - 0.05, uB2 + 0.08, h));
          return mix(c, uCMix, uHomog);
        }
        // tinta del corazón: cintas de humo nítidas dentro de una pluma que baja desde la superficie y se abre
        float inkField(float sx, float h, float t){
          float top = uSwHi;
          float dt = clamp((top - h) / max(top - uSwLo, 0.05), 0.0, 1.0);
          float cx = 0.2 * sin(h * 8.0 + t * 0.33) + 0.1 * sin(h * 19.0 - t * 0.45);
          float w = mix(0.14, 0.95, pow(dt, 0.65));
          vec2 q = vec2((sx - cx) / w, h * 3.6 - t * 0.05);
          vec2 wq = q + 0.6 * vec2(snoise(vec3(q * 1.25, t * 0.06)), snoise(vec3(q * 1.25 + 7.1, t * 0.06)));
          float n = snoise(vec3(wq * vec2(1.6, 1.0), t * 0.04 + 3.0));
          float rib = pow(1.0 - abs(n), 9.0);
          float body = smoothstep(0.1, 0.6, n) * 0.55;
          float m = exp(-pow(abs((sx - cx) / w), 2.2) * 2.4);
          float vert = smoothstep(uSwLo, uSwLo + 0.04, h) * (1.0 - smoothstep(top - 0.015, top + 0.004, h));
          return (rib * 1.5 + body) * m * vert;
        }
        float swirlD(vec3 p, vec2 cen, float iy){
          vec3 l = p - vec3(cen.x, iy, cen.y);
          float h = (p.y - iy - uY0) / (uY1 - uY0);
          vec2 pc = vec2(sin(h * 7.0 + uTime * 0.21), cos(h * 5.0 - uTime * 0.17)) * uRadius * 0.3;
          float w = uRadius * mix(1.0, 0.32, smoothstep(0.05, 0.62, h));
          float rr = length(l.xz - pc) / w;
          float a = h * 6.0 + uTime * 0.2;
          float ca = cos(a), sa = sin(a);
          vec3 q = vec3(ca*l.x - sa*l.z, l.y, sa*l.x + ca*l.z) * vec3(10.0, 4.0, 10.0);
          q.y -= uTime * 0.08;
          vec3 wq = q + 1.1 * vec3(snoise(q*0.5 + vec3(0.0, uTime*0.04, 0.0)), snoise(q*0.5 + vec3(5.2, 1.3, 2.1)), snoise(q*0.5 + vec3(2.7, 8.1, 4.4)));
          float n = snoise(wq);
          float sheet = pow(1.0 - abs(n), 7.0);
          float body = smoothstep(0.35, 0.9, n);
          float d = sheet * 2.2 + body * 0.3;
          d *= exp(-rr * rr * 1.5);
          d *= smoothstep(uSwLo, uSwLo + 0.05, h) * (1.0 - smoothstep(uSwHi - 0.05, uSwHi + 0.01, h));
          return d;
        }
        float gLvl; vec3 gP; vec3 gRd; float gSurf;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float vIY = vIP.y;
        gLvl = uLevel + vIY + dot(vLW.xz - uCenter - vIP.xz, uTilt);
        if (vLW.y > gLvl) discard;
        gRd = normalize(vLW - cameraPosition);
        gSurf = gl_FrontFacing ? 0.0 : 1.0;
        gP = vLW;
        if (gSurf > 0.5 && abs(gRd.y) > 1e-3) { float ts = (gLvl - cameraPosition.y) / gRd.y; gP = cameraPosition + gRd * ts; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (gSurf > 0.5) {
          float rd0 = length(gP.xz - uRipP);
          float rip = sin(rd0 * 95.0 - uRip * 16.0) * exp(-uRip * 2.2) * exp(-rd0 * 9.0) * 0.35;
          vec2 g = normalize(gP.xz - uRipP + 1e-4) * rip;
          vec3 sn = normalize(vec3(-uTilt.x + g.x, 1.0, -uTilt.y + g.y));
          normal = normalize(mat3(viewMatrix) * sn);
        }`)
      .replace('#include <emissivemap_fragment>', `
        {
          vec3 V = normalize(vViewPosition);
          float ndv = gSurf > 0.5 ? 0.8 : abs(dot(normalize(nonPerturbedNormal), V));
          vec2 cen = uCenter + vIP.xz;
          vec3 c = liqCol((gSurf > 0.5 ? gLvl : vLW.y) - vIY);
          // coordenada lateral del rayo respecto del eje del recipiente (-1..1)
          vec2 toC = vLW.xz - cen; vec2 vd = normalize(gRd.xz + vec2(1e-5));
          float sx = (toC.x * vd.y - toC.y * vd.x) / uRadius;
          float ax = clamp(abs(sx), 0.0, 1.0) * (1.0 - uFlat);
          // contraluz: la luz que llega al ojo cruzó toda la cuerda del cilindro (más larga vista por la superficie)
          // camino interno real: el rayo se refracta al entrar (n = 1.47), la cuerda no se anula en el borde
          float chord = 2.0 * uRadius * sqrt(max(1.0 - ax*ax / 2.16, 0.03));
          float tEx = mix(chord + gSurf * max(gLvl - vIY - uY0, 0.0) * 1.3, uRadius * 1.5, uFlat);
          vec3 sigma = -log(max(c, vec3(0.008))) * uDensity;
          vec3 T = exp(-sigma * tEx);
          // lente cilíndrica: banda central con la luz de atrás, flancos oscuros, filo brillante por reflexión interna
          // desvío exacto de un cilindro macizo: D = 2(asin b - asin(b/n)); el fondo se ve invertido
          float asx = min(ax, 0.995);
          float Dv = 2.0 * (asin(asx) - asin(asx / 1.47));
          // cartón difusor escondido detrás del líquido (truco de producto): sólo lo ven los rayos poco desviados
          float hL = clamp((vLW.y - vIY - uY0) / max(gLvl - vIY - uY0, 0.05), 0.0, 1.0);
          float card = exp(-pow(Dv / 0.3, 2.0)) * mix(1.2, 0.72, hL) * (0.88 + 0.24 * snoise(vec3(sx * 1.3, (vLW.y - vIY) * 2.2, uTime * 0.03)));
          float core = mix(card, exp(-ax*ax*6.0), uFlat);
          float flank = smoothstep(0.35, 0.75, ax) * (1.0 - smoothstep(0.88, 0.99, ax));
          float rimL = smoothstep(0.86, 0.99, ax) * uFlat;
          // borde: reflexión interna total -> filo oscuro fino que define el cilindro
          float edgeD = smoothstep(0.9, 0.985, ax) * (1.0 - uFlat);
          float lens = mix((0.055 + 2.0 * core) * (1.0 - 0.85 * edgeD), 0.1 + 1.45 * core - 0.1 * flank, uFlat);
          // el filo brillante es luz que recorrió el líquido por reflexión interna: color saturado, no blanco
          vec3 Tf = exp(-sigma * 2.0 * uRadius * 0.85);
          // schlieren: aceites que todavía se están mezclando
          float sch = snoise(vec3(vLW.x * 18.0, vLW.y * 8.0 - uTime * 0.06, vLW.z * 18.0)) * 0.5 + snoise(vec3(vLW.x * 46.0, vLW.y * 19.0 + uTime * 0.04, vLW.z * 46.0)) * 0.25;
          lens *= 1.0 + sch * 0.2 * (1.0 - uHomog * 0.6);
          float back = gSurf > 0.5 ? 0.5 : lens + 0.8 * rimL;
          vec3 glow = uBack * (gSurf > 0.5 ? 0.5 * T : lens * T + 0.8 * rimL * Tf * (1.0 + 0.3 * sch)) * vec3(1.0, 0.95, 0.86);
          #ifdef ENVMAP_TYPE_CUBE_UV
          if (gSurf < 0.5) {
            // el cilindro de líquido es una lente: muestra las tiras de luz del estudio, refractadas y teñidas
            float ang = sign(sx) * Dv * (1.0 - uFlat); vec2 r2 = normalize(gRd.xz + vec2(1e-5));
            vec3 rr = normalize(vec3(cos(ang)*r2.x - sin(ang)*r2.y, gRd.y, sin(ang)*r2.x + cos(ang)*r2.y));
            vec3 Te = exp(-sigma * chord * 0.55);
            glow += textureCubeUV(envMap, envMapRotation * rr, 0.0).rgb * mix(T, Te, smoothstep(0.6, 0.95, ax)) * uBack * 0.05;
          }
          #endif
          // haz de luz (maceración) atravesando el líquido
          { vec3 bw = vLW - uBeamC; float bal = dot(bw, uBeamD); float bd = length(bw - uBeamD * bal);
            glow *= 1.0 + 7.0 * exp(-bd*bd/(uBeamW*uBeamW*1.3)) * uBeam; }
          float hy = vLW.y - vIY - uY0;
          glow *= 1.0 + 0.18 * exp(-hy * 9.0);
          // menisco: línea fina y brillante donde el líquido toca el vidrio
          float lvlD = gLvl - vLW.y;
          if (gSurf < 0.5) glow += mix(c, vec3(1.0, 0.86, 0.62), 0.35) * uBack * (0.9 * smoothstep(0.003, 0.0, lvlD) + 0.18 * smoothstep(0.014, 0.0, lvlD));
          else { float rs = length(gP.xz - cen) / uRadius; glow += mix(c, vec3(1.0, 0.84, 0.58), 0.4) * uBack * 0.35 * smoothstep(0.9, 0.995, rs); }
          // tubo del atomizador dentro del líquido (analítico: el mesh queda tapado por el volumen)
          if (uTube > 0.5) {
            vec3 o = gSurf > 0.5 ? gP : vLW;
            vec2 oc = o.xz - cen; float dd = max(dot(gRd.xz, gRd.xz), 1e-5);
            float ta = -dot(oc, gRd.xz) / dd; float ya = o.y + gRd.y * ta;
            float td = abs(oc.x * vd.y - oc.y * vd.x) / 0.0068;
            float inY = step(uTubeY0, ya - vIY) * step(ya, gLvl) * step(0.0, ta);
            float tm = (1.0 - smoothstep(0.75, 1.0, td)) * inY;
            glow = mix(glow, glow * 0.45 + vec3(1.0, 0.9, 0.7) * uBack * 0.55 * exp(-td*td*5.0), tm);
          }
          // tinta roja del corazón: raymarch por el volumen, la tinta absorbe verde/azul
          if (uSwirl > 0.002 && uVial > 0.5 && gSurf < 0.5) {
            float hh = (vLW.y - vIY - uY0) / (uY1 - uY0);
            float acc = inkField(sx, hh, uTime) + 0.55 * inkField(sx * 0.86 + 0.16, hh + 0.025, uTime + 13.0);
            acc *= 2.6 * uSwirl;
            glow *= exp(-acc * vec3(0.75, 3.4, 3.8));
            glow += uCSwirl * uBack * (1.0 - exp(-acc * 0.8)) * 0.2 * back;
          }
          totalEmissiveRadiance = glow;
        }`);
  };
  m.customProgramCacheKey = () => 'fds-liquid-v2';
  return { m, u };
}

// three ignora envMapIntensity si sólo hay scene.environment: el vidrio lleva su envMap explícito para poder dosificar reflejos
const ENV = { tex: null as THREE.Texture | null };
const GLASS_MATS: THREE.MeshPhysicalMaterial[] = [];
function glassMaterial(thicknessMap: THREE.Texture | null, thickness: number, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}, baseGlow?: { value: THREE.Color }) {
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.01, transmission: 1, ior: 1.56,
    thickness, thicknessMap: thicknessMap ?? undefined,
    attenuationColor: col('#eef6ee'), attenuationDistance: 1.6,
    specularIntensity: 1, specularColor: 0xffffff, envMapIntensity: 1.0,
    dispersion: 0.35, side: THREE.DoubleSide, ...extra,
  });
  m.envMap = ENV.tex; m.userData.envK = m.envMapIntensity; GLASS_MATS.push(m);
  const bg = baseGlow ?? { value: new THREE.Color(0, 0, 0) };
  const useBase = !!(baseGlow && thicknessMap);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uBaseGlow: bg });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uBaseGlow;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float rimF = 1.0 - abs(dot(normalize(nonPerturbedNormal), normalize(vViewPosition)));
        ${useBase ? `{ float hb = vThicknessMapUv.y; float inB = 1.0 - smoothstep(${(BASE * 0.72).toFixed(3)}, ${(BASE - 0.006).toFixed(3)}, hb);
          totalEmissiveRadiance += uBaseGlow * inB * (0.3 + 0.7 * smoothstep(0.0, ${BASE.toFixed(3)}, hb)) * (0.12 + 1.3 * pow(1.0 - rimF, 4.0) + 0.5 * pow(rimF, 6.0)); }` : ''}`);
  };
  m.customProgramCacheKey = () => 'fds-glass-v2' + (useBase ? 'b' : '');
  return m;
}

// ───────────────────────────── etiqueta escrita a máquina
function labelCanvas() {
  const W = 1024, H = 880;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!;
  // fibras del papel (una sola vez)
  const paper = document.createElement('canvas'); paper.width = W; paper.height = H;
  const pc = paper.getContext('2d')!;
  pc.fillStyle = '#ebe2cf'; pc.fillRect(0, 0, W, H);
  const id = pc.getImageData(0, 0, W, H); const d = id.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 16; d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.9; }
  pc.putImageData(id, 0, 0);
  pc.globalAlpha = 0.05; pc.strokeStyle = '#7a6a50';
  for (let i = 0; i < 260; i++) { pc.beginPath(); const x = Math.random() * W, y = Math.random() * H; pc.moveTo(x, y); pc.lineTo(x + (Math.random() - 0.5) * 60, y + (Math.random() - 0.5) * 12); pc.stroke(); }
  pc.globalAlpha = 1;
  // banda naranja
  pc.fillStyle = '#e4551b'; pc.fillRect(0, 0, W, H * 0.085);
  pc.fillStyle = 'rgba(0,0,0,.08)'; pc.fillRect(0, H * 0.085, W, 3);

  const lines = [
    { t: '[fds]', px: 150, y: 0.40, c: '#1d1a17' },
    { t: 'Nº 37', px: 168, y: 0.64, c: '#1d1a17' },
    { t: 'lote 001 · 37/80', px: 60, y: 0.85, c: '#cf4f18' },
  ];
  const total = lines.reduce((s, l) => s + l.t.length, 0);
  // jitter fijo por carácter (máquina de escribir)
  const jit = Array.from({ length: total }, () => [(Math.random() - 0.5) * 4, (Math.random() - 0.5) * 5, 0.78 + Math.random() * 0.22]);
  let drawn = -1;
  const draw = (n: number) => {
    if (n === drawn) return false;
    drawn = n;
    ctx.drawImage(paper, 0, 0);
    let k = 0;
    for (const l of lines) {
      ctx.font = `700 ${l.px}px "Courier Prime", "Courier New", monospace`;
      ctx.textBaseline = 'alphabetic';
      const adv = ctx.measureText('M').width;
      const x0 = (W - adv * l.t.length) / 2;
      for (let i = 0; i < l.t.length; i++, k++) {
        if (k >= n) return true;
        const [jx, jy, a] = jit[k];
        ctx.globalAlpha = a; ctx.fillStyle = l.c;
        ctx.fillText(l.t[i], x0 + i * adv + jx, H * l.y + jy);
        // tinta corrida
        ctx.globalAlpha = a * 0.18; ctx.fillText(l.t[i], x0 + i * adv + jx + 1.5, H * l.y + jy + 1);
      }
    }
    ctx.globalAlpha = 1;
    return true;
  };
  draw(0);
  return { cv, draw, total };
}

// ───────────────────────────── escena
const CAP_COLLAR = roundPath(CAP_COLLAR_PTS, 4);
const CAP_ACT = roundPath(CAP_ACT_PTS, 5);
const CAP_ALL = roundPath(CAP_ALL_PTS, 4);
export async function createBuildScene(canvas: HTMLCanvasElement, opts: { mobile: boolean }): Promise<BuildScene> {
  const mobile = opts.mobile;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 1);

  const maxDpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75);
  let dpr = mobile ? Math.min(maxDpr, 1.25) : maxDpr;
  const minDpr = 0.75;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(22, 1, 0.05, 60);

  // ── entorno de estudio: tiras de luz cálidas en un cuarto negro (para reflejos y bordes del vidrio)
  {
    const env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide })));
    const strip = (w: number, h: number, p: [number, number, number], c: string, k: number, look?: [number, number, number]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col(c).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(...p); m.lookAt(...(look ?? [0, p[1], 0])); env.add(m);
    };
    const gstrip = (w: number, h: number, p: [number, number, number], c: string, k: number, y0: number, y1: number) => {
      const g = new THREE.PlaneGeometry(w, h, 1, 24); const pa = g.attributes.position; const cc = col(c).multiplyScalar(k);
      const cols = new Float32Array(pa.count * 3);
      for (let i = 0; i < pa.count; i++) {
        const y = pa.getY(i) + p[1]; const f = ss(y0, y1, y) * (1 - 0.55 * ss(1.4, 5.5, y));
        cols.set([cc.r * f, cc.g * f, cc.b * f], i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
      m.position.set(...p); m.lookAt(0, p[1], 0); env.add(m);
    };
    gstrip(0.62, 8, [-4.4, 2.2, 0.9], '#ffe4c8', 22, -1.1, 0.35);
    gstrip(0.5, 8, [4.4, 2.2, 0.2], '#ffe8d0', 13, -0.6, 0.6);
    strip(0.16, 7, [-2.5, 2.0, -4.6], '#ffc890', 1.6);
    strip(0.16, 7, [2.5, 2.0, -4.6], '#ffd0a0', 1.1);
    strip(9, 3.2, [0, 5.5, -6], '#ff8a3a', 0.45, [0, 1, 0]);
    strip(0.3, 4.6, [-2.6, 1.7, 4.2], '#ffd7b0', 0.35);
    strip(0.2, 4, [2.9, 1.7, 4.0], '#ffc898', 0.2);
    strip(4.5, 4.5, [0, 7.5, -1.0], '#ffb070', 0.14, [0, 0, 0]);
    strip(14, 0.6, [0, 0.05, -7], '#ff8a3a', 0.3, [0, 0.05, 0]);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(env, 0.015).texture;
    ENV.tex = scene.environment;
    pm.dispose();
    env.traverse((o: any) => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  const key = new THREE.DirectionalLight(col('#ffe0bf'), 1.6);
  key.position.set(-2.2, 2.6, 4.2); scene.add(key);
  const rim = new THREE.DirectionalLight(col('#ff9a4a'), 1.2);
  rim.position.set(2.5, 2.0, -3.5); scene.add(rim);

  const timeU = { value: 0 };

  // ── fondo: halo ámbar + humo
  const backdropU = { uTime: timeU, uGlow: { value: 1 }, uCol: { value: col('#f09650') }, ...beamU };
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 26),
    new THREE.ShaderMaterial({
      uniforms: backdropU,
      vertexShader: /* glsl */`varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */`
        uniform float uTime, uGlow; uniform vec3 uCol; varying vec3 vW;
        ${NOISE}
        ${BEAM}
        void main(){
          vec2 p = vW.xy;
          vec2 c = vec2(-0.05, 1.35);
          float d = length((p - c) * vec2(1.25, 0.82));
          float g = exp(-d*d*0.9) * 0.95 + exp(-d*1.4) * 0.07;
          g *= smoothstep(-0.4, 2.2, p.y) * 0.7 + 0.3;
          float sm = fbm2(p*0.32 + vec2(uTime*0.012, -uTime*0.018));
          float sm2 = fbm2(p*0.9 - vec2(uTime*0.02, uTime*0.012) + sm*1.8);
          float s = mix(0.3, 1.8, sm2 * sm2 * (3.0 - 2.0 * sm2));
          vec3 col = uCol * g * s * uGlow * 0.085;
          col *= smoothstep(-0.12, 1.25, p.y) * 0.96 + 0.04;
          // humo en el haz
          float hz = beamHaze(cameraPosition, vW) * uBeam;
          col += vec3(1.0, 0.64, 0.3) * hz * (0.4 + 0.9 * sm2) * 0.32;
          gl_FragColor = vec4(col, 1.0);
        }`,
      depthWrite: true,
    }),
  );
  backdrop.position.set(0, 4, -5.2);
  scene.add(backdrop);

  // ── piso reflectante (reflejo real a media resolución, desenfocado por mipmaps)
  const reflRT = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
  });
  const reflCam = new THREE.PerspectiveCamera();
  const texMat = new THREE.Matrix4();
  const floorU = {
    tRefl: { value: reflRT.texture }, uTexMat: { value: texMat }, uRefl: { value: 1.25 }, uPool: { value: 1 }, uCaus: { value: 0 }, uCausP: { value: new THREE.Vector2(0, 0) },
    uPoolCol: { value: col('#ff9a3c') }, uTime: timeU, uOn: { value: 1 }, ...beamU,
  };
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.ShaderMaterial({
      uniforms: floorU,
      vertexShader: /* glsl */`
        uniform mat4 uTexMat; varying vec4 vR; varying vec3 vW;
        void main(){ vR = uTexMat * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */`
        uniform sampler2D tRefl; uniform float uRefl, uPool, uTime, uOn, uCaus; uniform vec2 uCausP; uniform vec3 uPoolCol; varying vec4 vR; varying vec3 vW;
        ${NOISE}
        ${BEAM}
        void main(){
          float r = length(vW.xz - vec2(0.0, 0.04));
          vec2 uv = vR.xy / vR.w;
          float n1 = vnoise(vW.xz * 22.0), n2 = vnoise(vW.xz * 3.0 + 7.0);
          uv += (vec2(n1, vnoise(vW.zx * 22.0 + 3.0)) - 0.5) * 0.0009 * (0.2 + r);
          float lod = clamp(r * 1.6 + n2 * 0.35 - 0.2, 0.0, 6.0);
          vec3 refl = uOn > 0.5 ? textureLod(tRefl, uv, lod).rgb : vec3(0.0);
          vec3 V = normalize(cameraPosition - vW);
          float fr = 0.05 + 0.95 * pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0);
          fr = mix(0.35, 1.0, fr);
          vec3 c = vec3(0.0055, 0.0042, 0.0034) * (0.8 + 0.4 * n2);
          c += refl * uRefl * fr * (0.72 + 0.28 * n2) * (1.0 - smoothstep(0.6, 5.0, r));
          float rp = length(vW.xz - vec2(0.0, -0.06));
          c += uPoolCol * (exp(-rp*rp*40.0) * 0.05 + exp(-rp*rp*5.0) * 0.03 + exp(-r*2.2) * 0.01) * uPool;
          // cáustica: la luz de atrás atraviesa el líquido y se enfoca sobre la mesa, delante del frasco
          { vec2 cq = (vW.xz - uCausP - vec2(0.0, 0.24)) * vec2(2.2, 0.62);
            float cd = dot(cq, cq);
            float fil = pow(1.0 - abs(vnoise(vW.xz * vec2(26.0, 9.0) + vec2(0.0, uTime * 0.05)) * 2.0 - 1.0), 5.0);
            c += vec3(1.0, 0.62, 0.22) * uCaus * (exp(-cd * 70.0) * (0.35 + 0.9 * fil) + exp(-cd * 14.0) * 0.06); }
          { vec3 bw = vW - uBeamC; float bal = dot(bw, uBeamD); float bd = length(bw - uBeamD * bal);
            c += vec3(1.0, 0.66, 0.36) * 0.3 * exp(-bd*bd/(uBeamW*uBeamW*1.4)) * uBeam * (0.7 + 0.6 * n2); }
          float hz = beamHaze(cameraPosition, vW) * uBeam;
          c += vec3(1.0, 0.7, 0.4) * hz * (0.6 + 0.6 * n2) * 0.18;
          c *= 1.0 - smoothstep(3.5, 11.0, length(vW.xz));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // ── frasco
  const thickTex = (() => {
    const N = 64; const data = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) {
      const y = i / (N - 1);
      const v = y < BASE - 0.014 ? 0.4 : y > SH0 ? 0.14 : 0.05;
      data.set([255, Math.round(v * 255), 255, 255], i * 4);
    }
    const t = new THREE.DataTexture(data, 1, N); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  })();
  const baseGlowU = { value: new THREE.Color(0, 0, 0) };
  const glass = glassMaterial(thickTex, 0.6, { side: THREE.FrontSide, ...(mobile ? { dispersion: 0 } : {}) }, baseGlowU);
  const glassIn = glassMaterial(thickTex, 0.6, { side: THREE.BackSide, envMapIntensity: 0.25, dispersion: 0 }, baseGlowU);
  const vialProfile = roundPath([
    [0, 0], [R, 0, 0.012], [R, SH0, 0.022], [RN, SH1, 0.012], [RN, TOP, 0.004], [RNI, TOP, 0.004],
    [RNI, SH1 - 0.008, 0.014], [RI, SH0 - 0.016, 0.022], [RI, BASE, 0.018], [0, BASE - 0.004],
  ]);
  const vialGeo = lathe(vialProfile, mobile ? 72 : 112, TOP);
  const vialGroup = new THREE.Group(); scene.add(vialGroup);
  const vialIn = new THREE.Mesh(vialGeo, glassIn); vialIn.renderOrder = -1; vialGroup.add(vialIn);
  const vial = new THREE.Mesh(vialGeo, glass); vialGroup.add(vial);
  // rosca del cuello
  {
    class Helix extends THREE.Curve<THREE.Vector3> {
      getPoint(t: number, target = new THREE.Vector3()) { const a = t * Math.PI * 2 * 2.6; return target.set(Math.cos(a) * (RN + 0.004), 0.912 + t * 0.074, Math.sin(a) * (RN + 0.004)); }
    }
    const thread = new THREE.Mesh(new THREE.TubeGeometry(new Helix(), 200, 0.0055, 8, false), glassMaterial(null, 0.04, mobile ? { dispersion: 0 } : {}));
    vialGroup.add(thread);
  }
  // líquido
  // n·RI > R: visto a través de la pared, el líquido llena el frasco hasta el borde exterior
  const liqProfile = roundPath([[0, LY0 - 0.006], [RL, LY0 - 0.002, 0.014], [RL, SH0 - 0.008, 0.02], [RNI - 0.003, SH1 - 0.004, 0.012], [RNI - 0.003, TOP - 0.01], [0, TOP - 0.01]]);
  const liquid = liquidMaterial({ vial: true, color: '#d8962f', density: 4.0 });
  liquid.u.uRadius.value = RI - 0.0025;
  const liqMesh = new THREE.Mesh(new THREE.LatheGeometry(liqProfile, mobile ? 48 : 72), liquid.m);
  scene.add(liqMesh); // fuera del grupo que rota: el líquido no gira con el vidrio

  // burbujas
  const bubbleN = 42;
  const bubbleGeo = new THREE.IcosahedronGeometry(1, 1);
  const seeds = new Float32Array(bubbleN * 4);
  for (let i = 0; i < bubbleN; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random());
    seeds.set([Math.cos(a) * r, Math.sin(a) * r, 0.6 + Math.random() * 1.4, Math.random()], i * 4);
  }
  bubbleGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  const bubbleU = { uTime: timeU, uLevel: { value: 0 }, uY0: { value: LY0 }, uR: { value: RI }, uAmt: { value: 0 }, uCol: { value: col('#ffd27a') }, uBack: { value: 0.8 }, uOff: { value: new THREE.Vector3() } };
  const bubbles = new THREE.InstancedMesh(bubbleGeo, new THREE.ShaderMaterial({
    uniforms: bubbleU,
    vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform float uTime, uLevel, uY0, uR, uAmt; uniform vec3 uOff; varying vec3 vN; varying vec3 vV;
      void main(){
        float life = fract(uTime * 0.22 * aSeed.z + aSeed.w * 7.31);
        float y = mix(uY0 + 0.02, uLevel - 0.008, life);
        vec2 xz = aSeed.xy * uR * 0.78 + vec2(sin(uTime*3.1 + aSeed.w*20.0), cos(uTime*2.7 + aSeed.w*13.0)) * 0.004;
        float s = (0.0022 + aSeed.w * 0.0065) * uAmt * smoothstep(0.0, 0.06, life) * (1.0 - smoothstep(0.92, 1.0, life));
        if (uLevel - uY0 < 0.04) s = 0.0;
        vec3 wp = vec3(xz.x, y, xz.y) + position * s + uOff;
        vN = normal; vV = normalize(cameraPosition - wp);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uCol; uniform float uBack; varying vec3 vN; varying vec3 vV;
      void main(){ float ndv = abs(dot(normalize(vN), vV)); gl_FragColor = vec4(uCol * uBack * (0.18 + 2.6 * pow(1.0 - ndv, 2.5)), 1.0); }`,
  }), bubbleN);
  bubbles.frustumCulled = false;
  scene.add(bubbles);

  // ── pipeta (fondo y corazón)
  const pipette = new THREE.Group();
  {
    const prof = roundPath([
      [0, 0], [0.0075, 0, 0.003], [0.011, 0.03, 0.01], [0.031, 0.3, 0.03], [0.033, 0.95, 0.01], [0.04, 0.96], [0.028, 0.96, 0.002],
      [0.028, 0.32, 0.03], [0.007, 0.035, 0.008], [0.0035, 0.004], [0, 0.004],
    ]);
    const g = lathe(prof, 40, 1);
    const pg = new THREE.Mesh(g, glassMaterial(null, 0.05, { dispersion: 0 }));
    pipette.add(pg);
    const bulbProf = roundPath([[0, 0.95], [0.046, 0.95, 0.01], [0.05, 1.04, 0.03], [0.058, 1.22, 0.05], [0, 1.27]]);
    const bulb = new THREE.Mesh(new THREE.LatheGeometry(bulbProf, 32), new THREE.MeshPhysicalMaterial({ color: 0x0b0a09, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5 }));
    pipette.add(bulb);
  }
  const pipLiq = liquidMaterial({ color: '#a8501a', density: 2.2, back: 1.0 });
  pipLiq.u.uRadius.value = 0.026;
  const pipLiqMesh = new THREE.Mesh(new THREE.LatheGeometry(roundPath([[0, 0.006], [0.0052, 0.006], [0.009, 0.035, 0.01], [0.026, 0.32, 0.02], [0.026, 0.6], [0, 0.6]]), 24), pipLiq.m);
  pipette.add(pipLiqMesh);
  pipette.scale.setScalar(0.92);
  scene.add(pipette);

  // gotas
  const dropGeo = new THREE.SphereGeometry(1, 16, 12);
  const dropMat = new THREE.MeshPhysicalMaterial({ color: 0x050200, roughness: 0.04, emissive: col('#a8400a'), emissiveIntensity: 0.38, envMapIntensity: 1.2 });
  const drops = Array.from({ length: 5 }, () => {
    const m = new THREE.Mesh(dropGeo, dropMat); m.visible = false; scene.add(m);
    return { m, on: false, v: 0, x: 0, z: 0, hang: 0 };
  });
  let dropTimer = 0;

  // ── vaso de precipitado (salida)
  const beaker = new THREE.Group(); // pivote en el pico
  const BR = 0.2, BH = 0.34;
  const beakerBody = new THREE.Group();
  {
    const prof = roundPath([[0, 0], [BR, 0, 0.012], [BR, BH, 0.004], [BR + 0.012, BH + 0.006, 0.004], [BR - 0.007, BH + 0.004, 0.003], [BR - 0.007, 0.016, 0.012], [0, 0.016]]);
    const g = lathe(prof, 64, 1);
    {
      const pa = g.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i); const r = Math.hypot(x, z); if (r < 1e-4) continue;
        const w = Math.pow(Math.max(0, -x / r), 7) * ss(BH - 0.045, BH + 0.006, y);
        pa.setXYZ(i, x - 0.02 * w, y + 0.007 * w, z * (1 - 0.18 * w));
      }
      pa.needsUpdate = true;
    }
    beakerBody.add(new THREE.Mesh(g, glassMaterial(null, 0.09, { dispersion: 0, envMapIntensity: 1.5 })));
    // graduación impresa (esmalte blanco): delata la curvatura del vaso
    {
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
      const cx = cv.getContext('2d')!;
      cx.fillStyle = 'rgba(255,246,230,0.92)'; cx.font = '600 22px "Courier New", monospace'; cx.textBaseline = 'middle';
      const yTop = 18, yBot = 238, n = 10;
      for (let i = 0; i <= n; i++) {
        const y = yBot - (yBot - yTop) * i / n; const major = i % 2 === 0;
        cx.fillRect(196, y - 1.5, major ? 64 : 38, 3);
        if (major && i > 0) cx.fillText(String(i * 10), 268, y + 1);
      }
      cx.fillText('ml', 316, yTop + 22);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const dec = new THREE.Mesh(
        new THREE.CylinderGeometry(BR + 0.0012, BR + 0.0012, BH * 0.78, 40, 1, true, -0.9, 1.8),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: col('#c9b9a0') }),
      );
      dec.position.y = 0.03 + BH * 0.39; dec.renderOrder = 2;
      beakerBody.add(dec);
    }
    beakerBody.position.set(BR, -BH, 0);
  }
  const beakLiq = liquidMaterial({ color: '#d8933a', density: 4.5, back: 0.85 });
  beakLiq.u.uRadius.value = BR - 0.009;
  beakLiq.u.uFlat.value = 1;
  const beakLiqMesh = new THREE.Mesh(new THREE.LatheGeometry(roundPath([[0, 0.018], [BR - 0.009, 0.018, 0.01], [BR - 0.009, BH], [0, BH]]), 48), beakLiq.m);
  beakerBody.add(beakLiqMesh);
  beaker.add(beakerBody);
  scene.add(beaker);

  // chorro: tubo deformado en el shader sobre una curva de Bézier
  const streamU = {
    uP0: { value: new THREE.Vector3() }, uP1: { value: new THREE.Vector3() }, uP2: { value: new THREE.Vector3() },
    uHead: { value: 0 }, uTail: { value: 0 }, uTime: timeU, uCol: { value: col('#eaa848') }, uBack: { value: 0.8 },
  };
  const streamGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 80, true);
  const stream = new THREE.Mesh(streamGeo, new THREE.ShaderMaterial({
    uniforms: streamU,
    vertexShader: /* glsl */`
      uniform vec3 uP0, uP1, uP2; uniform float uTime; varying float vS; varying vec3 vN; varying vec3 vV; varying float vA;
      void main(){
        float s = 1.0 - uv.y; vS = s; float a = uv.x * 6.2831853; vA = a;
        vec3 p = mix(mix(uP0, uP1, s), mix(uP1, uP2, s), s);
        vec3 tg = normalize(mix(uP1 - uP0, uP2 - uP1, s));
        vec3 n = normalize(cross(tg, vec3(0.0, 0.0, 1.0))); vec3 b = cross(tg, n);
        float r = mix(0.0105, 0.0042, smoothstep(0.0, 0.6, s)) * (1.0 + 0.12 * sin(s * 60.0 - uTime * 30.0));
        vec3 off = (cos(a) * n + sin(a) * b);
        vec3 wp = p + off * r;
        vN = off; vV = normalize(cameraPosition - wp);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uHead, uTail, uTime, uBack; uniform vec3 uCol; varying float vS; varying vec3 vN; varying vec3 vV; varying float vA;
      ${NOISE}
      void main(){
        if (vS > uHead || vS < uTail) discard;
        float ndv = abs(dot(normalize(vN), vV));
        float st = vnoise(vec2(vA * 1.5, vS * 30.0 - uTime * 9.0));
        // chorro = lente cilíndrica fina: núcleo dorado por contraluz, bordes ámbar oscuro, dos brillos que se retuercen
        vec3 deep = uCol * uCol;
        vec3 c = mix(deep * 0.25, uCol * 1.25, pow(ndv, 2.5)) * uBack * (0.8 + 0.4 * st);
        float tw = vS * 7.0 + uTime * 2.2;
        float sp = pow(max(cos(vA - 4.3 + 0.35 * sin(tw)), 0.0), 36.0) + 0.5 * pow(max(cos(vA - 5.4 + 0.3 * sin(tw * 1.3)), 0.0), 60.0);
        c += vec3(1.0, 0.93, 0.8) * uBack * (1.5 * sp * (0.6 + 0.8 * st) + 0.18 * pow(1.0 - ndv, 6.0));
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  stream.frustumCulled = false;
  scene.add(stream);

  // ── atomizador + tubo
  const cap = new THREE.Group();
  {
    const capMat = new THREE.MeshPhysicalMaterial({ color: col('#0d0d0e'), roughness: 0.58, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.7, envMapIntensity: 1.2 });
    const collar = new THREE.Mesh(new THREE.LatheGeometry(CAP_COLLAR, 64), capMat);
    const act = new THREE.Mesh(new THREE.LatheGeometry(CAP_ACT, 64), capMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(RN + 0.0172, 0.0016, 8, 64), new THREE.MeshPhysicalMaterial({ color: col('#b89a6a'), metalness: 1, roughness: 0.28 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.012;
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0062, 0.004, 20), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    nozzle.rotation.x = Math.PI / 2; nozzle.position.set(0, 0.226, RN + 0.0095);
    const tubeU = { uBack: { value: 1 } };
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.7, 10, 1, true), new THREE.ShaderMaterial({
      uniforms: tubeU,
      vertexShader: /* glsl */`varying vec3 vN; varying vec3 vV; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */`uniform float uBack; varying vec3 vN; varying vec3 vV; void main(){ float ndv = abs(dot(vN, vV)); gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * uBack * (0.25 + 2.4 * pow(1.0 - ndv, 2.0)), 1.0); }`,
    }));
    tube.position.y = -0.35;
    // cuerpo de la bomba (plástico transparente) dentro del cuello
    const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, 0.11, 18, 1, true), new THREE.ShaderMaterial({
      uniforms: tubeU,
      vertexShader: (tube.material as THREE.ShaderMaterial).vertexShader,
      fragmentShader: /* glsl */`uniform float uBack; varying vec3 vN; varying vec3 vV; void main(){ float ndv = abs(dot(vN, vV)); gl_FragColor = vec4(vec3(1.0, 0.9, 0.72) * uBack * (0.04 + 1.6 * pow(1.0 - ndv, 3.0)), 1.0); }`,
    }));
    pump.position.y = -0.05;
    cap.add(collar, act, ring, nozzle, tube, pump);
    cap.userData.tubeU = tubeU;
  }
  cap.visible = false;
  vialGroup.add(cap);

  // ── etiqueta
  const lbl = labelCanvas();
  try { await document.fonts.load('700 120px "Courier Prime"'); } catch { /* fallback */ }
  lbl.draw(-1); lbl.draw(0);
  const lblTex = new THREE.CanvasTexture(lbl.cv);
  lblTex.colorSpace = THREE.SRGBColorSpace; lblTex.anisotropy = 8;
  const lblU = { uReveal: { value: 0 } };
  const lblMat = new THREE.MeshStandardMaterial({ map: lblTex, emissiveMap: lblTex, emissive: col('#fff1dc'), emissiveIntensity: 0.32, roughness: 0.82, metalness: 0, envMapIntensity: 0.35 });
  lblMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, lblU);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uReveal;')
      .replace('#include <map_fragment>', 'if (vMapUv.x > uReveal) discard;\n#include <map_fragment>');
  };
  const LBL_T = 2.3;
  const label = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.0016, R + 0.0016, 0.3, 64, 1, true, -LBL_T / 2, LBL_T), lblMat);
  label.position.y = 0.44;
  label.visible = false;
  vialGroup.add(label);

  // ── el lote (maceración): 2 filas detrás, instanciadas
  const lotPos: THREE.Vector3[] = [];
  const RACK = [{ z: -0.85, y: 0.045 }, { z: -1.45, y: 0.92 }];
  for (let row = 0; row < 2; row++) for (let i = -5; i <= 5; i++) {
    lotPos.push(new THREE.Vector3(i * 0.4 + row * 0.2, RACK[row].y, RACK[row].z));
  }
  // estante de madera oscura en dos niveles
  const rackMat = beamLit(new THREE.MeshStandardMaterial({ color: col('#3a2414'), roughness: 0.5, metalness: 0, envMapIntensity: 0.6 }), 1.0);
  const rack = new THREE.Group();
  {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.045, 0.5), rackMat); plank.position.set(0.1, 0.0225, RACK[0].z);
    const step = new THREE.Mesh(new THREE.BoxGeometry(4.9, RACK[1].y, 0.55), rackMat); step.position.set(0.1, RACK[1].y / 2, RACK[1].z);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.09, 0.03), rackMat); lip.position.set(0.1, 0.045, RACK[0].z + 0.25);
    rack.add(plank, step, lip);
  }
  scene.add(rack);
  const lotBaseU = { value: new THREE.Color(0, 0, 0) };
  const lotGlassMat = glassMaterial(thickTex, 0.6, { dispersion: 0, envMapIntensity: 0.8 }, lotBaseU);
  const lotGlass = new THREE.InstancedMesh(vialGeo, lotGlassMat, lotPos.length);
  const lotLiq = liquidMaterial({ color: '#d8962f', back: 0 });
  lotLiq.u.uRadius.value = RL;
  lotLiq.u.uLevel.value = fillY(0.88); // nivel en mundo: se ajusta por fila en el shader vía uTilt = 0
  const lotLiqMesh = new THREE.InstancedMesh(liqMesh.geometry, lotLiq.m, lotPos.length);
  const capLot = new THREE.InstancedMesh(new THREE.LatheGeometry(CAP_ALL, 32), beamLit(new THREE.MeshPhysicalMaterial({ color: 0x0d0d0e, roughness: 0.55, clearcoat: 0.12, clearcoatRoughness: 0.7 }), 3.0), lotPos.length);
  lotLiq.u.uTube.value = 1; lotLiq.u.uTubeY0.value = SH1 + 0.007 - 0.7;
  const SLOT = 5; // fila de adelante, centro: el lugar de nuestro frasco
  {
    const mtx = new THREE.Matrix4(); const q = new THREE.Quaternion();
    lotPos.forEach((p, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.7);
      const sc = i === SLOT ? new THREE.Vector3(1e-4, 1e-4, 1e-4) : new THREE.Vector3(1, 1, 1);
      mtx.compose(p, q, sc); lotGlass.setMatrixAt(i, mtx); lotLiqMesh.setMatrixAt(i, mtx);
      mtx.compose(p.clone().setY(p.y + SH1 + 0.007), q, sc); capLot.setMatrixAt(i, mtx);
    });
  }
  scene.add(lotGlass, lotLiqMesh, capLot);

  // ── polvo en el haz
  const dustN = mobile ? 260 : 520;
  const dustGeo = new THREE.BufferGeometry();
  {
    const p = new Float32Array(dustN * 3); const s = new Float32Array(dustN);
    for (let i = 0; i < dustN; i++) { p.set([(Math.random() - 0.5) * 5, Math.random() * 2.6, -2.2 + Math.random() * 3.2], i * 3); s[i] = Math.random(); }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    dustGeo.setAttribute('aS', new THREE.BufferAttribute(s, 1));
  }
  const dustU = { uTime: timeU, uDpr: { value: dpr }, uAmb: { value: 0.05 }, ...beamU };
  const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({
    uniforms: dustU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute float aS; uniform float uTime, uDpr, uAmb; uniform vec3 uBeamC, uBeamD; uniform float uBeam, uBeamW; varying float vA;
      void main(){
        vec3 p = position;
        p.x += sin(uTime * 0.11 + aS * 40.0) * 0.12; p.y += mod(uTime * 0.012 * (0.4 + aS), 2.6); p.y = mod(p.y, 2.6);
        p.z += cos(uTime * 0.09 + aS * 30.0) * 0.1;
        vec3 w = p - uBeamC; float along = dot(w, uBeamD); float dist = length(w - uBeamD * along);
        float lit = exp(-dist*dist/(uBeamW*uBeamW*1.4)) * uBeam + uAmb;
        vA = lit * (0.4 + 0.6 * aS);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (1.2 + aS * 2.2) * uDpr * (3.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying float vA;
      void main(){ vec2 c = gl_PointCoord - 0.5; float d = dot(c, c); if (d > 0.25) discard; gl_FragColor = vec4(vec3(1.0, 0.78, 0.5) * vA * (1.0 - d * 4.0) * 1.6, 1.0); }`,
  }));
  dust.frustumCulled = false;
  scene.add(dust);

  // ── post: bloom + grano/viñeta
  const composerRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: mobile ? 2 : 4 });
  const composer = new EffectComposer(renderer, composerRT);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.16, 0.38, 1.2);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const finish = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: timeU, uRes: { value: new THREE.Vector2(1, 1) }, uFade: { value: 0 } },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse; uniform float uTime, uFade; uniform vec2 uRes; varying vec2 vUv;
      float h(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      void main(){
        vec2 dc = vUv - 0.5;
        float ca = dot(dc, dc) * 0.0035;
        vec3 c;
        c.r = texture2D(tDiffuse, vUv + dc * ca * 2.0).r;
        c.g = texture2D(tDiffuse, vUv).g;
        c.b = texture2D(tDiffuse, vUv - dc * ca * 2.0).b;
        float v = smoothstep(0.95, 0.25, length(dc * vec2(1.0, uRes.y / uRes.x) * 1.35));
        c *= mix(0.55, 1.0, v);
        float g = h(vUv * uRes + fract(uTime * 13.7) * 311.0) - 0.5;
        c += g * 0.028;
        gl_FragColor = vec4(c * uFade, 1.0);
      }`,
  });
  composer.addPass(finish);

  // ── cámara: un plano por paso, interpolado con Catmull-Rom
  const K = [
    { p: [0.0, 0.55, 3.35], q: [0, 0.5, 0], f: 22 },
    { p: [0.32, 0.9, 3.9], q: [0.02, 0.7, 0], f: 22 },
    { p: [-0.34, 0.46, 2.95], q: [0, 0.45, 0], f: 22 },
    { p: [0.26, 0.98, 4.4], q: [0.05, 0.8, 0], f: 22 },
    { p: [1.0, 1.15, 8.9], q: [-0.05, 0.98, -0.9], f: 24 },
    { p: [-0.14, 0.66, 4.15], q: [0, 0.64, 0], f: 21 },
  ];
  const mScale = 1;
  let distK = 1; // pantallas verticales: la cámara se aleja para que el frasco quepa entre el título y el texto
  const camCurve = new THREE.CatmullRomCurve3(K.map((k) => new THREE.Vector3(k.p[0] * mScale, k.p[1], k.p[2] * mScale)), false, 'centripetal');
  const tgtCurve = new THREE.CatmullRomCurve3(K.map((k) => new THREE.Vector3(...(k.q as [number, number, number]))), false, 'centripetal');
  const tmpP = new THREE.Vector3(), tmpQ = new THREE.Vector3();
  let shiftX = 0, shiftY = 0;
  const ptr = { x: 0, y: 0, sx: 0, sy: 0 };
  const onPtr = (e: PointerEvent) => { ptr.x = e.clientX / window.innerWidth - 0.5; ptr.y = e.clientY / window.innerHeight - 0.5; };
  if (!mobile) window.addEventListener('pointermove', onPtr, { passive: true });

  const placeCamera = (t: number, dt: number) => {
    const u = clamp(t - 0.5, 0, 5);
    const i = Math.min(4, Math.floor(u)); const f = u - i;
    const e = lerp(f, f * f * f * (f * (f * 6 - 15) + 10), 0.55);
    const s = (i + e) / 5;
    camCurve.getPoint(s, tmpP); tgtCurve.getPoint(s, tmpQ);
    const intro = 1 - ss(0, 0.55, t);
    tmpP.z += intro * 0.9 * mScale; tmpP.y += intro * 0.08;
    if (distK !== 1) tmpP.sub(tmpQ).multiplyScalar(distK).add(tmpQ);
    ptr.sx = damp(ptr.sx, ptr.x, 2.5, dt); ptr.sy = damp(ptr.sy, ptr.y, 2.5, dt);
    tmpP.x += ptr.sx * 0.16; tmpP.y -= ptr.sy * 0.08;
    camera.position.copy(tmpP);
    camera.lookAt(tmpQ);
    const fi = Math.min(4, i);
    camera.fov = lerp(K[fi].f, K[fi + 1].f, e);
    camera.updateProjectionMatrix();
    // desplazamiento de lente: el frasco a la derecha en desktop, arriba en mobile
    const pm = camera.projectionMatrix.elements;
    const wide = win(t, 3.95, 4.4, 4.85, 5.25);
    pm[8] -= shiftX * (1 - 0.8 * wide); pm[9] -= shiftY;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  };

  // ── reflejo del piso (port del Reflector de three, con plano y = 0)
  const rN = new THREE.Vector3(0, 1, 0), rPos = new THREE.Vector3(), cPos = new THREE.Vector3(), rView = new THREE.Vector3();
  const rTarget = new THREE.Vector3(), rLook = new THREE.Vector3(), rRot = new THREE.Matrix4();
  const rPlane = new THREE.Plane(), rClip = new THREE.Vector4(), rQ = new THREE.Vector4();
  let reflOn = true;
  const renderReflection = () => {
    cPos.setFromMatrixPosition(camera.matrixWorld);
    rView.subVectors(rPos, cPos).reflect(rN).negate().add(rPos);
    rRot.extractRotation(camera.matrixWorld);
    rLook.set(0, 0, -1).applyMatrix4(rRot).add(cPos);
    rTarget.subVectors(rPos, rLook).reflect(rN).negate().add(rPos);
    reflCam.position.copy(rView);
    reflCam.up.set(0, 1, 0).applyMatrix4(rRot).reflect(rN);
    reflCam.lookAt(rTarget);
    reflCam.far = camera.far;
    reflCam.updateMatrixWorld();
    reflCam.projectionMatrix.copy(camera.projectionMatrix);
    reflCam.projectionMatrix.elements[8] *= -1;
    reflCam.projectionMatrix.elements[12] *= -1;
    texMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    texMat.multiply(reflCam.projectionMatrix).multiply(reflCam.matrixWorldInverse).multiply(floor.matrixWorld);
    rPlane.setFromNormalAndCoplanarPoint(rN, rPos).applyMatrix4(reflCam.matrixWorldInverse);
    rClip.set(rPlane.normal.x, rPlane.normal.y, rPlane.normal.z, rPlane.constant);
    const pe = reflCam.projectionMatrix.elements;
    rQ.x = (Math.sign(rClip.x) + pe[8]) / pe[0];
    rQ.y = (Math.sign(rClip.y) + pe[9]) / pe[5];
    rQ.z = -1; rQ.w = (1 + pe[10]) / pe[14];
    rClip.multiplyScalar(2 / rClip.dot(rQ));
    pe[2] = rClip.x; pe[6] = rClip.y; pe[10] = rClip.z + 1 - 0.003; pe[14] = rClip.w;
    reflCam.projectionMatrixInverse.copy(reflCam.projectionMatrix).invert();
    floor.visible = false; dust.visible = false; backdrop.visible = true;
    renderer.setRenderTarget(reflRT);
    renderer.clear();
    renderer.render(scene, reflCam);
    renderer.setRenderTarget(null);
    floor.visible = true; dust.visible = dustOn;
  };
  let dustOn = false;

  // ── tamaño
  let W = 1, H = 1;
  const resize = () => {
    W = Math.max(1, canvas.clientWidth); H = Math.max(1, canvas.clientHeight);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    composer.setPixelRatio(dpr);
    composer.setSize(W, H);
    camera.aspect = W / H;
    const half = mobile ? 0.5 : 0.5;
    reflRT.setSize(Math.round(W * dpr * half), Math.round(H * dpr * half));
    (finish.uniforms as any).uRes.value.set(W * dpr, H * dpr);
    dustU.uDpr.value = dpr;
    const portrait = W / H < 0.9;
    shiftX = portrait ? 0.0 : W > 900 ? 0.34 : 0.18;
    shiftY = portrait ? 0.15 : 0.02;
    const asp = W / H;
    distK = asp < 0.9 ? clamp(1 + (0.9 - asp) * 1.7, 1, 1.9) : asp < 1.25 ? 1 + (1.25 - asp) * 0.4 : 1;
  };
  resize();

  // ── estado
  let pTarget = 0, pCur = 0, active = false, disposed = false;
  let last = performance.now(), clock = 0, fade = 1;
  let ripT = 10;
  const frameMs: number[] = [];
  let avgMs = 16.7, lowFrames = 0, fpsC = 0, fpsT = 0, fps = 60;
  const lipW = new THREE.Vector3();
  const tmpV = new THREE.Vector3();

  const update = (dt: number) => {
    clock += dt;
    timeU.value = clock;
    pCur = damp(pCur, pTarget, 6, dt);
    const t = pCur * 6;

    placeCamera(t, dt);
    const rk = ss(4.0, 4.42, t) * (1 - ss(5.0, 5.4, t));
    vialGroup.position.set(0, RACK[0].y * rk + Math.sin(Math.PI * rk) * 0.13, RACK[0].z * rk);
    liqMesh.position.copy(vialGroup.position);
    bubbleU.uOff.value.copy(vialGroup.position);
    vialGroup.rotation.y = (Math.sin(clock * 0.21) * 0.06 + Math.sin(t * 0.9) * 0.4) * (1 - ss(5.0, 5.5, t));

    // nivel de llenado por tramos
    const fill = 0.17 * ss(1.3, 1.85, t) + 0.29 * ss(2.32, 2.8, t) + 0.42 * ss(3.24, 3.62, t);
    const level = fill > 0.002 ? fillY(fill) : -1;
    const lu = liquid.u;
    lu.uLevel.value = level;
    lu.uTime.value = clock;
    const swirl = ss(2.3, 2.75, t) * (1 - ss(3.22, 3.5, t));
    lu.uSwirl.value = swirl;
    lu.uSwLo.value = 0.11; lu.uSwHi.value = Math.min((level - LY0) / (LY1 - LY0) + 0.02, 0.62);
    lu.uHomog.value = 0.7 * ss(3.24, 3.6, t) + 0.3 * ss(3.9, 4.6, t);
    // luz general: baja en maceración
    const dark = win(t, 4.0, 4.35, 4.85, 5.2);
    const back = lerp(0.62, 0.2, dark);
    lu.uBack.value = back;
    // el fondo macizo del frasco se ilumina con el color del líquido que tiene encima
    baseGlowU.value.copy(lu.uC0.value as THREE.Color).lerp(lu.uCMix.value as THREE.Color, (lu.uHomog.value as number))
      .multiplyScalar(0.05 * back * ss(0.0, 0.04, fill));
    // bamboleo del líquido (suave, con algo de inercia de scroll)
    const vel = (pTarget - pCur) * 6;
    lu.uTilt.value.set(Math.sin(clock * 1.7) * 0.012 + vel * 0.1, Math.cos(clock * 1.3) * 0.01);
    ripT += dt; lu.uRip.value = ripT;
    bubbleU.uLevel.value = level; bubbleU.uBack.value = back;
    bubbleU.uAmt.value = ss(3.3, 3.45, t) * (1 - ss(3.95, 4.5, t)) + 0.25 * ss(1.4, 1.6, t) * (1 - ss(4.0, 4.4, t));

    // pipeta: entra, gotea, sale (dos veces: fondo marrón, corazón rojo)
    const pIn = Math.max(win(t, 0.95, 1.28, 1.75, 2.0), win(t, 2.05, 2.32, 2.72, 2.96));
    const heart = t > 2.025;
    pipette.visible = pIn > 0.001;
    const pe = 1 - pIn;
    pipette.position.set(0.012 + pe * 0.5, 1.075 + pe * pe * 1.2, 0.02);
    pipette.rotation.set(0, 0, 0.42 + pe * 0.2);
    pipLiq.u.uCMix.value.set(heart ? '#8c0b06' : '#7a2c06');
    pipLiq.u.uBack.value = back;
    pipette.updateMatrixWorld();
    tmpV.set(0, 0.32, 0).applyMatrix4(pipette.matrixWorld); pipLiq.u.uLevel.value = tmpV.y;
    dropMat.emissive.set(heart ? '#7a0805' : '#9a3a08');
    // gotas en tiempo real mientras la pipeta está en posición
    const dropping = pIn > 0.98 && ((t > 1.28 && t < 1.75) || (t > 2.32 && t < 2.72));
    dropTimer -= dt;
    if (dropping && dropTimer <= 0) {
      const d = drops.find((x) => !x.on);
      if (d) {
        d.on = true; d.v = 0; d.hang = heart ? 0.42 : 0.32; d.m.visible = true;
      }
      dropTimer = heart ? 0.62 : 0.48;
    }
    const surf = level > 0 ? level : LY0;
    tmpV.set(0, 0.004, 0).applyMatrix4(pipette.matrixWorld);
    for (const d of drops) {
      if (!d.on) continue;
      if (d.hang > 0) {
        d.hang -= dt;
        const g = clamp(1 - d.hang / (heart ? 0.42 : 0.32));
        const sz = 0.0105 * (0.35 + 0.65 * g);
        d.m.scale.set(sz, sz * (1 + 0.25 * g), sz);
        d.m.position.set(tmpV.x, tmpV.y - sz * 1.1, tmpV.z);
        if (!pipette.visible) { d.on = false; d.m.visible = false; }
        continue;
      }
      d.v += 4.2 * dt; d.m.position.y -= d.v * dt;
      d.m.position.x = damp(d.m.position.x, 0.004, 1.5, dt);
      const sp = clamp(d.v * 0.012, 0, 0.02);
      d.m.scale.set(0.0105 - sp * 0.12, 0.0105 + sp, 0.0105 - sp * 0.12);
      if (d.m.position.y < surf) { d.on = false; d.m.visible = false; ripT = 0; lu.uRipP.value.set(d.m.position.x, d.m.position.z); }
    }

    // vaso: entra, se inclina, vierte, vuelve
    const bIn = win(t, 2.96, 3.2, 3.76, 4.02);
    beaker.visible = bIn > 0.001;
    const be = 1 - bIn;
    beaker.position.set(0.052 + be * 0.7, 1.33 + be * 0.9, 0.0);
    const tilt = 0.98 * ss(3.12, 3.32, t) * (1 - ss(3.68, 3.88, t));
    beaker.rotation.set(0, 0, tilt);
    beaker.updateMatrixWorld();
    lipW.setFromMatrixPosition(beaker.matrixWorld);
    const bl = beakLiq.u;
    const upright = lipW.y - BH + 0.016 + (BH - 0.016) * 0.62;
    const drain = ss(3.26, 3.66, t);
    bl.uLevel.value = Math.min(lerp(upright, lipW.y - 0.004, ss(0.2, 1.05, tilt)) - drain * 0.05, lipW.y - 0.003 - drain * 0.05);
    tmpV.set(BR, 0, 0).applyMatrix4(beakerBody.matrixWorld); bl.uCenter.value.set(tmpV.x, tmpV.z);
    bl.uBack.value = back; bl.uTime.value = clock;
    const head = ss(3.25, 3.31, t), tail = ss(3.64, 3.72, t);
    stream.visible = head > 0.001 && tail < 0.999 && beaker.visible;
    streamU.uHead.value = head; streamU.uTail.value = tail;
    streamU.uP0.value.set(lipW.x - 0.008, lipW.y - 0.004, lipW.z);
    streamU.uP1.value.set(lipW.x - 0.03, lipW.y - 0.12, 0);
    streamU.uP2.value.set(0.0, Math.max(surf, LY0), 0);
    streamU.uBack.value = back;

    // maceración: oscuridad, haz que barre, polvo, el lote aparece
    const beam = win(t, 4.12, 4.45, 4.9, 5.15);
    beamU.uBeam.value = beam;
    beamU.uBeamC.value.set(lerp(1.9, -0.9, ss(4.0, 5.1, t)), 1.5, -1.0);
    dustOn = beam > 0.01; dust.visible = dustOn;
    dustU.uAmb.value = 0.04 * dark;
    scene.environmentIntensity = lerp(1, 0.28, dark);
    for (const g of GLASS_MATS) g.envMapIntensity = g.userData.envK * scene.environmentIntensity;
    backdropU.uGlow.value = lerp(1, 0.16, dark);
    floorU.uPool.value = lerp(1, 0.25, dark);
    floorU.uCaus.value = ss(0.0, 0.25, fill) * back * (1 - dark) * 0.5;
    floorU.uCausP.value.set(vialGroup.position.x, vialGroup.position.z);
    key.intensity = lerp(1.6, 0.35, dark); rim.intensity = lerp(1.2, 0.3, dark);
    const lot = ss(4.05, 4.5, t) * (1 - ss(5.05, 5.45, t));
    const lotVis = lot > 0.002;
    lotGlass.visible = lotLiqMesh.visible = capLot.visible = rack.visible = lotVis;
    rackMat.envMapIntensity = 0.7 * lot;
    lotGlassMat.envMapIntensity = lot * 0.9;
    lotLiq.u.uBack.value = lot * 0.36;
    lotBaseU.value.copy(lotLiq.u.uCMix.value as THREE.Color).multiplyScalar(lot * 0.2);
    lotLiq.u.uTime.value = clock;
    (capLot.material as THREE.MeshPhysicalMaterial).envMapIntensity = lot;

    // lote numerado: atomizador, tubo, etiqueta
    const capT = ss(5.08, 5.5, t);
    cap.visible = capT > 0.001;
    cap.position.y = SH1 + 0.007 + (1 - capT) * (1 - capT) * 1.3;
    cap.rotation.y = (1 - capT) * Math.PI * 3;
    cap.userData.tubeU.uBack.value = back;
    lu.uTube.value = cap.visible ? 1 : 0;
    lu.uTubeY0.value = cap.position.y - 0.7;
    const rev = ss(5.38, 5.7, t);
    label.visible = rev > 0.001;
    lblU.uReveal.value = rev;
    const chars = Math.floor(ss(5.5, 5.86, t) * lbl.total + 0.0001);
    if (lbl.draw(chars)) lblTex.needsUpdate = true;

    fade = damp(fade, 1, 2.2, dt);
    (finish.uniforms as any).uFade.value = fade;
  };

  const render = () => {
    if (reflOn) renderReflection();
    floorU.uOn.value = reflOn ? 1 : 0;
    composer.render();
  };

  // calidad adaptativa: si no llegamos a ~55 fps, bajar resolución (y luego el reflejo)
  let warm = 120;
  const adapt = (ms: number) => {
    if (warm > 0) { warm--; return; }
    if (ms > 250) return; // pestaña en segundo plano / pausa del navegador
    frameMs.push(ms); if (frameMs.length > 40) frameMs.shift();
    avgMs = frameMs.reduce((a, b) => a + b, 0) / frameMs.length;
    if (frameMs.length >= 40 && avgMs > 18.5) {
      lowFrames++;
      if (lowFrames > 20) {
        lowFrames = 0; frameMs.length = 0;
        if (dpr > minDpr + 0.01) { dpr = Math.max(minDpr, dpr - 0.25); resize(); }
        else if (reflOn) reflOn = false;
      }
    } else lowFrames = Math.max(0, lowFrames - 1);
  };

  const tick = () => {
    if (!active || disposed) return;
    const now = performance.now();
    const ms = now - last; last = now;
    const dt = Math.min(ms / 1000, 1 / 20);
    update(dt);
    render();
    adapt(ms);
    fpsC++; fpsT += ms; if (fpsT > 1000) { fps = (fpsC * 1000) / fpsT; fpsC = 0; fpsT = 0; }
    raf = requestAnimationFrame(tick);
  };
  let raf = 0;

  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  const onVis = () => { if (document.hidden) { cancelAnimationFrame(raf); } else if (active) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  document.addEventListener('visibilitychange', onVis);

  // precompilar todo con todo visible (sin tirones al aparecer objetos)
  {
    const all: THREE.Object3D[] = [pipette, beaker, stream, cap, label, lotGlass, lotLiqMesh, capLot, rack, dust, ...drops.map((d) => d.m)];
    all.forEach((o) => (o.visible = true));
    liquid.u.uLevel.value = fillY(0.5); liquid.u.uSwirl.value = 0.5;
    placeCamera(0, 0.016);
    try { await renderer.compileAsync(scene, camera); } catch { renderer.compile(scene, camera); }
    drops.forEach((d) => { d.m.visible = false; d.m.scale.setScalar(0.01); });
    update(0.016);
    render();
  }

  return {
    setProgress(p, jump) { pTarget = clamp(p); if (jump) { pCur = pTarget; warm = Math.max(warm, 30); } },
    setActive(on) {
      if (on === active) return;
      active = on;
      if (on) { last = performance.now(); warm = 120; frameMs.length = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); }
      else cancelAnimationFrame(raf);
    },
    resize,
    stats: () => ({ ms: +avgMs.toFixed(2), dpr, fps: +fps.toFixed(1) }),
    snap(clockAt?: number) { if (clockAt !== undefined) clock = clockAt; update(0.016); render(); return canvas.toDataURL('image/jpeg', 0.92); },
    dispose() {
      disposed = true; cancelAnimationFrame(raf); ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pointermove', onPtr);
      composer.dispose(); reflRT.dispose(); renderer.dispose();
    },
  };
}
