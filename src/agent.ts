import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { query, type SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';

const MCP_ENTRY = new URL('./mcp.ts', import.meta.url).pathname;
// Boş çalışma dizini: agent bu deponun AGENTS.md dosyasını context'ine almasın.
const EMPTY_DIR = mkdtempSync(join(tmpdir(), 'log-triage-'));

type AgentRun<T extends z.ZodType> = {
  system: string;
  prompt: string;
  schema: T;
  tools: string[]; // log-triage MCP sunucusundaki tool adları
  model: string;
  maxTurns: number;
  maxBudgetUsd: number;
  onMessage?: (message: SDKMessage) => void;
};

// Agent yalnız bizim MCP tool'larımızı görür: yerleşik tool yok, kullanıcının Claude ayarları,
// plugin'leri ve diğer MCP sunucuları yüklenmez.
export async function runAgent<T extends z.ZodType>(run: AgentRun<T>): Promise<z.infer<T>> {
  const dockerHost = process.env.DOCKER_HOST;
  const session = query({
    prompt: run.prompt,
    options: {
      systemPrompt: run.system,
      model: run.model,
      cwd: EMPTY_DIR,
      tools: [],
      allowedTools: run.tools.map((name) => `mcp__log-triage__${name}`),
      permissionMode: 'dontAsk',
      settingSources: [],
      strictMcpConfig: true,
      persistSession: false,
      maxTurns: run.maxTurns,
      maxBudgetUsd: run.maxBudgetUsd,
      mcpServers: {
        'log-triage': {
          type: 'stdio',
          command: process.execPath,
          args: [MCP_ENTRY],
          env: dockerHost ? { DOCKER_HOST: dockerHost } : {},
          alwaysLoad: true,
        },
      },
      outputFormat: {
        type: 'json_schema',
        schema: z.toJSONSchema(run.schema, { target: 'draft-7' }) as Record<string, unknown>,
      },
    },
  });
  for await (const message of session) {
    run.onMessage?.(message);
    if (message.type !== 'result') continue;
    if (message.subtype !== 'success') throw new Error(`Agent durdu: ${message.subtype} ${message.errors.join('; ')}`);
    if (message.is_error) throw new Error(`Agent hatası: ${message.result}`);
    return run.schema.parse(message.structured_output);
  }
  throw new Error('Agent sonuç döndürmedi');
}
