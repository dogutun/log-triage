import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { dev } from '../evals/dev.ts';
import { startFakeDocker } from '../evals/fake-docker.ts';

test('MCP sunucusu: tool listesi, durum, özet, log okuma ve hatalar', async (t) => {
  const docker = await startFakeDocker(dev.flatMap((s) => s.containers));
  t.after(() => docker.close());
  const child = spawn(process.execPath, ['src/mcp.ts'], {
    env: { ...process.env, DOCKER_HOST: docker.host },
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  t.after(() => child.kill());

  const replies = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const send = (message: object) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
  let id = 0;
  const call = async (method: string, params: object) => {
    send({ id: ++id, method, params });
    return JSON.parse(String((await replies.next()).value)).result;
  };
  const tool = async (name: string, args: object): Promise<{ text: string; isError: boolean }> => {
    const result = await call('tools/call', { name, arguments: args });
    return { text: result.content[0].text, isError: result.isError === true };
  };

  await call('initialize', {
    protocolVersion: '2025-11-25',
    capabilities: {},
    clientInfo: { name: 'test', version: '0' },
  });
  send({ method: 'notifications/initialized' });

  const { tools } = await call('tools/list', {});
  assert.deepEqual(
    tools.map((x: { name: string }) => x.name),
    ['list_containers', 'container_status', 'summarize_logs', 'read_logs'],
  );

  assert.match((await tool('list_containers', {})).text, /^thumbnail-worker \| .* \| exited \|/m);

  const status = (await tool('container_status', { container: 'orders-db' })).text;
  assert.match(status, /envNames=POSTGRES_PASSWORD, POSTGRES_DB/);
  assert.doesNotMatch(status, /ornek-parola/);

  assert.match((await tool('summarize_logs', { container: 'orders-db' })).text, /^6x \| .*No space left on device$/m);

  const logs = (await tool('read_logs', { container: 'orders-db', contains: 'no SPACE left', limit: 2 })).text;
  assert.match(logs, /^6 matching lines, showing the last 2\.\n/);
  assert.equal(logs.split('\n').length, 3);
  const older = await tool('read_logs', { container: 'orders-db', contains: 'no space', until_minutes: 50 });
  assert.match(older.text, /^3 matching lines/);

  assert.equal((await tool('container_status', { container: 'yok' })).isError, true);
  assert.equal((await tool('read_logs', { container: '../info' })).isError, true);
  assert.equal((await tool('read_logs', { container: 'orders-db', limit: 9999 })).isError, true);
});
