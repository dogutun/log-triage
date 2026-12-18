import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { query } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';

const MCP_ENTRY = new URL('./mcp.ts', import.meta.url).pathname;
// Boş çalışma dizini: agent bu deponun AGENTS.md dosyasını context'ine almasın.
const EMPTY_DIR = mkdtempSync(join(tmpdir(), 'log-triage-'));

const PREFIX = 'mcp__log-triage__';
const MCP_TOOLS = ['list_containers', 'container_status', 'summarize_logs', 'read_logs', 'restart_container'] as const;
export type ToolName = (typeof MCP_TOOLS)[number];

// MCP sunucusuna yalnız bu ayarlar geçer. API anahtarı geçmez.
const MCP_ENV = ['DOCKER_HOST', 'DATA_DIR', 'RESTART_SETTLE_MS'];

// SDK yapılandırılmış yanıtı bu addaki bir tool çağrısı olarak verir
export const ANSWER = 'StructuredOutput';

export type Step =
  | { kind: 'text'; text: string }
  | { kind: 'tool'; tool: string; input: unknown; output?: string; error?: string; ms?: number; denied?: string };

export type Trace = {
  model: string;
  prompt?: string; // agent'a verilen metin, loglar maskeli. Eski kayıtlarda yok.
  steps: Step[];
  turns: number;
  costUsd: number; // SDK'nın istemci tarafı tahmini
  inputTokens: number;
  outputTokens: number;
  ms: number;
};

// Yarıda kalan incelemede de o ana kadarki adımlar kaybolmasın
export class AgentError extends Error {
  readonly trace: Trace;
  constructor(message: string, trace: Trace) {
    super(message);
    this.trace = trace;
  }
}

type AgentRun<T extends z.ZodType> = {
  system: string;
  prompt: string;
  schema: T;
  tools: ToolName[];
  model: string;
  maxTurns: number;
  maxBudgetUsd: number;
  // Her tool çağrısından ve yanıttan önce çalışır. Metin dönerse çağrı bu gerekçeyle reddedilir.
  guard?: (tool: string, input: unknown) => Promise<string | undefined>;
};

const clip = (value: unknown) => {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > 2000 ? `${text.slice(0, 2000)}…` : text;
};

// Model ara sıra bir listeyi JSON metni olarak yollar. Çözülmüş hali şemaya uyuyorsa onu, değilse girdiyi döndürür.
export function repairAnswer(schema: z.ZodType, input: unknown): unknown {
  if (schema.safeParse(input).success || typeof input !== 'object' || input === null) return input;
  const parsed = Object.fromEntries(
    Object.entries(input).map(([key, value]) => {
      try {
        return [key, typeof value === 'string' ? JSON.parse(value) : value];
      } catch {
        return [key, value];
      }
    }),
  );
  return schema.safeParse(parsed).success ? parsed : input;
}

// Agent yalnız bizim MCP tool'larımızı görür: yerleşik tool yok, kullanıcının Claude ayarları,
// plugin'leri ve diğer MCP sunucuları yüklenmez.
export async function runAgent<T extends z.ZodType>(
  run: AgentRun<T>,
): Promise<{ output: z.infer<T>; trace: Trace }> {
  const steps: Step[] = [];
  const trace: Trace = { model: run.model, prompt: run.prompt, steps, turns: 0, costUsd: 0, inputTokens: 0, outputTokens: 0, ms: 0 };
  const startedAt = Date.now();
  const calls = new Map<string, Extract<Step, { kind: 'tool' }>>();
  let accepted: unknown; // hook'un onardığı yanıtı SDK sonuca koymaz, kabul edilen son yanıt buradan okunur
  const mcpEnv = Object.fromEntries(MCP_ENV.flatMap((key) => (process.env[key] ? [[key, process.env[key]]] : [])));

  const session = query({
    prompt: run.prompt,
    options: {
      systemPrompt: run.system,
      model: run.model,
      cwd: EMPTY_DIR,
      env: { ...process.env, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' },
      tools: [],
      allowedTools: run.tools.map((name) => PREFIX + name),
      disallowedTools: MCP_TOOLS.filter((name) => !run.tools.includes(name)).map((name) => PREFIX + name),
      permissionMode: 'dontAsk',
      settingSources: [],
      strictMcpConfig: true,
      persistSession: false,
      maxTurns: run.maxTurns,
      maxBudgetUsd: run.maxBudgetUsd,
      mcpServers: run.tools.length
        ? { 'log-triage': { type: 'stdio', command: process.execPath, args: [MCP_ENTRY], env: mcpEnv, alwaysLoad: true } }
        : {},
      outputFormat: {
        type: 'json_schema',
        schema: z.toJSONSchema(run.schema, { target: 'draft-7' }) as Record<string, unknown>,
      },
      hooks: {
        PreToolUse: [
          {
            hooks: [
              async (input) => {
                if (input.hook_event_name !== 'PreToolUse') return {};
                const tool = input.tool_name.replace(PREFIX, '');
                const given = tool === ANSWER ? repairAnswer(run.schema, input.tool_input) : input.tool_input;
                const denied = await run.guard?.(tool, given);
                const step = { kind: 'tool' as const, tool, input: given, denied };
                steps.push(step);
                calls.set(input.tool_use_id, step);
                if (!denied) {
                  if (given === input.tool_input) return {};
                  const updatedInput = given as Record<string, unknown>;
                  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', updatedInput } };
                }
                return {
                  hookSpecificOutput: {
                    hookEventName: 'PreToolUse',
                    permissionDecision: 'deny',
                    permissionDecisionReason: denied,
                  },
                };
              },
            ],
          },
        ],
        PostToolUse: [
          {
            hooks: [
              async (input) => {
                if (input.hook_event_name !== 'PostToolUse') return {};
                const step = calls.get(input.tool_use_id);
                if (step) Object.assign(step, { output: clip(input.tool_response), ms: input.duration_ms });
                if (step?.tool === ANSWER) accepted = step.input;
                return {};
              },
            ],
          },
        ],
        PostToolUseFailure: [
          {
            hooks: [
              async (input) => {
                if (input.hook_event_name !== 'PostToolUseFailure') return {};
                const step = calls.get(input.tool_use_id);
                if (step) Object.assign(step, { error: clip(input.error), ms: input.duration_ms });
                return {};
              },
            ],
          },
        ],
      },
    },
  });

  try {
    for await (const message of session) {
      if (message.type === 'assistant') {
        for (const block of message.message.content) {
          if (block.type === 'text' && block.text.trim()) steps.push({ kind: 'text', text: clip(block.text) });
        }
      }
      if (message.type !== 'result') continue;
      const { usage } = message;
      Object.assign(trace, {
        turns: message.num_turns,
        costUsd: message.total_cost_usd,
        inputTokens:
          usage.input_tokens + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0),
        outputTokens: usage.output_tokens,
        ms: message.duration_ms,
      });
      if (message.subtype !== 'success') {
        throw new Error(`Agent durdu: ${message.subtype} ${message.errors.join('; ')}`);
      }
      if (message.is_error) throw new Error(`Agent hatası: ${message.result}`);
      return { output: run.schema.parse(message.structured_output ?? accepted), trace };
    }
    throw new Error('Agent sonuç döndürmedi');
  } catch (e) {
    trace.ms ||= Date.now() - startedAt;
    throw new AgentError(e instanceof Error ? e.message : String(e), trace);
  }
}
