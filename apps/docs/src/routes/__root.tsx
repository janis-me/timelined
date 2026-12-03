import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router';
import { RootProvider } from 'fumadocs-ui/provider/tanstack';
import type { ReactNode } from 'react';
import { DocsLink } from '../components/link';
import { SearchDialog } from '../components/search';
import { notFoundTitle, site } from '../lib/site';
import appCss from '../styles.css?url';

export const Route = createRootRoute({
  // Only the root matches a URL that matches no route: its title is the one of the not found page.
  head: ({ matches }) => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: matches.length === 1 ? notFoundTitle : site.name },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
    ],
  }),
  shellComponent: Document,
  component: Outlet,
});

function Document({ children }: { children: ReactNode }) {
  return (
    // next-themes (in the RootProvider) sets the theme class before hydration.
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="flex min-h-screen flex-col">
        {/* The search loads when it opens, not with every page. */}
        <RootProvider search={{ SearchDialog, preload: false }} components={{ Link: DocsLink }}>
          {children}
        </RootProvider>
        <Scripts />
      </body>
    </html>
  );
}
