import { Link } from '@tanstack/react-router';
import type { ComponentProps } from 'react';
import { docsRoute } from '../lib/site';

/**
 * The links of fumadocs on TanStack Router. A docs page goes to the splat route `/docs/$` with its path as `_splat`:
 * the adapter of fumadocs passes the href as `to`, which names no route, and the browser then marked other pages active
 * than the server (hydration mismatch on `aria-current`). Other pages of the site are routes of their own, so their
 * href is the `to`. The `.md` and `.txt` files and other origins stay plain links.
 */
export function DocsLink({
  href = '',
  prefetch = true,
  target,
  ...props
}: ComponentProps<'a'> & { prefetch?: boolean }) {
  const [path = '', hash] = href.split('#');
  if (!path.startsWith('/') || path.startsWith('//') || path.endsWith('.md') || path.endsWith('.txt')) {
    return <a href={href} target={target} {...props} />;
  }
  const preload: 'intent' | false = prefetch ? 'intent' : false;
  const options = { ...(hash ? { hash } : {}), ...(target ? { target } : {}), preload };
  if (path === docsRoute || path.startsWith(`${docsRoute}/`)) {
    return <Link to="/docs/$" params={{ _splat: path.slice(docsRoute.length + 1) }} {...options} {...props} />;
  }
  return <Link to={path} {...options} {...props} />;
}
