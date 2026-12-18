import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';
import { cutNote, digest } from './digest.ts';
import { describeContainer, inspectContainer, listContainers, readLogs } from './docker.ts';
import { restartContainer } from './restart.ts';

const text = (value: string) => ({ content: [{ type: 'text' as const, text: value }] });
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);
const container = z.string().describe('Container name, as returned by list_containers');

const MAX_LINE = 1000;

serveStdio(() => {
  const server = new McpServer({ name: 'log-triage', version: '0.1.0' });
  const readOnly = { readOnlyHint: true };

  server.registerTool(
    'list_containers',
    {
      description: 'List all Docker containers, including stopped ones, with image and state.',
      inputSchema: z.object({}),
      annotations: readOnly,
    },
    async () =>
      text((await listContainers()).map((c) => `${c.name} | ${c.image} | ${c.state} | ${c.status}`).join('\n')),
  );

  server.registerTool(
    'container_status',
    {
      description:
        'Current state of one container: exit code, OOM kill, health check, restart count and policy, memory limit, ' +
        'mounts, ports and environment variable names. Values of environment variables are never returned.',
      inputSchema: z.object({ container }),
      annotations: readOnly,
    },
    async (args) => text(describeContainer(await inspectContainer(args.container))),
  );

  server.registerTool(
    'summarize_logs',
    {
      description:
        'Overview of one container log: similar lines are grouped with count, first and last time and an example. ' +
        'Start here, then use read_logs for the exact lines around something suspicious.',
      inputSchema: z.object({
        container,
        since_minutes: z.number().int().min(1).max(10_080).default(1440).describe('How far back to look'),
      }),
      annotations: readOnly,
    },
    async (args) => text(digest(await readLogs(args.container, minutesAgo(args.since_minutes)))),
  );

  server.registerTool(
    'read_logs',
    {
      description:
        'Exact log lines of one container, oldest first. Returns the last `limit` matching lines. Secrets are masked as ***.',
      inputSchema: z.object({
        container,
        contains: z.string().max(200).optional().describe('Only lines containing this text, case-insensitive'),
        since_minutes: z.number().int().min(1).max(10_080).default(1440).describe('Start of the window, minutes ago'),
        until_minutes: z.number().int().min(0).max(10_080).default(0).describe('End of the window, minutes ago'),
        limit: z.number().int().min(1).max(200).default(60),
      }),
      annotations: readOnly,
    },
    async (args) => {
      const until = minutesAgo(args.until_minutes).toISOString();
      const needle = args.contains?.toLowerCase();
      const lines = await readLogs(args.container, minutesAgo(args.since_minutes));
      const matches = lines.filter(
        (l) => l.time <= until && (!needle || l.text.toLowerCase().includes(needle)),
      );
      const shown = matches.slice(-args.limit);
      return text(
        [
          `${matches.length} matching lines, showing the last ${shown.length}.`,
          ...cutNote(lines),
          ...shown.map((l) => `${l.time.slice(0, 19)}Z ${l.text.slice(0, MAX_LINE)}`),
        ].join('\n'),
      );
    },
  );

  server.registerTool(
    'restart_container',
    {
      description:
        'Restart one container, wait for it to settle and return its new status and log lines. Works only for containers ' +
        'the operator allowed in the web panel, once per incident. Use it when the cause is gone or a fresh start clears it. ' +
        'Do not use it when the same cause would hit again, or when the process holds data only in memory.',
      inputSchema: z.object({
        container,
        evidence: z.string().describe('One exact line from the log or status that shows why a restart is needed, without comments of your own'),
        unsaved_data: z
          .boolean()
          .describe('true if anything in the log or status suggests data is held only in memory and would be lost'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
    },
    async (args) =>
      text(
        await restartContainer({
          container: args.container,
          evidence: args.evidence,
          unsavedData: args.unsaved_data,
        }),
      ),
  );

  return server;
});
