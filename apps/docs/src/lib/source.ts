import { loader } from 'fumadocs-core/source';
import { defineDocs } from 'fumadocs-mdx/macro';

/**
 * The pages, `content/docs/**\/*.mdx` (paths relative to the Vite root, `apps/docs`; literals only, the macro reads them
 * at build time). Each body is a lazy chunk. The processed Markdown is kept for the files for agents (`agents.ts`).
 */
export const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    async: true,
    lastModified: true,
    // The MDX plugins (Twoslash, type tables) are set in `vite.config.ts`: build only, never in the browser bundle.
    postprocess: { includeProcessedMarkdown: true },
  },
});

/** The pages by URL, and the sidebar from the folders and `meta.json`. The docs are the whole site, at `/`. */
export const source = loader({
  baseUrl: '/',
  source: docs.toFumadocsSource(),
});

/** The URL of the Markdown file of a page, as `agentFiles` serves it: `/index.md` for `/`, `<url>.md` for the rest. */
export function markdownUrl(url: string): string {
  return url === '/' ? '/index.md' : `${url}.md`;
}
