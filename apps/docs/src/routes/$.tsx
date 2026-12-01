import { createFileRoute, notFound } from '@tanstack/react-router';
import { DocsView } from '../components/docs-page';
import { absoluteUrl, site } from '../lib/site';
import { docs, markdownUrl, source } from '../lib/source';

export const Route = createFileRoute('/$')({
  loader: async ({ params }) => {
    const page = source.getPage(params._splat ? params._splat.split('/') : []);
    if (!page) {
      throw notFound();
    }
    // The body is a lazy chunk; loaded here, the page renders without suspending.
    await docs.getPage(page.path)?.preload();
    return {
      path: page.path,
      url: page.url,
      title: page.url === '/' ? site.name : `${page.data.title} | ${site.name}`,
      description: page.data.description ?? '',
    };
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return {};
    }
    const { title, description, url } = loaderData;
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: site.name },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:url', content: absoluteUrl(url) },
        { name: 'twitter:card', content: 'summary' },
      ],
      links: [
        { rel: 'canonical', href: absoluteUrl(url) },
        // Tells agents where the Markdown of the page is.
        { rel: 'alternate', type: 'text/markdown', href: markdownUrl(url) },
      ],
    };
  },
  component: Page,
});

function Page() {
  const { path, url } = Route.useLoaderData();
  return <DocsView path={path} url={url} />;
}
