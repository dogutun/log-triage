import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { createServer, request, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, test } from 'node:test';
import { dev } from '../evals/dev.ts';
import { startFakeDocker } from '../evals/fake-docker.ts';
import { activeIncidents, containerRow, incidentById, notes, openIncident, updateIncident } from '../src/db.ts';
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
});

test('panel parolası: yanlış ve eksik parola 401 alır, doğru parola her adresten açar', async (t) => {
  const web = await startWeb({ model: 'x', host: '127.0.0.1', port: 0, password: 'gizli:parola' });
  t.after(() => web.close());
  const url = `http://127.0.0.1:${(web.address() as AddressInfo).port}`;
  const get = (path: string, password?: string) =>
    fetch(url + path, { headers: password === undefined ? {} : { authorization: `Basic ${Buffer.from(`kim:${password}`).toString('base64')}` } });

  const anonymous = await get('/api/evals');
  assert.equal(anonymous.status, 401);
  assert.match(anonymous.headers.get('www-authenticate')!, /^Basic/);
  assert.equal((await get('/')).status, 401, 'sayfanın kendisi de parolasız açılmaz');
  assert.equal((await get('/api/evals', 'gizli')).status, 401);
  assert.equal((await get('/api/evals', 'gizli:parola')).status, 200);

  const viaName = await new Promise<number>((resolve) =>
    request(url, { headers: { host: 'ev-sunucusu:8090', authorization: `Basic ${btoa('x:gizli:parola')}` } }, (res) => resolve(res.resume().statusCode!)).end(),
  );
  assert.equal(viaName, 200);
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
  assert.deepEqual([received[0]!.body.container, received[0]!.body.affected], ['db', ['api']]);
  assert.match(received[0]!.body.text, /Disk dolu/);
  const sent = received[0]!.body;
  assert.equal(sent.text, `${sent.title}\n${sent.message}`);
  assert.equal(sent.title, 'db: Disk dolu');
  assert.ok(sent.message && !sent.message.includes(sent.title), 'başlık gövdede yinelenmez');
  assert.equal(sent.level, 'critical');
  updateIncident(db, { restart_outcome: 'fixed' });
  assert.equal(webhookBody(incidentById(db)!, [], 'tr').level, 'info', 'düzelen sorun alarm değildir');
  updateIncident(db, { restart_outcome: null });

  // Asıl neden eskiden bilinen bir sorunsa yeni etkilenen servis yine bildirilir
  await notify([incidentById(api)!], activeIncidents());
  assert.equal(received[1]!.body.container, 'api');

  status = 500;
  const logged = t.mock.method(console, 'error', () => {});
  await notify([incidentById(db)!], activeIncidents());
  const message = String(logged.mock.calls[0]!.arguments[0]);
  assert.match(message, /HTTP 500/);
  assert.ok(!message.includes('gizli-anahtar'), 'webhook adresi loga yazılmaz');
});
