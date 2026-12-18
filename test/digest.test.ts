import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dev } from '../evals/dev.ts';
import { startFakeDocker } from '../evals/fake-docker.ts';
import { digest, template } from '../src/digest.ts';
import { describeContainer, inspectContainer, readLogs, type LogLine } from '../src/docker.ts';

test('kalıp: kimlikler birleşir, HTTP hatası başarılı istekten ayrılır', () => {
  const same = (a: string, b: string) => assert.equal(template(a), template(b));
  same('job id=12 done in 40ms', 'job id=9931 done in 7ms');
  same('user 3f2a9c1e-77b1-4c1d-9a55-0c8f3f1e2d11 ok', 'user 00000000-1111-2222-3333-444444444444 ok');
  same('1.2.3.4 "GET /a HTTP/1.1" 200 12', '5.6.7.8 "GET /b/c HTTP/1.1" 304 9');
  same('"GET /a HTTP/1.1" 502 1', '"GET /a HTTP/1.1" 504 7');
  assert.notEqual(template('"GET /a HTTP/1.1" 200 12'), template('"GET /a HTTP/1.1" 502 12'));
  assert.notEqual(template('{"msg":"GET /a 200"}'), template('{"msg":"GET /a 503"}'));
});

test('özet geliştirme setindeki hiçbir kanıtı kaybetmez ve logu küçültür', async () => {
  const all = dev.flatMap((s) => s.containers);
  const docker = await startFakeDocker(all);
  process.env.DOCKER_HOST = docker.host;
  let raw = 0;
  let small = 0;
  try {
    for (const c of all) {
      const lines = await readLogs(c.name, new Date(Date.now() - 24 * 60 * 60_000));
      const summary = digest(lines);
      raw += lines.reduce((n, l) => n + l.text.length, 0);
      small += summary.length;
      const status = describeContainer(await inspectContainer(c.name));
      for (const e of c.evidence ?? []) assert.ok(summary.includes(e) || status.includes(e), `${c.name}: ${e}`);
    }
  } finally {
    await docker.close();
  }
  assert.ok(small < raw / 5, `ham ${raw}, özet ${small}`);
});

test('özet sessizliği gösterir, sığmayınca uyarıyı atmaz', () => {
  const start = Date.parse('2026-01-01T00:00:00Z');
  const line = (min: number, text: string): LogLine => ({
    time: new Date(start + min * 60_000).toISOString(),
    stream: 'stdout',
    text,
  });
  const words = (n: number) => [...String(n)].map((d) => 'abcdefghij'[Number(d)]).join('');
  const lines = Array.from({ length: 300 }, (_, i) => line(i * 2, `step ${words(i)} finished`));
  lines.push(line(600, 'disk error on volume'));
  const out = digest(lines, new Date(start + 900 * 60_000));
  assert.match(out, /Last line was 300 min ago\. Typical gap between lines: 2\.0 min/);
  assert.match(out, /1x \| .* \| disk error on volume/);
  assert.match(out, /221 more patterns not shown, 221 lines/);
  assert.equal(digest([]), 'No log lines in this window.');
});
