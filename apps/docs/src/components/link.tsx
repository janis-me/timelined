import { Link } from '@tanstack/react-router';
import type { ComponentProps } from 'react';

/**
 * The links of fumadocs on TanStack Router. A docs page goes to the splat route `/$` with its path as `_splat`: the
 * adapter of fumadocs passes the href as `to`, which names no route, and the browser then marked other pages active
 * than the server (hydration mismatch on `aria-current`). The `.md` files and other origins stay plain links.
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
  return (
    <Link
      to="/$"
      params={{ _splat: path.slice(1) }}
      {...(hash ? { hash } : {})}
      {...(target ? { target } : {})}
      preload={prefetch ? 'intent' : false}
      {...props}
    />
  );
}
