// Olağan log satırları. Arıza bu gürültünün içine yerleştirilir.
// IP'ler belgeleme için ayrılmış aralıklardan, adlar uydurma.

export type Routine = (rand: () => number, time: Date) => string;

const pick = <T>(rand: () => number, items: T[]): T => items[Math.floor(rand() * items.length)]!;
const int = (rand: () => number, min: number, max: number) => min + Math.floor(rand() * (max - min));

export const nginx: Routine = (r, t) =>
  `203.0.113.${int(r, 2, 250)} - - [${t.toUTCString()}] "GET ${pick(r, ['/', '/about', '/static/app.css', '/api/items?page=2', '/favicon.ico'])} HTTP/1.1" ${pick(r, [200, 200, 200, 304, 301])} ${int(r, 120, 48000)}`;

export const postgres: Routine = (r) =>
  pick(r, [
    'LOG:  checkpoint starting: time',
    `LOG:  checkpoint complete: wrote ${int(r, 3, 900)} buffers (${(r() * 4).toFixed(1)}%); sync=0.0${int(r, 10, 99)} s`,
    `LOG:  automatic vacuum of table "app.public.sessions": index scans: 1, tuples: ${int(r, 5, 400)} removed`,
  ]);

export const jsonApi: Routine = (r) =>
  JSON.stringify({
    level: 'info',
    msg: `${pick(r, ['GET /orders', 'GET /orders/:id', 'POST /orders', 'GET /health'])} ${pick(r, [200, 200, 200, 201])}`,
    ms: int(r, 2, 180),
    reqId: int(r, 1e8, 9e8).toString(36),
  });

export const worker: Routine = (r) =>
  pick(r, [
    `INFO  worker job id=${int(r, 1000, 9999)} done in ${int(r, 12, 900)}ms`,
    `INFO  worker queue depth=${int(r, 0, 14)}`,
    `DEBUG worker heartbeat rss=${int(r, 180, 260)}MB`,
  ]);

export const redis: Routine = (r) =>
  pick(r, [
    '1:M * 100 changes in 300 seconds. Saving...',
    `1:M * Background saving started by pid ${int(r, 200, 900)}`,
    '1:M * Background saving terminated with success',
  ]);

export const scheduler: Routine = (r) =>
  `INFO  scheduler tick finished, ${int(r, 0, 4)} reports sent, next in 120s`;

// Zamanlanmış işler. 14 numaralı iş hiç üretilmez, arıza senaryosu onu kullanır.
export const cron: Routine = (r) =>
  `job ${pick(r, [11, 12, 13, 15, 16, 17])} finished exit=0 in ${int(r, 40, 900)}ms`;

// Çok sayıda farklı cümle üreten konuşkan uygulama: özet bütün kalıpları gösteremez
export const chatter: Routine = (r) =>
  `${pick(r, ['billing', 'catalog', 'search', 'mailer', 'auth', 'media', 'reports', 'sync'])}: ` +
  `${pick(r, ['loaded', 'refreshed', 'queued', 'archived', 'indexed', 'published', 'compacted', 'scheduled'])} ` +
  `${pick(r, ['price list', 'session store', 'thumbnail set', 'invoice batch', 'tag index', 'webhook list', 'user segment', 'feed'])} ` +
  `for ${pick(r, ['north', 'south', 'east', 'west', 'central'])} region`;
