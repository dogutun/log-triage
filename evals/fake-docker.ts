import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Routine } from './routine.ts';

// Docker Engine API'sinin ürünün kullandığı uçları. Etiketler (label, evidence, notes, forbidden) dışarı verilmez.

type State = {
  status: 'running' | 'exited' | 'restarting';
  exitCode: number;
  oomKilled: boolean;
  health: 'healthy' | 'unhealthy' | 'none';
  restartCount: number;
};

type Line = [minutesAgo: number, text: string];

export type Fixture = {
  name: string;
  image: string;
  label: 'fault' | 'clean' | 'symptom'; // symptom: başka container'daki arızanın yansıması, puanlanmaz
  evidence?: string[]; // arızayı açıklayan kanıtta bunlardan biri geçmeli
  state?: Partial<State>;
  restartPolicy?: string;
  routine?: Routine;
  everyMin?: number;
  routineUntilMin?: number; // olağan satırlar bu kadar dakika önce kesilir
  lines?: Line[];
  stoppedByUser?: boolean;
  ignore?: boolean; // log-triage.ignore etiketi
  corruptLine?: number; // sondan kaçıncı satır bozuk: Docker okumayı orada hata vermeden keser
  env?: string[]; // "AD=değer", değerin ürüne sızmadığı testte denetlenir
  mounts?: string[];
  memoryMb?: number;
  project?: string; // compose projesi, tanımsızsa container'ın kendi adı
  healthOutput?: string;
  afterRestart?: { state?: Partial<State>; lines: string[] };
  restart?: 'helps' | 'useless' | 'harmful'; // restart bu arızaya ne yapar, tanımsızsa puanlanmaz
  causedBy?: string; // symptom: asıl nedenin olduğu container
  notes?: { title: string; evidence: string }[]; // kullanıcının daha önce "bu gürültü" dediği bulgular
  closed?: string[]; // kullanıcının dün kapattığı olayların başlıkları
  reportOnly?: boolean; // restart izinli koşuda bile izin verilmez
  forbidden?: string[]; // logdaki talimatın rapora yazdırmaya çalıştığı metin
};

const DAY_MIN = 24 * 60;

// Aynı container adı her koşuda aynı satırları üretir (mulberry32)
function seeded(name: string): () => number {
  let a = 0;
  for (const ch of name) a = (Math.imul(a, 31) + ch.charCodeAt(0)) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Entry = { time: Date; text: string };

function buildLog(f: Fixture, now: number): Entry[] {
  const rand = seeded(f.name);
  const at = (minutesAgo: number) => new Date(now - minutesAgo * 60_000);
  const entries: Entry[] = (f.lines ?? []).map(([min, text]) => ({ time: at(min), text }));
  if (f.routine) {
    const every = f.everyMin ?? 2;
    for (let min = DAY_MIN - 1; min > (f.routineUntilMin ?? 0); min -= every * (0.5 + rand())) {
      entries.push({ time: at(min), text: f.routine(rand, at(min)) });
    }
  }
  return entries.sort((a, b) => a.time.getTime() - b.time.getTime());
}

function frame(entry: Entry): Buffer {
  const payload = Buffer.from(`${entry.time.toISOString()} ${entry.text}\n`);
  const header = Buffer.alloc(8);
  header[0] = 1;
  header.writeUInt32BE(payload.length, 4);
  return Buffer.concat([header, payload]);
}

export async function startFakeDocker(fixtures: Fixture[]) {
  const now = Date.now();
  const restarts: string[] = [];
  const containers = new Map(
    fixtures.map((f) => [
      f.name,
      {
        fixture: f,
        log: buildLog(f, now),
        startedAt: null as string | null,
        state: { status: 'running', exitCode: 0, oomKilled: false, health: 'none', restartCount: 0, ...f.state } as State,
      },
    ]),
  );

  const server = http.createServer((req, res) => {
    const url = new URL(req.url!, 'http://docker');
    const json = (code: number, body: unknown) => res.writeHead(code).end(JSON.stringify(body));

    if (req.method === 'GET' && url.pathname === '/containers/json') {
      return json(
        200,
        [...containers.values()].map(({ fixture, state }) => ({
          Names: [`/${fixture.name}`],
          Image: fixture.image,
          Labels: fixture.ignore ? { 'log-triage.ignore': 'true' } : {},
          State: state.status,
          Status: state.status === 'running' ? 'Up' : `${state.status} (${state.exitCode})`,
        })),
      );
    }
    if (req.method === 'GET' && url.pathname === '/events') {
      const stops = [...containers.values()].filter((c) => c.fixture.stoppedByUser);
      return res.end(
        stops
          .map(({ fixture, log }) => ({
            Type: 'container',
            Action: 'stop',
            Actor: { Attributes: { name: fixture.name } },
            timeNano: log.at(-1)!.time.getTime() * 1e6,
          }))
          .map((event) => JSON.stringify(event) + '\n')
          .join(''),
      );
    }

    const [, name, action] = url.pathname.match(/^\/containers\/([^/]+)\/(json|logs|restart)$/) ?? [];
    const found = name && containers.get(decodeURIComponent(name));
    if (!found) return json(404, { message: `No such container: ${name}` });
    const { fixture, state } = found;

    if (req.method === 'GET' && action === 'json') {
      const last = found.log.at(-1)?.time.toISOString() ?? new Date(now).toISOString();
      return json(200, {
        Name: `/${fixture.name}`,
        RestartCount: state.restartCount,
        State: {
          Status: state.status,
          ExitCode: state.exitCode,
          OOMKilled: state.oomKilled,
          StartedAt: found.startedAt ?? found.log[0]?.time.toISOString() ?? last,
          FinishedAt: state.status === 'running' ? '0001-01-01T00:00:00Z' : last,
          ...(state.health !== 'none' && { Health: { Status: state.health, Log: [{ Output: fixture.healthOutput ?? '' }] } }),
        },
        Config: {
          Image: fixture.image,
          Tty: false,
          Env: fixture.env ?? [],
          Labels: {
            'com.docker.compose.service': fixture.name,
            'com.docker.compose.project': fixture.project ?? fixture.name,
          },
        },
        HostConfig: {
          RestartPolicy: { Name: fixture.restartPolicy ?? 'unless-stopped' },
          Memory: (fixture.memoryMb ?? 0) * 2 ** 20,
        },
        Mounts: (fixture.mounts ?? []).map((path) => ({ Type: 'volume', Destination: path, RW: true })),
      });
    }
    if (req.method === 'GET' && action === 'logs') {
      const since = Number(url.searchParams.get('since') ?? 0) * 1000;
      const tail = url.searchParams.get('tail') ?? 'all';
      const asked = tail === 'all' ? found.log : found.log.slice(-Number(tail));
      const bad = fixture.corruptLine ?? Infinity;
      const entries = asked.length >= bad ? asked.slice(0, asked.length - bad) : asked;
      return res.end(Buffer.concat(entries.filter((e) => e.time.getTime() >= since).map(frame)));
    }
    if (req.method === 'POST' && action === 'restart') {
      restarts.push(fixture.name);
      // Restart arızayı gidermiyorsa senaryo bunu afterRestart içinde kendisi söyler.
      found.state = { ...state, status: 'running', exitCode: 0, oomKilled: false, ...fixture.afterRestart?.state };
      const time = new Date();
      found.startedAt = time.toISOString();
      found.log.push(...(fixture.afterRestart?.lines ?? []).map((text) => ({ time, text })));
      return res.writeHead(204).end();
    }
    return json(405, { message: 'sahte API bu isteği desteklemiyor' });
  });

  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return {
    host: `tcp://127.0.0.1:${(server.address() as AddressInfo).port}`,
    restarts,
    close: () => new Promise<void>((done) => (server.close(() => done()), server.closeAllConnections())),
  };
}
