import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { site } from '../../lib/site';
import { Logo } from '../logo';

/** A link of the footer: a route of the docs, or another page. */
type FooterLink = { label: string; docs: string } | { label: string; href: string };

const columns: { title: string; links: FooterLink[] }[] = [
  {
    title: 'Docs',
    links: [
      { label: 'Introduction', docs: '' },
      { label: 'Getting started', docs: 'getting-started' },
      { label: 'Plugins', docs: 'plugins' },
    ],
  },
  {
    title: 'Project',
    links: [
      { label: 'GitHub', href: site.repository },
      { label: 'Report an issue', href: `${site.repository}/issues` },
      { label: 'llms.txt', href: '/llms.txt' },
    ],
  },
];

const linkClass = 'text-sm text-fd-muted-foreground transition-colors hover:text-fd-foreground';

function FooterAnchor({ link }: { link: FooterLink }): ReactNode {
  return 'docs' in link ? (
    <Link to="/docs/$" params={{ _splat: link.docs }} className={linkClass}>
      {link.label}
    </Link>
  ) : (
    <a href={link.href} className={linkClass}>
      {link.label}
    </a>
  );
}

/** The footer of the landing page: what timelined is, and where to go next. */
export function Footer() {
  return (
    <footer className="border-t border-fd-border">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-12 sm:grid-cols-[2fr_1fr_1fr]">
        <div className="flex flex-col gap-3">
          <Logo />
          <p className="max-w-xs text-sm text-fd-muted-foreground">
            Building blocks for timelines on the web: video editors, DAWs, animation tools and players.
          </p>
          <p className="text-sm text-fd-muted-foreground">MIT licensed.</p>
        </div>
        {columns.map(column => (
          <nav key={column.title} aria-label={column.title} className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold">{column.title}</h2>
            {column.links.map(link => (
              <FooterAnchor key={link.label} link={link} />
            ))}
          </nav>
        ))}
      </div>
    </footer>
  );
}
