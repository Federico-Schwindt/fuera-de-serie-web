// Hero: secuencia de cuadros (video de Higgsfield) guiada por el scroll + intro tipográfica con tachado que se levanta.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { reduced, isDesktop } from './state';

export function initHero() {
  const wrap = document.querySelector<HTMLElement>('.hero-wrap');
  const canvas = document.querySelector<HTMLCanvasElement>('.hero-canvas');
  if (!wrap || !canvas) return;
  const ctx = canvas.getContext('2d', { alpha: false });
  const base = canvas.dataset.frames!;
  const count = Number(canvas.dataset.count || 73);
  const kind = isDesktop() ? 'd' : 'm';
  const frames: (HTMLImageElement | null)[] = new Array(count).fill(null);
  let current = 0;
  let want = 0;

  const size = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    draw(current, true);
  };

  const nearest = (i: number) => {
    for (let d = 0; d < count; d++) {
      if (frames[i - d]) return i - d;
      if (frames[i + d]) return i + d;
    }
    return -1;
  };

  function draw(i: number, force = false) {
    if (!ctx) return;
    const k = nearest(i);
    if (k < 0 || (!force && k === current && canvas.dataset.drawn)) return;
    const img = frames[k]!;
    const cw = canvas.width, ch = canvas.height;
    const s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
    const w = img.naturalWidth * s, h = img.naturalHeight * s;
    // encuadre: en desktop el frasco vive a la derecha (70%)
    const fx = kind === 'd' ? 0.7 : 0.5;
    const x = (cw - w) * fx, y = (ch - h) * 0.5;
    ctx.drawImage(img, x, y, w, h);
    current = k;
    canvas.dataset.drawn = '1';
  }

  const load = (i: number) => new Promise<void>((res) => {
    if (frames[i]) return res();
    const im = new Image();
    im.decoding = 'async';
    im.src = `${base}${kind}/${String(i + 1).padStart(3, '0')}.webp`;
    im.onload = () => { frames[i] = im; if (Math.abs(i - want) <= 2 || !canvas.dataset.drawn) draw(want); res(); };
    im.onerror = () => res();
  });

  // primero el cuadro 1 (ya está como póster), después uno de cada 6 y al final el resto
  const order: number[] = [0];
  for (let i = 6; i < count; i += 6) order.push(i);
  for (let i = 1; i < count; i++) if (!order.includes(i)) order.push(i);
  const pump = async () => { for (const i of order) await load(i); };

  size();
  window.addEventListener('resize', () => size(), { passive: true });

  const content = wrap.querySelector<HTMLElement>('.hero-in');
  const facts = wrap.querySelector<HTMLElement>('.hero-facts');
  const lines = wrap.querySelectorAll<HTMLElement>('h1 .ln > span');
  const bar = wrap.querySelector<HTMLElement>('h1 .no .bar');

  if (reduced()) {
    load(0);
    if (bar) bar.style.display = 'none';
    return;
  }

  // intro
  const tl = gsap.timeline({ delay: 0.15 });
  tl.from(lines, { yPercent: 105, duration: 1.15, ease: 'expo.out', stagger: 0.09 })
    .from('.hero-k > *, .hero-lead, .hero-cta, .cd-box', { y: 18, opacity: 0, duration: 0.9, ease: 'expo.out', stagger: 0.06 }, '-=0.75')
    .to(bar, { scaleX: 0, duration: 0.7, ease: 'power3.inOut' }, '+=0.15')
    .from(facts, { opacity: 0, duration: 0.8 }, '-=0.6');

  // cargar la secuencia cuando el navegador esté libre
  const start = () => pump();
  if ('requestIdleCallback' in window) (window as any).requestIdleCallback(start, { timeout: 1200 }); else setTimeout(start, 600);

  ScrollTrigger.create({
    trigger: wrap,
    start: 'top top',
    end: 'bottom bottom',
    scrub: true,
    onUpdate: (self) => {
      const p = self.progress;
      want = Math.min(count - 1, Math.round(Math.min(1, p / 0.82) * (count - 1)));
      draw(want);
      const out = gsap.utils.clamp(0, 1, (p - 0.55) / 0.4);
      if (content) { content.style.transform = `translate3d(0, ${-out * 9}vh, 0)`; content.style.opacity = String(1 - out * 1.05); }
      if (facts) facts.style.opacity = String(1 - Math.min(1, p * 3));
    },
  });
}
