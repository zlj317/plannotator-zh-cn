import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { cp } from 'node:fs/promises';
import { INBOX_LAUNCHED, INBOX_POST_ID } from './src/lib/inbox-launch.ts';

const indexableBlogPages = new Set([
  'https://plannotator.ai/blog/an-interactive-ui-for-the-grill-me-skill/',
  ...(INBOX_LAUNCHED ? [`https://plannotator.ai/blog/${INBOX_POST_ID}/`] : []),
]);

// The Inbox screens and OG image live outside public/ so the deployed site
// ships none of them until launch (src/lib/inbox-launch.ts).
const inboxAssets = {
  name: 'inbox-assets',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      if (!INBOX_LAUNCHED) return;
      await cp(new URL('./inbox-assets/', import.meta.url), new URL('assets/inbox/', dir), { recursive: true });
    },
  },
};

// Chinese copies of the covered pages under dist/zh/ (src/lib/zh-site.ts).
const zhSite = {
  name: 'zh-site',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const { fileURLToPath } = await import('node:url');
      const { writeZhSite } = await import('./src/lib/zh-site.ts');
      const written = writeZhSite(fileURLToPath(dir));
      console.log(`[zh-site] wrote ${written.length} Chinese page(s): ${written.join(', ')}`);
    },
  },
};

export default defineConfig({
  site: 'https://plannotator.ai',
  output: 'static',
  // Preserve Astro 5's HTML-aware whitespace handling. Astro 7 otherwise
  // defaults to JSX whitespace rules, which can remove spaces between inline
  // elements and cause subtle copy/layout regressions across the static site.
  compressHTML: true,
  integrations: [
    inboxAssets,
    zhSite,
    react(),
    sitemap({
      filter: (page) =>
        !page.startsWith('https://plannotator.ai/docs/') &&
        // A help page the installer opens, not one to find in search (noindex).
        page !== 'https://plannotator.ai/plugin-update/' &&
        (!page.startsWith('https://plannotator.ai/blog/') ||
          indexableBlogPages.has(page)),
    }),
  ],
  markdown: {
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
  build: {
    format: 'directory',
  },
  trailingSlash: 'always',
});
