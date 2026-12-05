import { defineConfig } from 'astro/config';

// GitHub Pages: https://federico-schwindt.github.io/fuera-de-serie-web/
export default defineConfig({
  site: 'https://federico-schwindt.github.io',
  base: '/fuera-de-serie-web',
  trailingSlash: 'ignore',
  build: { inlineStylesheets: 'auto', assets: '_assets' },
  image: { responsiveStyles: false },
  vite: { build: { assetsInlineLimit: 2048 } },
});
