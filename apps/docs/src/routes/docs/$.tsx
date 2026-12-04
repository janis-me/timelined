import { createFileRoute, notFound } from '@tanstack/react-router';
import { DocsView } from '../../components/docs-page';
import { pageHead } from '../../lib/meta';
import { notFoundTitle, site } from '../../lib/site';
import { docs, markdownUrl, source } from '../../lib/source';

export const Route = createFileRoute('/docs/$')({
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
      title: `${page.data.title} | ${site.name}`,
      description: page.data.description ?? '',
    };
  },
  head: ({ loaderData }) => {
    // No loader data: the page does not exist.
    if (!loaderData) {
      return { meta: [{ title: notFoundTitle }] };
    }
    const { title, description, url } = loaderData;
    const head = pageHead({ title, description, url });
    // Tells agents where the Markdown of the page is.
    return { ...head, links: [...head.links, { rel: 'alternate', type: 'text/markdown', href: markdownUrl(url) }] };
  },
  component: Page,
});

function Page() {
  const { path, url } = Route.useLoaderData();
  return <DocsView path={path} url={url} />;
}
