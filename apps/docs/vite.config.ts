import { globSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { rehypeCodeDefaultOptions } from 'fumadocs-core/mdx-plugins';
import { fumadocsMdx } from 'fumadocs-mdx/vite';
import { transformerTwoslash } from 'fumadocs-twoslash';
import { remarkAutoTypeTable } from 'fumadocs-typescript';
import { defineConfig } from 'vite';

/** The `.md` file of each docs page (`/docs.md` for `/docs`), as `src/lib/agents.ts` serves it. No page links to them. */
const markdownFiles = globSync('**/*.mdx', { cwd: `${import.meta.dirname}/content/docs` }).map(file => {
  const slug = file.replace(/\.mdx$/, '').replace(/(^|\/)index$/, '');
  return slug ? `/docs/${slug}.md` : '/docs.md';
});

/** Files for agents and the search, not pages: prerendered, but not in the sitemap. */
const files = ['/llms.txt', '/llms-full.txt', '/search.json', ...markdownFiles].map(path => ({
  path,
  sitemap: { exclude: true },
}));

export default defineConfig({
  plugins: [
    tailwindcss(),
    tanstackStart({
      // Static: every page is prerendered, found by following the links from `/`.
      prerender: { enabled: true, crawlLinks: true },
      // The not found pages, of the site and of the docs: the host serves the closest for a URL without a file.
      // `src/start.ts` answers them with status 200, as the prerender writes only pages that answer 200.
      pages: [
        ...files,
        { path: '/404', prerender: { outputPath: '/404.html' }, sitemap: { exclude: true } },
        { path: '/docs/404', prerender: { outputPath: '/docs/404.html' }, sitemap: { exclude: true } },
      ],
      // `site.url` of `src/lib/site.ts`, and the `Sitemap` of `public/robots.txt`.
      sitemap: { enabled: true, host: 'https://timelined.dev' },
    }),
    viteReact(),
    fumadocsMdx({
      globalOptions: {
        mdxOptions: {
          // `<auto-type-table cwd path="..." name="..." />`: a table of the props of a type, from its source.
          remarkPlugins: plugins => [[remarkAutoTypeTable, { remarkStringify: true }], ...plugins],
          // A code block with `twoslash` in its meta is type checked, with the types on hover.
          rehypeCodeOptions: {
            ...rehypeCodeDefaultOptions,
            transformers: [...(rehypeCodeDefaultOptions.transformers ?? []), transformerTwoslash()],
          },
        },
      },
    }),
  ],
});
