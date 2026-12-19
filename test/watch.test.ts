import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, test } from 'node:test';
import { startFakeDocker, type Fixture } from '../evals/fake-docker.ts';
import { validGroups } from '../src/correlate.ts';
import { activeIncidents, claimRestart, containerRow, openIncident, runsOf, setContainer } from '../src/db.ts';
import { inspectContainer, listenStops } from '../src/docker.ts';
import { stoppedByUser } from '../src/restart.ts';
import { triage, type Finding } from '../src/triage.ts';
import { newlyBroken, nextAt, record, scan, stillLogged } from '../src/watch.ts';

const HOUR = 60 * 60_000;
const T0 = Date.parse('2026-01-05T07:00:00Z');

const finding: Finding = {
  severity: 'critical',
  title: { tr: 'a', en: 'a' },
  explanation: { tr: 'a', en: 'a' },
  suggestion: { tr: 'a', en: 'a' },
  evidence: ['kanıt satırı'],
  compose_suggestion: null,
};
const bad = (restart: 'fixed' | 'persists' | null = null) => ({ container: 'web', findings: [finding], restart, restartSkipped: null });
const clean = { container: 'web', findings: [], restart: null, restartSkipped: null };

beforeEach(() => {
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'log-triage-test-'));
});

test('aynı arızada tek restart, 24 saat sorunsuz çalışınca hak yenilenir', () => {
  // Pazartesi: çöktü, restart düzeltti
  assert.ok(claimRestart('web', T0));
  assert.ok(record(bad('fixed'), T0), 'yeni olay bildirilir');
  assert.equal(openIncident('web')!.restart_outcome, 'fixed');
  assert.equal(activeIncidents().length, 0, 'düzelen sorun açık görünmez');

  // 20 dakika sonra aynı arıza: hak yok, restart çözmemiş sayılır, yeniden bildirilir
  assert.equal(claimRestart('web', T0 + HOUR / 3), false);
  assert.ok(record(bad(), T0 + HOUR / 3));
  assert.equal(openIncident('web')!.restart_outcome, 'persists');
  assert.equal(record(bad(), T0 + HOUR / 2), null, 'süren sorun her seferinde bildirilmez');

  // Temiz tarama erken gelirse olay açık kalır, 24 saat dolunca kapanır
  record(clean, T0 + 10 * HOUR);
  assert.ok(openIncident('web'));
  assert.equal(claimRestart('web', T0 + 10 * HOUR), false);
  record(clean, T0 + 25 * HOUR);
  assert.equal(openIncident('web'), null);

  // Sonraki bozulma yeni olay, yeni hak
  assert.ok(claimRestart('web', T0 + 72 * HOUR));
});

const fixture = (name: string, state: Fixture['state'], extra: Partial<Fixture> = {}): Fixture => ({
  name,
  image: 'x',
  label: 'clean',
  state,
  lines: [[30, 'son satır']],
  ...extra,
});

test('durum kontrolü yalnız yeni bozulanı seçer', async (t) => {
  const docker = await startFakeDocker([
    fixture('ok', {}),
    fixture('job', { status: 'exited', exitCode: 0 }),
    fixture('crashed', { status: 'exited', exitCode: 1 }),
    fixture('sick', { health: 'unhealthy' }),
    fixture('loop', { status: 'restarting', exitCode: 1 }),
    fixture('stopped', { status: 'exited', exitCode: 143 }, { stoppedByUser: true }),
    fixture('ignored', { status: 'exited', exitCode: 1 }, { ignore: true }),
  ]);
  t.after(() => docker.close());
  process.env.DOCKER_HOST = docker.host;

  await listenStops(new Date(0), (name, at) => setContainer(name, { stopped_at: at }));
  assert.ok(stoppedByUser(await inspectContainer('stopped')));
  assert.ok(!stoppedByUser(await inspectContainer('crashed')));
  assert.deepEqual(await newlyBroken(), ['crashed', 'sick', 'loop']);

  // İncelenmiş durum tekrar seçilmez
  const { finishedAt } = await inspectContainer('crashed');
  setContainer('crashed', { seen_state: `exited|1|none|${finishedAt}`, triaged_at: Date.now() });
  setContainer('loop', { seen_state: 'restarting', triaged_at: Date.now() });
  assert.deepEqual(await newlyBroken(), ['sick']);

  // Aynı container yeniden çökerse bekleme süresinden sonra yine seçilir
  setContainer('crashed', { seen_state: 'exited|1|none|2020-01-01T00:00:00Z', triaged_at: Date.now() - 60_000 });
  assert.deepEqual(await newlyBroken(), ['sick']);
  assert.deepEqual(await newlyBroken(Date.now() + 15 * 60_000), ['crashed', 'sick']);

  // Modele ulaşılamadıysa günlük tarama beklenmez, bir saat sonra yeniden denenir
  setContainer('crashed', { seen_state: 'failed', triaged_at: Date.now() });
  assert.deepEqual(await newlyBroken(Date.now() + 15 * 60_000), ['sick']);
  assert.deepEqual(await newlyBroken(Date.now() + HOUR + 1_000), ['crashed', 'sick']);
});

test('durumundan bozuk bulunan container 10 dakika sağlam kalınca düzelmiş sayılır, logdan bulunan sayılmaz', async (t) => {
  const docker = await startFakeDocker([
    fixture('web', { health: 'healthy' }, { lines: [[30 * 60, 'ready']] }), // az log yazar, 24 saatlik pencere boş
    fixture('logs', { health: 'healthy' }),
    fixture('stopped', { status: 'exited', exitCode: 143 }, { stoppedByUser: true }),
  ]);
  t.after(() => docker.close());
  process.env.DOCKER_HOST = docker.host;
  await listenStops(new Date(0), (name, at) => setContainer(name, { stopped_at: at }));
  const now = Date.now();
  for (const container of ['web', 'logs', 'stopped']) record({ ...bad(), container }, now);
  const sick = 'running|0|unhealthy|';
  for (const name of ['web', 'stopped']) setContainer(name, { seen_state: sick, triaged_at: now });
  const active = () => activeIncidents().map((i) => i.container);

  assert.deepEqual(await newlyBroken(now + HOUR / 30), []);
  assert.equal(containerRow('web').seen_state, sick, 'iki dakikalık düzelme yetmez, hemen bozulursa aynı sorun sürüyordur');
  assert.deepEqual(active(), ['web', 'logs', 'stopped']);

  assert.deepEqual(await newlyBroken(now + HOUR / 5), []);
  assert.equal(containerRow('web').seen_state, null, 'yeniden bozulursa incelenir');
  assert.deepEqual(active(), ['logs', 'stopped'], 'logdan bulunan ve kullanıcının durdurduğu container düzelmiş sayılmaz');

  const result = await triage('web', { model: 'model çağrılmaz' });
  assert.deepEqual(result.findings, [], 'düzelen olayda boş log hata değildir');
  assert.ok(openIncident('web'), 'olay 24 saat dolmadan kapanmaz');
});

test('restart edilip hemen çöken container kullanıcı durdurmuş sayılmaz', async (t) => {
  const docker = await startFakeDocker([
    fixture('web', { status: 'exited', exitCode: 1 }, { afterRestart: { state: { status: 'exited', exitCode: 1 }, lines: ['yine çöktü'] } }),
  ]);
  t.after(() => docker.close());
  process.env.DOCKER_HOST = docker.host;
  setContainer('web', { stopped_at: Date.now() - 1 }); // "docker restart" da stop event'i üretir
  await new Promise((done) => setTimeout(done, 5));
  await fetch(`${docker.host.replace('tcp', 'http')}/containers/web/restart`, { method: 'POST' });
  assert.ok(!stoppedByUser(await inspectContainer('web')));
});

test('kanıt satırları yazılmaya devam eden sorun agent\'ın sözüyle kapanmaz', async (t) => {
  const dropped = (n: number) => `[${n}] Dropping UDP msg, len:289, chksum:${n}ab, error:AddressQuery`;
  const docker = await startFakeDocker([
    fixture('web', {}, { lines: [[90, dropped(1)], [80, 'sync failed: 115 paths'], [50, 'sync finished'], [20, dropped(2)], [5, 'sync finished']] }),
  ]);
  t.after(() => docker.close());
  process.env.DOCKER_HOST = docker.host;
  const found = (...evidence: string[]) => ({ ...finding, evidence });
  const goesOn = found(dropped(1));
  const once = found('sync failed: 115 paths', 'sync finished'); // olağan satır sürüyor, hata satırı sürmüyor
  record({ ...bad(), findings: [goesOn, once, found()] }, Date.now() - HOUR);
  assert.deepEqual(await stillLogged(openIncident('web')!), [goesOn]);
});

test('logu boş gelen container\'ın açık sorunu düzelmiş sayılmaz', async (t) => {
  // Son satırı 30 saat önce: 24 saatlik pencerede log boştur, container ise o günden beri çalışıyordur
  const docker = await startFakeDocker(['web', 'old', 'quiet'].map((name) => fixture(name, {}, { lines: [[30 * 60, 'ready']] })));
  t.after(() => docker.close());
  process.env.DOCKER_HOST = docker.host;
  record(bad(), Date.now() - HOUR);
  record({ ...bad(), container: 'old' }, Date.now() - 25 * HOUR);
  await scan('model çağrılmaz');
  assert.equal(openIncident('web')?.active, true);
  assert.match(runsOf('web')[0]!.error!, /Log boş geldi/);
  assert.notEqual(openIncident('old')?.active, true, 'bulunduğu satırlar artık 24 saatten eskiyse log gerçekten boş olabilir');
  assert.equal(runsOf('quiet').length, 0, 'hiç log yazmayan container hata vermez');
});

test('container ayarı kısmi güncellemede korunur', () => {
  setContainer('web', { mode: 'restart' });
  setContainer('web', { stopped_at: 5 });
  assert.deepEqual({ ...containerRow('web') }, { mode: 'restart', seen_state: null, triaged_at: null, stopped_at: 5 });
  assert.equal(containerRow('yok').mode, 'report');
});

test('ortak neden grupları: uydurma ad, kendine bağlama ve çift kullanım atılır', () => {
  const reason = { tr: 'a', en: 'a' };
  assert.deepEqual(
    validGroups(
      [
        { root: 'db', affected: ['api', 'db', 'uydurma', 'api'], reason },
        { root: 'api', affected: ['web'], reason },
        { root: 'yok', affected: ['web'], reason },
        { root: 'web', affected: ['api'], reason },
      ],
      ['db', 'api', 'web'],
    ),
    [{ root: 'db', affected: ['api'], reason }],
  );
});

test('bir sonraki tarama saati', () => {
  const at = (h: number, m: number) => new Date(2026, 0, 5, h, m);
  assert.deepEqual(nextAt('07:00', at(6, 59)), at(7, 0));
  assert.deepEqual(nextAt('07:00', at(7, 0)), new Date(2026, 0, 6, 7, 0));
  assert.throws(() => nextAt('7:00'));
  assert.throws(() => nextAt('24:00'));
});

test('event akışı yarıda koparsa program çökmez, hata çağırana döner', async (t) => {
  const server = createServer((_, res) => {
    res.write('\n');
    setTimeout(() => res.destroy(), 20);
  }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => server.close());
  process.env.DOCKER_HOST = `tcp://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await assert.rejects(listenStops(new Date(0), () => {}), /aborted/);
});
