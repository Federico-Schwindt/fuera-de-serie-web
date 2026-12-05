// "Cómo se construye": capítulos de video fotorrealista. El scroll elige el capítulo; cada video corre a su
// velocidad nativa (fluido) y se queda en su último cuadro.
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { reduced, isDesktop, videoSrc } from './state';

export function initBuild() {
  const sec = document.querySelector<HTMLElement>('.build');
  if (!sec) return;
  const chaps = [...sec.querySelectorAll<HTMLElement>('[data-chap]')];
  const vids = chaps.map((c) => c.querySelector<HTMLVideoElement>('video')!);
  const steps = [...sec.querySelectorAll<HTMLElement>('[data-bstep]')];
  const rail = [...sec.querySelectorAll<HTMLElement>('[data-rail]')];
  const bar = sec.querySelector<HTMLElement>('[data-build-prog]');
  const N = chaps.length;
  const kind = isDesktop() ? 'd' : 'm';
  let cur = -1;

  const prime = (i: number) => {
    const v = vids[i];
    if (!v || v.dataset.ready) return;
    v.src = videoSrc(v.dataset[kind]!);
    v.preload = 'auto';
    v.dataset.ready = '1';
    v.addEventListener('playing', () => chaps[i].classList.add('playing'), { once: true });
  };

  const show = (i: number) => {
    if (i === cur) return;
    cur = i;
    chaps.forEach((c, k) => c.classList.toggle('on', k === i));
    steps.forEach((el, k) => { el.classList.toggle('on', k === i); el.setAttribute('aria-hidden', k === i ? 'false' : 'true'); });
    rail.forEach((el, k) => { el.classList.toggle('on', k === i); el.classList.toggle('done', k < i); });
    prime(i); prime(i + 1);
    vids.forEach((v, k) => {
      if (k === i) { if (!reduced()) { try { v.currentTime = 0; } catch { /* */ } v.play().catch(() => undefined); } }
      else if (!v.paused) setTimeout(() => { if (cur !== k) v.pause(); }, 700);
    });
  };

  // empezar a cargar el primer capítulo cuando la sección se acerca
  new IntersectionObserver(([e]) => { if (e.isIntersecting) { prime(0); prime(1); } }, { rootMargin: '100% 0px' }).observe(sec);
  new IntersectionObserver(([e]) => { if (!e.isIntersecting) vids.forEach((v) => v.pause()); else if (cur >= 0 && !reduced()) vids[cur].play().catch(() => undefined); }).observe(sec);

  ScrollTrigger.create({
    trigger: sec, start: 'top top', end: 'bottom bottom',
    onUpdate: (s) => {
      const p = s.progress;
      const i = Math.min(N - 1, Math.floor(p * N));
      show(i);
      if (bar) bar.style.transform = `scaleX(${(p * N - i).toFixed(3)})`;
    },
  });
  show(0);
}
