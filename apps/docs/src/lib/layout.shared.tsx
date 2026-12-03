import type { HomeLayoutProps } from 'fumadocs-ui/layouts/home';
import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { Logo } from '../components/logo';
import { docsRoute, site } from './site';

/** What the home layout and the docs layout share: the logo in the nav, which goes to `/`, and the link to GitHub. */
export function baseOptions(): BaseLayoutProps {
  return {
    nav: { title: <Logo /> },
    githubUrl: site.repository,
  };
}

/**
 * The options of the pages outside the docs (`HomeLayout`): the shared ones and a link to the docs in the nav. The
 * width is the one of the docs layout (its default `--fd-layout-width`, which `HomeLayout` sets to 1400px), so the logo
 * stays in place between a page and the docs.
 */
export function homeOptions(): HomeLayoutProps {
  return {
    ...baseOptions(),
    links: [{ text: 'Docs', url: docsRoute, active: 'nested-url' }],
    className: '[--fd-layout-width:97rem]',
  };
}
