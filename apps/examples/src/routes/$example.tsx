import { createFileRoute, notFound } from '@tanstack/react-router';
import { examples } from '../examples';

export const Route = createFileRoute('/$example')({
  // The pages are written for the browser only (`document` and stores without a server snapshot during render).
  ssr: false,
  loader: ({ params }) => {
    if (!examples.some(example => example.slug === params.example)) {
      throw notFound();
    }
  },
  component: ExamplePage,
});

function ExamplePage() {
  const { example: slug } = Route.useParams();
  const example = examples.find(candidate => candidate.slug === slug);
  return example ? <example.Page /> : null;
}
