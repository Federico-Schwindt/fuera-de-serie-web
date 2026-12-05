import type { ImageMetadata } from 'astro';

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/img/*.jpg', { eager: true });

/** Imagen de src/assets/img por nombre (sin extensión). */
export const img = (name: string): ImageMetadata => {
  const f = files[`../assets/img/${name}.jpg`];
  if (!f) throw new Error(`Imagen no encontrada: ${name}`);
  return f.default;
};

export const BASE = import.meta.env.BASE_URL.replace(/\/?$/, '/');
