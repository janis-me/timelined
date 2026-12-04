import { globSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { rehypeCodeDefaultOptions } from 'fumadocs-core/mdx-plugins';
import { fumadocsMdx } from 'fumadocs-mdx/vite';
import { transformerTwoslash } from 'fumadocs-twoslash';
import { remarkAutoTypeTable } from 'fumadocs-typescript';
import { defineConfig, type Plugin } from 'vite';

/** The slug of each docs page, `''` for `/docs`. */
const docsSlugs = globSync('**/*.mdx', { cwd: `${import.meta.dirname}/content/docs` }).map(file =>
  file.replace(/\.mdx$/, '').replace(/(^|\/)index$/, ''),
);

/** The `.md` file of each docs page (`/docs.md` for `/docs`), as `src/lib/agents.ts` serves it. No page links to them. */
const markdownFiles = docsSlugs.map(slug => (slug ? `/docs/${slug}.md` : '/docs.md'));

/** The Open Graph image of each page, as `src/lib/og.tsx` serves it. Only meta tags link to them. */
const ogImages = ['/og/home.png', ...docsSlugs.map(slug => (slug ? `/og/docs/${slug}.png` : '/og/docs.png'))];

/** Files for agents and the search, not pages: prerendered, but not in the sitemap. */
const files = ['/llms.txt', '/llms-full.txt', '/search.json', ...markdownFiles].map(path => ({
  path,
  sitemap: { exclude: true },
}));

/**
 * Writes binary files from the built server after the prerender, which writes every response as text and so breaks a
 * PNG. Runs in the same hook as the prerender of TanStack Start, after it, as it comes after it in `plugins`.
 */
function binaryFiles(paths: string[]): Plugin {
  return {
    name: 'binary-files',
    buildApp: {
      order: 'post',
      async handler(builder) {
        const { client, ssr } = builder.environments;
        if (!client || !ssr) {
          throw new Error('binary-files: the build has no client or ssr environment');
        }
        const entry = resolve(ssr.config.root, ssr.config.build.outDir, 'server.js');
        const server = (await import(pathToFileURL(entry).href)) as {
          default: { fetch: (request: Request) => Promise<Response> };
        };
        for (const path of paths) {
          const response = await server.default.fetch(new Request(new URL(path, 'http://localhost')));
          if (!response.ok) {
            throw new Error(`binary-files: ${path} answered ${response.status}`);
          }
          const file = resolve(client.config.root, client.config.build.outDir, `.${path}`);
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, new Uint8Array(await response.arrayBuffer()));
        }
        builder.config.logger.info(`binary-files: wrote ${paths.length} files`);
      },
    },
  };
}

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
    binaryFiles(ogImages),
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
