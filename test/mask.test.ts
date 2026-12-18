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
    ['parola=hunter2', 'hunter2'],
    ['Şifre: hunter2', 'hunter2'],
    ['GET https://tracker.example.com/announce?passkey=hunter2&port=1', 'hunter2'],
    ['/download.php?id=5&torrent_pass=hunter2', 'hunter2'],
    ['https://tracker.example.com/announce/0a1b2c3d4e5f60718293a4b5c6d7e8f9 timed out', '0a1b2c3d'],
    ['https://tracker.example.com/0a1b2c3d4e5f60718293a4b5c6d7e8f9/announce timed out', '0a1b2c3d'],
    ['GET https://tracker.example.com/rss/download/52.0a1b2c3d4e5f60718293a4b5c6d7e8f9 500', '0a1b2c3d'],
    [fake('POST https://api.telegram.org/bot', '123456789:AAEabcdefghijklmnopqrstuvwxyz12345/sendMessage'), 'AAEabc'],
    [fake('telegram token 123456789:', 'AAEabcdefghijklmnopqrstuvwxyz12345 rejected'), 'AAEabc'],
    ['POST /api/webhook/ab12cd34ef56ab12cd34ef56 200', 'ab12cd34'],
    ['POST https://discord.example.com/api/webhooks/123456789012345678/AbCdEfGhIjKlMnOpQrStUvWx 404', 'AbCdEf'],
    ['POST https://office.example.com/webhook/0a1b2c3d-1111@2222/IncomingWebhook/feedbeeffeedbeeffeedbeeffeedbeef/3333 400', 'feedbeef'],
    ['POST https://flow.example.com/invoke?api-version=1&sig=hunter2&x=1', 'hunter2'],
    [fake('POST https://hooks.slack.com/', 'services/T000/B000/hunter2hunter2'), 'hunter2'],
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
    'parola hatalı, giriş reddedildi',
    'POST /webhook/orders-created 500',
    'worker 12345:shutdown-complete, lag 1700000000:ok',
    'GET /download/report-2026.pdf 404',
    'announce to https://tracker.example.com/announce failed: connection refused',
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
