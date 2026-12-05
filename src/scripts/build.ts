// "Cómo se construye": escena 3D en tiempo real (Three.js) guiada por el scroll.
// El scroll mueve un único plano continuo: frasco vacío → fondo → corazón → salida → maceración → lote.
// Sin WebGL (o con reduced motion) quedan los fotogramas fijos de cada capítulo.
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { reduced, isDesktop } from './state';
import type { BuildScene } from './build3d';

const webgl = () => {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch { return false; }
};

export function initBuild() {
  const sec = document.querySelector<HTMLElement>('.build');
  if (!sec) return;
  const chaps = [...sec.querySelectorAll<HTMLElement>('[data-chap]')];
  const steps = [...sec.querySelectorAll<HTMLElement>('[data-bstep]')];
  const rail = [...sec.querySelectorAll<HTMLElement>('[data-rail]')];
  const bar = sec.querySelector<HTMLElement>('[data-build-prog]');
  const canvas = sec.querySelector<HTMLCanvasElement>('[data-build-gl]');
  const N = steps.length;
  let cur = -1;
  let progress = 0;
  let gl: BuildScene | null = null;

  const show = (i: number) => {
    if (i === cur) return;
    cur = i;
    chaps.forEach((c, k) => c.classList.toggle('on', k === i));
    steps.forEach((el, k) => { el.classList.toggle('on', k === i); el.setAttribute('aria-hidden', k === i ? 'false' : 'true'); });
    rail.forEach((el, k) => { el.classList.toggle('on', k === i); el.classList.toggle('done', k < i); });
  };

  // ── 3D: se carga (en un chunk aparte) cuando la sección se acerca
  if (canvas && !reduced() && webgl()) {
    let inView = false;
    const load = async () => {
      try {
        const { createBuildScene } = await import('./build3d');
        gl = await createBuildScene(canvas, { mobile: !isDesktop() });
        gl.setProgress(progress, true);
        gl.setActive(inView);
        sec.classList.add('gl-on');
        (window as any).__build3d = gl;
        // el viewport móvil puede haber cambiado desde el primer cálculo: re-medir para que texto y 3D sigan al scroll
        requestAnimationFrame(() => ScrollTrigger.refresh());
      } catch (err) {
        console.warn('[build3d]', err);
      }
    };
    const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); load(); } }, { rootMargin: '120% 0px' });
    near.observe(sec);
    new IntersectionObserver(([e]) => { inView = e.isIntersecting; gl?.setActive(inView); }, { rootMargin: '10% 0px' }).observe(sec);
  }

  ScrollTrigger.create({
    trigger: sec, start: 'top top', end: 'bottom bottom',
    onUpdate: (s) => {
      const p = s.progress;
      progress = p;
      gl?.setProgress(p);
      const i = Math.min(N - 1, Math.floor(p * N));
      show(i);
      if (bar) bar.style.transform = `scaleX(${(p * N - i).toFixed(3)})`;
    },
  });
  show(0);
}
