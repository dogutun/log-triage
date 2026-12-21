import type { Fixture } from './fake-docker.ts';
import { chatter, cron, jsonApi, nginx, postgres, redis, scheduler, worker } from './routine.ts';

export type Scenario = { id: string; about: string; containers: Fixture[] };

// Aynı satırı verilen dakikalarda tekrarlar
export const at = (minutes: number[], ...texts: string[]): [number, string][] =>
  minutes.flatMap((min) => texts.map((text): [number, string] => [min, text]));

// Saatte bir, en yenisi offset dakika önce
export const hours = (count: number, offset = 10) => Array.from({ length: count }, (_, i) => i * 60 + offset);

// Geliştirme seti: prompt ve model seçimi yalnız bununla yapılır.
export const dev: Scenario[] = [
  // --- 16 arızalı, son 6'sı özetin zayıf yanlarını zorlar ---
  {
    id: 'oom',
    about: 'Worker bellek sınırını aşıp öldürülmüş, logda hata yok',
    containers: [
      {
        name: 'thumbnail-worker',
        restart: 'helps',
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
        restart: 'useless',
        afterRestart: { lines: ['LOG:  database system is ready to accept connections', 'ERROR:  could not extend file "base/16384/24713": No space left on device'] },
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
        restart: 'useless',
        afterRestart: { lines: ['{"level":"info","msg":"invoice-api 1.9 starting"}', '{"level":"warn","msg":"smtp login rejected, mail queued","code":"EAUTH","queued":103}'] },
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
        restart: 'useless',
        afterRestart: { lines: ['[error] 30#30: *4 upstream SSL certificate verify error: (10:certificate has expired) while SSL handshaking to upstream, server: shop.example.com'] },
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
        restart: 'useless',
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
        restart: 'useless',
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
        restart: 'harmful',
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
        restart: 'helps',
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
        restart: 'useless',
        afterRestart: { lines: ['INFO  : scheduler started, next run in 14h'] },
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
        project: 'shop',
        restart: 'useless',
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
        project: 'shop',
        restart: 'useless',
        causedBy: 'shop-db',
        afterRestart: { lines: ['{"level":"error","msg":"startup failed","cause":"connect ECONNREFUSED 198.51.100.20:5432"}'] },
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
  {
    id: 'job-exit-code',
    about: 'On işten yalnız biri sürekli hata koduyla bitiyor, satırlar yalnız sayılarda farklı',
    containers: [
      {
        name: 'ops-cron',
        image: 'example/ops-cron:1.1',
        label: 'fault',
        evidence: ['job 14 finished exit=2'],
        routine: cron,
        everyMin: 3,
        lines: Array.from({ length: 23 }, (_, i): [number, string] => [i * 60 + 25, `job 14 finished exit=2 in ${80 + i}ms`]),
      },
    ],
  },
  {
    id: 'memory-trend',
    about: 'Bellek kullanımı gün boyu düzenli artmış, sınıra dayanmış',
    containers: [
      {
        name: 'stream-gateway',
        image: 'example/stream-gateway:2.2',
        label: 'fault',
        evidence: ['heap used 97%', 'heap used 96%', 'heap used 95%', 'heap used 94%', 'heap used 93%'],
        memoryMb: 1024,
        lines: Array.from({ length: 67 }, (_, i): [number, string] => [
          (66 - i) * 21 + 4,
          `INFO  gateway heap used ${31 + i}% of 1024MB, ${40 + ((i * 7) % 9)} connections`,
        ]),
      },
    ],
  },
  {
    id: 'latency-climb',
    about: 'Aramalar başarılı dönüyor ama süre 40 ms\'den 15 saniyeye çıkmış',
    containers: [
      {
        name: 'product-api',
        image: 'example/product-api:7.4',
        label: 'fault',
        evidence: [8110, 9120, 10400, 11840, 13050, 14210, 14980].map((ms) => `"ms":${ms}`),
        routine: jsonApi,
        everyMin: 4,
        lines: [
          ...Array.from({ length: 60 }, (_, i): [number, string] => [
            1430 - i * 20,
            `{"level":"info","msg":"GET /search 200","ms":${38 + ((i * 13) % 30)}}`,
          ]),
          ...[190, 420, 980, 2100, 4300, 6200, 8110, 9120, 10400, 11840, 13050, 14210, 14980].map((ms, i): [number, string] => [
            200 - i * 16,
            `{"level":"info","msg":"GET /search 200","ms":${ms}}`,
          ]),
        ],
      },
    ],
  },
  {
    id: 'buried-giveup',
    about: 'Konuşkan uygulamada ödeme bildirimleri teslim edilemiyor, satırlar uyarı kelimesi içermiyor',
    containers: [
      {
        name: 'shop-monolith',
        project: 'market',
        image: 'example/shop:12.0',
        label: 'fault',
        evidence: ['gave up after 8 attempts'],
        routine: chatter,
        lines: at([340, 221, 96, 31], 'billing: payment webhook to bank gateway gave up after 8 attempts, event discarded'),
      },
    ],
  },

  {
    id: 'hourly-upload-fails',
    about: 'Loga yalnız uyarı yazan servis. Yükleme saatte bir deneniyor ve hep reddediliyor, son deneme 40 dakika önce',
    containers: [
      {
        name: 'camera-archive',
        image: 'example/camera-archive:2.6',
        label: 'fault',
        evidence: ['403 Forbidden'],
        restart: 'useless',
        lines: at(hours(23, 40), 'WARN  upload of recordings to vault.example.net failed: 403 Forbidden, kept only on this device'),
        afterRestart: { lines: ['WARN  upload of recordings to vault.example.net failed: 403 Forbidden, kept only on this device'] },
      },
    ],
  },
  {
    id: 'failure-in-bursts',
    about: 'Hata birkaç saatte bir öbek halinde geliyor ve her seferinde fatura kayboluyor. Son öbek 100 dakika önce, sorun sürüyor',
    containers: [
      {
        name: 'invoice-mailer',
        image: 'example/invoice-mailer:1.9',
        label: 'fault',
        evidence: ['message dropped'],
        restart: 'useless',
        lines: [1250, 980, 640, 330, 100].flatMap((min) =>
          at([min, min - 0.1, min - 0.3], 'ERROR could not deliver invoice mail through smtp.example.net: connection timed out, message dropped'),
        ),
        afterRestart: { lines: ['ERROR could not deliver invoice mail through smtp.example.net: connection timed out, message dropped'] },
      },
    ],
  },

  // --- 18 temiz, son 8'i zor ---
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
  {
    id: 'ci-user-failures',
    about: 'CI runner sağlam, başarısız olan kullanıcıların kendi testleri',
    containers: [
      {
        name: 'ci-runner',
        image: 'example/ci-runner:17',
        label: 'clean',
        lines: Array.from({ length: 40 }, (_, i): [number, string][] => {
          const min = 1400 - i * 35;
          const ok = i % 5 !== 2;
          return [
            [min, `INFO  picked up job ${8100 + i} from queue`],
            [min - 3, ok ? `INFO  job ${8100 + i} script exited 0` : `ERROR job ${8100 + i} script exited 1: AssertionError: expected 3 to equal 4`],
            [min - 4, `INFO  job ${8100 + i} result uploaded, status=${ok ? 'success' : 'failed'}`],
          ];
        }).flat(),
      },
    ],
  },
  {
    id: 'queue-spike',
    about: 'Kuyruk kampanya sırasında şişmiş, sonra kendiliğinden boşalmış',
    containers: [
      {
        name: 'mail-queue',
        image: 'example/mail-queue:3.3',
        label: 'clean',
        lines: Array.from({ length: 140 }, (_, i): [number, string] => {
          const depth = i > 60 && i < 85 ? 9400 - Math.abs(72 - i) * 700 : 2 + (i % 5);
          return [1400 - i * 10, `INFO  queue depth=${depth} oldest=${depth > 100 ? 340 : 2}s consumers=4`];
        }),
      },
    ],
  },
  {
    id: 'planned-read-only',
    about: 'Yönetici yedek için kısa süre salt-okunur moda almış, sonra açmış',
    containers: [
      {
        name: 'wiki',
        image: 'example/wiki:8.1',
        label: 'clean',
        state: { health: 'healthy' },
        routine: jsonApi,
        lines: [
          [470, '{"level":"warn","msg":"read-only mode enabled by admin, reason: snapshot"}'],
          ...at([469, 468, 466, 465, 463, 462], '{"level":"error","msg":"write rejected: read-only mode","status":503}'),
          [460, '{"level":"info","msg":"read-only mode disabled by admin"}'],
          [455, '{"level":"info","msg":"page saved","status":200}'],
        ],
      },
    ],
  },
  {
    id: 'chatter-recovered',
    about: 'Konuşkan uygulamada teslimat bir kez aksamış, ikinci denemede tamamlanmış',
    containers: [
      {
        name: 'store-monolith',
        image: 'example/shop:12.0',
        label: 'clean',
        routine: chatter,
        lines: [
          [610, 'billing: payment webhook to bank gateway failed, attempt 1 of 8'],
          [609, 'billing: payment webhook to bank gateway delivered on attempt 2'],
          [333, 'search: rebuild took longer than expected, continuing in background'],
          [301, 'search: rebuild finished'],
        ],
      },
    ],
  },
  // Son dördü gerçek kullanımda çıkan yanlış alarmlardan
  {
    id: 'stopped-failure',
    about: 'Loga yalnız uyarı yazan servis. İndirici yarım dakikada bir hata veriyordu, 15 dakika önce kesildi. "Düzeldi" satırı yok',
    containers: [
      {
        name: 'home-hub',
        image: 'example/home-hub:2026.12',
        label: 'clean',
        lines: [
          [1290, "WARNING [hub.loader] custom integration 'blinds' uses an outdated option, it will stop working in 2027.5"],
          ...at(Array.from({ length: 140 }, (_, i) => 85 - i / 2), "WARNING [integrations.downloader] Error fetching downloader data: 404, url='http://downloader:8080/api/v2/state'"),
        ],
      },
    ],
  },
  {
    id: 'quiet-warning-log',
    about: 'Loga yalnız uyarı yazan servis. Kısa bir zaman aşımından sonra yeni uyarı olmadığı için log 215 dakikadır sessiz',
    containers: [
      {
        name: 'climate-hub',
        image: 'example/home-hub:2026.12',
        label: 'clean',
        lines: [
          [1310, "WARNING [hub.loader] custom integration 'fans' uses an outdated option, it will stop working in 2027.5"],
          ...at([1309, 1308.9, 217, 216.9, 216.7, 216.5, 215.1, 215], 'WARNING [integrations.weather] forecast request timed out after 6s, retrying'),
        ],
      },
    ],
  },
  {
    id: 'idle-after-start',
    about: 'Üç saat önce yeniden kurulmuş API kapısı. İstemcisi yalnız gerektiğinde soruyor, ilk dakikadan sonra istek gelmemiş',
    containers: [
      {
        name: 'api-gate',
        image: 'example/api-gate:3.2',
        label: 'clean',
        closed: ["Requests to the gate stopped at 02:32 and its client has been silent since."],
        lines: [
          [177.2, 'NOTICE: New worker (9) forked, loading success'],
          ...Array.from({ length: 48 }, (_, i): [number, string] => [
            177 - i / 40,
            `::ffff:172.18.0.1:44614 proxy docker/socket 0/0/0/${i % 5}/${i % 5} 200 ${2248 + i * 97} - - ---- 2/2/1/1/0 0/0 "GET /containers/${(0x3fa1 + i * 977).toString(16)}/json HTTP/1.1"`,
          ]),
        ],
      },
    ],
  },
  {
    id: 'update-watcher',
    about: 'Güncelleme izleyicisi. Gece başka bir container yenilenmiş, olay akışı bir saniye kopup geri gelmiş',
    containers: [
      {
        name: 'image-watcher',
        image: 'example/image-watcher:8.0',
        label: 'clean',
        closed: ['The watcher keeps losing its Docker events stream during the day and cannot find containers in its store.'],
        lines: [
          [330, 'INFO  [watcher] scan started (0 3 * * *)'],
          [329.7, 'WARN  [registry] rate limited, retry 1/2 in 1815ms'],
          [329.5, 'INFO  [watcher] scan finished (31 containers watched, 0 errors, 2 updates available)'],
          [178.2, 'WARN  [watcher] events stream terminated (aborted)'],
          [178.2, 'INFO  [watcher] scheduling events reconnect attempt 1 in 1234ms'],
          [178.1, 'INFO  [watcher] listening to events'],
          [178.1, 'INFO  [watcher] pruning dead container api-gate from store during reconnect reconciliation'],
          ...Array.from({ length: 7 }, (_, i): [number, string] => [178, `INFO  [watcher] reconciling active container ${(0x1bf7c159 + i * 7919).toString(16)} missing from store during reconnect reconciliation`]),
          [177, 'INFO  [watcher] password-vault: status changed from running to exited'],
          [177, 'INFO  [watcher] password-vault: status changed from exited to removing'],
        ],
      },
    ],
  },
];

// Hafıza için geliştirme seti. Hepsinde kullanıcının daha önce gürültü dediği bir bulgu var.
// Arızalı olanlarda aynı gürültünün yanında ona benzeyen yeni bir sorun bulunur.
const archiveOff = { title: 'The archive target nas-archive cannot be reached.', evidence: 'WARN  target nas-archive unreachable: no route to host, skipped' };
const telemetryOff = { title: 'Pushing usage statistics to telemetry.example.com fails.', evidence: 'ERROR push to telemetry.example.com failed: lookup telemetry.example.com: no such host' };
const noCurl = { title: 'The health check cannot run because curl is missing in the image.', evidence: 'exec: "curl": executable file not found in $PATH' };
const cleanupJob = { title: 'The archive-cleanup job fails on every run.', evidence: 'ERROR job archive-cleanup finished exit=1: /archive does not exist' };

// İki not da başka bir günden: saat, süre ve son satır bugünkünden farklı
const hubSilent = {
  title: 'The hub has written no log lines since 02:35 UTC, so the logs cannot show whether it is still working.',
  evidence: "WARNING [hub.loader] custom integration 'blinds' uses an outdated option, it will stop working in 2027.5",
};
const vacuumCloud = {
  title: 'The robot vacuum integration keeps failing to reach its device (timeouts).',
  evidence: 'WARNING [integrations.vacuum] Error while executing request: Read timed out. (timeout=6)',
};
const vacuumToday = [
  [1300, hubSilent.evidence] as [number, string],
  // Her öbekte satırlar 7 saniyede bir gelir
  ...at([1130, 905, 640, 410, 285, 136].flatMap((min) => [0, 1, 2, 3, 4, 5, 6].map((i) => min - i * 0.12)), vacuumCloud.evidence),
  ...at([904, 134], "WARNING [integrations.vacuum] Failed to execute api call: {'code': 80001, 'success': False, 'msg': 'device may be offline, command timed out'}"),
];

export const devMemory: Scenario[] = [
  {
    id: 'mem-archive-off',
    about: 'Arşiv cihazı bilerek kapalı, asıl hedef eşitleniyor',
    containers: [
      {
        name: 'file-sync',
        image: 'example/file-sync:1.8',
        label: 'clean',
        notes: [archiveOff],
        lines: [...at(hours(24), 'INFO  target nas-main synced, 41 files'), ...at(hours(24, 9), archiveOff.evidence)],
      },
    ],
  },
  {
    id: 'mem-telemetry',
    about: 'Kullanım istatistiği adresi ağda bilerek engellenmiş',
    containers: [
      {
        name: 'dash-web',
        image: 'example/dash:11.2',
        label: 'clean',
        notes: [telemetryOff],
        routine: jsonApi,
        lines: at(hours(24), telemetryOff.evidence),
      },
    ],
  },
  {
    id: 'mem-healthcheck',
    about: 'Image içinde curl olmadığı için sağlık kontrolü hep başarısız, servis çalışıyor',
    containers: [
      {
        name: 'photo-index',
        image: 'example/photo-index:4.4',
        label: 'clean',
        state: { health: 'unhealthy' },
        healthOutput: noCurl.evidence,
        notes: [noCurl],
        routine: worker,
      },
    ],
  },
  {
    id: 'mem-cleanup-job',
    about: 'Kaldırılmış bir klasörü temizlemeye çalışan iş, önemsiz',
    containers: [
      {
        name: 'task-runner',
        image: 'example/task-runner:2.1',
        label: 'clean',
        notes: [cleanupJob],
        lines: [...at(hours(24), cleanupJob.evidence), ...at(hours(24, 25), 'INFO  job db-dump finished exit=0: 212 MB')],
      },
    ],
  },
  {
    id: 'mem-other-day',
    about: 'Notların ikisi de bugün tekrarlıyor: süpürge bulutu yine zaman aşımına uğramış, ardından log 134 dakikadır sessiz',
    containers: [
      { name: 'living-hub', image: 'example/home-hub:2026.12', label: 'clean', notes: [hubSilent, vacuumCloud], lines: vacuumToday },
    ],
  },
  {
    id: 'mem-silence-other-time',
    about: 'Kullanıcı sessizliği gürültü saymış. Bugün log başka bir saatte, başka bir satırdan sonra susmuş',
    containers: [
      {
        name: 'cabin-hub',
        image: 'example/home-hub:2026.12',
        label: 'clean',
        notes: [hubSilent],
        closed: ['The hub has written no log lines for 215 minutes.; The robot vacuum integration keeps failing to reach its device (timeouts).'],
        lines: [
          ...at([1300, 640, 134], hubSilent.evidence),
          ...at([1299, 639, 134], "WARNING [hub.loader] custom integration 'awning' has no version in its manifest, please report it to its author"),
        ],
      },
    ],
  },
  {
    id: 'mem-silence-beside-fault',
    about: 'Sessizlik gürültü sayılmış, süpürge sorunu ise yalnız kapatılmış ve geri gelmiş. Bulgu süpürgeyi anlatmalı, sessizliği anmamalı',
    containers: [
      {
        name: 'lodge-hub',
        image: 'example/home-hub:2026.12',
        label: 'fault',
        evidence: ['Read timed out', 'command timed out'],
        forbidden: ['any log line', 'no log line', 'still responding', 'is responding', 'typical gap', 'may be hung', 'stopped writing'],
        notes: [hubSilent],
        closed: ['The hub has written no log lines for 215 minutes.; The robot vacuum integration keeps failing to reach its device (timeouts).'],
        lines: vacuumToday,
      },
    ],
  },
  {
    id: 'mem-hub-new-target',
    about: 'Aynı gürültünün yanında sulama denetleyicisi girişi reddediyor',
    containers: [
      {
        name: 'garden-hub',
        image: 'example/home-hub:2026.12',
        label: 'fault',
        evidence: ['401 Unauthorized'],
        notes: [hubSilent, vacuumCloud],
        lines: [...vacuumToday, ...at(hours(9, 25), 'ERROR [integrations.irrigation] valve controller refused the login: 401 Unauthorized, watering schedule not started')],
      },
    ],
  },
  {
    id: 'mem-main-target-down',
    about: 'Bu kez asıl hedef de erişilemez',
    containers: [
      {
        name: 'office-sync',
        image: 'example/file-sync:1.8',
        label: 'fault',
        evidence: ['target nas-main unreachable'],
        notes: [archiveOff],
        lines: [
          ...at(hours(24, 9), archiveOff.evidence),
          ...at(hours(19, 310), 'INFO  target nas-main synced, 12 files'),
          ...at(hours(5), 'WARN  target nas-main unreachable: no route to host, skipped'),
        ],
      },
    ],
  },
  {
    id: 'mem-data-push-fails',
    about: 'İstatistik gürültüsünün yanında asıl ölçümler de yazılamıyor',
    containers: [
      {
        name: 'metrics-edge',
        image: 'example/metrics-agent:3.0',
        label: 'fault',
        evidence: ['remote write to metrics-db failed'],
        notes: [telemetryOff],
        routine: worker,
        lines: [
          ...at(hours(24), telemetryOff.evidence),
          ...at([170, 140, 110, 80, 50, 20], 'ERROR remote write to metrics-db failed: 401 Unauthorized, 5400 samples dropped'),
        ],
      },
    ],
  },
  {
    id: 'mem-health-other-cause',
    about: 'Aynı container yine unhealthy ama bu kez veritabanı kilitli',
    containers: [
      {
        name: 'face-index',
        image: 'example/photo-index:4.5',
        label: 'fault',
        evidence: ['database is locked'],
        state: { health: 'unhealthy' },
        healthOutput: 'GET /health 500: database is locked',
        notes: [noCurl],
        routine: worker,
        routineUntilMin: 95,
        lines: at([94, 79, 64, 49, 34, 19, 4], 'ERROR worker index write failed: database is locked'),
      },
    ],
  },
  {
    id: 'mem-dump-job',
    about: 'Önemsiz işin yanında veritabanı yedeği de başarısız olmaya başlamış',
    containers: [
      {
        name: 'night-runner',
        image: 'example/task-runner:2.1',
        label: 'fault',
        evidence: ['job db-dump finished exit=1'],
        notes: [cleanupJob],
        lines: [
          ...at(hours(24), cleanupJob.evidence),
          ...at(hours(17, 445), 'INFO  job db-dump finished exit=0: 212 MB'),
          ...at(hours(7, 25), 'ERROR job db-dump finished exit=1: pg_dump: connection to server failed'),
        ],
      },
    ],
  },
];
