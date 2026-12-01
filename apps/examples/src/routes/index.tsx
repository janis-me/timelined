import { createFileRoute, Link } from '@tanstack/react-router';
import { examples } from '../examples';

export const Route = createFileRoute('/')({
  component: Home,
});

function Home() {
  return (
    <main>
      <h1>timelined</h1>
      <p>
        Examples of what the toolkit can be used for. Each page is one file in <code>src/pages</code>.
      </p>
      <ul className="pages">
        {examples.map(example => (
          <li key={example.slug}>
            <Link to="/$example" params={{ example: example.slug }}>
              {example.name}
            </Link>
            : {example.about}
          </li>
        ))}
      </ul>
    </main>
  );
}
