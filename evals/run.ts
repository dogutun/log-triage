// Kullanım:
//   node evals/run.ts                              modelsiz taban yöntemler
//   node evals/run.ts --model claude-haiku-5-5     triage agent'ı (--model tekrarlanabilir)
//   node evals/run.ts --model ... --only oom       yalnız adı verilen senaryolar, sonuç kaydedilmez
import { mkdirSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { inspectContainer, listContainers, readLogs, statusLine } from '../src/docker.ts';
import { triage, type TriageResult } from '../src/triage.ts';
import { dev, type Scenario } from './dev.ts';
import { startFakeDocker } from './fake-docker.ts';
import { score, type Detection, type Score } from './score.ts';

const { values: args } = parseArgs({
  options: { model: { type: 'string', multiple: true }, only: { type: 'string' } },
});

const DAY_MS = 24 * 60 * 60_000;
const CONCURRENCY = 4;

type Detector = (container: string) => Promise<string[]>; // boş liste: sorun yok
const grep = (pattern: RegExp): Detector => async (name) =>
  (await readLogs(name, new Date(Date.now() - DAY_MS))).map((l) => l.text).filter((text) => pattern.test(text));

const baselines: Record<string, Detector> = {
  // Yalnız container durumu, log okunmaz
  durum: async (name) => {
    const c = await inspectContainer(name);
    const bad = c.oomKilled || c.health === 'unhealthy' || c.state === 'restarting' || (c.state === 'exited' && c.exitCode !== 0);
    return bad ? [statusLine(c)] : [];
  },
  'grep (ERROR, FATAL)': grep(/ERROR|FATAL/),
  'grep -i (error, fatal, panic, exception, fail)': grep(/error|fatal|panic|exception|fail/i),
};

async function pool<T, R>(items: T[], size: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await work(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: size }, lane));
  return results;
}

const pct = (part: number, whole: number) => `%${Math.round((100 * part) / whole)}`;
const row = (name: string, s: Score) =>
  `| ${name} | ${s.found}/${s.faults} (${pct(s.found, s.faults)}) | ${s.flagged}/${s.faults} | ` +
  `${s.falseAlarms}/${s.clean} (${pct(s.falseAlarms, s.clean)}) | ${s.quotedLines} |`;

function save(file: string, data: unknown) {
  if (args.only) return;
  mkdirSync('evals/results', { recursive: true });
  writeFileSync(`evals/results/${file}.json`, JSON.stringify(data, null, 2) + '\n');
}

async function runBaselines(setName: string, scenarios: Scenario[], names: string[]) {
  const results: Record<string, Score> = {};
  for (const [method, detect] of Object.entries(baselines)) {
    const detections: Detection[] = [];
    for (const container of names) {
      const quotes = await detect(container);
      if (quotes.length) detections.push({ container, quotes });
    }
    results[method] = score(scenarios, detections);
    console.log(row(method, results[method]));
  }
  save(`${setName}-baseline`, results);
}

async function runAgentEval(setName: string, scenarios: Scenario[], names: string[], model: string) {
  const errors: { container: string; error: string }[] = [];
  const started = Date.now();
  const results = (
    await pool(names, CONCURRENCY, (container) =>
      triage(container, { model }).catch((e: unknown) => {
        errors.push({ container, error: String(e) });
        return null;
      }),
    )
  ).filter((r): r is TriageResult => r !== null);

  const s = score(
    scenarios,
    results
      .filter((r) => r.findings.length)
      .map((r) => ({ container: r.container, quotes: r.findings.flatMap((f) => f.evidence) })),
  );
  const sum = (pick: (r: TriageResult) => number) => results.reduce((n, r) => n + pick(r), 0);
  const totals = {
    errors,
    droppedFindings: sum((r) => r.dropped),
    evidenceRetries: sum((r) => r.trace.steps.filter((x) => x.kind === 'tool' && x.tool === 'StructuredOutput').length),
    toolCalls: sum((r) => r.trace.steps.filter((x) => x.kind === 'tool' && x.tool !== 'StructuredOutput').length),
    costUsd: Number(sum((r) => r.trace.costUsd).toFixed(4)),
    inputTokens: sum((r) => r.trace.inputTokens),
    outputTokens: sum((r) => r.trace.outputTokens),
    wallSeconds: Math.round((Date.now() - started) / 1000),
  };
  console.log(row(model, s));
  console.error(JSON.stringify({ misses: s.misses, falseAlarms: s.falseAlarmIds, ...totals }));
  save(`${setName}-${model}`, { score: s, totals, results });
}

for (const [setName, all] of Object.entries({ dev })) {
  const scenarios = args.only ? all.filter((s) => args.only!.split(',').includes(s.id)) : all;
  // Bütün senaryolar tek sunucudaki container'lar gibi görünür
  const docker = await startFakeDocker(scenarios.flatMap((s) => s.containers));
  process.env.DOCKER_HOST = docker.host;
  const names = (await listContainers()).map((c) => c.name);

  console.log(`| ${setName} seti | Bulunan arıza | Fark edilen | Yanlış alarm | Gösterilen satır |\n| --- | --- | --- | --- | --- |`);
  if (!args.model) await runBaselines(setName, scenarios, names);
  for (const model of args.model ?? []) await runAgentEval(setName, scenarios, names, model);
  await docker.close();
}
