import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  EditOnGitHub,
  MarkdownCopyButton,
  PageLastUpdate,
  ViewOptionsPopover,
} from 'fumadocs-ui/layouts/docs/page';
import { Suspense, use } from 'react';
import { absoluteUrl, site, sourceUrl } from '../lib/site';
import { docs, markdownUrl, source } from '../lib/source';
import { Logo } from './logo';
import { getMDXComponents } from './mdx';

function Content({ path, url }: { path: string; url: string }) {
  const page = docs.getPage(path);
  if (!page) {
    throw new Error(`unknown page: ${path}`);
  }
  const { toc, lastModified } = use(page.load());
  const Body = page.body;
  return (
    <DocsPage toc={toc} full={page.full}>
      <DocsTitle>{page.title}</DocsTitle>
      <DocsDescription className="mb-0">{page.description}</DocsDescription>
      <div className="flex flex-row items-center gap-2 border-b pb-6">
        <MarkdownCopyButton markdownUrl={markdownUrl(url)} />
        <ViewOptionsPopover markdownUrl={markdownUrl(url)} githubUrl={sourceUrl(path)} pageUrl={absoluteUrl(url)} />
      </div>
      <DocsBody>
        <Body components={getMDXComponents()} />
      </DocsBody>
      <div className="flex flex-row flex-wrap items-center justify-between gap-4">
        <EditOnGitHub href={sourceUrl(path)} />
        {lastModified ? <PageLastUpdate date={lastModified} /> : null}
      </div>
    </DocsPage>
  );
}

/**
 * A page in the docs layout: sidebar, search, table of contents. The page tree is built where it renders, server or
 * browser, from the frontmatter that the bundle has anyway. Not loader data: `serializePageTree()` imports
 * `react-dom/server`, which fails in the browser, and a static site has no server function to run it.
 */
export function DocsView({ path, url }: { path: string; url: string }) {
  return (
    <DocsLayout nav={{ title: <Logo />, url: '/' }} githubUrl={site.repository} tree={source.getPageTree()}>
      <Suspense>
        <Content path={path} url={url} />
      </Suspense>
    </DocsLayout>
  );
}
