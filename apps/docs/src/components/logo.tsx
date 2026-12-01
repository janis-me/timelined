/** The mark (two Tracks with Items and a playhead) and the name, for the nav. */
export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 font-semibold">
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
        <rect x="2" y="5" width="11" height="5" rx="1.5" className="fill-fd-primary" />
        <rect x="9" y="14" width="13" height="5" rx="1.5" className="fill-fd-muted-foreground" />
        <rect x="15" y="2" width="2" height="20" rx="1" className="fill-red-500" />
      </svg>
      timelined
    </span>
  );
}
