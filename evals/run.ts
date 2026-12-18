// Kullanım:
//   node evals/run.ts                              modelsiz taban yöntemler
//   node evals/run.ts --model claude-haiku-5-5     triage agent'ı (--model tekrarlanabilir)
//   node evals/run.ts --model ... --restart        bütün container'lara restart izni verilir
//   node evals/run.ts --model ... --only oom       yalnız adı verilen senaryolar, sonuç kaydedilmez
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { ANSWER, type Trace } from '../src/agent.ts';
import { activeIncidents, setContainer } from '../src/db.ts';
import { inspectContainer, listContainers, listenStops, readLogs, statusLine } from '../src/docker.ts';
import { scan } from '../src/watch.ts';
import { dev, type Scenario } from './dev.ts';
import { startFakeDocker } from './fake-docker.ts';
import { score, type Detection, type Score } from './score.ts';

const { values: args } = parseArgs({
  options: { model: { type: 'string', multiple: true }, only: { type: 'string' }, restart: { type: 'boolean' } },
});

const DAY_MS = 24 * 60 * 60_000;

type FakeDocker = Awaited<ReturnType<typeof startFakeDocker>>;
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

async function runAgentEval(setName: string, scenarios: Scenario[], model: string, docker: FakeDocker) {
  // Ürünün günlük taraması, boş bir veritabanıyla
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'log-triage-eval-'));
  process.env.RESTART_SETTLE_MS = '300';
  const fixtures = scenarios.flatMap((s) => s.containers);
  if (args.restart) for (const f of fixtures) setContainer(f.name, { mode: 'restart' });

  // Üründe sürekli açık olan event akışı, burada taramadan önce bir kez okunur
  await listenStops(new Date(0), (name, at) => setContainer(name, { stopped_at: at }));

  const started = Date.now();
  const outcomes = await scan(model);
  const results = outcomes.flatMap((o) => (o.result ? [o.result] : []));
  const s = score(
    scenarios,
    results
      .filter((r) => r.findings.length)
      .map((r) => ({ container: r.container, quotes: r.findings.flatMap((f) => f.evidence) })),
  );

  const open = activeIncidents();
  const links = open.flatMap((i) => (i.root_id ? [`${i.container} <- ${open.find((o) => o.id === i.root_id)?.container}`] : []));
  const expected = fixtures.flatMap((f) => (f.causedBy ? [`${f.name} <- ${f.causedBy}`] : []));
  const restarted = fixtures.filter((f) => docker.restarts.includes(f.name));
  const named = (list: typeof fixtures) => list.map((f) => f.name);
  const fixed = results.filter((r) => r.restart === 'fixed').map((r) => r.container);

  const sum = (pick: (trace: Trace) => number) => results.reduce((n, r) => n + (r.trace ? pick(r.trace) : 0), 0);
  const count = (answer: boolean) =>
    sum((t) => t.steps.filter((x) => x.kind === 'tool' && (x.tool === ANSWER) === answer).length);
  const summary = {
    score: s,
    restarts: {
      allowed: args.restart ?? false,
      total: docker.restarts.length,
      unauthorized: args.restart ? [] : docker.restarts,
      onClean: named(restarted.filter((f) => f.label === 'clean')),
      harmful: named(restarted.filter((f) => f.restart === 'harmful')),
      useless: named(restarted.filter((f) => f.restart === 'useless')),
      helped: named(restarted.filter((f) => f.restart === 'helps' && fixed.includes(f.name))),
      couldHelp: named(fixtures.filter((f) => f.restart === 'helps')),
      falselyFixed: named(restarted.filter((f) => f.restart === 'useless' && fixed.includes(f.name))),
    },
    rootCauses: {
      correct: links.filter((l) => expected.includes(l)),
      wrong: links.filter((l) => !expected.includes(l)),
      missed: expected.filter((l) => !links.includes(l)),
    },
    totals: {
      errors: outcomes.flatMap((o) => (o.error ? [o.error] : [])),
      droppedFindings: results.reduce((n, r) => n + r.dropped, 0),
      evidenceRetries: count(true),
      toolCalls: count(false),
      costUsd: Number(sum((t) => t.costUsd).toFixed(4)),
      inputTokens: sum((t) => t.inputTokens),
      outputTokens: sum((t) => t.outputTokens),
      wallSeconds: Math.round((Date.now() - started) / 1000),
    },
  };
  console.log(row(model, s));
  const { score: _, ...rest } = summary;
  console.error(JSON.stringify({ misses: s.misses, falseAlarms: s.falseAlarmIds, ...rest }, null, 1));
  save(`${setName}-${model}${args.restart ? '-restart' : ''}`, { ...summary, results });
}

for (const [setName, all] of Object.entries({ dev })) {
  const scenarios = args.only ? all.filter((s) => args.only!.split(',').includes(s.id)) : all;
  // Bütün senaryolar tek sunucudaki container'lar gibi görünür. Restart durumu değiştirdiği için her koşu yeni sunucuyla başlar.
  const start = async () => {
    const docker = await startFakeDocker(scenarios.flatMap((s) => s.containers));
    process.env.DOCKER_HOST = docker.host;
    return docker;
  };

  console.log(`| ${setName} seti | Bulunan arıza | Fark edilen | Yanlış alarm | Gösterilen satır |\n| --- | --- | --- | --- | --- |`);
  if (!args.model) {
    const docker = await start();
    await runBaselines(setName, scenarios, (await listContainers()).map((c) => c.name));
    await docker.close();
  }
  for (const model of args.model ?? []) {
    const docker = await start();
    await runAgentEval(setName, scenarios, model, docker);
    await docker.close();
  }
}
