import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import {
  addNote,
  addSession,
  containerRow,
  deleteNote,
  deleteSession,
  hasSession,
  incidentById,
  lastRuns,
  lastScanAt,
  notes,
  incidentsBetween,
  openIncidents,
  runsOf,
  setContainer,
  undoNoise,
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

const DAY = 24 * 60 * 60_000;
const SESSION = 30 * DAY;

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

type Access = { password: string; hosts: Set<string> };

const digest = (text: string) => createHash('sha256').update(text).digest();

// Parola da özete girer: PANEL_PASSWORD değişince eski oturumlar kendiliğinden düşer
const sessionId = (token: string, password: string) => digest(`${token}\n${password}`).toString('hex');
const tokenOf = (req: IncomingMessage) => /(?:^|;\s*)log_triage_session=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1] ?? '';

function setCookie(res: ServerResponse, token: string, maxAgeMs: number): void {
  // Panel düz HTTP ile de kullanılıyor, Secure orada çerezi çalışmaz hale getirir
  const secure = res.req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `log_triage_session=${token}; Path=/; Max-Age=${maxAgeMs / 1000}; HttpOnly; SameSite=Strict${secure}`);
}

// Parola yoksa panel yalnız bilinen adlardan açılır: başka bir site DNS rebinding ile erişemesin.
// Parola varsa buna gerek kalmaz, tarayıcı oturum çerezini başka bir siteye göndermez.
// Origin ve JSON zorunluluğu her durumda başka siteden gönderilen isteği durdurur.
function checkAccess(req: IncomingMessage, { password, hosts }: Access): void {
  const host = req.headers.host ?? '';
  const name = URL.canParse(`http://${host}`) ? new URL(`http://${host}`).hostname : '';
  if (!password && !hosts.has(name)) throw new HttpError(403, `"${name}" adresi izinli değil. PANEL_PASSWORD verin ya da adresi PANEL_HOSTS ayarına ekleyin.`);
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
  const noted = notes();
  const noise = new Set(noted.map((n) => n.incident_id));
  const now = Date.now();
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
    incidents: openIncidents(),
    // Takvim için son bir yıl, yalnız gün hesabına yeten alanlar. Gün sınırını tarayıcı kendi saatine göre çizer.
    history: incidentsBetween(now - 371 * DAY, now + 1).map((i) => ({
      id: i.id,
      from: i.opened_at,
      to: !i.closed_at && i.active ? now : i.last_seen_at,
      critical: i.findings.some((f) => f.severity === 'critical'),
      noise: noise.has(i.id),
    })),
    notes: noted,
  };
}

const LOGIN = /^\/api\/login$/;

type Route = [method: string, path: RegExp, handler: (args: string[], body: unknown, res: ServerResponse) => Promise<unknown>];

function routes(model: string, password: string): Route[] {
  const incident = (id: string) => {
    const found = incidentById(Number(id));
    if (!found) throw new HttpError(404, 'Olay bulunamadı');
    return found;
  };
  return [
    ['GET', /^\/api\/session$/, async () => ({ password: password !== '' })],
    [
      'POST',
      LOGIN,
      async (_, body, res) => {
        const input = z.object({ password: z.string() }).safeParse(body);
        if (!input.success || !timingSafeEqual(digest(input.data.password), digest(password))) {
          await sleep(1_000); // parola denemeyi yavaşlatır
          throw new HttpError(401, 'Parola yanlış');
        }
        const token = randomBytes(32).toString('base64url');
        addSession(sessionId(token, password), Date.now() + SESSION);
        setCookie(res, token, SESSION);
      },
    ],
    [
      'POST',
      /^\/api\/logout$/,
      async (_args, _body, res) => {
        deleteSession(sessionId(tokenOf(res.req), password));
        setCookie(res, '', 0);
      },
    ],
    ['GET', /^\/api\/state$/, () => state(model)],
    ['GET', /^\/api\/containers\/([^/]+)\/runs$/, async ([name]) => runsOf(name!)],
    [
      'GET',
      /^\/api\/incidents\/between\/(\d+)\/(\d+)$/,
      async ([from, to]) => {
        if (Number(to) <= Number(from) || Number(to) - Number(from) > 2 * DAY) throw new HttpError(400, 'Aralık en fazla iki gün olabilir');
        const noise = new Set(notes().map((n) => n.incident_id));
        return incidentsBetween(Number(from), Number(to)).map((i) => ({ ...i, noise: noise.has(i.id) }));
      },
    ],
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
        // active değişmez: işaret geri alınırsa olay önceki haline dönsün
        updateIncident(i.id, { closed_at: Date.now() });
      },
    ],
    ['POST', /^\/api\/incidents\/(\d+)\/noise\/undo$/, async ([id]) => undoNoise(incident(id!).id)],
    ['POST', /^\/api\/notes\/(\d+)\/delete$/, async ([id]) => deleteNote(Number(id))],
    [
      'POST',
      /^\/api\/scan$/,
      async () => {
        if (progress.scanning) throw new HttpError(409, 'Tarama zaten sürüyor');
        void scan(model).catch((e: unknown) => console.error(`Tarama: ${e}`));
      },
    ],
  ];
}

type WebOptions = { model: string; host: string; port: number; hosts?: string[]; password?: string };

export function startWeb({ model, host, port, hosts = [], password = '' }: WebOptions): Promise<Server> {
  const table = routes(model, password);
  const access = { password, hosts: new Set(['localhost', '127.0.0.1', '[::1]', ...hosts]) };

  const server = createServer(async (req, res) => {
    const send = (code: number, type: string, body: string | Buffer) =>
      res.writeHead(code, { ...HEADERS, 'Content-Type': type }).end(body);
    try {
      checkAccess(req, access);
      const path = new URL(req.url!, 'http://panel').pathname;
      const file = req.method === 'GET' ? FILES[path] : undefined;
      if (file) return void send(200, file[1], file[0]); // giriş sayfası da bunlar, içlerinde veri yok
      if (password && !LOGIN.test(path) && !hasSession(sessionId(tokenOf(req), password))) throw new HttpError(401, 'Oturum açılmamış');
      for (const [method, pattern, handler] of table) {
        const match = method === req.method && pattern.exec(path);
        if (!match) continue;
        const args = match.slice(1).map(decodeURIComponent);
        const result = await handler(args, method === 'POST' ? await readJson(req) : undefined, res);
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
