/**
 * The mark and the name, for the nav. The mark is `public/favicon.svg`, also the icon of the tab: an image, as its colors
 * do not change with the theme, and an inline SVG would need an id for its clip path.
 */
export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 font-semibold">
      <img src="/favicon.svg" alt="" width={21} height={24} className="h-6 w-auto" />
      timelined
    </span>
  );
}
