import { absoluteUrl, ogImagePath, ogSize, site } from './site';

interface PageHead {
  meta: Record<string, string>[];
  links: Record<string, string>[];
}

/**
 * The meta tags of a page: title, description, Open Graph with the image of the page, the large card on X (which reads
 * the Open Graph tags for the rest), and the canonical link.
 */
export function pageHead({ title, description, url }: { title: string; description: string; url: string }): PageHead {
  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: site.name },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: absoluteUrl(url) },
      { property: 'og:image', content: absoluteUrl(ogImagePath(url)) },
      { property: 'og:image:type', content: 'image/png' },
      { property: 'og:image:width', content: String(ogSize.width) },
      { property: 'og:image:height', content: String(ogSize.height) },
      { property: 'og:image:alt', content: title },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
    links: [{ rel: 'canonical', href: absoluteUrl(url) }],
  };
}
