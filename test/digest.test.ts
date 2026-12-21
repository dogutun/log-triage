import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dev } from '../evals/dev.ts';
import { startFakeDocker } from '../evals/fake-docker.ts';
import { digest, template } from '../src/digest.ts';
import { describeContainer, inspectContainer, MAX_LINES, readLogs, type LogLine } from '../src/docker.ts';

test('kalıp: kimlikler birleşir, HTTP hatası başarılı istekten ayrılır', () => {
  const same = (a: string, b: string) => assert.equal(template(a), template(b));
  same('job id=12 done in 40ms', 'job id=9931 done in 7ms');
  same('user 3f2a9c1e-77b1-4c1d-9a55-0c8f3f1e2d11 ok', 'user 00000000-1111-2222-3333-444444444444 ok');
  same('1.2.3.4 "GET /a HTTP/1.1" 200 12', '5.6.7.8 "GET /b/c HTTP/1.1" 304 9');
  same('"GET /a HTTP/1.1" 502 1', '"GET /a HTTP/1.1" 504 7');
  assert.notEqual(template('"GET /a HTTP/1.1" 200 12'), template('"GET /a HTTP/1.1" 502 12'));
  assert.notEqual(template('job 3 finished exit=0'), template('job 4 finished exit=2'));
  same('job 3 finished exit=2', 'job 14 finished exit=2');
  assert.notEqual(template('{"msg":"GET /a 200"}'), template('{"msg":"GET /a 503"}'));
});

test('özet geliştirme setindeki hiçbir arızanın kanıtını kaybetmez ve logu küçültür', async () => {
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
      if (c.evidence) assert.ok(c.evidence.some((e) => summary.includes(e) || status.includes(e)), c.name);
    }
  } finally {
    await docker.close();
  }
  assert.ok(small < raw / 5, `ham ${raw}, özet ${small}`);
});

test('sınırda kesilen log agent\'a söylenir', async () => {
  const log = (name: string, count: number) => ({
    name,
    image: 'chatty:1',
    label: 'fault' as const,
    lines: Array.from({ length: count }, (_, i): [number, string] => [
      (count - i) / 100,
      i > count - 50 ? `disk error ${i}` : i % 500 < 10 && i >= 500 ? `trace frame ${i}` : `sync failed, attempt ${i}`,
    ]),
  });
  const docker = await startFakeDocker([log('cut', MAX_LINES + 50), log('whole', 500)]);
  process.env.DOCKER_HOST = docker.host;
  try {
    const read = (name: string) => readLogs(name, new Date(Date.now() - 24 * 60 * 60_000));
    const cut = await read('cut');
    assert.equal(cut.length, MAX_LINES);
    assert.match(digest(cut), /Only the newest 100000 lines were read, the last 16\.7 hours/);
    assert.ok(!digest(cut).includes(cut[0]!.time.slice(0, 16).replace('T', ' ')), 'kesilme saati başlangıç sanılmasın');
    assert.match(digest(cut), /x \| unknown, log cut \| [^|]+ \| [^|]+ \| sync failed/);
    assert.match(digest(cut), /x \| unknown, log cut \| [^|]+ \| [^|]+ \| trace frame/, 'öbek öbek gelen satır da eskidir');
    assert.match(digest(cut), /^49x \| 2[^|]+ \| [^|]+ \| [^|]+ \| disk error/m, 'sonradan başlayan sorunun saati kesindir');
    assert.doesNotMatch(digest(await read('whole')), /Only the newest|unknown/);
  } finally {
    await docker.close();
  }
});

test('log dosyasındaki bozuk satır en yeni satırları gizlemez', async () => {
  const log = (name: string, corruptLine: number) => ({
    name,
    image: 'x',
    label: 'clean' as const,
    corruptLine,
    lines: Array.from({ length: 3000 }, (_, i): [number, string] => [3000 - i, `line ${i}`]), // dakikada bir, iki günden uzun
  });
  const docker = await startFakeDocker([log('before', 2500), log('inside', 700), log('last', 1)]);
  process.env.DOCKER_HOST = docker.host;
  try {
    const read = (name: string) => readLogs(name, new Date(Date.now() - 24 * 60 * 60_000));
    const before = await read('before');
    assert.equal(before.at(-1)!.text, 'line 2999');
    assert.ok(before.length >= 1439 && !before.cut, 'bozukluk pencereden eskiyse 24 saatin tamamı okunur');
    const inside = await read('inside');
    assert.equal(inside.at(-1)!.text, 'line 2999');
    assert.ok(inside.length > 350 && inside.cut, 'bozukluk pencerenin içindeyse sonrası okunur, kesildiği söylenir');
    assert.equal((await read('last')).at(-1)?.text, 'line 2998', 'son satır bozuksa okunabilen kısım kalır');
  } finally {
    await docker.close();
  }
});

test('özet değişen sayıların aralığını verir, IP ve saati ölçü saymaz', () => {
  const lines = [3, 9400, 5].map((depth, i): LogLine => ({
    time: `2026-01-01T00:0${i}:00.000Z`,
    stream: 'stdout',
    text: `12:0${i}:07 198.51.100.${i} depth=${depth} heap 4${i}% "ms":${i * 10}`,
  }));
  assert.match(digest(lines), /^3x \| .* \| 3\.\.9400, 40\.\.42, 0\.\.20 \| /m);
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
  assert.match(out, /Last line was 300 min ago\. Ordinary lines come every 2\.0 min, longest pause 2\.0 min\. The last one was 302 min ago, which is unusual/);
  assert.match(out, /1x \| .* \| disk error on volume/);
  assert.match(out, /221 more patterns not shown, 221 lines/);
  assert.equal(digest([]), 'No log lines in this window.');
});

test('özet kesilen hatayı ve olağan sessizliği kendisi hesaplar', () => {
  const now = Date.parse('2026-01-02T00:00:00Z');
  const line = (minutesAgo: number, text: string): LogLine => ({ time: new Date(now - minutesAgo * 60_000).toISOString(), stream: 'stdout', text });
  const every = (minutes: number[], text: string) => minutes.map((m) => line(m, text));
  const range = (from: number, to: number, step: number) => Array.from({ length: Math.round((from - to) / step) + 1 }, (_, i) => from - i * step);
  const show = (lines: LogLine[], running = true) => digest(lines, new Date(now), running);

  assert.match(show(every(range(85, 15, 0.5), 'WARN fetch failed')), /, 15 min ago, longest pause 0\.5 min, stopped \|/);
  assert.doesNotMatch(show(every(range(1300, 40, 60), 'WARN upload failed')), /stopped/, 'saatte bir gelen hata sürüyor');
  assert.doesNotMatch(show(every([900, 899.9, 899.8, 500, 499.9, 100, 99.9], 'ERROR mail dropped')), /stopped/, 'öbek öbek gelen hata sürüyor');
  assert.doesNotMatch(show(every([300, 299], 'ERROR oops')), /stopped/, 'iki örnekten sıklık çıkmaz');

  assert.match(show(every(range(300, 200, 1), 'WARN slow')), /only warnings and errors/);
  assert.match(show(every(range(177, 176, 0.02), 'GET /a 200')), /too close together/, 'ilk dakikanın hareketi olağan sıklık değildir');
  assert.match(show(every(range(1400, 310, 2), 'tick finished')), /310 min ago, which is unusual/);
  assert.match(show(every(range(1400, 20, 60), 'sync done')), /20 min ago, which is normal/);
  const trace = range(600, 200, 40).flatMap((m) => [line(m, 'ERROR crashed'), line(m, '    at main (app.js:1)')]);
  assert.match(show(trace), /only warnings and errors/, 'stack trace satırı olağan satır sayılmaz');
  assert.doesNotMatch(show(every(range(85, 15, 0.5), 'WARN fetch failed'), false), /stopped|quiet/, 'durmuş container için hüküm verilmez');
});
