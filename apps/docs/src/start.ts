import { createMiddleware, createStart } from '@tanstack/react-start';

/**
 * The not found pages for the host, prerendered as `404.html` and `docs/404.html` (`vite.config.ts`). The host serves
 * the closest one, with status 404, for a URL without a file. Each is rendered as a URL that does not exist below it:
 * `/404` matches no route, `/docs/404` is a docs page that is not found. So each hydrates at the URLs it is served for.
 */
const notFoundPages = new Set(['/404', '/docs/404']);

/** Answers the not found pages with status 200, as the prerender writes only pages that answer 200. */
const notFoundPage = createMiddleware().server(async ({ next, pathname }) => {
  const result = await next();
  // Only the page itself: the prerender asks for `/404/` first, and the redirect to `/404` must stay one.
  if (!notFoundPages.has(pathname) || result.response.status !== 404) {
    return result;
  }
  const { body, headers } = result.response;
  return new Response(body, { status: 200, headers });
});

export const startInstance = createStart(() => ({ requestMiddleware: [notFoundPage] }));
