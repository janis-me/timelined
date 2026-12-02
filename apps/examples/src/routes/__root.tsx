import { createRootRoute, HeadContent, Link, Outlet, Scripts } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import appCss from '../app.css?url';
import { examples } from '../examples';

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'timelined: examples' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: 'data:,' },
    ],
  }),
  shellComponent: Document,
  component: Layout,
});

function Document({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

/** The links to every page above the page of the address. `Link` sets `aria-current` on the active one. */
function Layout() {
  return (
    <>
      <nav className="nav" aria-label="Examples">
        <Link to="/" activeOptions={{ exact: true }}>
          timelined
        </Link>
        {examples.map(example => (
          <Link key={example.slug} to="/$example" params={{ example: example.slug }}>
            {example.name}
          </Link>
        ))}
      </nav>
      <Outlet />
    </>
  );
}
