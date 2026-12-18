import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mask, maskLines } from '../src/mask.ts';

// Örnek anahtarlar parça parça yazıldı ki sır tarayıcıları bu dosyada alarm vermesin
const fake = (...parts: string[]) => parts.join('');

test('sırlar maskelenir', () => {
  const secrets: [line: string, secret: string][] = [
    ['connecting to postgres://app:hunter2@db:5432/shop', 'hunter2'],
    ['cloning https://tokenvalue@git.example.com/a.git', 'tokenvalue'],
    ['SMTP_PASSWORD=hunter2 SMTP_PORT=587', 'hunter2'],
    ['{"user":"a","password":"hunter2","ms":4}', 'hunter2'],
    ['{"body":"{\\"api_key\\":\\"hunter2\\"}"}', 'hunter2'],
    ["config: { clientSecret: 'hunter two' }", 'hunter two'],
    ['password: "hunter two"', 'hunter two'],
    ['GET /cb?access_token=hunter2&state=1', 'hunter2'],
    ['Authorization: Bearer hunter2hunter2', 'hunter2'],
    ['authorization: Basic aHVudGVyMg==', 'aHVudGVyMg'],
    ['using bearer hunter2hunter2 for upstream', 'hunter2'],
    ['Cookie: sid=hunter2; theme=dark; csrf=hunter3', 'hunter3'],
    [fake('key sk-', 'ant-api03-abcdefghijklmnop loaded'), 'abcdefghijklmnop'],
    [fake('push with gh', 'p_abcdefghijklmnopqrst'), 'abcdefghijklmnopqrst'],
    [fake('aws AKIA', 'ABCDEFGHIJKLMNOP'), 'ABCDEFGHIJKLMNOP'],
    [fake('jwt eyJ', 'hbGciOi.eyJzdWIi.c2lnbmF0dXJl ok'), 'eyJzdWIi'],
    ['mail sent to ayse.yilmaz@example.com', 'ayse.yilmaz'],
  ];
  for (const [line, secret] of secrets) {
    const out = mask(line);
    assert.ok(!out.includes(secret), `sızdı: ${out}`);
    assert.ok(out.includes('***'), out);
  }
});

test('teşhis için gereken metin bozulmaz', () => {
  for (const line of [
    'FATAL:  password authentication failed for user "app"',
    'Error: Missing required environment variable: SMTP_HOST',
    'connect ECONNREFUSED 198.51.100.20:5432',
    'level=fatal msg="listen udp 0.0.0.0:53: bind: address already in use"',
    'npm warn deprecated lodash@4.17.21: use native',
    "EACCES: permission denied, open '/data/notes.db-wal'",
    'token expired, please log in again',
  ]) {
    assert.equal(mask(line), line);
  }
  assert.equal(mask('GET /cb?access_token=x1&state=1'), 'GET /cb?access_token=***&state=1');
});

test('çok satırlı özel anahtar kapatılır', () => {
  const begin = fake('-----BEGIN RSA ', 'PRIVATE KEY-----');
  const end = fake('-----END RSA ', 'PRIVATE KEY-----');
  assert.deepEqual(maskLines(['a', begin, 'MIIEow', end, 'b']), [
    'a',
    '*** (private key)',
    '*** (private key)',
    '*** (private key)',
    'b',
  ]);
});

test('kötü niyetli uzun satır maskelemeyi kilitlemez', () => {
  const start = performance.now();
  for (const unit of ['a', 'password', 'a:', 'http://', 'a.a@', 'eyJa.', '"', 'cookie'])
    mask(unit.repeat(Math.ceil(64_000 / unit.length)));
  assert.ok(performance.now() - start < 2000, `${performance.now() - start} ms`);
});
