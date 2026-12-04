/** Where the site and its sources live. */
export const site = {
  name: 'timelined',
  url: 'https://timelined.dev',
  repository: 'https://github.com/janis-me/timelined',
};

/** The title of the not found page. */
export const notFoundTitle: string = `Not found | ${site.name}`;

/** Where the docs are. The landing page is `/`. */
export const docsRoute = '/docs';

/** The absolute URL of a path on the site, for canonical links, Open Graph and the AI prompts. */
export function absoluteUrl(path: string): string {
  return new URL(path, site.url).href;
}

/** The source of a page on GitHub, from its path in `content/docs`. */
export function sourceUrl(path: string): string {
  return `${site.repository}/blob/main/apps/docs/content/docs/${path}`;
}

/** The Open Graph image of a page by its URL, as `src/routes/og` serves it: `/og/home.png` for `/`, else `/og<url>.png`. */
export function ogImagePath(url: string): string {
  return url === '/' ? '/og/home.png' : `/og${url}.png`;
}

/** The size of the Open Graph images, in px. */
export const ogSize = { width: 1200, height: 630 };
