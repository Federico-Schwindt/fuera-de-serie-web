// Estado del concepto (sin base de datos): ficha de la lista en localStorage + modo demo.
import { LAUNCH_ISO, STAGE2_END_ISO, type KitId } from '../data/fds';

export type Ficha = {
  id: string;
  name: string;
  email: string;
  whatsapp: string;
  addr: string;
  kit: KitId;
  mode: 'prepay' | 'reserve';
  price: number;
  ts: number;
  demo?: boolean;
};

const KEY = 'fds_ficha_v1';
const OPEN_KEY = 'fds_demo_open';

const store = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* modo privado */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* */ } },
};

let memFicha: Ficha | null = null;

export const getFicha = (): Ficha | null => {
  if (memFicha) return memFicha;
  const raw = store.get(KEY);
  if (!raw) return null;
  try { memFicha = JSON.parse(raw) as Ficha; return memFicha; } catch { return null; }
};
export const hasAccess = () => !!getFicha();
export const setFicha = (f: Ficha) => {
  memFicha = f;
  store.set(KEY, JSON.stringify(f));
  window.dispatchEvent(new CustomEvent('fds:access', { detail: f }));
};

const openTs = () => Number(store.get(OPEN_KEY) || 0);
export const demoOpen = () => openTs() > 0;
export const setDemoOpen = () => { if (!demoOpen()) store.set(OPEN_KEY, String(Date.now())); window.dispatchEvent(new CustomEvent('fds:open')); };
export const resetDemo = () => { store.del(KEY); store.del(OPEN_KEY); memFicha = null; };

export const launchAt = () => (demoOpen() ? openTs() : Date.parse(LAUNCH_ISO));
export const isOpen = () => Date.now() >= launchAt();
/** 0 preventa · 1 apertura (solo lista) · 2 remanente */
export const stageNow = () => {
  if (!isOpen()) return 0;
  if (demoOpen()) return 1;
  return Date.now() < Date.parse(STAGE2_END_ISO) ? 1 : 2;
};
/** la etapa 02 dura 48 h desde la apertura */
export const stageEnd = () => (stageNow() === 0 ? launchAt() : stageNow() === 1 ? (demoOpen() ? launchAt() + 48 * 3600e3 : Date.parse(STAGE2_END_ISO)) : 0);

/** H.264 donde se pueda (Safari, Chrome, Edge); VP9/WebM en navegadores sin códecs propietarios */
export const videoSrc = (mp4: string) => {
  const v = document.createElement('video');
  return v.canPlayType('video/mp4; codecs="avc1.640028"') ? mp4 : mp4.replace(/\.mp4$/, '.webm');
};
export const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;
export const isDesktop = () => window.matchMedia('(min-width: 901px)').matches;

export const toast = (msg: string) => {
  const el = document.querySelector<HTMLElement>('[data-toast]');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('on');
  window.clearTimeout((el as any)._t);
  (el as any)._t = window.setTimeout(() => el.classList.remove('on'), 3800);
};
