// Hero: video real en loop (decodificado por el navegador, fluido) + intro de "apertura del expediente"
// + acercamiento con el scroll hecho solo con transform (GPU).
import { gsap } from 'gsap';
import { reduced, isDesktop, videoSrc } from './state';

export function initHero() {
  const wrap = document.querySelector<HTMLElement>('.hero-wrap');
  if (!wrap) return;
  const media = wrap.querySelector<HTMLElement>('.hero-media')!;
  const video = wrap.querySelector<HTMLVideoElement>('.hero-video');
  const content = wrap.querySelector<HTMLElement>('.hero-in')!;
  const facts = wrap.querySelector<HTMLElement>('.hero-facts');
  const lines = wrap.querySelectorAll<HTMLElement>('h1 .ln > span');
  const bar = wrap.querySelector<HTMLElement>('h1 .no .bar');
  const intro = document.querySelector<HTMLElement>('[data-intro]');
  const introBar = document.querySelector<HTMLElement>('[data-intro-bar]');

  // "rec 00:10" como en las historias de la marca
  const rec = wrap.querySelector<HTMLElement>('[data-rec]');
  if (rec) { const t0 = Date.now(); const tick = () => { const s = Math.floor((Date.now() - t0) / 1000); rec.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }; tick(); setInterval(tick, 1000); }

  // video
  let videoReady: Promise<void> = Promise.resolve();
  if (video && !reduced()) {
    video.src = videoSrc((isDesktop() ? video.dataset.d : video.dataset.m)!);
    video.preload = 'auto';
    videoReady = new Promise<void>((res) => {
      const done = () => res();
      video.addEventListener('canplaythrough', done, { once: true });
      video.addEventListener('error', done, { once: true });
      setTimeout(done, 2600);
    });
    video.addEventListener('playing', () => media.classList.add('playing'), { once: true });
    // pausar fuera de pantalla
    new IntersectionObserver(([e]) => { if (e.isIntersecting) video.play().catch(() => undefined); else video.pause(); }).observe(wrap);
  }

  const reveal = () => {
    const tl = gsap.timeline();
    tl.from(lines, { yPercent: 108, duration: 1.25, ease: 'expo.out', stagger: 0.085 })
      .from('.hero-k > *, .hero-lead, .hero-cta, .hero-micro, .cd-box, .hero-rec', { y: 16, opacity: 0, duration: 1, ease: 'expo.out', stagger: 0.05 }, '-=0.95')
      .to(bar, { scaleX: 0, duration: 0.75, ease: 'power3.inOut' }, '-=0.35')
      .from(facts, { opacity: 0, duration: 0.8 }, '-=0.7');
  };

  if (reduced()) {
    intro?.remove();
    if (bar) bar.style.display = 'none';
    return;
  }

  // intro: máximo ~1,8 s, y solo la primera vez en la sesión
  let seen = false;
  try { seen = sessionStorage.getItem('fds_intro') === '1'; sessionStorage.setItem('fds_intro', '1'); } catch { /* */ }
  gsap.set(lines, { yPercent: 108 });
  if (intro && !seen) {
    (window as any).__lenis?.stop();
    const minTime = new Promise((r) => setTimeout(r, 1150));
    if (introBar) gsap.to(introBar, { scaleX: 0.85, duration: 1.1, ease: 'power2.out' });
    Promise.all([videoReady, minTime]).then(() => {
      if (introBar) gsap.to(introBar, { scaleX: 1, duration: 0.25 });
      video?.play().catch(() => undefined);
      // la lámpara se prende: dos parpadeos y se abre
      gsap.timeline({ delay: 0.25, onComplete: () => { intro.remove(); (window as any).__lenis?.start(); } })
        .to(intro, { opacity: 0.25, duration: 0.06 })
        .to(intro, { opacity: 0.9, duration: 0.08 })
        .to(intro, { opacity: 0.1, duration: 0.07 })
        .to(intro, { opacity: 0.7, duration: 0.1 })
        .to(intro, { opacity: 0, duration: 0.55, ease: 'power2.out' })
        .add(() => { gsap.set(lines, { clearProps: 'all' }); reveal(); }, 0.3);
    });
  } else {
    intro?.remove();
    video?.play().catch(() => undefined);
    gsap.set(lines, { clearProps: 'all' });
    reveal();
  }

  // scroll: el plano se acerca al frasco y el texto sube (solo transform/opacity)
  gsap.timeline({ scrollTrigger: { trigger: wrap, start: 'top top', end: 'bottom top', scrub: 0.6 } })
    .to(media, { scale: 1.16, yPercent: 6, ease: 'none' }, 0)
    .to(content, { yPercent: -14, opacity: 0, ease: 'none' }, 0)
    .to(facts, { opacity: 0, ease: 'none', duration: 0.3 }, 0);
}
