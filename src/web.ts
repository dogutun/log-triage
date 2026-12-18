import { readdirSync, readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { z } from 'zod';
import {
  addNote,
  containerRow,
  deleteNote,
  incidentById,
  lastRuns,
  lastScanAt,
  notes,
  recentIncidents,
  runsOf,
  setContainer,
  updateIncident,
} from './db.ts';
import { listContainers } from './docker.ts';
import { progress, scan } from './watch.ts';

const asset = (name: string) => readFileSync(new URL(`../public/${name}`, import.meta.url));
const FILES: Record<string, [Buffer, string]> = {
  '/': [asset('index.html'), 'text/html; charset=utf-8'],
  '/app.js': [asset('app.js'), 'text/javascript; charset=utf-8'],
  '/style.css': [asset('style.css'), 'text/css; charset=utf-8'],
};
const RESULTS = new URL('../evals/results/', import.meta.url);

const HEADERS = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

class HttpError extends Error {
  code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}

// Panelde giriş yok, o yüzden yabancı bir sitenin tarayıcı üzerinden erişmesi iki yerde engellenir:
// Host denetimi DNS rebinding'i, Origin ve JSON zorunluluğu başka siteden gönderilen isteği durdurur.
function checkOrigin(req: IncomingMessage, hosts: Set<string>): void {
  const host = req.headers.host ?? '';
  const name = URL.canParse(`http://${host}`) ? new URL(`http://${host}`).hostname : '';
  if (!hosts.has(name)) throw new HttpError(403, `"${name}" adresi izinli değil. PANEL_HOSTS ayarına ekleyin.`);
  if (req.method === 'GET') return;
  const origin = req.headers.origin;
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== host)) throw new HttpError(403, 'Yabancı kaynaktan istek');
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'JSON bekleniyor');
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 10_000) throw new HttpError(413, 'İstek çok büyük');
  }
  try {
    return JSON.parse(body || '{}');
  } catch {
    throw new HttpError(400, 'Geçersiz JSON');
  }
}

async function state(model: string) {
  let dockerError: string | null = null;
  const list = await listContainers().catch((e: unknown) => {
    dockerError = String(e);
    return [];
  });
  const runs = new Map(lastRuns().map((r) => [r.container, r]));
  return {
    model,
    ...progress,
    lastScanAt: lastScanAt(),
    dockerError,
    modelError: [...runs.values()].sort((a, b) => b.at - a.at)[0]?.error ?? null,
    containers: list
      .filter((c) => !c.ignored)
      .map((c) => ({ ...c, mode: containerRow(c.name).mode, inspectedAt: runs.get(c.name)?.at ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    incidents: recentIncidents(),
    notes: notes(),
  };
}

type Route = [method: string, path: RegExp, handler: (args: string[], body: unknown) => Promise<unknown>];

function routes(model: string): Route[] {
  const incident = (id: string) => {
    const found = incidentById(Number(id));
    if (!found) throw new HttpError(404, 'Olay bulunamadı');
    return found;
  };
  return [
    ['GET', /^\/api\/state$/, () => state(model)],
    ['GET', /^\/api\/containers\/([^/]+)\/runs$/, async ([name]) => runsOf(name!)],
    [
      'POST',
      /^\/api\/containers\/([^/]+)\/mode$/,
      async ([name], body) => {
        const input = z.object({ mode: z.enum(['report', 'restart']) }).safeParse(body);
        if (!input.success) throw new HttpError(400, 'mode "report" ya da "restart" olmalı');
        if (!(await listContainers()).some((c) => c.name === name)) throw new HttpError(404, 'Container bulunamadı');
        setContainer(name!, { mode: input.data.mode });
      },
    ],
    [
      'POST',
      /^\/api\/incidents\/(\d+)\/close$/,
      async ([id]) => {
        const i = incident(id!);
        updateIncident(i.id, { active: false, closed_at: Date.now() });
        // Container hâlâ bozuksa bir sonraki kontrol yeni olay açsın, restart hakkı da yenilensin
        setContainer(i.container, { seen_state: null, triaged_at: null });
      },
    ],
    [
      'POST',
      /^\/api\/incidents\/(\d+)\/noise$/,
      async ([id]) => {
        const i = incident(id!);
        addNote(i.container, i.findings, i.id);
        updateIncident(i.id, { active: false, closed_at: Date.now() });
      },
    ],
    ['POST', /^\/api\/notes\/(\d+)\/delete$/, async ([id]) => deleteNote(Number(id))],
    [
      'POST',
      /^\/api\/scan$/,
      async () => {
        if (progress.scanning) throw new HttpError(409, 'Tarama zaten sürüyor');
        void scan(model).catch((e: unknown) => console.error(`Tarama: ${e}`));
      },
    ],
    [
      'GET',
      /^\/api\/evals$/,
      async () =>
        readdirSync(RESULTS)
          .filter((f) => f.endsWith('.json'))
          .sort()
          .map((f) => ({ name: f.slice(0, -5), ...JSON.parse(readFileSync(new URL(f, RESULTS), 'utf8')) })),
    ],
  ];
}

export function startWeb({ model, host, port, hosts }: { model: string; host: string; port: number; hosts: string[] }): Promise<Server> {
  const table = routes(model);
  const allowed = new Set(['localhost', '127.0.0.1', '[::1]', ...hosts]);

  const server = createServer(async (req, res) => {
    const send = (code: number, type: string, body: string | Buffer) =>
      res.writeHead(code, { ...HEADERS, 'Content-Type': type }).end(body);
    try {
      checkOrigin(req, allowed);
      const path = new URL(req.url!, 'http://panel').pathname;
      const file = req.method === 'GET' ? FILES[path] : undefined;
      if (file) return void send(200, file[1], file[0]);
      for (const [method, pattern, handler] of table) {
        const match = method === req.method && pattern.exec(path);
        if (!match) continue;
        const args = match.slice(1).map(decodeURIComponent);
        const result = await handler(args, method === 'POST' ? await readJson(req) : undefined);
        return void send(200, 'application/json', JSON.stringify(result ?? { ok: true }));
      }
      throw new HttpError(404, 'Bulunamadı');
    } catch (e) {
      const code = e instanceof HttpError ? e.code : 500;
      if (code === 500) console.error(`Panel: ${e}`);
      send(code, 'application/json', JSON.stringify({ error: e instanceof HttpError ? e.message : 'Sunucu hatası' }));
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}
