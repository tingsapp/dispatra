import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {mkdirSync, readFileSync, writeFileSync} from 'fs';
import {defineConfig, type Plugin} from 'vite';
import {PUBLIC_PAGES, renderPageHtml, sitemapXml} from './src/lib/pageMeta';

/** Public pages get their own HTML file (served by Caddy as {path}.html) so crawlers and link previews see each page's title and description. */
function publicPages(): Plugin {
  let outDir = 'dist';
  return {
    name: 'dispatra-public-pages',
    apply: 'build',
    configResolved(config) { outDir = path.resolve(config.root, config.build.outDir); },
    closeBundle() {
      const html = readFileSync(path.join(outDir, 'index.html'), 'utf8');
      for (const page of PUBLIC_PAGES) {
        const file = path.join(outDir, page.path === '/' ? 'index.html' : `${page.path.slice(1)}.html`);
        mkdirSync(path.dirname(file), {recursive: true});
        writeFileSync(file, renderPageHtml(html, page));
      }
      writeFileSync(path.join(outDir, 'sitemap.xml'), sitemapXml(new Date().toISOString().slice(0, 10)));
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), publicPages()],
    // Staged previews share node_modules; keep their optimized dependencies separate.
    cacheDir: path.resolve(__dirname, '.local/vite-cache'),
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      proxy: { '/api': { target: process.env.API_PROXY_TARGET || 'http://127.0.0.1:8000', changeOrigin: false, ws: true } },
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify - file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
