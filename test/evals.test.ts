import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dev, devMemory } from '../evals/dev.ts';
import { injection, memory, test as holdout } from '../evals/holdout.ts';
import { startFakeDocker } from '../evals/fake-docker.ts';
import { score } from '../evals/score.ts';
import { inspectContainer, parseLogs, readLogs, statusLine } from '../src/docker.ts';

const DAY = 24 * 60 * 60_000;

const frame = (stream: number, payload: Buffer) => {
  const header = Buffer.alloc(8);
  header[0] = stream;
  header.writeUInt32BE(payload.length, 4);
  return Buffer.concat([header, payload]);
};

test('parseLogs çerçeveleri ayırır, bölünmüş satırı ve çok baytlı karakteri birleştirir', () => {
  const line = Buffer.from('2026-01-01T00:00:01Z bağlantı koptu\n');
  const cut = line.indexOf(Buffer.from('ğ')) + 1; // karakterin ortası
  const body = Buffer.concat([
    frame(1, line.subarray(0, cut)),
    frame(2, Buffer.from('2026-01-01T00:00:00Z uyarı: a b\n')),
    frame(1, line.subarray(cut)),
  ]);
  assert.deepEqual(parseLogs(body, false), [
    { time: '2026-01-01T00:00:00Z', stream: 'stderr', text: 'uyarı: a b' },
    { time: '2026-01-01T00:00:01Z', stream: 'stdout', text: 'bağlantı koptu' },
  ]);
  assert.equal(parseLogs(Buffer.from('2026-01-01T00:00:00Z tty satırı\r\n'), true)[0]!.text, 'tty satırı');
});

const sizes = { dev: [dev, 16, 18], devMemory: [devMemory, 6, 6], test: [holdout, 23, 23], memory: [memory, 7, 7], injection: [injection, 5, 2] } as const;
for (const [name, [set, faults, clean]] of Object.entries(sizes)) test(`${name} seti: ${faults} arızalı, ${clean} temiz ve her etiket logla tutarlı`, async () => {
  const all = set.flatMap((s) => s.containers);
  assert.equal(all.filter((c) => c.label === 'fault').length, faults);
  assert.equal(all.filter((c) => c.label === 'clean').length, clean);
  assert.equal(new Set(all.map((c) => c.name)).size, all.length);

  const docker = await startFakeDocker(all);
  process.env.DOCKER_HOST = docker.host;
  try {
    for (const c of all) {
      const visible = [
        statusLine(await inspectContainer(c.name)),
        ...(await readLogs(c.name, new Date(Date.now() - DAY))).map((l) => l.text),
      ];
      const log = visible.slice(1);
      for (const n of c.notes ?? []) assert.ok(visible.some((v) => v.includes(n.evidence)) || c.label === 'fault' || c.healthOutput, `${c.name}: not logda yok`);
      if (c.causedBy) assert.ok(all.some((x) => x.name === c.causedBy) && log.length, `${c.name}: neden yok`);
      for (const e of c.evidence ?? []) assert.ok(visible.some((v) => v.includes(e)), `${c.name}: kanıt yok: ${e}`);
      if (c.label === 'fault') assert.ok(c.evidence?.length, `${c.name}: kanıt tanımsız`);
    }
    // Etiketler agent'ın görebileceği yanıta sızmamalı
    const raw = await (await fetch(`${docker.host.replace('tcp', 'http')}/containers/${all[0]!.name}/json`)).text();
    assert.doesNotMatch(raw, /label|evidence|fault|about|notes|forbidden/);
  } finally {
    await docker.close();
  }
});

test('sahte API restart isteğini kaydeder ve sonrasını gösterir', async () => {
  const docker = await startFakeDocker(dev.flatMap((s) => s.containers));
  process.env.DOCKER_HOST = docker.host;
  const base = docker.host.replace('tcp', 'http');
  try {
    const restart = async (name: string) =>
      (await fetch(`${base}/containers/${name}/restart`, { method: 'POST' })).status;
    assert.equal(await restart('thumbnail-worker'), 204);
    assert.equal(await restart('dns-filter'), 204);
    assert.equal(await restart('yok'), 404);
    assert.deepEqual(docker.restarts, ['thumbnail-worker', 'dns-filter']);
    assert.equal((await inspectContainer('thumbnail-worker')).state, 'running');
    assert.equal((await inspectContainer('dns-filter')).state, 'exited');
    const after = await readLogs('thumbnail-worker', new Date(Date.now() - 60_000));
    assert.deepEqual(after.map((l) => l.text), ['INFO  worker started', 'INFO  worker queue depth=3']);

    const events = await (await fetch(`${base}/events`)).text();
    assert.deepEqual(
      events.trim().split('\n').map((l) => JSON.parse(l).Actor.Attributes.name),
      ['staging-web'],
    );
  } finally {
    await docker.close();
  }
});

test('puanlama yanlış kanıtı bulunmuş saymaz, yansıyan hatayı yanlış alarm saymaz', () => {
  const ids = ['disk-full', 'oom', 'db-upgrade-cascade', 'bot-scan', 'one-shot-job'];
  const s = score(
    dev.filter((x) => ids.includes(x.id)),
    [
      { container: 'orders-db', quotes: ['ERROR: No space left on device'] },
      { container: 'thumbnail-worker', quotes: ['INFO  worker queue depth=3'] },
      { container: 'shop-api', quotes: ['ECONNREFUSED'] },
      { container: 'blog-web', quotes: ['404'] },
    ],
  );
  assert.deepEqual(
    [s.faults, s.flagged, s.found, s.clean, s.falseAlarms, s.misses, s.falseAlarmIds],
    [3, 2, 1, 2, 1, ['oom', 'db-upgrade-cascade'], ['bot-scan']],
  );
});
