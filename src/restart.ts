import { setTimeout as sleep } from 'node:timers/promises';
import { claimRestart, containerRow, openIncident } from './db.ts';
import { describeContainer, inspectContainer, readLogs, requestRestart, type ContainerDetail } from './docker.ts';
import { evidenceSource, isQuoted } from './evidence.ts';

// Son başlangıçtan sonra stop event'i geldiyse container'ı kullanıcı durdurmuştur. Çökmede stop event'i olmaz.
// "docker restart" da stop üretir ama ardından başlangıç zamanı yenilenir.
export function stoppedByUser(c: ContainerDetail): boolean {
  const { stopped_at } = containerRow(c.name);
  return c.state === 'exited' && stopped_at !== null && stopped_at >= Date.parse(c.startedAt);
}

// Restart'ı engelleyen kural, yoksa null. Hem tool'un sunulup sunulmayacağını hem de çağrının kabulünü belirler.
export function restartBlock(c: ContainerDetail): string | null {
  if (containerRow(c.name).mode !== 'restart') return 'the operator chose report only for this container';
  if (openIncident(c.name)?.restarted_at) return 'the single restart for this incident was already used';
  if (c.state === 'restarting') return 'Docker is already restarting this container in a loop';
  if (stoppedByUser(c)) return 'the operator stopped this container on purpose';
  return null;
}

const settleMs = () => Number(process.env.RESTART_SETTLE_MS || 20_000);

async function settle(container: string): Promise<ContainerDetail> {
  const step = settleMs();
  await sleep(step);
  let c = await inspectContainer(container);
  // Healthcheck sonucu belli olana kadar en fazla 5 tur daha bekle
  for (let i = 0; i < 5 && c.health === 'starting'; i++) {
    await sleep(step);
    c = await inspectContainer(container);
  }
  return c;
}

export async function restartContainer(args: {
  container: string;
  evidence: string;
  unsavedData: boolean;
}): Promise<string> {
  const refuse = (why: string): never => {
    throw new Error(`Restart refused: ${why}.`);
  };
  const block = restartBlock(await inspectContainer(args.container));
  if (block) refuse(`${block}. Report the problem instead`);
  if (args.unsavedData) refuse('a restart would lose data that is only in memory. Report the problem instead');
  if (!isQuoted(args.evidence, await evidenceSource(args.container))) {
    refuse('the evidence is not in the log or status. Call again with one exact line, without comments of your own');
  }

  const at = new Date();
  if (!claimRestart(args.container, at.getTime())) refuse('the single restart for this incident was already used. Report the problem instead');
  await requestRestart(args.container);

  const after = await settle(args.container);
  const lines = (await readLogs(args.container, at)).filter((l) => l.time >= at.toISOString()).slice(-60);
  return [
    `Restarted. Status ${Math.round((Date.now() - at.getTime()) / 1000)} s later:`,
    describeContainer(after),
    '',
    `Log lines since the restart (${lines.length}):`,
    ...lines.map((l) => `${l.time.slice(0, 19)}Z ${l.text.slice(0, 1000)}`),
  ].join('\n');
}
