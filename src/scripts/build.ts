// Sección "cómo se construye": UI de pasos + carga diferida de la escena 3D.
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { reduced } from './state';

const webgl = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } };

export function initBuild() {
  const sec = document.querySelector<HTMLElement>('.build');
  if (!sec) return;
  const canvas = sec.querySelector<HTMLCanvasElement>('.build-canvas')!;
  const tags = sec.querySelector<HTMLElement>('.build-tags')!;
  const steps = [...sec.querySelectorAll<HTMLElement>('[data-bstep]')];
  const rail = [...sec.querySelectorAll<HTMLElement>('[data-rail]')];
  let scene: Awaited<ReturnType<typeof import('./vial3d').createVialScene>> | null = null;
  let p = 0, loading = false;
  const bounds = [0, 0.165, 0.335, 0.5, 0.665, 0.835, 1.0001];

  const ui = () => {
    steps.forEach((el, i) => {
      const a = bounds[i], b = bounds[i + 1];
      const o = Math.max(0, Math.min(1, Math.min((p - a) / 0.03, (b - p) / 0.03)));
      el.style.opacity = String(i === steps.length - 1 && p >= 0.99 ? 1 : o);
      el.style.transform = `translate3d(0, ${(1 - o) * 18}px, 0)`;
      el.setAttribute('aria-hidden', o < 0.5 ? 'true' : 'false');
    });
    const idx = Math.min(5, bounds.findIndex((b) => p < b) - 1);
    rail.forEach((el, i) => el.classList.toggle('on', i === idx));
  };

  const load = async () => {
    if (scene || loading) return;
    loading = true;
    if (!webgl()) { document.documentElement.classList.add('no-webgl'); return; }
    try {
      const mod = await import('./vial3d');
      scene = await mod.createVialScene(canvas, tags);
      scene.setProgress(p);
    } catch (e) {
      console.warn('3D no disponible', e);
      document.documentElement.classList.add('no-webgl');
    }
  };

  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) { load().then(() => scene?.start()); } else scene?.stop();
  }, { rootMargin: '60% 0px 60% 0px' }).observe(sec);

  if (reduced()) { p = 1; ui(); load().then(() => scene?.setProgress(1)); return; }

  ScrollTrigger.create({
    trigger: sec, start: 'top top', end: 'bottom bottom', scrub: true,
    onUpdate: (s) => { p = s.progress; ui(); scene?.setProgress(p); },
  });
  ui();
}
