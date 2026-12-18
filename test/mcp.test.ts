import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createInterface } from 'node:readline';
import { test } from 'node:test';

test('MCP sunucusu container listesini Docker API üzerinden verir', async (t) => {
  const docker = http.createServer((req, res) => {
    assert.equal(req.url, '/containers/json?all=1');
    res.end(JSON.stringify([{ Names: ['/web'], Image: 'nginx:1', State: 'exited', Status: 'Exited (1)' }]));
  });
  await new Promise<void>((done) => docker.listen(0, '127.0.0.1', done));
  t.after(() => docker.close());

  const child = spawn(process.execPath, ['src/mcp.ts'], {
    env: { ...process.env, DOCKER_HOST: `tcp://127.0.0.1:${(docker.address() as AddressInfo).port}` },
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  t.after(() => child.kill());

  const replies = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const send = (message: object) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
  const call = async (id: number, method: string, params: object) => {
    send({ id, method, params });
    return JSON.parse(String((await replies.next()).value)).result;
  };

  await call(1, 'initialize', {
    protocolVersion: '2025-11-25',
    capabilities: {},
    clientInfo: { name: 'test', version: '0' },
  });
  send({ method: 'notifications/initialized' });

  const { tools } = await call(2, 'tools/list', {});
  assert.deepEqual(tools.map((x: { name: string }) => x.name), ['list_containers']);

  const result = await call(3, 'tools/call', { name: 'list_containers', arguments: {} });
  assert.deepEqual(JSON.parse(result.content[0].text), [
    { name: 'web', image: 'nginx:1', state: 'exited', status: 'Exited (1)' },
  ]);
});
