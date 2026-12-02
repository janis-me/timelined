/** Where the site and its sources live. */
export const site = {
  name: 'timelined',
  url: 'https://timelined.dev',
  repository: 'https://github.com/janis-me/timelined',
};

/** The absolute URL of a path on the site, for canonical links, Open Graph and the AI prompts. */
export function absoluteUrl(path: string): string {
  return new URL(path, site.url).href;
}

/** The source of a page on GitHub, from its path in `content/docs`. */
export function sourceUrl(path: string): string {
  return `${site.repository}/blob/main/apps/docs/content/docs/${path}`;
}
