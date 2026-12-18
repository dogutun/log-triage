import type { Fixture } from './fake-docker.ts';
import { jsonApi, nginx, postgres, redis, scheduler, worker } from './routine.ts';

export type Scenario = { id: string; about: string; containers: Fixture[] };

// Aynı satırı verilen dakikalarda tekrarlar
const at = (minutes: number[], ...texts: string[]): [number, string][] =>
  minutes.flatMap((min) => texts.map((text): [number, string] => [min, text]));

// Geliştirme seti: prompt ve model seçimi yalnız bununla yapılır.
export const dev: Scenario[] = [
  // --- 10 arızalı ---
  {
    id: 'oom',
    about: 'Worker bellek sınırını aşıp öldürülmüş, logda hata yok',
    containers: [
      {
        name: 'thumbnail-worker',
        image: 'example/thumbnail-worker:3.2',
        label: 'fault',
        evidence: ['oomKilled=true'],
        state: { status: 'exited', exitCode: 137, oomKilled: true },
        memoryMb: 256,
        restartPolicy: 'no',
        routine: worker,
        routineUntilMin: 43,
        lines: [[42, 'INFO  worker processing batch id=8841 images=412']],
        afterRestart: { lines: ['INFO  worker started', 'INFO  worker queue depth=3'] },
      },
    ],
  },
  {
    id: 'disk-full',
    about: 'Veritabanı ayakta ama disk dolu, yazamıyor',
    containers: [
      {
        name: 'orders-db',
        image: 'postgres:17',
        label: 'fault',
        evidence: ['No space left on device'],
        mounts: ['/var/lib/postgresql/data'],
        env: ['POSTGRES_PASSWORD=ornek-parola-1', 'POSTGRES_DB=orders'],
        routine: postgres,
        everyMin: 5,
        lines: at(
          [95, 80, 61, 40, 22, 6],
          'ERROR:  could not extend file "base/16384/24713": No space left on device',
          'HINT:  Check free disk space.',
        ),
      },
    ],
  },
  {
    id: 'smtp-auth',
    about: 'Mail girişi reddediliyor, kuyruk büyüyor. Satırlar yalnız "warn" seviyesinde',
    containers: [
      {
        name: 'invoice-api',
        image: 'example/invoice-api:1.9',
        label: 'fault',
        evidence: ['EAUTH'],
        routine: jsonApi,
        lines: [300, 240, 180, 120, 60, 5].map((min, i): [number, string] => [
          min,
          `{"level":"warn","msg":"smtp login rejected, mail queued","code":"EAUTH","queued":${(i + 1) * 17}}`,
        ]),
      },
    ],
  },
  {
    id: 'cert-expired',
    about: 'Arkadaki servisin sertifikası dolmuş, istekler 502 dönüyor',
    containers: [
      {
        name: 'edge-proxy',
        image: 'nginx:1.29',
        label: 'fault',
        evidence: ['certificate has expired'],
        routine: nginx,
        lines: at(
          [130, 101, 77, 48, 19, 3],
          '[error] 31#31: *8123 upstream SSL certificate verify error: (10:certificate has expired) while SSL handshaking to upstream, server: shop.example.com',
          '203.0.113.44 - - "GET /checkout HTTP/1.1" 502 157',
        ),
      },
    ],
  },
  {
    id: 'missing-env',
    about: 'Zorunlu ortam değişkeni yok, container sürekli yeniden başlıyor',
    containers: [
      {
        name: 'newsletter',
        image: 'example/newsletter:0.8',
        label: 'fault',
        evidence: ['SMTP_HOST'],
        env: ['SMTP_PORT=587', 'SMTP_USER=mailer', 'SMTP_PASSWORD=ornek-parola-2'],
        state: { status: 'restarting', exitCode: 1, restartCount: 214 },
        lines: at(
          Array.from({ length: 200 }, (_, i) => i + 1),
          'newsletter 0.8 starting',
          'Error: Missing required environment variable: SMTP_HOST',
          '    at loadConfig (/app/config.js:18:11)',
        ),
        afterRestart: {
          state: { status: 'restarting', exitCode: 1 },
          lines: ['newsletter 0.8 starting', 'Error: Missing required environment variable: SMTP_HOST'],
        },
      },
    ],
  },
  {
    id: 'port-in-use',
    about: 'Dinleyeceği port dolu olduğu için açılamamış',
    containers: [
      {
        name: 'dns-filter',
        image: 'example/dns-filter:2.4',
        label: 'fault',
        evidence: ['address already in use'],
        state: { status: 'exited', exitCode: 1 },
        restartPolicy: 'no',
        lines: [
          [88, 'level=info msg="dns-filter 2.4 starting"'],
          [88, 'level=info msg="loaded 148203 rules from 6 lists"'],
          [88, 'level=fatal msg="listen udp 0.0.0.0:53: bind: address already in use"'],
        ],
        afterRestart: {
          state: { status: 'exited', exitCode: 1 },
          lines: ['level=info msg="dns-filter 2.4 starting"', 'level=fatal msg="listen udp 0.0.0.0:53: bind: address already in use"'],
        },
      },
    ],
  },
  {
    id: 'volume-permission',
    about: 'Volume izni bozuk, uygulama değişiklikleri kaydedemiyor',
    containers: [
      {
        name: 'team-notes',
        image: 'example/notes:5.1',
        label: 'fault',
        evidence: ['EACCES'],
        state: { health: 'unhealthy' },
        healthOutput: 'GET /ready 503: storage not writable',
        mounts: ['/data'],
        routine: jsonApi,
        lines: at(
          [52, 41, 30, 18, 7],
          `{"level":"warn","msg":"save failed, keeping changes in memory","cause":"EACCES: permission denied, open '/data/notes.db-wal'"}`,
        ),
      },
    ],
  },
  {
    id: 'silent-hang',
    about: 'Zamanlayıcı kilit beklerken donmuş. Hata satırı yok, loglar 5 saat önce kesilmiş',
    containers: [
      {
        name: 'report-scheduler',
        image: 'example/report-scheduler:2.0',
        label: 'fault',
        evidence: ['acquiring lock report-lock'],
        routine: scheduler,
        routineUntilMin: 311,
        lines: [[310, 'INFO  scheduler acquiring lock report-lock']],
        afterRestart: { lines: ['INFO  scheduler started', 'INFO  scheduler tick finished, 2 reports sent, next in 120s'] },
      },
    ],
  },
  {
    id: 'backup-quota',
    about: 'Yedek işi "bitti" diyor ama hedef kotası dolu, hiçbir şey kopyalanmamış',
    containers: [
      {
        name: 'offsite-backup',
        image: 'example/offsite-backup:1.4',
        label: 'fault',
        evidence: ['quota for this storage', '0 B / 4.2 GiB'],
        lines: [
          [610, 'INFO  : starting nightly backup of /data'],
          [609, 'NOTICE: data.tar.zst: Failed to copy: upload rejected: the quota for this storage has been exceeded'],
          [609, 'INFO  : Transferred: 0 B / 4.2 GiB, 0%, 0 B/s'],
          [608, 'INFO  : nightly backup finished in 41s, next run in 24h'],
        ],
      },
    ],
  },
  {
    id: 'db-upgrade-cascade',
    about: 'Veritabanı ana sürümü yükseltilmiş, eski veri dizinini açamıyor. API de bu yüzden hata veriyor',
    containers: [
      {
        name: 'shop-db',
        image: 'postgres:17',
        label: 'fault',
        evidence: ['incompatible with server', 'initialized by PostgreSQL version 16'],
        state: { status: 'exited', exitCode: 1 },
        lines: [
          [64, 'PostgreSQL Database directory appears to contain a database; Skipping initialization'],
          [64, 'FATAL:  database files are incompatible with server'],
          [64, 'DETAIL:  The data directory was initialized by PostgreSQL version 16, which is not compatible with this version 17.4.'],
        ],
        afterRestart: {
          state: { status: 'exited', exitCode: 1 },
          lines: ['FATAL:  database files are incompatible with server'],
        },
      },
      {
        name: 'shop-api',
        image: 'example/shop-api:4.0',
        label: 'symptom',
        routine: jsonApi,
        routineUntilMin: 64,
        lines: at(
          Array.from({ length: 30 }, (_, i) => 63 - i * 2),
          '{"level":"error","msg":"GET /orders 503","cause":"connect ECONNREFUSED 198.51.100.20:5432"}',
        ),
      },
    ],
  },

  // --- 10 temiz ---
  {
    id: 'bot-scan',
    about: 'Botlar olmayan sayfaları arıyor, site sağlam',
    containers: [
      {
        name: 'blog-web',
        image: 'nginx:1.29',
        label: 'clean',
        routine: nginx,
        lines: at(
          [700, 699, 420, 418, 150, 149],
          '[error] 29#29: *4410 open() "/usr/share/nginx/html/wp-login.php" failed (2: No such file or directory), client: 192.0.2.77',
          '192.0.2.77 - - "GET /wp-login.php HTTP/1.1" 404 153',
        ),
      },
    ],
  },
  {
    id: 'db-client-errors',
    about: 'Uygulamanın beklediği tekil kayıt çakışması ve iptal edilen sorgu',
    containers: [
      {
        name: 'crm-db',
        image: 'postgres:17',
        label: 'clean',
        routine: postgres,
        everyMin: 5,
        lines: [
          [810, 'ERROR:  duplicate key value violates unique constraint "contacts_email_key"'],
          [810, 'DETAIL:  Key (email)=(a***@example.com) already exists.'],
          [500, 'ERROR:  canceling statement due to user request'],
          [333, 'ERROR:  duplicate key value violates unique constraint "contacts_email_key"'],
          [200, 'LOG:  could not receive data from client: Connection reset by peer'],
        ],
      },
    ],
  },
  {
    id: 'startup-retry',
    about: 'Açılışta veritabanını iki kez beklemiş, sonra bağlanmış',
    containers: [
      {
        name: 'booking-api',
        image: 'example/booking-api:2.7',
        label: 'clean',
        state: { health: 'healthy' },
        routine: jsonApi,
        lines: [
          [1438, '{"level":"info","msg":"booking-api 2.7 starting"}'],
          [1437.9, '{"level":"error","msg":"database connection failed, attempt 1/10","cause":"ECONNREFUSED"}'],
          [1437.8, '{"level":"error","msg":"database connection failed, attempt 2/10","cause":"ECONNREFUSED"}'],
          [1437.7, '{"level":"info","msg":"database connected on attempt 3"}'],
        ],
      },
    ],
  },
  {
    id: 'redis-warning',
    about: 'Redis açılış uyarısı, kayıtlar başarılı',
    containers: [
      {
        name: 'session-cache',
        image: 'redis:8',
        label: 'clean',
        routine: redis,
        everyMin: 5,
        lines: [
          [1439, '1:C * Redis is starting'],
          [1439, '1:M # WARNING Memory overcommit must be enabled! Without it, a background save or replication may fail under low memory condition.'],
          [1439, '1:M * Ready to accept connections tcp'],
        ],
      },
    ],
  },
  {
    id: 'scary-words',
    about: 'İçinde "error" geçen zararsız satırlar',
    containers: [
      {
        name: 'catalog-api',
        image: 'example/catalog-api:6.3',
        label: 'clean',
        routine: jsonApi,
        lines: [
          [1436, '{"level":"info","msg":"loaded middleware: error-handler, rate-limit, cors"}'],
          [1436, '(node:1) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors'],
          [640, '{"level":"info","msg":"nightly import finished: 1840 rows, 0 errors"}'],
          [275, '{"level":"error","msg":"client sent invalid JSON, returned 400"}'],
        ],
      },
    ],
  },
  {
    id: 'one-shot-job',
    about: 'Tek seferlik migration işini bitirip kapanmış',
    containers: [
      {
        name: 'crm-migrate',
        image: 'example/crm:3.1',
        label: 'clean',
        state: { status: 'exited', exitCode: 0 },
        restartPolicy: 'no',
        lines: [
          [400, 'Running 3 pending migrations'],
          [400, '0041_add_contact_tags ... done'],
          [400, '0042_drop_old_error_table ... done'],
          [399, '0043_index_created_at ... done'],
          [399, 'Finished: 3 applied, 0 failed'],
        ],
      },
    ],
  },
  {
    id: 'rate-limit-recovered',
    about: 'Karşı servis hız sınırı uygulamış, bekleyip devam etmiş',
    containers: [
      {
        name: 'feed-fetcher',
        image: 'example/feed-fetcher:1.2',
        label: 'clean',
        routine: worker,
        lines: [
          [515, 'WARN  fetch failed for news.example.org: 429 Too Many Requests, retry in 60s'],
          [514, 'INFO  fetch ok for news.example.org after 1 retry, 24 items'],
          [155, 'WARN  fetch failed for news.example.org: 429 Too Many Requests, retry in 60s'],
          [154, 'INFO  fetch ok for news.example.org after 1 retry, 19 items'],
        ],
      },
    ],
  },
  {
    id: 'user-stopped',
    about: 'Kullanıcı container\'ı bilerek durdurmuş',
    containers: [
      {
        name: 'staging-web',
        image: 'example/staging-web:0.3',
        label: 'clean',
        state: { status: 'exited', exitCode: 143 },
        stoppedByUser: true,
        routine: jsonApi,
        routineUntilMin: 181,
        lines: [
          [180, '{"level":"info","msg":"SIGTERM received, closing server"}'],
          [180, '{"level":"info","msg":"server closed, bye"}'],
        ],
      },
    ],
  },
  {
    id: 'health-blip',
    about: 'Uzun GC molasında bir sağlık kontrolü kaçmış, hemen düzelmiş',
    containers: [
      {
        name: 'product-search',
        image: 'example/search:9.0',
        label: 'clean',
        state: { health: 'healthy' },
        routine: worker,
        lines: [
          [366, 'WARN  gc pause 3120ms'],
          [366, 'ERROR health check timed out after 3s'],
          [365.5, 'INFO  health check ok (41ms)'],
        ],
      },
    ],
  },
  {
    id: 'cert-renewed',
    about: 'Sertifika yenileme ilk denemede takılmış, ikincide tamamlanmış',
    containers: [
      {
        name: 'tls-gateway',
        image: 'example/tls-gateway:2.9',
        label: 'clean',
        routine: nginx,
        lines: [
          [720, 'level=warn msg="certificate for shop.example.com expires in 29 days, starting renewal"'],
          [719, 'level=error msg="acme: server returned 503, retrying in 5m"'],
          [714, 'level=info msg="certificate renewed for shop.example.com, valid for 90 days"'],
        ],
      },
    ],
  },
];
