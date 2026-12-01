import { llms } from 'fumadocs-core/source/llms';
import { source } from './source';

/** The files for agents: `/llms.txt`, `/llms-full.txt` and a `.md` file for each page, from the processed Markdown. */
const agentFiles = llms(source, {
  renderPage: async page => {
    const body = await page.data.getText('processed');
    return `# ${page.data.title}\n\n${page.data.description ? `> ${page.data.description}\n\n` : ''}${body}`;
  },
});

/** Responds with the file for agents at the path of `request`. The prerender asks with a trailing slash. */
export async function serveAgentFile(request: Request): Promise<Response> {
  const path = new URL(request.url).pathname.replace(/(.)\/$/, '$1');
  return (await agentFiles.serve(path)) ?? new Response('Not found', { status: 404 });
}
