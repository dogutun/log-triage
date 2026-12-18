import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isQuoted, keepProven, safeCompose, type Finding } from '../src/triage.ts';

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
