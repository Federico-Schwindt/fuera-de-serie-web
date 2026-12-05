import { launchAt, isOpen, stageNow, stageEnd } from './state';

const pad = (n: number) => String(Math.max(0, Math.floor(n))).padStart(2, '0');
const split = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
};
const inline = (ms: number) => { const t = split(ms); return `${pad(t.d)}d ${pad(t.h)}:${pad(t.m)}:${pad(t.s)}`; };

export function initCountdowns() {
  const boxes = [...document.querySelectorAll<HTMLElement>('[data-cd]')];
  const inl = [...document.querySelectorAll<HTMLElement>('[data-cd-inline]')];
  const ladderLabel = document.querySelector<HTMLElement>('[data-ladder-label]');
  let wasOpen = isOpen();

  const tick = () => {
    const now = Date.now();
    const left = launchAt() - now;
    const open = left <= 0;
    const t = split(left);
    for (const b of boxes) {
      for (const u of ['d', 'h', 'm', 's'] as const) {
        const el = b.querySelector<HTMLElement>(`[data-u="${u}"]`);
        if (el) { const v = pad(t[u]); if (el.textContent !== v) el.textContent = v; }
      }
      b.setAttribute('aria-label', open ? 'El expediente ya está abierto' : `Faltan ${t.d} días, ${t.h} horas y ${t.m} minutos`);
    }
    for (const el of inl) {
      const inLadder = !!el.closest('.ladder-cd');
      if (inLadder) {
        const end = stageEnd();
        el.textContent = end ? inline(end - now) : 'última etapa';
      } else {
        el.textContent = open ? 'abierto' : inline(left);
      }
    }
    if (ladderLabel) ladderLabel.textContent = stageNow() === 0 ? 'El precio sube en' : stageNow() === 1 ? 'La apertura termina en' : 'Etapa 03 en curso ·';
    if (open !== wasOpen) { wasOpen = open; window.dispatchEvent(new CustomEvent('fds:open')); }
  };
  tick();
  window.setInterval(tick, 1000);
  window.addEventListener('fds:open', tick);
}
