import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { createServer, request, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, test } from 'node:test';
import { dev } from '../evals/dev.ts';
import { startFakeDocker } from '../evals/fake-docker.ts';
import { activeIncidents, addNote, containerRow, incidentById, notes, openIncident, updateIncident } from '../src/db.ts';
import { notify, webhookBody } from '../src/notify.ts';
import type { Finding } from '../src/triage.ts';
import { record } from '../src/watch.ts';
import { startWeb } from '../src/web.ts';

const finding: Finding = {
  severity: 'critical',
  title: { tr: 'Disk dolu', en: 'Disk full' },
  explanation: { tr: 'a', en: 'a' },
  suggestion: { tr: 'a', en: 'a' },
  evidence: ['<img src=x onerror=alert(1)>'],
  compose_suggestion: null,
};
const problem = (container: string) =>
  record({ container, findings: [finding], restart: null, restartSkipped: null }, Date.now())!;

beforeEach(() => {
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'log-triage-test-'));
});

test('panel: yabancı siteden erişim engeli, container seçimi, olay kapatma ve gürültü notu', async (t) => {
  const docker = await startFakeDocker(dev.flatMap((s) => s.containers));
  process.env.DOCKER_HOST = docker.host;
  const web = await startWeb({ model: 'x', host: '127.0.0.1', port: 0, hosts: ['panel.example'] });
  t.after(() => {
    web.close();
    docker.close();
  });
  const { port } = web.address() as AddressInfo;

  // fetch Host başlığını değiştirtmez, o yüzden node:http
  const call = (path: string, body?: unknown, headers: Record<string, string> = {}) =>
    new Promise<{ code: number; headers: IncomingHttpHeaders; data: any }>((resolve, reject) => {
      const req = request(
        {
          host: '127.0.0.1',
          port,
          path,
          method: body === undefined ? 'GET' : 'POST',
          headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...headers },
        },
        async (res) => {
          let text = '';
          for await (const chunk of res) text += chunk;
          const json = res.headers['content-type'] === 'application/json';
          resolve({ code: res.statusCode!, headers: res.headers, data: json ? JSON.parse(text) : text });
        },
      );
      req.on('error', reject).end(body === undefined ? undefined : JSON.stringify(body));
    });

  assert.equal((await call('/api/state', undefined, { host: 'evil.example' })).code, 403, 'DNS rebinding');
  assert.equal((await call('/api/state', undefined, { host: 'panel.example' })).code, 200, 'PANEL_HOSTS izni');
  const mode = '/api/containers/shop-db/mode';
  assert.equal((await call(mode, { mode: 'restart' }, { origin: 'http://evil.example' })).code, 403);
  assert.equal((await call(mode, { mode: 'restart' }, { 'content-type': 'text/plain' })).code, 415);
  assert.equal((await call(mode, { mode: 'sil' })).code, 400);
  assert.equal((await call('/api/containers/yok/mode', { mode: 'restart' })).code, 404);
  assert.equal(containerRow('shop-db').mode, 'report', 'geri çevrilen istekler ayarı değiştirmez');
  assert.equal((await call(mode, { mode: 'restart' }, { origin: `http://127.0.0.1:${port}` })).code, 200);
  assert.equal(containerRow('shop-db').mode, 'restart');

  const page = await call('/');
  assert.match(String(page.headers['content-security-policy']), /default-src 'none'; script-src 'self'/);
  assert.equal((await call('/../package.json')).code, 404);

  const first = problem('shop-db');
  const { data } = await call('/api/state');
  assert.equal(data.incidents[0].id, first.id);
  assert.equal((await call(`/api/incidents/${first.id}/close`, {})).code, 200);
  assert.equal(openIncident('shop-db'), null);

  const second = problem('shop-db');
  assert.notEqual(second.id, first.id, 'kapatılan olaydan sonra yeni olay açılır');
  await call(`/api/incidents/${second.id}/noise`, {});
  assert.deepEqual(notes('shop-db').map((n) => n.title.tr), ['Disk dolu']);
  assert.equal(notes('shop-api').length, 0);
  await call(`/api/notes/${notes()[0]!.id}/delete`, {});
  assert.equal(notes().length, 0);
  assert.equal((await call('/api/incidents/999/close', {})).code, 404);

  // Gürültü işaretini geri alma
  const noise = async (id: number) => (await call('/api/state')).data.history.find((i: { id: number }) => i.id === id).noise;
  await call(`/api/incidents/${second.id}/noise/undo`, {});
  assert.equal(openIncident('shop-db'), null, 'gürültü işareti olmayan kapalı olay açılmaz');
  const third = problem('shop-db');
  await call(`/api/incidents/${third.id}/noise`, {});
  assert.equal(await noise(third.id), true);
  assert.equal(activeIncidents().length, 0, 'gürültü denen olay açık sorun sayılmaz');
  assert.equal((await call(`/api/incidents/${third.id}/noise/undo`, {})).code, 200);
  assert.equal(await noise(third.id), false);
  assert.equal(notes().length, 0);
  assert.deepEqual(activeIncidents().map((i) => i.id), [third.id], 'olay önceki haliyle geri gelir');

  await call(`/api/incidents/${third.id}/noise`, {});
  const fourth = problem('shop-db');
  await call(`/api/incidents/${third.id}/noise/undo`, {});
  assert.equal(notes().length, 0);
  assert.deepEqual(activeIncidents().map((i) => i.id), [fourth.id], 'araya yeni olay girdiyse eskisi kapalı kalır');
  assert.equal((await call('/api/incidents/999/noise/undo', {})).code, 404);
});

test('takvim: gün listesinde kapanan ve gürültü sayılan olay da var, süren olay her gün görünür', async (t) => {
  const web = await startWeb({ model: 'x', host: '127.0.0.1', port: 0 });
  t.after(() => web.close());
  const url = `http://127.0.0.1:${(web.address() as AddressInfo).port}`;
  const get = async (path: string) => (await fetch(url + path)).json();
  const now = Date.now();
  const hoursAgo = (n: number) => now - n * 3_600_000;
  const seen = (container: string, at: number, severity: Finding['severity'] = 'critical') =>
    record({ container, findings: [{ ...finding, severity }], restart: null, restartSkipped: null }, at)!;

  const old = seen('old', hoursAgo(40 * 24));
  updateIncident(old.id, { active: false, closed_at: hoursAgo(39 * 24) });
  const closed = seen('closed', hoursAgo(73));
  updateIncident(closed.id, { active: false, closed_at: hoursAgo(50) });
  const noisy = seen('noisy', hoursAgo(72), 'warning');
  addNote('noisy', noisy.findings, noisy.id);
  updateIncident(noisy.id, { closed_at: hoursAgo(71) });
  const ongoing = seen('ongoing', hoursAgo(120));

  const between = async (from: number, to: number) =>
    ((await get(`/api/incidents/between/${from}/${to}`)) as { id: number; noise: boolean }[]).map((i) => [i.id, i.noise]);
  assert.deepEqual(await between(hoursAgo(80), hoursAgo(60)), [[noisy.id, true], [closed.id, false], [ongoing.id, false]]);
  assert.deepEqual(await between(hoursAgo(30), hoursAgo(10)), [[ongoing.id, false]], 'kapandığı gün sorunun görüldüğü gün sayılmaz');
  assert.equal((await fetch(`${url}/api/incidents/between/0/${now}`)).status, 400);

  const state = await get('/api/state');
  assert.deepEqual(state.incidents.map((i: { id: number }) => i.id), [ongoing.id], 'ana sayfada yalnız açık olaylar');
  const history = new Map(state.history.map((i: { id: number }) => [i.id, i]));
  assert.deepEqual(history.get(old.id), { id: old.id, from: old.opened_at, to: old.last_seen_at, critical: true, noise: false });
  assert.equal((history.get(noisy.id) as { critical: boolean }).critical, false);
  assert.ok((history.get(ongoing.id) as { to: number }).to >= now, 'süren olay bugüne kadar uzanır');
});

test('panel girişi: veri oturumsuz verilmez, çıkışta ve parola değişince oturum düşer', async (t) => {
  const start = async (password: string) => {
    const web = await startWeb({ model: 'x', host: '127.0.0.1', port: 0, password });
    t.after(() => web.close());
    const url = `http://127.0.0.1:${(web.address() as AddressInfo).port}`;
    return {
      get: (path: string, headers: Record<string, string> = {}) => fetch(url + path, { headers }),
      post: (path: string, body: unknown, headers: Record<string, string> = {}) =>
        fetch(url + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }),
    };
  };
  const panel = await start('gizli:parola');

  assert.equal((await panel.get('/')).status, 200, 'giriş sayfası açılır');
  const anonymous = await panel.get('/api/state');
  assert.equal(anonymous.status, 401);
  assert.equal(anonymous.headers.get('www-authenticate'), null, 'tarayıcı kendi giriş penceresini açmasın');
  assert.equal((await panel.get('/api/session')).status, 401);
  assert.equal((await panel.post('/api/scan', {})).status, 401);
  assert.equal((await panel.get('/api/state', { cookie: 'log_triage_session=uydurma' })).status, 401);

  for (const body of [{ password: 'gizli' }, { password: '' }, {}]) {
    const refused = await panel.post('/api/login', body);
    assert.equal(refused.status, 401);
    assert.equal(refused.headers.get('set-cookie'), null);
  }

  const login = async (headers = {}) => (await panel.post('/api/login', { password: 'gizli:parola' }, headers)).headers.get('set-cookie')!;
  const first = await login();
  assert.match(first, /; HttpOnly; SameSite=Strict$/);
  assert.match(await login({ 'x-forwarded-proto': 'https' }), /; Secure$/);
  const cookie = first.split(';')[0]!;
  const other = (await login()).split(';')[0]!;
  assert.deepEqual(await (await panel.get('/api/session', { cookie: `baska=1; ${cookie}` })).json(), { password: true });

  const restarted = await start('gizli:parola');
  assert.equal((await restarted.get('/api/session', { cookie })).status, 200, 'yeniden başlatma oturumu düşürmez');
  const changed = await start('yeni parola');
  assert.equal((await changed.get('/api/session', { cookie })).status, 401, 'parola değişince eski oturum geçmez');

  assert.equal((await panel.post('/api/logout', {}, { cookie })).status, 200);
  assert.equal((await panel.get('/api/session', { cookie })).status, 401, 'çıkıştan sonra eski çerez işe yaramaz');
  assert.equal((await panel.get('/api/session', { cookie: other })).status, 200, 'başka tarayıcının oturumu sürer');

  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 31 * 86_400_000 });
  assert.equal((await panel.get('/api/session', { cookie: other })).status, 401, 'oturum 30 gün sonra biter');
});

test('webhook: yeni sorun bir kez, ortak neden tek mesajda, alıcı bozuksa hata dışarı çıkmaz', async (t) => {
  const received: { auth?: string; body: any }[] = [];
  let status = 204;
  const receiver = createServer(async (req, res) => {
    let text = '';
    for await (const chunk of req) text += chunk;
    received.push({ auth: req.headers.authorization, body: JSON.parse(text) });
    res.writeHead(status).end();
  }).listen(0, '127.0.0.1');
  await new Promise((resolve) => receiver.once('listening', resolve));
  const url = `http://127.0.0.1:${(receiver.address() as AddressInfo).port}/gizli-anahtar`;
  process.env.WEBHOOK_URL = url;
  process.env.WEBHOOK_HEADER = 'Authorization: Bearer deneme';
  t.after(() => {
    receiver.close();
    delete process.env.WEBHOOK_URL;
    delete process.env.WEBHOOK_HEADER;
  });

  const db = problem('db').id;
  const api = problem('api').id;
  updateIncident(api, { root_id: db });
  await notify([incidentById(db)!, incidentById(api)!], activeIncidents());
  assert.equal(received.length, 1);
  assert.equal(received[0]!.auth, 'Bearer deneme');
  const sent = received[0]!.body;
  assert.deepEqual(Object.keys(sent).sort(), ['level', 'message', 'source', 'title']);
  assert.deepEqual([sent.source, sent.level, sent.title], ['log-triage', 'critical', 'db: Disk dolu']);
  assert.match(sent.message, /Buna bağlı: api/);
  updateIncident(db, { restart_outcome: 'fixed' });
  const fixed = webhookBody(incidentById(db)!, [], 'tr');
  assert.equal(fixed.level, 'info', 'düzelen sorun alarm değildir');
  assert.match(fixed.message, /Yeniden başlatıldı, düzeldi/);
  updateIncident(db, { restart_outcome: null });

  // Asıl neden eskiden bilinen bir sorunsa yeni etkilenen servis yine bildirilir
  await notify([incidentById(api)!], activeIncidents());
  assert.match(received[1]!.body.title, /^api: /);

  status = 500;
  const logged = t.mock.method(console, 'error', () => {});
  await notify([incidentById(db)!], activeIncidents());
  const message = String(logged.mock.calls[0]!.arguments[0]);
  assert.match(message, /HTTP 500/);
  assert.ok(!message.includes('gizli-anahtar'), 'webhook adresi loga yazılmaz');
});
