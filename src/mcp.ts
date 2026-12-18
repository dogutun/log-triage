import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';
import { listContainers } from './docker.ts';

serveStdio(() => {
  const server = new McpServer({ name: 'log-triage', version: '0.1.0' });

  server.registerTool(
    'list_containers',
    {
      description: 'List all Docker containers with image, state and status text.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => ({ content: [{ type: 'text', text: JSON.stringify(await listContainers()) }] }),
  );

  return server;
});
