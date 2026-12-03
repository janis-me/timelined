import { createFileRoute, Link } from '@tanstack/react-router';
import * as Twoslash from 'fumadocs-twoslash/ui';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import FirstTimelineCode from '../../content/home/first-timeline.mdx';
import ItemComponentsCode from '../../content/home/item-components.mdx';
import StylingCode from '../../content/home/styling.mdx';
import TimeModelsCode from '../../content/home/time-models.mdx';
import { Features } from '../components/home/features';
import { Footer } from '../components/home/footer';
import { Showcase } from '../components/home/showcase';
import { Showreel } from '../components/home/showreel';
import { TimeModelsDemo } from '../components/home/time-models';
import { FirstTimeline } from '../demos/first-timeline';
import { homeOptions } from '../lib/layout.shared';
import { absoluteUrl, site } from '../lib/site';

const description =
  'Unstyled building blocks for interactive timelines, such as video editors, DAWs, animation tools and media players.';

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: site.name },
      { name: 'description', content: description },
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: site.name },
      { property: 'og:title', content: site.name },
      { property: 'og:description', content: description },
      { property: 'og:url', content: absoluteUrl('/') },
      { name: 'twitter:card', content: 'summary' },
    ],
    links: [{ rel: 'canonical', href: absoluteUrl('/') }],
  }),
  component: Home,
});

/** Code blocks only: the showcases have no demos and no type tables inside their MDX. */
const codeComponents = { ...defaultMdxComponents, ...Twoslash };

function Home() {
  return (
    <HomeLayout {...homeOptions()}>
      <section className="mx-auto flex w-full max-w-4xl flex-col items-center gap-6 px-4 pt-16 pb-10 text-center">
        <img src="/favicon.svg" alt="" width={88} height={100} className="h-20 w-auto" />
        <h1 className="flex flex-col gap-3 text-balance">
          <span className="text-5xl font-bold tracking-tight sm:text-6xl">timelined</span>
          <span className="text-2xl font-medium tracking-tight text-fd-muted-foreground sm:text-3xl">
            Interactive, customizable and accessible timelines for everyone
          </span>
        </h1>
      </section>
      <div className="mx-auto w-full max-w-6xl px-4">
        <Showreel />
      </div>
      <div className="flex flex-wrap justify-center gap-3 px-4 pt-10 pb-28">
        <Link
          to="/docs/$"
          params={{ _splat: 'getting-started' }}
          className="rounded-lg bg-fd-primary px-4 py-2 text-sm font-medium text-fd-primary-foreground"
        >
          Get started
        </Link>
        <a
          href={site.repository}
          className="rounded-lg border border-fd-border px-4 py-2 text-sm font-medium hover:bg-fd-accent"
        >
          GitHub
        </a>
      </div>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-28 px-4 pb-32">
        <Showcase
          title="A working editor in a few lines"
          text="above"
          aside={
            <div className="grid items-center gap-6 lg:grid-cols-2">
              <div className="min-w-0 [&_figure]:my-0">
                <FirstTimelineCode components={codeComponents} />
              </div>
              <FirstTimeline />
            </div>
          }
        >
          <p>
            Pass in your tracks and items, add a ruler and a playhead, and you can drag, trim, snap and play. The
            timeline next to the code is that code running, so try it.
          </p>
        </Showcase>
        <Showcase title="Render items your way" text="right" aside={<ItemComponentsCode components={codeComponents} />}>
          <p>
            Each item is a React component you write: a video thumbnail, a waveform or just a label. timelined places it
            on the timeline, and dragging, keyboard control and focus keep working.
          </p>
        </Showcase>
        <Showcase
          title="Count time your way"
          text="above"
          aside={
            <div className="grid items-center gap-6 lg:grid-cols-2">
              <div className="min-w-0 [&_figure]:my-0">
                <TimeModelsCode components={codeComponents} />
              </div>
              <TimeModelsDemo />
            </div>
          }
        >
          <p>
            Work in milliseconds for audio, or in frames with timecodes for video. Switch the unit below and watch the
            ruler and the clock follow.
          </p>
        </Showcase>
        <Showcase title="Style it with plain CSS" aside={<StylingCode components={codeComponents} />}>
          <p>
            timelined comes without a theme. Every part has a data attribute for what it is and what state it is in,
            like <code>data-selected</code>, so you can style it with the CSS you already write.
          </p>
        </Showcase>
        <Features />
      </div>
      <Footer />
    </HomeLayout>
  );
}
