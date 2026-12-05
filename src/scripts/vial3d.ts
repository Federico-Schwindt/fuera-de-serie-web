// Escena 3D (three.js): el frasco de 5 ml de Fuera de Serie se construye con el scroll.
// Vidrio → fondo → corazón → salida → maceración (las capas se funden) → tapa + etiqueta numerada.
import * as THREE from 'three';

type Tag = { el: HTMLElement; anchor: THREE.Vector3; side: 'l' | 'r'; from: number; to: number };

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const ease = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIO = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export async function createVialScene(canvas: HTMLCanvasElement, tagsEl: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x0b0a09, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

  // ── entorno: estudio con dos tiras de luz verticales + softbox cenital (reflejos tipo foto de producto)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x050403);
  const strip = (w: number, h: number, x: number, y: number, z: number, ry: number, c: number, i: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.rotation.y = ry; env.add(m);
  };
  strip(1.4, 9, -5.5, 2, 2, Math.PI / 2.4, 0xfff1e0, 3.2);
  strip(0.8, 9, 5.5, 2, 1, -Math.PI / 2.3, 0xffe2c4, 2.0);
  strip(6, 6, 0, 9, 0, 0, 0xffe7cc, 1.0);
  const top = env.children[2] as THREE.Mesh; top.rotation.x = Math.PI / 2;
  strip(3, 2, 0, 1, -7, 0, 0xec5b13, 0.5);
  const envTex = pmrem.fromScene(env, 0.03).texture;
  scene.environment = envTex;

  // ── luz
  const key = new THREE.SpotLight(0xffd7a8, 60, 30, Math.PI / 7, 0.6, 1.4);
  key.position.set(1.5, 12, 4); key.target.position.set(0, 3, 0);
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xffe9d6, 0.6); rim.position.set(-4, 5, -4); scene.add(rim);
  scene.add(new THREE.AmbientLight(0xffffff, 0.08));

  // ── fondo: pozo de luz cálida detrás (le da algo que refractar al vidrio)
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(256, 256, 0, 256, 256, 256);
    g.fillStyle = '#0b0a09'; g.fillRect(0, 0, 512, 512);
    gr.addColorStop(0, 'rgb(150,86,36)'); gr.addColorStop(0.3, 'rgb(74,40,17)'); gr.addColorStop(0.7, 'rgb(20,13,9)'); gr.addColorStop(1, 'rgb(11,10,9)');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  // opaco a propósito: así entra en el pase de transmisión y el vidrio lo refracta
  const back = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ map: glowTex, transparent: false }));
  back.position.set(0, 3.8, -7); scene.add(back);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4.5), new THREE.MeshBasicMaterial({ map: (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(0,0,0,.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c);
  })(), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.005; scene.add(shadow);
  const floorGlow = new THREE.Mesh(new THREE.CircleGeometry(9, 64), new THREE.MeshBasicMaterial({ map: glowTex, transparent: false, color: 0x8a8a8a }));
  floorGlow.rotation.x = -Math.PI / 2; floorGlow.position.y = -0.002; scene.add(floorGlow);

  // ── frasco
  const vial = new THREE.Group(); scene.add(vial);
  const R = 0.86, H = 6.0, BASE = 0.42, WALL = 0.11;
  const outer: THREE.Vector2[] = [];
  outer.push(new THREE.Vector2(0, 0));
  outer.push(new THREE.Vector2(R - 0.08, 0));
  outer.push(new THREE.Vector2(R, 0.08));
  outer.push(new THREE.Vector2(R, H - 0.12));
  outer.push(new THREE.Vector2(R - 0.1, H));
  outer.push(new THREE.Vector2(0.5, H + 0.02));
  outer.push(new THREE.Vector2(0.5, H + 0.28));
  outer.push(new THREE.Vector2(0.5 - WALL, H + 0.28));
  outer.push(new THREE.Vector2(0.5 - WALL, H - 0.02));
  outer.push(new THREE.Vector2(R - WALL - 0.08, H - 0.08));
  outer.push(new THREE.Vector2(R - WALL, H - 0.2));
  outer.push(new THREE.Vector2(R - WALL, BASE + 0.06));
  outer.push(new THREE.Vector2(R - WALL - 0.06, BASE));
  outer.push(new THREE.Vector2(0, BASE));
  const glassGeo = new THREE.LatheGeometry(outer, 96);
  glassGeo.computeVertexNormals();
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.02, transmission: 1, thickness: 0.6, ior: 1.5,
    clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.35, specularIntensity: 1, attenuationColor: new THREE.Color(0xf4fff8), attenuationDistance: 6,
  });
  const glass = new THREE.Mesh(glassGeo, glassMat);
  vial.add(glass);

  // tubo
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, H - BASE - 0.2, 12), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.15, transmission: 0.8, thickness: 0.05, transparent: true, opacity: 0.6 }));
  tube.position.set(0.18, BASE + (H - BASE - 0.2) / 2 + 0.1, 0.05); vial.add(tube);

  // líquido: tres capas que después se funden
  const LR = R - WALL - 0.015;
  const mkLayer = (color: number) => {
    const g = new THREE.CylinderGeometry(LR, LR, 1, 72, 1);
    g.translate(0, 0.5, 0);
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.1, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.1, emissive: new THREE.Color(color), emissiveIntensity: 0.1 });
    const mesh = new THREE.Mesh(g, m); mesh.scale.y = 0.0001; mesh.visible = false; vial.add(mesh);
    const men = new THREE.Mesh(new THREE.CircleGeometry(LR, 72), new THREE.MeshPhysicalMaterial({ color, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.4, emissive: new THREE.Color(color), emissiveIntensity: 0.22 }));
    men.rotation.x = -Math.PI / 2; men.visible = false; vial.add(men);
    return { mesh, men, m: m, mm: men.material as THREE.MeshPhysicalMaterial };
  };
  const COL = { base: new THREE.Color(0x6b2f0e), heart: new THREE.Color(0x8f2433), top: new THREE.Color(0xd9c46a), final: new THREE.Color(0xd5a243) };
  const L = [mkLayer(COL.base.getHex()), mkLayer(COL.heart.getHex()), mkLayer(COL.top.getHex())];
  const H_LAYER = [1.35, 1.3, 1.2];

  // tapa: collar + actuador
  const capMat = new THREE.MeshPhysicalMaterial({ color: 0x0c0c0c, roughness: 0.45, metalness: 0.35, clearcoat: 0.3, clearcoatRoughness: 0.5, envMapIntensity: 0.8 });
  const cap = new THREE.Group();
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.005, R + 0.005, 1.05, 72), capMat); collar.position.y = 0.525;
  const act = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.12, R - 0.12, 0.95, 72), capMat); act.position.y = 1.05 + 0.475;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(R - 0.12, 0.03, 8, 72), capMat); lip.rotation.x = Math.PI / 2; lip.position.y = 2.0;
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.07, 24), new THREE.MeshBasicMaterial({ color: 0x000000 })); hole.position.set(0, 1.55, R - 0.115);
  const holeRing = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.11, 24), new THREE.MeshStandardMaterial({ color: 0x9a9a9a, metalness: 0.9, roughness: 0.3 })); holeRing.position.copy(hole.position); holeRing.position.z += 0.001;
  cap.add(collar, act, lip, hole, holeRing);
  cap.position.y = H - 0.05;
  vial.add(cap);

  // etiqueta: textura de papel con tipografía de máquina de escribir
  await document.fonts.load('700 80px "Courier Prime"').catch(() => undefined);
  const labelCanvas = document.createElement('canvas'); labelCanvas.width = 1536; labelCanvas.height = 512;
  const lctx = labelCanvas.getContext('2d')!;
  let lotTyped = 0;
  const paintLabel = () => {
    const w = labelCanvas.width, h = labelCanvas.height;
    lctx.fillStyle = '#ede6d8'; lctx.fillRect(0, 0, w, h);
    // fibra
    for (let i = 0; i < 2600; i++) {
      lctx.fillStyle = `rgba(90,70,50,${Math.random() * 0.05})`;
      lctx.fillRect(Math.random() * w, Math.random() * h, Math.random() * 3 + 0.5, Math.random() * 1.2 + 0.3);
    }
    lctx.fillStyle = '#ec5b13'; lctx.fillRect(0, 0, w, 52);
    lctx.fillStyle = '#1a1714'; lctx.textAlign = 'center'; lctx.textBaseline = 'middle';
    // la etiqueta se ve de frente en el centro del canvas (u = .5)
    const cx = w * 0.5;
    lctx.font = '700 86px "Courier Prime", "Courier New", monospace';
    lctx.fillText('[fds]', cx, 168);
    lctx.font = '400 92px "Courier Prime", "Courier New", monospace';
    lctx.fillText('Nº 37', cx, 286);
    const lot = 'lote 001 · 37/80';
    lctx.font = '700 46px "Courier Prime", "Courier New", monospace';
    lctx.fillStyle = '#b8430a';
    lctx.fillText(lot.slice(0, lotTyped), cx, 404);
  };
  paintLabel();
  const labelTex = new THREE.CanvasTexture(labelCanvas);
  labelTex.colorSpace = THREE.SRGBColorSpace; labelTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const LABEL_H = 1.55, LABEL_ARC = Math.PI * 1.25;
  // theta = 0 mira hacia +z (cámara): centramos la textura ahí (u = .5)
  const labelGeo = new THREE.CylinderGeometry(R + 0.006, R + 0.006, LABEL_H, 96, 1, true, -LABEL_ARC / 2, LABEL_ARC);
  const labelMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.92, metalness: 0, side: THREE.FrontSide });
  const label = new THREE.Mesh(labelGeo, labelMat);
  label.position.y = 3.05; vial.add(label);
  label.scale.set(1, 0.0001, 1); label.visible = false;

  // ── etiquetas HTML ancladas en 3D
  const mkTag = (text: string, anchor: [number, number, number], side: 'l' | 'r', from: number, to: number): Tag => {
    const el = document.createElement('span'); el.className = `tag3d ${side}`; el.textContent = text; tagsEl.appendChild(el);
    return { el, anchor: new THREE.Vector3(...anchor), side, from, to };
  };
  const tags: Tag[] = [
    mkTag('ámbar', [R, 0.9, 0], 'r', 0.18, 0.33), mkTag('vainilla bourbon', [-R, 1.2, 0], 'l', 0.2, 0.33), mkTag('cedro', [R, 1.5, 0.2], 'r', 0.22, 0.33),
    mkTag('jazmín sambac', [-R, 2.3, 0], 'l', 0.35, 0.5), mkTag('rosa', [R, 2.5, 0], 'r', 0.37, 0.5), mkTag('cuero', [-R, 2.8, 0.2], 'l', 0.39, 0.5),
    mkTag('bergamota', [R, 3.6, 0], 'r', 0.52, 0.66), mkTag('pimienta rosa', [-R, 3.9, 0], 'l', 0.54, 0.66), mkTag('pomelo', [R, 4.2, 0.2], 'r', 0.56, 0.66),
    mkTag('reposo en oscuridad', [R, 2.6, 0], 'r', 0.7, 0.82),
    mkTag('lote 001 · frasco 37/80', [R, 2.6, 0], 'r', 0.9, 1.01),
  ];

  // ── estado
  let progress = 0, W = 1, Hh = 1, running = false, raf = 0;
  const pointer = new THREE.Vector2(0, 0), smooth = new THREE.Vector2(0, 0);
  const v = new THREE.Vector3();
  const isNarrow = () => window.innerWidth < 901;

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, r.width); Hh = Math.max(1, r.height);
    renderer.setSize(W, Hh, false);
    camera.aspect = W / Hh; camera.updateProjectionMatrix();
  };

  const apply = (t: number) => {
    const p = progress;
    // 0 vidrio
    const pIn = ease(seg(p, 0, 0.12));
    vial.scale.setScalar(0.86 + 0.14 * pIn);
    glassMat.opacity = 1;
    // capas
    const fill = [ease(seg(p, 0.17, 0.31)), ease(seg(p, 0.34, 0.48)), ease(seg(p, 0.51, 0.64))];
    let y = BASE;
    L.forEach((l, i) => {
      const hgt = H_LAYER[i] * fill[i];
      l.mesh.visible = l.men.visible = fill[i] > 0.002;
      l.mesh.position.y = y; l.mesh.scale.y = Math.max(0.0001, hgt);
      l.men.position.y = y + hgt + 0.001;
      y += hgt;
    });
    // maceración: colores hacia uno, meniscos intermedios desaparecen, la luz baja y vuelve
    const mac = easeIO(seg(p, 0.67, 0.8));
    const keys = [COL.base, COL.heart, COL.top];
    L.forEach((l, i) => {
      const c = keys[i].clone().lerp(COL.final, mac);
      l.m.color.copy(c); l.m.emissive.copy(c); l.mm.color.copy(c); l.mm.emissive.copy(c);
      if (i < 2) l.men.visible = l.men.visible && mac < 0.98;
    });
    const dim = Math.sin(Math.PI * seg(p, 0.67, 0.82));
    key.intensity = 60 * (1 - 0.72 * dim);
    renderer.toneMappingExposure = 1.05 - 0.35 * dim;
    // tapa y etiqueta
    const capT = easeIO(seg(p, 0.84, 0.93));
    cap.position.y = H - 0.05 + (1 - capT) * 2.6;
    cap.rotation.y = (1 - capT) * Math.PI * 1.5;
    cap.visible = p > 0.82;
    const lab = ease(seg(p, 0.9, 0.97));
    label.visible = lab > 0.002; label.scale.y = Math.max(0.0001, lab);
    const typed = Math.round(seg(p, 0.93, 0.99) * 16);
    if (typed !== lotTyped) { lotTyped = typed; paintLabel(); labelTex.needsUpdate = true; }
    // rotación: suave idle + giro con el scroll
    smooth.lerp(pointer, 0.06);
    // una vuelta completa a lo largo del proceso; al final la etiqueta queda de frente
    vial.rotation.y = p * Math.PI * 2 - 0.55 * (1 - ease(seg(p, 0.86, 1))) + Math.sin(t * 0.0004) * 0.06 + smooth.x * 0.22;
    vial.rotation.x = smooth.y * 0.05;
    // cámara: se acerca en la etiqueta
    const narrow = isNarrow();
    const dist = (narrow ? 31 : 19.5) - 1.8 * ease(seg(p, 0.86, 1)) - 1.2 * pIn;
    // en celulares el frasco baja un poco para dejar aire al título
    const lookY = (narrow ? 5.2 : 3.6) + 0.55 * ease(seg(p, 0.82, 1)); // al final entra la tapa
    const offX = narrow ? 0 : -1.9; // el frasco a la derecha en desktop (textos a la izquierda)
    camera.position.set(offX + smooth.x * 0.6, lookY + 1.4 + smooth.y * 0.4, dist);
    camera.lookAt(offX, lookY, 0);
    // tags
    for (const tg of tags) {
      const o = clamp(Math.min((p - tg.from) / 0.03, (tg.to - p) / 0.03));
      if (o <= 0) { tg.el.style.opacity = '0'; continue; }
      v.copy(tg.anchor).applyMatrix4(vial.matrixWorld).project(camera);
      const x = (v.x * 0.5 + 0.5) * W, yy = (-v.y * 0.5 + 0.5) * Hh;
      tg.el.style.opacity = String(o);
      const side = narrow ? 'r' : tg.side;
      tg.el.classList.toggle('l', side === 'l');
      tg.el.style.transform = side === 'r'
        ? `translate3d(${x + 30}px, ${yy - 6}px, 0)`
        : `translate3d(calc(${x - 30}px - 100%), ${yy - 6}px, 0)`;
    }
  };

  const frame = (t: number) => {
    apply(t);
    renderer.render(scene, camera);
    raf = running ? requestAnimationFrame(frame) : 0;
  };

  resize();
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', (e) => { pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1); }, { passive: true });

  return {
    setProgress(p: number) { progress = p; if (!running) { apply(performance.now()); renderer.render(scene, camera); } },
    start() { if (!running) { running = true; raf = requestAnimationFrame(frame); } },
    stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
    resize,
  };
}
