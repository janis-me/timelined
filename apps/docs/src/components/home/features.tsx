/** What the library does, for the grid of the landing page: a title and one line each, in the words of a user. */
const features: { title: string; text: string }[] = [
  { title: 'Editing', text: 'Drag, trim, split and delete items with the mouse or the keyboard.' },
  { title: 'Snapping', text: 'Items snap to each other, to the playhead and to the grid while you drag.' },
  { title: 'Undo and redo', text: 'Every edit can be undone, one step at a time.' },
  { title: 'Keyboard and screen readers', text: 'Move, select and edit with keys. Screen readers hear what changed.' },
  { title: 'Playback', text: 'Play, pause and seek. Bring your own clock to stay in sync with media.' },
  { title: 'Any time unit', text: 'Milliseconds, video frames with timecodes, or a unit you define.' },
  { title: 'Your components', text: 'Render each item with a React component of your own.' },
  { title: 'Tracks', text: 'Nested, collapsible tracks with headers you design.' },
  { title: 'Zoom and pan', text: 'Zoom with the wheel or trackpad, scroll with the overview bar, or zoom to fit.' },
  { title: 'Editing rules', text: 'Keep items inside bounds, above a minimum length or on certain tracks.' },
  { title: 'Plugins', text: 'Every behavior is a plugin. Turn one off, configure it or write your own.' },
  { title: 'Your state', text: 'Keep items in React state, or let the timeline manage them.' },
  { title: 'Unstyled', text: 'No theme to fight. Every part has data attributes you can style with CSS.' },
  { title: 'Framework-free core', text: 'The core runs without a DOM. React is the first adapter.' },
  { title: 'Strict TypeScript', text: 'Your item types and commands are typed all the way through.' },
  { title: 'Fast', text: 'Only what is on screen is rendered, so long timelines stay smooth.' },
];

/** The features of the landing page, as a grid of tiles. */
export function Features() {
  return (
    <section className="flex flex-col gap-8">
      <div className="max-w-2xl">
        <h2 className="text-2xl font-semibold tracking-tight">Everything a timeline needs</h2>
        <p className="mt-3 text-fd-muted-foreground">Built in, or one plugin away.</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {features.map(feature => (
          <li key={feature.title} className="rounded-xl border border-fd-border bg-fd-card p-4">
            <h3 className="text-sm font-semibold">{feature.title}</h3>
            <p className="mt-1.5 text-sm text-fd-muted-foreground">{feature.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
