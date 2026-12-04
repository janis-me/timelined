import type { ReactNode } from 'react';

/** Where the text of a showcase goes on wide screens, as the classes of the section and of the text. */
const layouts = {
  left: { section: 'lg:grid-cols-[2fr_3fr]', text: '' },
  right: { section: 'lg:grid-cols-[3fr_2fr]', text: 'lg:order-last' },
  // For an `aside` that needs the whole width.
  above: { section: '', text: 'max-w-2xl' },
};

/** A showcase of the landing page: a title and a text beside or above what it is about, stacked on narrow screens. */
export function Showcase({
  title,
  children,
  aside,
  text = 'left',
}: {
  title: string;
  children: ReactNode;
  aside: ReactNode;
  text?: keyof typeof layouts;
}) {
  const layout = layouts[text];
  return (
    <section className={`grid items-center gap-8 lg:gap-12 ${layout.section}`}>
      <div className={layout.text}>
        <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
        <div className="mt-3 space-y-3 text-fd-muted-foreground">{children}</div>
      </div>
      <div className="min-w-0">{aside}</div>
    </section>
  );
}
