// Manifiesto: campo de puntos (la población) que se acerca hasta un solo punto naranja: "1 de cada 580.834".
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { reduced } from './state';

const hash = (i: number, j: number) => {
  let h = (i * 374761393 + j * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

export function initManifesto() {
  const sec = document.querySelector<HTMLElement>('.mani');
  const canvas = sec?.querySelector<HTMLCanvasElement>('.mani-dots');
  if (!sec || !canvas) return;
  const ctx = canvas.getContext('2d')!;
  const lines = [...sec.querySelectorAll<HTMLElement>('.mani-line')];
  const stat = sec.querySelector<HTMLElement>('.mani-stat')!;
  const you = sec.querySelector<HTMLElement>('.mani-you')!;
  const prog = [...sec.querySelectorAll<HTMLElement>('.mani-prog i')];
  let W = 0, H = 0, dpr = 1, p = 0, visible = false, raf = 0;
  const S = 13; // separación de puntos a zoom 1 (px css)

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = canvas.getBoundingClientRect();
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    render(performance.now());
  };

  const ease = (t: number) => t * t * (3 - 2 * t);

  function render(now: number) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0b0a09';
    ctx.fillRect(0, 0, W, H);
    const zt = ease(gsap.utils.clamp(0, 1, (p - 0.04) / 0.74));
    const z = Math.exp(Math.log(30) * zt); // 1 → 30
    const fade = gsap.utils.clamp(0, 1, (p - 0.72) / 0.12); // los demás se apagan
    const cx = W / 2, cy = H * 0.74;
    const step = S * z;
    const ni = Math.ceil(cx / step) + 1, nj = Math.ceil(Math.max(cy, H - cy) / step) + 1;
    const r = Math.min(1.9 + z * 0.2, 7);
    // los puntos se agrupan en 8 niveles de opacidad: 8 fill() por cuadro en vez de miles de cambios de color
    const B = 8;
    const paths: Path2D[] = Array.from({ length: B }, () => new Path2D());
    const k = 1 - fade * 0.85;
    const tt = now * 0.0012;
    for (let i = -ni; i <= ni; i++) {
      for (let j = -nj; j <= nj; j++) {
        if (i === 0 && j === 0) continue;
        const h = hash(i, j);
        const x = cx + (i + (hash(j, i) - 0.5) * 0.7) * step, y = cy + (j + (h - 0.5) * 0.7) * step;
        if (x < -r || x > W + r || y < -r || y > H + r) continue;
        const tw = 0.6 + 0.4 * Math.sin(tt + h * 40);
        const a = (0.16 + h * 0.36) * tw;
        paths[Math.min(B - 1, (a / 0.52 * B) | 0)].rect(x - r / 2, y - r / 2, r, r);
      }
    }
    for (let b = 0; b < B; b++) {
      const a = ((b + 0.5) / B) * 0.52 * k;
      if (a < 0.015) continue;
      ctx.fillStyle = `rgba(236,230,218,${a.toFixed(3)})`;
      ctx.fill(paths[b]);
    }
    // vos
    const glow = gsap.utils.clamp(0, 1, (p - 0.6) / 0.2);
    const yr = Math.min(1.4 + z * 0.22, 7) + glow * 3;
    if (glow > 0) {
      const pulse = 1 + 0.25 * Math.sin(now * 0.004);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 70 * pulse);
      g.addColorStop(0, `rgba(236,91,19,${0.45 * glow})`);
      g.addColorStop(1, 'rgba(236,91,19,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - 80, cy - 80, 160, 160);
    }
    ctx.fillStyle = glow > 0 ? '#ec5b13' : 'rgba(236,230,218,.4)';
    ctx.beginPath(); ctx.arc(cx, cy, yr, 0, Math.PI * 2); ctx.fill();
  }

  let odd = false;
  const loop = (t: number) => { odd = !odd; if (odd) render(t); raf = visible ? requestAnimationFrame(loop) : 0; };

  const seg = [0, 0.13, 0.26, 0.39, 0.52, 0.65];
  const setText = () => {
    lines.forEach((el, i) => {
      const a = seg[i], b = seg[i + 1];
      const o = gsap.utils.clamp(0, 1, Math.min((p - a) / 0.035, (b - p) / 0.035));
      el.style.opacity = String(o);
      el.style.transform = `translate3d(0, ${(1 - o) * (p < (a + b) / 2 ? 24 : -24)}px, 0)`;
    });
    const so = gsap.utils.clamp(0, 1, (p - 0.655) / 0.05);
    stat.style.opacity = String(so);
    stat.style.transform = `translate3d(0, ${(1 - so) * 30}px, 0) scale(${0.96 + so * 0.04})`;
    const yo = gsap.utils.clamp(0, 1, (p - 0.84) / 0.06);
    you.style.opacity = String(yo);
    stat.style.filter = `blur(${yo * 0}px)`;
    if (yo > 0) stat.style.transform += ` translate3d(0, ${-yo * 18}vh, 0)`;
    const idx = Math.min(5, Math.floor(p / 0.13));
    prog.forEach((el, i) => el.classList.toggle('on', i === idx));
  };

  resize();
  window.addEventListener('resize', resize, { passive: true });

  if (reduced()) {
    p = 1; render(0);
    return; // con movimiento reducido el CSS muestra todo apilado
  }

  ScrollTrigger.create({
    trigger: sec, start: 'top top', end: 'bottom bottom', scrub: true,
    onUpdate: (s) => { p = s.progress; setText(); if (!raf) render(performance.now()); },
  });
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) raf = requestAnimationFrame(loop);
  }).observe(sec);
  setText();
}
