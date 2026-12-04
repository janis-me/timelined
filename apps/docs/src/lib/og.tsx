import interFont from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?inline';
import monoFont from '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2?inline';
import { getBreadcrumbItems } from 'fumadocs-core/breadcrumb';
import { Renderer } from 'takumi-js/node';
import { ImageResponse } from 'takumi-js/response';
import { OgCard, type OgCardProps } from '../components/og-card';
import { ogSize, site } from './site';
import { source } from './source';

/** One renderer for every image, with the fonts of the site. Takumi keeps them between renders. */
let renderer: Promise<Renderer> | undefined;

function getRenderer(): Promise<Renderer> {
  renderer ??= (async () => {
    const instance = new Renderer();
    for (const [name, url] of [
      ['Inter', interFont],
      ['JetBrains Mono', monoFont],
    ] as const) {
      // `?inline` gives a data URL, so the fonts are in the server bundle and no file is read.
      const data = await (await fetch(url)).arrayBuffer();
      await instance.registerFont({ name, data });
    }
    return instance;
  })();
  return renderer;
}

/** The card of a path below `/og`, without `.png`: `home` for the landing page, `docs/...` for a docs page. */
function cardFor(path: string): OgCardProps | undefined {
  if (path === 'home') {
    return {
      section: new URL(site.url).host,
      title: 'Interactive, customizable and accessible timelines',
      description: 'Building blocks for video editors, DAWs, animation tools and media players, in React.',
      seed: '/',
    };
  }
  const [root, ...slugs] = path.split('/');
  const page = root === 'docs' ? source.getPage(slugs) : undefined;
  if (!page) {
    return undefined;
  }
  const folders = getBreadcrumbItems(page.url, source.getPageTree())
    .map(item => item.name)
    .filter(name => typeof name === 'string');
  return {
    section: ['Docs', ...folders].join(' / '),
    title: page.data.title,
    description: page.data.description ?? '',
    seed: page.url,
  };
}

/** Responds with the Open Graph image at a path below `/og`, as PNG. The prerender asks with a trailing slash. */
export async function serveOgImage(path: string): Promise<Response> {
  const card = cardFor(path.replace(/\/$/, ''));
  if (!card) {
    return new Response('Not found', { status: 404 });
  }
  return new ImageResponse(<OgCard {...card} />, { ...ogSize, format: 'png', renderer: await getRenderer() });
}
