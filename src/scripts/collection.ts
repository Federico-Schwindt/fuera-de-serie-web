// Colección: scroll horizontal, lupa sobre las fotos, notas que se desclasifican y ficha ampliada.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { FRAGRANCES, BRAND, type Fragrance } from '../data/fds';
import { hasAccess, reduced, isDesktop, finePointer } from './state';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const BAR = '█';

export function unlockNotes(animate = true) {
  document.querySelectorAll<HTMLElement>('[data-note]').forEach((dd, i) => {
    if (dd.dataset.open) return;
    const [n, key] = dd.dataset.note!.split(':') as [string, 'top' | 'heart' | 'base'];
    const f = FRAGRANCES.find((x) => x.n === n);
    if (!f) return;
    const text = f.notes[key].join(', ');
    dd.dataset.open = '1';
    if (!animate || reduced()) { dd.textContent = text; return; }
    const span = document.createElement('span');
    dd.replaceChildren(span);
    const chars = '█▓▒░#%&@';
    const len = text.length;
    const o = { t: 0 };
    gsap.to(o, {
      t: 1, duration: 1.1, delay: (i % 9) * 0.05, ease: 'power2.out',
      onUpdate: () => {
        const k = Math.floor(o.t * len);
        let s = text.slice(0, k);
        for (let j = k; j < len; j++) s += text[j] === ' ' ? ' ' : chars[(Math.random() * chars.length) | 0];
        span.textContent = s;
      },
      onComplete: () => { span.textContent = text; },
    });
  });
  const note = document.querySelector<HTMLElement>('[data-lock-text]');
  const cta = document.querySelector<HTMLElement>('[data-lock-cta]');
  if (note) note.innerHTML = '<b>Notas desclasificadas.</b> Estás en la lista: ya podés leer las siete fichas antes del lanzamiento. El 08 se abre el 17.12.';
  if (cta) { cta.textContent = 'Ver mi ficha'; }
}

const pyramid = (f: Pick<Fragrance, 'notes'>, open: boolean) => {
  const rows: [string, 'top' | 'heart' | 'base'][] = [['Salida', 'top'], ['Corazón', 'heart'], ['Fondo', 'base']];
  return rows.map(([l, k]) => {
    const t = f.notes[k].join(', ');
    return `<div><b>${l}</b><span>${open ? esc(t) : `<span class="redact" aria-hidden="true">${BAR.repeat(Math.round(t.length * 0.6))}</span><span class="sr-only">clasificada</span>`}</span></div>`;
  }).join('');
};

export function initCollection() {
  const pin = document.querySelector<HTMLElement>('[data-col-pin]');
  const track = document.querySelector<HTMLElement>('[data-col-track]');
  if (!pin || !track) return;

  // scroll horizontal (desktop)
  if (isDesktop() && !reduced()) {
    const dist = () => Math.max(0, track.scrollWidth - window.innerWidth);
    const tw = gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: { trigger: pin, start: 'top top', end: () => `+=${dist()}`, pin: true, scrub: 0.8, invalidateOnRefresh: true, anticipatePin: 1 },
    });
    // teclado: si el foco entra en una ficha fuera de pantalla, llevar el scroll hasta ella
    track.addEventListener('focusin', (e) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('.dos, .dos-sep');
      const st = tw.scrollTrigger;
      if (!card || !st) return;
      const r = card.getBoundingClientRect();
      if (r.left >= 0 && r.right <= window.innerWidth) return;
      const p = gsap.utils.clamp(0, 1, (card.offsetLeft - window.innerWidth * 0.2) / dist());
      const y = st.start + p * (st.end - st.start);
      const l = (window as any).__lenis;
      if (l) l.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y);
    });
  }

  // lupa
  if (finePointer()) {
    document.querySelectorAll<HTMLElement>('[data-lens]').forEach((ph) => {
      const lens = document.createElement('span'); lens.className = 'lens'; ph.appendChild(lens);
      const img = ph.querySelector('img')!;
      const Z = 2.4;
      ph.addEventListener('pointerenter', () => { lens.style.backgroundImage = `url("${img.currentSrc || img.src}")`; lens.classList.add('on'); });
      ph.addEventListener('pointerleave', () => lens.classList.remove('on'));
      ph.addEventListener('pointermove', (e) => {
        const r = ph.getBoundingClientRect();
        const x = e.clientX - r.left, y = e.clientY - r.top;
        lens.style.left = `${x}px`; lens.style.top = `${y}px`;
        lens.style.backgroundSize = `${r.width * Z}px ${r.height * Z}px`;
        lens.style.backgroundPosition = `${-(x * Z - 85)}px ${-(y * Z - 85)}px`;
      });
    });
  }

  // ficha ampliada
  const modal = document.querySelector<HTMLElement>('[data-modal]')!;
  const q = <T extends HTMLElement>(s: string) => modal.querySelector<T>(s)!;
  let lastFocus: HTMLElement | null = null;
  const open = (n: string) => {
    const f = FRAGRANCES.find((x) => x.n === n);
    if (!f) return;
    const card = document.querySelector<HTMLElement>(`[data-dos="${n}"] img`) as HTMLImageElement | null;
    const im = q<HTMLImageElement>('[data-m-img]');
    im.src = card?.currentSrc || card?.src || ''; im.alt = card?.alt || '';
    q('[data-m-k]').textContent = `Expediente Nº ${f.n} / 08 · ${f.kit === 'fem' ? 'Carpeta femenina' : 'Carpeta masculina'} · ${BRAND.bottlesPerFragrance} frascos`;
    q('[data-m-name]').textContent = f.name.toLowerCase();
    q('[data-m-line]').textContent = `“${f.line}” — ${f.family}`;
    q('[data-m-profile]').textContent = f.profile;
    const acc = hasAccess();
    q('[data-m-pyr]').innerHTML = pyramid(f, acc);
    q('[data-m-lock]').innerHTML = acc
      ? '<span class="k" style="color:var(--orange-ink)">Desclasificado para vos</span>'
      : '<a class="btn btn--sm" href="#lista" data-cta data-close>Desclasificar las notas</a>';
    lastFocus = document.activeElement as HTMLElement;
    modal.classList.add('open'); modal.setAttribute('aria-hidden', 'false');
    (window as any).__lenis?.stop();
    q<HTMLButtonElement>('.modal-close').focus();
  };
  const close = (restore = true) => {
    if (!modal.classList.contains('open')) return;
    modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true');
    (window as any).__lenis?.start();
    if (restore) lastFocus?.focus();
  };
  (window as any).__closeModal = () => close(false);
  document.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const o = t.closest<HTMLElement>('[data-open]');
    if (o) { open(o.dataset.open!); return; }
    const ph = t.closest<HTMLElement>('[data-dos] .dos-ph');
    if (ph) { const n = ph.closest<HTMLElement>('[data-dos]')!.dataset.dos!; if (n !== '08') open(n); return; }
    if (t.closest('[data-close]') && !t.closest('a[href^="#"]') && modal.classList.contains('open')) close();
  });
  document.addEventListener('keydown', (e) => {
    if (!modal.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'Tab') { // trampa de foco simple
      const f = [...modal.querySelectorAll<HTMLElement>('button, a[href]')];
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  if (hasAccess()) unlockNotes(false);
  window.addEventListener('fds:access', () => unlockNotes(true));
}
