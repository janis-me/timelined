import type { ReactNode } from 'react';

/** The pane of options below a demo. */
export function Controls({ children }: { children: ReactNode }) {
  return <div className="demo-controls">{children}</div>;
}

export function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="demo-control">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className="demo-switch"
        onClick={() => onChange(!checked)}
      />
      {label}
    </label>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="demo-control">
      {label}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={event => onChange(Number(event.target.value))}
      />
      <span className="tabular-nums">
        {value}
        {unit}
      </span>
    </label>
  );
}

export function Select<TValue extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: TValue;
  options: Record<TValue, string>;
  onChange: (value: TValue) => void;
}) {
  return (
    <label className="demo-control">
      {label}
      {/* The cast: the value is one of the keys of `options`, the only values the element has. */}
      <select value={value} onChange={event => onChange(event.target.value as TValue)}>
        {Object.entries<string>(options).map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
