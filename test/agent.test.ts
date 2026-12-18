import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { z } from 'zod';
import { AgentError, runAgent } from '../src/agent.ts';

test('yarıda kalan incelemenin trace\'i kaybolmaz', async (t) => {
  // Her isteği reddeden sahte model API'si: gerçek modele istek gitmez
  const api = createServer((_, res) => {
    res.writeHead(400, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'sahte hata' } }));
  });
  await new Promise<void>((done) => api.listen(0, '127.0.0.1', done));
  t.after(() => api.close());
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  process.env.ANTHROPIC_API_KEY = 'sahte';
  const failed = runAgent({
    system: 'test',
    prompt: 'log özeti burada',
    schema: z.object({ ok: z.boolean() }),
    tools: [],
    model: 'claude-haiku-5-5',
    maxTurns: 1,
    maxBudgetUsd: 0.01,
  });
  await assert.rejects(failed, (e) => {
    assert.ok(e instanceof AgentError);
    assert.match(e.message, /sahte hata/);
    assert.equal(e.trace.prompt, 'log özeti burada');
    assert.ok(e.trace.ms > 0);
    return true;
  });
});
