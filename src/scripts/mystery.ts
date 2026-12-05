// Expediente 08: linterna UV que revela pistas + estados según acceso y cuenta regresiva.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { hasAccess, isOpen, reduced, finePointer } from './state';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export function initMystery() {
  const sec = document.querySelector<HTMLElement>('[data-myst]');
  if (!sec) return;
  const torch = document.querySelector<HTMLElement>('[data-torch]')!;
  const hint = sec.querySelector<HTMLElement>('[data-myst-hint]')!;
  const fill = sec.querySelector<HTMLElement>('.myst-big .fill')!;
  const fine = finePointer();
  if (!fine) { sec.classList.add('touch'); hint.textContent = 'Tocá y arrastrá: dejamos pistas.'; }
  if (reduced()) sec.classList.add('reduced');

  // linterna
  let inside = false, lastMove = 0, raf = 0;
  const set = (x: number, y: number) => { sec.style.setProperty('--lx', `${x}px`); sec.style.setProperty('--ly', `${y}px`); };
  const move = (cx: number, cy: number) => {
    const r = sec.getBoundingClientRect();
    set(cx - r.left, cy - r.top);
    lastMove = performance.now();
    if (fine) { torch.style.transform = `translate3d(${cx}px, ${cy}px, 0)`; }
  };
  sec.addEventListener('pointermove', (e) => move(e.clientX, e.clientY), { passive: true });
  sec.addEventListener('pointerenter', () => { inside = true; if (fine && !reduced()) torch.classList.add('on'); });
  sec.addEventListener('pointerleave', () => { inside = false; torch.classList.remove('on'); });
  // barrido automático cuando nadie mueve la linterna (y en celulares)
  const sweep = (t: number) => {
    if (performance.now() - lastMove > 1600) {
      const r = sec.getBoundingClientRect();
      const x = r.width * (0.5 + 0.4 * Math.sin(t * 0.00042));
      const y = r.height * (0.5 + 0.36 * Math.sin(t * 0.00071 + 1.3));
      set(x, y);
    }
    raf = requestAnimationFrame(sweep);
  };
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !raf && !reduced()) raf = requestAnimationFrame(sweep);
    if (!e.isIntersecting && raf) { cancelAnimationFrame(raf); raf = 0; }
  }).observe(sec);
  if (reduced()) { sec.querySelector<HTMLElement>('.myst-ink')!.style.webkitMaskImage = 'none'; sec.querySelector<HTMLElement>('.myst-ink')!.style.maskImage = 'none'; }

  // el 08 se llena de naranja con el scroll
  if (!reduced()) {
    gsap.fromTo(fill, { clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)', ease: 'none', scrollTrigger: { trigger: sec, start: 'top 70%', end: 'center 40%', scrub: true } });
  } else fill.style.clipPath = 'inset(0 0 0 0)';

  render();
  window.addEventListener('fds:access', render);
  window.addEventListener('fds:open', render);
}

async function render() {
  const box = document.querySelector<HTMLElement>('[data-myst-state]');
  if (!box) return;
  const acc = hasAccess(), open = isOpen();
  const msg = box.querySelector<HTMLElement>('[data-myst-msg]');
  const cta = box.querySelector<HTMLAnchorElement>('[data-myst-cta]');
  const stamp = box.querySelector<HTMLElement>('.stamp');
  if (acc && open) {
    const { REVEAL } = await import('../data/secret');
    if (box.dataset.revealed) return;
    box.dataset.revealed = '1';
    const rows: [string, 'top' | 'heart' | 'base'][] = [['Salida', 'top'], ['Corazón', 'heart'], ['Fondo', 'base']];
    box.innerHTML = `
      <div class="reveal08">
        <div class="myst-photo" style="width:100%"><img src="${REVEAL.photo}" alt="Frasco Nº 08, ${esc(REVEAL.name)}, junto a yerba mate tostada, palo santo encendido y gamuza" width="1600" height="2000" /><span class="stamp" aria-hidden="true">Desclasificado</span></div>
        <div style="display:grid;gap:14px">
          <span class="k k--o">Expediente Nº 08 · el último · solo lista</span>
          <p class="d-l" style="margin:0">${esc(REVEAL.name.toLowerCase())}.</p>
          <p class="dos-line" style="color:var(--fg-d)">“${esc(REVEAL.line)}” — ${esc(REVEAL.family)}</p>
          <p class="typed" style="margin:0;color:var(--fg-d2)">${esc(REVEAL.profile)}</p>
          <div class="pyr" style="border-color:var(--fg-d)">${rows.map(([l, k]) => `<div style="border-color:var(--line-d)"><b style="color:var(--fg-d3)">${l}</b><span>${esc(REVEAL.notes[k].join(', '))}</span></div>`).join('')}</div>
          <a class="btn" href="#kit" style="justify-self:start">Está en la carpeta masculina <span class="arr" aria-hidden="true">→</span></a>
        </div>
      </div>`;
    if (!reduced()) gsap.from(box.querySelectorAll('.reveal08 > *'), { y: 30, opacity: 0, duration: 1, ease: 'expo.out', stagger: 0.12 });
    ScrollTrigger.refresh();
    return;
  }
  if (acc && !open) {
    if (stamp) stamp.textContent = 'En espera';
    if (msg) msg.innerHTML = '<b>Estás en la lista.</b> El 08 se revela acá mismo cuando termine la cuenta regresiva. Volvé el 17.12.';
    if (cta) { cta.innerHTML = 'Ver mis notas desclasificadas <span class="arr" aria-hidden="true">→</span>'; cta.href = '#coleccion'; }
    return;
  }
  if (!acc && open) {
    if (stamp) stamp.textContent = 'Solo lista';
    if (msg) msg.innerHTML = '<b>El 08 ya se reveló.</b> Pero solo lo pueden ver las personas de la lista.';
    if (cta) cta.innerHTML = 'Entrar a la lista y verlo <span class="arr" aria-hidden="true">→</span>';
  }
}
