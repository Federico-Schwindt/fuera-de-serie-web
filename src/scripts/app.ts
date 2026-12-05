import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { reduced, setFicha, setDemoOpen, resetDemo, hasAccess, toast } from './state';
import { initCountdowns } from './countdown';
import { initHero } from './hero';
import { initManifesto } from './manifesto';
import { initInvestigation } from './investigation';
import { initBuild } from './build';
import { initCollection } from './collection';
import { initMystery } from './mystery';
import { initKit } from './kit';
import { initWaitlist } from './waitlist';

gsap.registerPlugin(ScrollTrigger);

// ── scroll suave (no con reduced motion)
let lenis: Lenis | null = null;
if (!reduced()) {
  lenis = new Lenis({ lerp: 0.11, smoothWheel: true });
  (window as any).__lenis = lenis;
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis!.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

// anclas internas
document.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
  if (!a) return;
  const id = a.getAttribute('href')!;
  if (id === '#') return;
  const el = document.querySelector<HTMLElement>(id);
  if (!el) return;
  e.preventDefault();
  const off = id === '#lista' ? -40 : 0;
  if (lenis) lenis.scrollTo(el, { offset: off, duration: 1.4 }); else el.scrollIntoView();
  if (id === '#lista') setTimeout(() => document.querySelector<HTMLElement>('[data-wl] .f-step.on input:not([type=radio])')?.focus({ preventScroll: true }), lenis ? 1300 : 50);
  history.replaceState(null, '', id);
});

initCountdowns();
initHero();
initManifesto();
initInvestigation();
initBuild();
initCollection();
initMystery();
initKit();
initWaitlist();

// ── header: color según la sección + se esconde al bajar
const hdr = document.querySelector<HTMLElement>('[data-hdr]')!;
document.querySelectorAll<HTMLElement>('[data-theme]').forEach((sec) => {
  ScrollTrigger.create({
    trigger: sec, start: 'top 34px', end: 'bottom 34px',
    onToggle: (s) => { if (s.isActive) hdr.classList.toggle('on-paper', sec.dataset.theme === 'paper'); },
  });
});
let lastY = 0;
ScrollTrigger.create({
  start: 0, end: 'max',
  onUpdate: (s) => {
    const y = s.scroll();
    const down = y > lastY + 4, up = y < lastY - 4;
    if (y > window.innerHeight * 1.2 && down) hdr.classList.add('hide');
    else if (up || y < 200) hdr.classList.remove('hide');
    lastY = y;
  },
});

// ── CTA fijo en celulares
const stick = document.querySelector<HTMLElement>('[data-stick]');
const lista = document.querySelector<HTMLElement>('#lista');
if (stick && lista) {
  let pastHero = false, atForm = false;
  const upd = () => stick.classList.toggle('on', pastHero && !atForm && !hasAccess());
  ScrollTrigger.create({ trigger: '.hero-wrap', start: 'bottom 60%', onToggle: (s) => { pastHero = s.isActive || s.progress > 0; upd(); }, end: 'max' });
  ScrollTrigger.create({ trigger: lista, start: 'top 85%', end: 'bottom 20%', onToggle: (s) => { atForm = s.isActive; upd(); } });
  window.addEventListener('fds:access', upd);
}

// ── apariciones
if (!reduced()) {
  ScrollTrigger.batch('.rv', {
    start: 'top 90%',
    onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, overwrite: true }),
  });
} else document.querySelectorAll<HTMLElement>('.rv').forEach((el) => { el.style.opacity = '1'; el.style.transform = 'none'; });

// ── panel del concepto
const concept = document.querySelector<HTMLElement>('[data-concept]');
const cbtn = document.querySelector<HTMLButtonElement>('[data-concept-btn]');
if (concept && cbtn) {
  cbtn.addEventListener('click', () => { const o = concept.classList.toggle('open'); cbtn.setAttribute('aria-expanded', String(o)); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { concept.classList.remove('open'); cbtn.setAttribute('aria-expanded', 'false'); } });
  concept.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-demo]');
    if (!b) return;
    const k = b.dataset.demo;
    concept.classList.remove('open'); cbtn.setAttribute('aria-expanded', 'false');
    if (k === 'sub') {
      if (!hasAccess()) setFicha({ id: 'FDS-001-DEMO', name: 'Invitado del concepto', email: 'demo@fueradeserie.ar', whatsapp: '11 0000 0000', addr: 'Bs. As.', kit: 'full', mode: 'reserve', price: 139900, ts: Date.now(), demo: true });
      toast('Modo suscriptor · notas desclasificadas');
    }
    if (k === 'open') { if (!hasAccess()) setFicha({ id: 'FDS-001-DEMO', name: 'Invitado del concepto', email: 'demo@fueradeserie.ar', whatsapp: '11 0000 0000', addr: 'Bs. As.', kit: 'full', mode: 'reserve', price: 139900, ts: Date.now(), demo: true }); setDemoOpen(); toast('Apertura simulada · el 08 está revelado'); setTimeout(() => lenis ? lenis.scrollTo('#expediente-08', { duration: 1.4 }) : document.querySelector('#expediente-08')?.scrollIntoView(), 300); }
    if (k === 'reset') { resetDemo(); location.reload(); }
  });
}

// recalcular cuando cargan fuentes e imágenes
document.fonts?.ready.then(() => ScrollTrigger.refresh());
window.addEventListener('load', () => ScrollTrigger.refresh());
