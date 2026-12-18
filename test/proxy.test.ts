import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { test } from 'node:test';

const noDocker = spawnSync('docker', ['info']).status !== 0 && 'Docker yok ya da erişilemiyor';

test('docker-proxy yalnız okuma ve restart isteklerini geçirir', { skip: noDocker }, async (t) => {
  // Kapının arkasında gerçek Docker değil, gelen isteği kaydeden bir soket var
  const reached: string[] = [];
  const dir = mkdtempSync(join(tmpdir(), 'log-triage-proxy-'));
  const socket = join(dir, 'docker.sock');
  const docker = createServer((req, res) => {
    reached.push(`${req.method} ${req.url}`);
    res.end('{}');
  }).listen(socket);
  await new Promise((resolve) => docker.once('listening', resolve));
  chmodSync(socket, 0o666);
  t.after(() => docker.close());

  const proxyDir = join(dir, 'proxy');
  mkdirSync(proxyDir);
  chmodSync(proxyDir, 0o777);
  const socketPath = join(proxyDir, 'docker.sock');

  // Ayarlar compose.yaml'daki docker-proxy ile aynı
  const id = execFileSync('docker', [
    ...['run', '--rm', '-d', '--network', 'none', '--read-only', '--tmpfs', '/tmp'],
    ...['--cap-drop', 'ALL', '--cap-add', 'SETGID', '--cap-add', 'SETUID', '--label', 'log-triage.ignore=true'],
    ...['-v', `${proxyDir}:/run/proxy`, '-v', `${socket}:/var/run/docker.sock:ro`, '-v', `${join(import.meta.dirname, '../docker-proxy.conf')}:/etc/nginx/nginx.conf:ro`],
    ...['--entrypoint', 'nginx', 'nginx:1.30-alpine', '-g', 'daemon off;'],
  ]).toString().trim();
  t.after(() => {
    execFileSync('docker', ['rm', '-f', id]);
    rmSync(dir, { recursive: true, force: true });
  });

  const call = (method: string, path: string) =>
    new Promise<number>((resolve, reject) => {
      const req = request({ socketPath, method, path }, (res) => {
        res.resume().on('end', () => resolve(res.statusCode!));
      });
      req.on('error', reject).end();
    });
  for (let i = 0; i < 50 && (await call('GET', '/').catch(() => 0)) === 0; i++) await sleep(100);

  const allowed = [
    'GET /containers/json?all=1',
    'GET /containers/web-1.a_b/json',
    'GET /containers/web/logs?stdout=1&since=5&tail=10',
    'GET /events?since=1&filters=%7B%22event%22%3A%5B%22stop%22%5D%7D',
    'POST /containers/web/restart',
  ];
  for (const line of allowed) {
    const [method, path] = line.split(' ') as [string, string];
    assert.equal(await call(method, path), 200, line);
  }
  assert.deepEqual(reached, allowed, 'sorgu bozulmadan iletilir');

  const denied = [
    'POST /containers/create',
    'POST /containers/create?name=/restart',
    'POST /containers/create/../restart',
    'POST /containers/create%2f..%2frestart',
    'POST /containers/x/../create',
    'POST /containers/web/stop',
    'POST /containers/web/kill',
    'POST /containers/web/exec',
    'POST /containers/web/json',
    'POST /containers/prune',
    'PUT /containers/web/archive?path=/',
    'DELETE /containers/web',
    'DELETE /containers/web/json',
    'GET /containers/web/archive?path=/etc/shadow',
    'GET /containers/web/export',
    'GET /containers/web/restart',
    'GET /images/json',
    'GET /secrets',
    'GET /info',
    'POST /v1.50/containers/web/restart',
    'POST /containers/web/restart%0a',
    'GET /containers/web/json%0a',
    'GET /events%0a?since=1',
    'POST /images/create?fromImage=x',
    'POST /build',
  ];
  for (const line of denied) {
    const [method, path] = line.split(' ') as [string, string];
    assert.equal(await call(method, path), 403, line);
  }
  assert.equal(reached.length, allowed.length, 'reddedilen hiçbir istek sokete ulaşmaz');
});
