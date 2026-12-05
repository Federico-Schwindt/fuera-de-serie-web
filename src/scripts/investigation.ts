// Investigación: hilo naranja entre polaroids + contadores + parallax sutil.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { reduced, isDesktop } from './state';

export function initInvestigation() {
  const board = document.querySelector<HTMLElement>('[data-board]');
  if (!board) return;
  const path = board.querySelector<SVGPathElement>('svg.thread path')!;
  const svg = board.querySelector<SVGSVGElement>('svg.thread')!;
  const pols = [...board.querySelectorAll<HTMLElement>('[data-pol]')];

  const build = () => {
    if (!isDesktop()) return;
    const b = board.getBoundingClientRect();
    const pts = pols.map((p) => {
      const t = p.querySelector<HTMLElement>('.tape')!.getBoundingClientRect();
      return { x: t.left + t.width / 2 - b.left, y: t.top + t.height / 2 - b.top };
    });
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], c = pts[i];
      const mx = (a.x + c.x) / 2, my = Math.max(a.y, c.y) + 90; // el hilo cuelga
      d += ` Q ${mx} ${my} ${c.x} ${c.y}`;
    }
    path.setAttribute('d', d);
    svg.querySelectorAll('circle').forEach((c) => c.remove());
    for (const p of pts) {
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('cx', String(p.x)); c.setAttribute('cy', String(p.y)); c.setAttribute('r', '4');
      svg.appendChild(c);
    }
    const len = path.getTotalLength();
    path.style.strokeDasharray = String(len);
    if (!reduced()) path.style.strokeDashoffset = String(len * (1 - (draw?.progress ?? 0)));
  };

  let draw: ScrollTrigger | undefined;
  build();
  if (!reduced() && isDesktop()) {
    draw = ScrollTrigger.create({
      trigger: board, start: 'top 75%', end: 'bottom 70%', scrub: 0.6,
      onUpdate: (s) => { const len = path.getTotalLength(); path.style.strokeDashoffset = String(len * (1 - s.progress)); },
    });
    // parallax de todo el tablero junto (las polaroids no se pisan entre sí)
    gsap.fromTo(board, { y: 40 }, { y: -40, ease: 'none', scrollTrigger: { trigger: board, start: 'top bottom', end: 'bottom top', scrub: true } });
  }
  window.addEventListener('resize', () => { build(); }, { passive: true });
  ScrollTrigger.addEventListener('refresh', build);

  // contadores
  document.querySelectorAll<HTMLElement>('[data-count]').forEach((el) => {
    const to = Number(el.dataset.count);
    if (reduced()) return;
    const o = { v: 0 };
    ScrollTrigger.create({
      trigger: el, start: 'top 88%', once: true,
      onEnter: () => gsap.to(o, { v: to, duration: 1.4, ease: 'power3.out', onUpdate: () => (el.textContent = String(Math.round(o.v))) }),
    });
    el.textContent = '0';
  });
}
