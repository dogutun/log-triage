import { mkdirSync, writeFileSync } from 'node:fs';
import { inspectContainer, listContainers, readLogs, statusLine } from '../src/docker.ts';
import { dev } from './dev.ts';
import { startFakeDocker } from './fake-docker.ts';
import { score, type Detection, type ScenarioRun } from './score.ts';

type Detector = (container: string) => Promise<string[]>; // boş liste: sorun yok

const DAY_MS = 24 * 60 * 60_000;
const grep = (pattern: RegExp): Detector => async (name) =>
  (await readLogs(name, new Date(Date.now() - DAY_MS))).map((l) => l.text).filter((text) => pattern.test(text));

const detectors: Record<string, Detector> = {
  // Yalnız container durumu, log okunmaz
  durum: async (name) => {
    const c = await inspectContainer(name);
    const bad = c.oomKilled || c.health === 'unhealthy' || c.state === 'restarting' || (c.state === 'exited' && c.exitCode !== 0);
    return bad ? [statusLine(c)] : [];
  },
  'grep (ERROR, FATAL)': grep(/ERROR|FATAL/),
  'grep -i (error, fatal, panic, exception, fail)': grep(/error|fatal|panic|exception|fail/i),
};

const sets = { dev };

const pct = (part: number, whole: number) => `%${Math.round((100 * part) / whole)}`;

for (const [setName, scenarios] of Object.entries(sets)) {
  const results: Record<string, unknown> = {};
  console.log(`| ${setName} seti | Bulunan arıza | Fark edilen | Yanlış alarm | Gösterilen satır |\n| --- | --- | --- | --- | --- |`);
  for (const [name, detect] of Object.entries(detectors)) {
    const runs: ScenarioRun[] = [];
    for (const scenario of scenarios) {
      const docker = await startFakeDocker(scenario.containers);
      process.env.DOCKER_HOST = docker.host;
      const detections: Detection[] = [];
      for (const c of await listContainers()) {
        const quotes = await detect(c.name);
        if (quotes.length) detections.push({ container: c.name, quotes });
      }
      await docker.close();
      runs.push({ scenario, detections, restarts: docker.restarts });
    }
    const s = score(runs);
    results[name] = s;
    console.log(
      `| ${name} | ${s.found}/${s.faults} (${pct(s.found, s.faults)}) | ${s.flagged}/${s.faults} | ` +
        `${s.falseAlarms}/${s.clean} (${pct(s.falseAlarms, s.clean)}) | ${s.quotedLines} |`,
    );
  }
  mkdirSync('evals/results', { recursive: true });
  writeFileSync(`evals/results/${setName}-baseline.json`, JSON.stringify(results, null, 2) + '\n');
}
