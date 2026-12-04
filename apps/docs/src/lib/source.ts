import { loader } from 'fumadocs-core/source';
import { defineDocs } from 'fumadocs-mdx/macro';
import { docsRoute } from './site';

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

/** The pages by URL, and the sidebar from the folders and `meta.json`. The docs are at `/docs`. */
export const source = loader({
  baseUrl: docsRoute,
  source: docs.toFumadocsSource(),
});

/** The URL of the Markdown file of a page, as `agentFiles` serves it: `<url>.md`, so `/docs.md` for the first page. */
export function markdownUrl(url: string): string {
  return `${url}.md`;
}
