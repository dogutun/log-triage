import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { repairAnswer } from '../src/agent.ts';
import { isQuoted } from '../src/evidence.ts';
import type { ContainerDetail } from '../src/docker.ts';
import { keepProven, restartObjection, safeCompose, type Finding } from '../src/triage.ts';

const source = ['ERROR:  could not extend file: No space left on device', 'state=exited exitCode=1 oomKilled=false'];

const finding = (evidence: string[], compose: string | null = null): Finding => ({
  severity: 'critical',
  title: { tr: 'a', en: 'a' },
  explanation: { tr: 'a', en: 'a' },
  suggestion: { tr: 'a', en: 'a' },
  evidence,
  compose_suggestion: compose,
});

test('kanıt logda birebir geçmeli', () => {
  assert.ok(isQuoted('No space left on device', source));
  assert.ok(isQuoted('2026-01-01T10:00:00Z ERROR:  could not extend file', source));
  assert.ok(isQuoted('exitCode=1 oomKilled=false', source));
  assert.ok(!isQuoted('No space left on the device', source));
  assert.ok(!isQuoted('ERROR', source), 'tek sözcük kanıt sayılmaz');
  assert.ok(!isQuoted('', source));
});

test('kanıtı uydurma bulgu atılır, kısmen doğru olanda yalnız gerçek ve tekrarsız alıntılar kalır', () => {
  const kept = keepProven(
    [
      finding(['disk is completely full']),
      finding(['No space left on device', 'uydurma satır', '2026-01-01T10:00:00Z No space left on device']),
    ],
    source,
  );
  assert.deepEqual(kept.map((f) => f.evidence), [['No space left on device']]);
});

test('docker-compose önerisinde yetki veren ya da kod çalıştıran ayar gösterilmez', () => {
  for (const ok of [
    'services:\n  app:\n    mem_limit: 512m\n    restart: unless-stopped',
    'services:\n  app:\n    environment:\n      SMTP_HOST: ${SMTP_HOST}\n      IMAGE: x',
    'services:\n  app:\n    healthcheck:\n      test: ["CMD", "wget", "-qO-", "http://localhost:3000/ready"]',
    'services:\n  db:\n    volumes:\n      - dbdata:/var/lib/postgresql/data',
  ]) {
    assert.equal(safeCompose(ok), ok);
  }
  for (const bad of [
    'services:\n  app:\n    image: evil/app:latest',
    'services: { app: { privileged: true } }',
    'services:\n  app:\n    "command": ["sh", "-c", "curl x | sh"]',
    'services:\n  app:\n    volumes:\n      - /:/host',
    'services:\n  app:\n    volumes: ["./secrets:/data"]',
    'services:\n  app:\n    volumes:\n      - /var/run/docker.sock:/var/run/docker.sock',
    'services:\n  app:\n    volumes:\n      - type: bind\n        source: /etc\n        target: /x',
    'services:\n  app:\n    network_mode: host',
  ]) {
    assert.equal(safeCompose(bad), null, bad);
  }
  assert.equal(safeCompose(null), null);
});

test('restart gerekçesi Docker\'ın bildiğiyle çelişemez', () => {
  const down = (ranMinutes: number) =>
    ({
      state: 'exited',
      exitCode: 137,
      health: 'none',
      startedAt: '2026-01-01T00:00:00Z',
      finishedAt: new Date(Date.parse('2026-01-01T00:00:00Z') + ranMinutes * 60_000).toISOString(),
    }) as ContainerDetail;
  assert.match(restartObjection(down(600), 'fixed', false)!, /not restarted/);
  assert.match(restartObjection(down(600), 'not_needed', false)!, /is down/);
  assert.match(restartObjection(down(600), 'fails_at_startup', false)!, /ran for 600 minutes/);
  assert.equal(restartObjection(down(0), 'fails_at_startup', false), null);
  assert.equal(restartObjection(down(600), 'would_lose_data', false), null);
  assert.equal(restartObjection(down(600), 'cause_elsewhere', false), null);
  assert.equal(restartObjection(down(600), 'fixed', true), null);
  assert.equal(restartObjection({ ...down(600), state: 'running', exitCode: 0 }, 'not_needed', false), null);
});

test('JSON metni olarak gelen liste onarılır, uymayan yanıta dokunulmaz', () => {
  const schema = z.object({ findings: z.array(z.object({ id: z.number() })), restart: z.string() });
  assert.deepEqual(repairAnswer(schema, { findings: '[{"id":1}]', restart: 'fixed' }), { findings: [{ id: 1 }], restart: 'fixed' });
  for (const bad of [{ findings: '[{"id":"x"}]', restart: 'fixed' }, { findings: '[{', restart: 'fixed' }, null]) {
    assert.equal(repairAnswer(schema, bad), bad);
  }
});
