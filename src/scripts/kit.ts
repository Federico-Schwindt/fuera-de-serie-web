// Precios por etapa (preventa −15% → apertura → remanente +10%).
import { money, prepayPrice, stage3Price } from '../data/fds';
import { stageNow } from './state';

export function initKit() {
  const render = () => {
    const st = stageNow();
    document.querySelectorAll<HTMLElement>('[data-price]').forEach((el) => {
      const list = Number(el.dataset.price);
      const label = el.querySelector<HTMLElement>('[data-price-label]')!;
      const now = el.querySelector<HTMLElement>('[data-price-now]')!;
      const was = el.querySelector<HTMLElement>('[data-price-was]')!;
      if (st === 0) { label.textContent = 'Preventa pagando ahora · −15%'; now.textContent = money(prepayPrice(list)); was.textContent = `${money(list)} precio de lanzamiento`; was.hidden = false; }
      if (st === 1) { label.textContent = 'Apertura · solo lista'; now.textContent = money(list); was.textContent = `Después: ${money(stage3Price(list))}`; was.style.textDecoration = 'none'; }
      if (st === 2) { label.textContent = 'Remanente · últimas unidades'; now.textContent = money(stage3Price(list)); was.textContent = `Lanzamiento: ${money(list)}`; }
    });
    document.querySelectorAll<HTMLElement>('[data-rung]').forEach((el) => {
      const i = Number(el.dataset.rung);
      el.classList.toggle('on', i === st);
      el.classList.toggle('done', i < st);
    });
  };
  render();
  window.addEventListener('fds:open', render);

  // "Reservar esta carpeta" preselecciona la opción del formulario
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-pick]');
    if (!a) return;
    const r = document.querySelector<HTMLInputElement>(`input[name="kit"][value="${a.dataset.pick}"]`);
    if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
  });
}
