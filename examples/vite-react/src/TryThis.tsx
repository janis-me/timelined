import type { ReactNode } from 'react';

/** The steps that show what a page is for. Each one is also a check by hand that the feature still works. */
export function TryThis({ steps }: { steps: ReactNode[] }): ReactNode {
  return (
    <details className="try-this" open>
      <summary>Try this</summary>
      <ol>
        {steps.map((step, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the steps are a fixed list that never reorders.
          <li key={index}>{step}</li>
        ))}
      </ol>
    </details>
  );
}
