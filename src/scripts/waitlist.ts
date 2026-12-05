// Lista de espera: interrogatorio en 5 pasos, validación, ficha de ingreso. Sin base de datos.
import { KITS, money, prepayPrice, stage3Price, WAITLIST_ENDPOINT, BRAND_WHATSAPP, type KitId } from '../data/fds';
import { getFicha, setFicha, stageNow, toast, reduced, type Ficha } from './state';

const digits = (s: string) => s.replace(/\D/g, '');

export function initWaitlist() {
  const form = document.querySelector<HTMLFormElement>('[data-wl]');
  const ficha = document.querySelector<HTMLElement>('[data-ficha]');
  if (!form || !ficha) return;
  const steps = [...form.querySelectorAll<HTMLElement>('[data-step]')];
  const prog = [...form.querySelectorAll<HTMLElement>('.f-prog i')];
  const nEl = form.querySelector<HTMLElement>('[data-step-n]')!;
  const next = form.querySelector<HTMLButtonElement>('[data-next]')!;
  const back = form.querySelector<HTMLButtonElement>('[data-back]')!;
  let i = 0;

  const val = (name: string) => (form.elements.namedItem(name) as HTMLInputElement | null)?.value.trim() ?? '';
  const radio = (name: string) => (form.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value ?? '');
  const listPrice = (k: KitId) => (stageNow() === 2 ? stage3Price(KITS[k].price) : KITS[k].price);
  const finalPrice = (k: KitId, mode: string) => (mode === 'prepay' && stageNow() === 0 ? prepayPrice(KITS[k].price) : listPrice(k));

  const setErr = (name: string, msg: string) => {
    const input = form.elements.namedItem(name) as HTMLInputElement;
    const fld = input.closest('.fld')!;
    const err = fld.querySelector<HTMLElement>('[data-err]');
    fld.classList.toggle('bad', !!msg);
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (err) { err.textContent = msg; err.id = `${input.id}-err`; if (msg) input.setAttribute('aria-describedby', err.id); else input.removeAttribute('aria-describedby'); }
    return !msg;
  };

  const radioRule = (name: string, msg: string) => {
    const ok = !!radio(name);
    const err = steps[i].querySelector<HTMLElement>('[data-err-radio]');
    if (err) err.textContent = ok ? '' : msg;
    if (!ok) steps[i].querySelector<HTMLInputElement>(`input[name="${name}"]`)?.focus();
    return ok;
  };

  const rules: Record<number, () => boolean> = {
    0: () => setErr('name', val('name').split(/\s+/).filter(Boolean).length < 2 ? 'Necesitamos nombre y apellido.' : ''),
    1: () => {
      const a = setErr('email', /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val('email')) ? '' : 'Revisá el email.');
      const d = digits(val('whatsapp'));
      const b = setErr('whatsapp', d.length >= 10 && d.length <= 13 ? '' : 'Poné el número con código de área (ej. 11 5555 5555).');
      return a && b;
    },
    2: () => {
      const a = setErr('street', /(\d|s\/n)/i.test(val('street')) && val('street').length > 4 ? '' : 'Calle y número (o s/n), por favor.');
      const b = setErr('city', val('city').length > 1 ? '' : 'Falta la localidad.');
      const c = setErr('province', val('province') ? '' : 'Elegí la provincia.');
      const d = setErr('zip', /^[A-Za-z]?\d{4}[A-Za-z]{0,3}$/.test(val('zip').replace(/\s/g, '')) ? '' : 'Código postal inválido (ej. 1414 o C1414ABC).');
      return a && b && c && d;
    },
    3: () => radioRule('kit', 'Elegí una carpeta para seguir.'),
    4: () => radioRule('mode', 'Elegí si reservás o pagás ahora.'),
  };

  const summary = () => {
    const k = (radio('kit') || 'fem') as KitId, m = radio('mode');
    const st = stageNow();
    form.querySelectorAll<HTMLElement>('[data-mode-price]').forEach((el) => {
      const mode = el.dataset.modePrice!;
      if (mode === 'prepay') el.innerHTML = st === 0 ? `${money(prepayPrice(KITS[k].price))}<s>${money(KITS[k].price)}</s>` : money(listPrice(k));
      else el.textContent = `${money(listPrice(k))} el 17.12`;
    });
    form.querySelectorAll<HTMLElement>('[data-opt-price]').forEach((el) => {
      const p = Number(el.dataset.optPrice);
      el.innerHTML = st === 0 ? `${money(prepayPrice(p))}<s>${money(p)}</s>` : money(st === 2 ? stage3Price(p) : p);
    });
    const s = form.querySelector<HTMLElement>('[data-summary]')!;
    const fp = finalPrice(k, m);
    const save = KITS[k].price - fp;
    if (!radio('kit') || !m) { s.innerHTML = '<div><span>Elegí una opción para ver el total.</span></div>'; return; }
    s.innerHTML = `<div><span>${KITS[k].name}</span><span>${KITS[k].content}</span></div>
      <div><span>Modalidad</span><span>${m === 'prepay' ? 'Pago ahora' : 'Reserva sin pago'}</span></div>
      ${m === 'prepay' && save > 0 ? `<div><span>Ahorro preventa</span><span>− ${money(save)}</span></div>` : ''}
      <div class="tot"><span>${m === 'prepay' ? 'Total hoy' : 'Total el 17.12'}</span><span>${money(fp)}</span></div>`;
  };

  const show = (n: number, focus = true) => {
    i = n;
    steps.forEach((s, k) => s.classList.toggle('on', k === n));
    prog.forEach((p, k) => p.classList.toggle('on', k <= n));
    nEl.textContent = String(n + 1);
    back.hidden = n === 0;
    next.innerHTML = n === steps.length - 1 ? 'Firmar y entrar a la lista <span class="arr" aria-hidden="true">→</span>' : 'Siguiente <span class="arr" aria-hidden="true">→</span>';
    if (n === 4) summary();
    if (focus) {
      const f = steps[n].querySelector<HTMLElement>('input:not([type=radio]), select, input:checked');
      setTimeout(() => f?.focus({ preventScroll: true }), 60);
    }
  };

  form.addEventListener('change', (e) => { summary(); const err = (e.target as HTMLElement).closest('.f-step')?.querySelector<HTMLElement>('[data-err-radio]'); if (err) err.textContent = ''; });
  form.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.closest('.fld.bad')) setErr(t.name, '');
  });
  back.addEventListener('click', () => show(Math.max(0, i - 1)));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!rules[i]()) {
      const bad = steps[i].querySelector<HTMLElement>('.fld.bad input, .fld.bad select');
      bad?.focus();
      return;
    }
    if (i < steps.length - 1) { show(i + 1); return; }
    // firmar
    const kit = radio('kit') as KitId, mode = radio('mode') as 'prepay' | 'reserve';
    const email = val('email');
    const seed = [...(email + Date.now())].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    const f: Ficha = {
      id: `FDS-001-${String(100 + (seed % 9800)).padStart(4, '0')}`,
      name: val('name'), email, whatsapp: val('whatsapp'),
      addr: [val('street'), val('apt'), val('city'), val('province'), val('zip')].filter(Boolean).join(', '),
      kit, mode, price: finalPrice(kit, mode), ts: Date.now(),
    };
    next.disabled = true;
    if (WAITLIST_ENDPOINT) {
      try { await fetch(WAITLIST_ENDPOINT, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(f) }); } catch { /* el concepto sigue igual */ }
    }
    setFicha(f);
    next.disabled = false;
    paint(f, true);
    toast('Acceso concedido · notas desclasificadas');
  });

  const paint = (f: Ficha, fresh = false) => {
    form.hidden = true;
    ficha.classList.add('on');
    const set = (k: string, v: string) => { const el = ficha.querySelector<HTMLElement>(`[data-f-${k}]`); if (el) el.textContent = v; };
    set('id', f.id);
    set('name', f.name);
    set('kit', `${KITS[f.kit].name} · ${KITS[f.kit].content}`);
    set('mode', f.mode === 'prepay' ? 'Pago por adelantado · precio congelado' : 'Reserva sin pago');
    set('addr', f.addr || '—');
    set('price', `${money(f.price)}${f.mode === 'prepay' && stageNow() === 0 ? ' (15% off)' : ''}`);
    const pay = ficha.querySelector<HTMLButtonElement>('[data-pay]')!;
    const sim = ficha.querySelector<HTMLElement>('[data-pay-sim]')!;
    pay.innerHTML = f.mode === 'prepay' ? `Pagar ${money(f.price)} <span class="arr" aria-hidden="true">→</span>` : `Prefiero pagar ahora · −15% <span class="arr" aria-hidden="true">→</span>`;
    pay.onclick = () => {
      if (f.mode === 'reserve' && stageNow() === 0) {
        f.mode = 'prepay'; f.price = prepayPrice(KITS[f.kit].price); setFicha(f); paint(f);
      }
      sim.classList.add('on');
      sim.innerHTML = `<b>Simulación del concepto.</b> Acá se abriría el checkout (Mercado Pago o transferencia) por <b>${money(f.price)}</b>. En producción se conecta el link de pago de la marca.`;
    };
    const wa = ficha.querySelector<HTMLAnchorElement>('[data-wa]')!;
    if (BRAND_WHATSAPP) {
      wa.hidden = false;
      wa.href = `https://wa.me/${BRAND_WHATSAPP}?text=${encodeURIComponent(`Hola! Soy ${f.name}. Me anoté en la lista de Fuera de Serie (${f.id}) · ${KITS[f.kit].name}.`)}`;
    }
    if (fresh) {
      ficha.focus({ preventScroll: true });
      const card = document.querySelector('[data-form-card]');
      if (card) { const y = card.getBoundingClientRect().top + window.scrollY - 90; (window as any).__lenis ? (window as any).__lenis.scrollTo(y, { duration: reduced() ? 0 : 1 }) : window.scrollTo({ top: y }); }
    }
  };

  const existing = getFicha();
  if (existing) paint(existing); else show(0, false);
  window.addEventListener('fds:access', () => { const f = getFicha(); if (f && form.hidden === false) paint(f); });
}
