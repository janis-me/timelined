import logo from '../../public/favicon.svg?inline';
import { ogSize, site } from '../lib/site';

const colors = {
  background: '#0b0b0c',
  /** The background without alpha, for the fades: `transparent` would fade through black. */
  clear: 'rgb(11 11 12 / 0)',
  foreground: '#ededed',
  muted: '#a1a1aa',
  line: '#27272a',
  playhead: '#ff383c',
};

/** The hues of the clips, the ones of the showreel. */
const hues = [165, 45, 265, 35, 240, 210, 285, 155];

/** The timeline at the bottom: where it starts, its ruler and its rows, in px. */
const strip = { top: 404, ruler: 30, padding: 14, row: 44, gap: 10, tick: 40 };

/** A random number from 0 to 1 for each call, the same for the same seed, so a page keeps its image. */
function random(seed: string): () => number {
  let state = 2166136261;
  for (const char of seed) {
    state = Math.imul(state ^ (char.codePointAt(0) ?? 0), 16777619);
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

interface Clip {
  row: number;
  left: number;
  width: number;
  hue: number;
}

/** Clips on three rows, from the left edge past the right one, in a layout that comes from the seed. */
function clipsFor(seed: string): Clip[] {
  const next = random(seed);
  const clips: Clip[] = [];
  let hue = Math.floor(next() * hues.length);
  for (const row of [0, 1, 2]) {
    let left = -Math.round(next() * 140);
    while (left < ogSize.width) {
      const width = Math.round(110 + next() * 260);
      clips.push({ row, left, width, hue: hues[hue++ % hues.length] ?? 210 });
      left += width + Math.round(12 + next() * 56);
    }
  }
  return clips;
}

/** A timecode of the ruler, in seconds: `0:05`. */
function timecode(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** The timeline at the bottom of an image: a ruler, three rows of clips and the Playhead, faded at both sides. */
function Strip({ seed }: { seed: string }) {
  const clips = clipsFor(seed);
  const playhead = Math.round(ogSize.width * (0.56 + random(`${seed}:playhead`)() * 0.2));
  const ticks = Array.from({ length: Math.ceil(ogSize.width / strip.tick) + 1 }, (_, index) => index);
  const rowsTop = strip.ruler + strip.padding;
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: strip.top,
        width: ogSize.width,
        height: ogSize.height - strip.top,
        display: 'flex',
        borderTop: `1px solid ${colors.line}`,
      }}
    >
      {ticks.map(index => (
        <div
          key={`tick-${index}`}
          style={{
            position: 'absolute',
            left: index * strip.tick,
            top: index % 5 === 0 ? 0 : strip.ruler - 10,
            width: 1,
            height: index % 5 === 0 ? strip.ruler : 10,
            backgroundColor: colors.line,
          }}
        />
      ))}
      {ticks
        .filter(index => index % 5 === 0)
        .map(index => (
          <div
            key={`label-${index}`}
            style={{
              position: 'absolute',
              left: index * strip.tick + 8,
              top: 6,
              fontFamily: 'JetBrains Mono',
              fontSize: 14,
              color: colors.muted,
            }}
          >
            {timecode(index / 5)}
          </div>
        ))}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: strip.ruler,
          width: ogSize.width,
          height: 1,
          backgroundColor: colors.line,
        }}
      />
      {clips.map(clip => (
        <div
          key={`${clip.row}-${clip.left}`}
          style={{
            position: 'absolute',
            left: clip.left,
            top: rowsTop + clip.row * (strip.row + strip.gap),
            width: clip.width,
            height: strip.row,
            borderRadius: 8,
            backgroundColor: `hsl(${clip.hue} 55% 42%)`,
            borderTop: `1px solid hsl(${clip.hue} 60% 58%)`,
          }}
        />
      ))}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: `linear-gradient(90deg, ${colors.background} 0%, ${colors.clear} 14%, ${colors.clear} 86%, ${colors.background} 100%)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: playhead - 1,
          top: 0,
          width: 3,
          height: ogSize.height - strip.top,
          backgroundColor: colors.playhead,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: playhead - 8,
          top: 0,
          width: 17,
          height: 20,
          borderRadius: 4,
          backgroundColor: colors.playhead,
        }}
      />
    </div>
  );
}

export interface OgCardProps {
  /** Where the page is: "Docs", "Docs / Plugins", or the domain for the landing page. */
  section: string;
  title: string;
  description: string;
  /** The seed of the clips and the Playhead: the URL of the page. */
  seed: string;
}

/** Cuts a text to `length` characters at a word, with an ellipsis, so it fits on two lines. */
function cut(text: string, length: number): string {
  if (text.length <= length) {
    return text;
  }
  return `${text.slice(0, text.lastIndexOf(' ', length))}...`;
}

/** The size of the title in px: smaller for a longer title, so it fits on two lines. */
function titleSizeFor(title: string): number {
  if (title.length <= 24) {
    return 80;
  }
  return title.length <= 40 ? 66 : 56;
}

/** An Open Graph image: the logo and where the page is, its title and description, and a timeline below. */
export function OgCard({ section, title, description, seed }: OgCardProps) {
  const titleSize = titleSizeFor(title);
  return (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        padding: '60px 72px',
        backgroundColor: colors.background,
        color: colors.foreground,
        fontFamily: 'Inter',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <img src={logo} alt="" width={39} height={44} />
          <span style={{ fontSize: 32, fontWeight: 600 }}>{site.name}</span>
        </div>
        <span style={{ fontSize: 26, color: colors.muted }}>{section}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18, marginTop: 52, maxWidth: 1000 }}>
        <span style={{ fontSize: titleSize, fontWeight: 700, lineHeight: 1.08, letterSpacing: '-0.02em' }}>
          {title}
        </span>
        {description ? (
          <span style={{ fontSize: 30, lineHeight: 1.35, color: colors.muted }}>{cut(description, 110)}</span>
        ) : null}
      </div>
      <Strip seed={seed} />
    </div>
  );
}
