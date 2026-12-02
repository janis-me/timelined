import * as Twoslash from 'fumadocs-twoslash/ui';
import { Step, Steps } from 'fumadocs-ui/components/steps';
import { Tab, Tabs } from 'fumadocs-ui/components/tabs';
import { TypeTable } from 'fumadocs-ui/components/type-table';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import type { MDXComponents } from 'mdx/types';
import { EditingDemo } from '../demos/editing';
import { EditorDemo } from '../demos/editor';
import { FirstTimeline } from '../demos/first-timeline';
import { FocusDemo } from '../demos/focus';
import { GrabDemo } from '../demos/grab';
import { HistoryDemo } from '../demos/history';
import { OverwriteDemo } from '../demos/overwrite';
import { PlaybackDemo } from '../demos/playback';
import { SelectionDemo } from '../demos/selection';
import { SnappingDemo } from '../demos/snapping';

/**
 * What MDX content can use: the defaults of fumadocs (headings, code blocks, `Callout`, `Cards`), tabs, steps, the
 * popups of Twoslash code blocks, the tables of `<auto-type-table>`, and the demos.
 */
export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    ...Twoslash,
    Step,
    Steps,
    Tab,
    Tabs,
    TypeTable,
    EditingDemo,
    EditorDemo,
    FirstTimeline,
    FocusDemo,
    GrabDemo,
    HistoryDemo,
    OverwriteDemo,
    PlaybackDemo,
    SelectionDemo,
    SnappingDemo,
    ...components,
  } satisfies MDXComponents;
}

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
