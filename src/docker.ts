import http from 'node:http';
import { createInterface } from 'node:readline';
import { mask, maskLines } from './mask.ts';

// DOCKER_HOST: "unix:///run/proxy/docker.sock" (docker-proxy) ya da "tcp://host:port" (testler)
function target(): http.RequestOptions {
  const host = process.env.DOCKER_HOST || 'unix:///var/run/docker.sock';
  if (host.startsWith('unix://')) return { socketPath: host.slice('unix://'.length) };
  const url = new URL(host);
  return { host: url.hostname, port: url.port || 2375 };
}

function request(method: 'GET' | 'POST', path: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // Restart, container'ın kapanma süresi bitene kadar yanıt vermez
    const timeout = method === 'POST' ? 5 * 60_000 : 30_000;
    const req = http.request({ ...target(), method, path, timeout }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('error', reject);
      res.on('end', () => {
        const body = Buffer.concat(chunks);
        if (res.statusCode! < 300) resolve(body);
        else reject(new Error(`Docker ${method} ${path}: ${res.statusCode} ${body.toString().slice(0, 200)}`));
      });
    });
    req.on('timeout', () => req.destroy(new Error(`Docker ${method} ${path}: zaman aşımı`)));
    req.on('error', reject);
    req.end();
  });
}

export type ContainerSummary = { name: string; image: string; state: string; status: string; ignored: boolean };

export async function listContainers(): Promise<ContainerSummary[]> {
  const rows = JSON.parse((await request('GET', '/containers/json?all=1')).toString()) as {
    Names: string[];
    Image: string;
    State: string;
    Status: string;
    Labels?: Record<string, string>;
  }[];
  return rows.map((r) => ({
    name: (r.Names[0] ?? '').replace(/^\//, ''),
    image: r.Image,
    state: r.State,
    status: r.Status,
    ignored: r.Labels?.['log-triage.ignore'] === 'true',
  }));
}

export type ContainerDetail = {
  name: string;
  image: string;
  state: string;
  exitCode: number;
  oomKilled: boolean;
  health: string; // healthcheck tanımlı değilse "none"
  restartCount: number;
  restartPolicy: string;
  startedAt: string;
  finishedAt: string;
  tty: boolean;
  error: string;
  healthOutput: string;
  memoryLimit: number; // bayt, 0: sınırsız
  mounts: string[];
  ports: string[];
  envNames: string[]; // değerler burada atılır, programın geri kalanı görmez
  composeService: string;
  composeProject: string;
  dependsOn: string; // compose depends_on, ör. "db:service_healthy:false"
};

export async function inspectContainer(name: string): Promise<ContainerDetail> {
  const raw = JSON.parse((await request('GET', `/containers/${encodeURIComponent(name)}/json`)).toString());
  return {
    name: raw.Name.replace(/^\//, ''),
    image: raw.Config.Image,
    state: raw.State.Status,
    exitCode: raw.State.ExitCode,
    oomKilled: raw.State.OOMKilled,
    health: raw.State.Health?.Status ?? 'none',
    restartCount: raw.RestartCount,
    restartPolicy: raw.HostConfig.RestartPolicy?.Name || 'no',
    startedAt: raw.State.StartedAt,
    finishedAt: raw.State.FinishedAt,
    tty: raw.Config.Tty,
    error: mask(raw.State.Error ?? ''),
    healthOutput: mask(raw.State.Health?.Log?.at(-1)?.Output ?? '').slice(0, 500),
    memoryLimit: raw.HostConfig.Memory ?? 0,
    mounts: (raw.Mounts ?? []).map(
      (m: { Type: string; Destination: string; RW: boolean }) => `${m.Destination} (${m.Type}${m.RW ? '' : ', read-only'})`,
    ),
    ports: Object.entries(raw.HostConfig.PortBindings ?? {}).map(
      ([inside, binds]) => `${(binds as { HostPort: string }[] | null)?.map((b) => b.HostPort).join(',')}->${inside}`,
    ),
    envNames: (raw.Config.Env ?? []).map((pair: string) => pair.split('=', 1)[0]!),
    composeService: raw.Config.Labels?.['com.docker.compose.service'] ?? '',
    composeProject: raw.Config.Labels?.['com.docker.compose.project'] ?? '',
    dependsOn: raw.Config.Labels?.['com.docker.compose.depends_on'] ?? '',
  };
}

// Yalnız duruma bakarak bozuk sayılan container. Sıfır koduyla kapanan iş bozuk değildir.
export function isBroken(c: ContainerDetail): boolean {
  return (
    c.state === 'restarting' ||
    c.state === 'dead' ||
    (c.state === 'exited' && c.exitCode !== 0) ||
    (c.state === 'running' && c.health === 'unhealthy')
  );
}

// Durumun kanıt olarak alıntılanabilen tek satırlık hali
export function statusLine(c: ContainerDetail): string {
  return (
    `state=${c.state} exitCode=${c.exitCode} oomKilled=${c.oomKilled} health=${c.health} ` +
    `restartCount=${c.restartCount} restartPolicy=${c.restartPolicy}`
  );
}

export function describeContainer(c: ContainerDetail): string {
  const facts: [string, string][] = [
    ['image', c.image],
    ['composeService', c.composeService],
    ['composeProject', c.composeProject],
    ['dependsOn', c.dependsOn],
    ['startedAt', c.startedAt],
    ['finishedAt', c.state === 'running' ? '' : c.finishedAt],
    ['error', c.error],
    ['healthOutput', c.healthOutput],
    ['memoryLimit', c.memoryLimit ? `${Math.round(c.memoryLimit / 2 ** 20)} MiB` : 'none'],
    ['mounts', c.mounts.join(', ')],
    ['ports', c.ports.join(', ')],
    ['envNames', c.envNames.join(', ')],
  ];
  return [statusLine(c), ...facts.filter(([, value]) => value).map(([key, value]) => `${key}=${value}`)].join('\n');
}

export type LogLine = { time: string; stream: 'stdout' | 'stderr'; text: string };

// ponytail: cevap bellekte toplanıyor, üst sınır son 100 bin satır (en çok ~300 MB). Yetmezse akış olarak işlenir.
export const MAX_LINES = 100_000;

// cut: pencerenin başı okunmadı. digest.ts bunu agent'a söyler.
export type Log = LogLine[] & { cut?: boolean };

export async function readLogs(name: string, since: Date): Promise<Log> {
  const { tty } = await inspectContainer(name);
  const read = async (tail: number) =>
    parseLogs(
      await request(
        'GET',
        `/containers/${encodeURIComponent(name)}/logs?stdout=1&stderr=1&timestamps=1` +
          `&since=${Math.floor(since.getTime() / 1000)}&tail=${tail}`,
      ),
      tty,
    );
  // Log dosyasında bozuk satır varsa (ör. elektrik kesintisi) Docker okumayı orada keser, 200 döner ve hata vermez.
  // since'ten eski bir bozukluk bile yanıtı boşaltır. En yeni satıra ulaşana kadar daha yakından başlanır.
  // ponytail: yarılayarak küçülür, bozuk satırdan sonrasının en çok yarısı okunmadan kalabilir. Yetmezse aralıkta ikili arama.
  const newest = (await read(1)).at(-1)?.time ?? '';
  let tail = MAX_LINES;
  let lines = await read(tail);
  while (tail > 1 && (lines.at(-1)?.time ?? '') < newest) {
    tail = Math.floor(tail / 2);
    lines = await read(tail);
  }
  const masked = maskLines(lines.map((l) => l.text));
  return Object.assign(
    lines.map((l, i) => ({ ...l, text: masked[i]! })),
    { cut: lines.length >= tail },
  );
}

// TTY kapalıyken Docker her parçanın başına 8 bayt koyar: [akış, 0, 0, 0, uzunluk (uint32 BE)]
export function parseLogs(body: Buffer, tty: boolean): LogLine[] {
  const streams: Record<LogLine['stream'], Buffer[]> = { stdout: [], stderr: [] };
  if (tty) streams.stdout.push(body);
  else {
    for (let at = 0; at + 8 <= body.length; ) {
      const size = body.readUInt32BE(at + 4);
      streams[body[at] === 2 ? 'stderr' : 'stdout'].push(body.subarray(at + 8, at + 8 + size));
      at += 8 + size;
    }
  }
  const lines = (['stdout', 'stderr'] as const).flatMap((stream) =>
    Buffer.concat(streams[stream])
      .toString('utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const space = line.indexOf(' ');
        return { time: line.slice(0, space), stream, text: line.slice(space + 1).replace(/\r$/, '') };
      }),
  );
  return lines.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
}

// Docker'da yazan tek istek. Kurallar restart.ts içinde, doğrudan çağırma.
export async function requestRestart(name: string): Promise<void> {
  await request('POST', `/containers/${encodeURIComponent(name)}/restart`);
}

// Bilerek durdurmaları dinler, bağlantı kapanınca döner. Docker yalnız son 256 event'i sakladığı için
// sonradan sormak güvenilir değil, akış açık tutulur.
export function listenStops(since: Date, onStop: (name: string, at: number) => void): Promise<void> {
  const filters = encodeURIComponent(JSON.stringify({ type: ['container'], event: ['stop', 'kill'] }));
  const path = `/events?since=${Math.floor(since.getTime() / 1000)}&filters=${filters}`;
  return new Promise((resolve, reject) => {
    const req = http.request({ ...target(), path }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`Docker event akışı: ${res.statusCode}`));
        return;
      }
      const lines = createInterface({ input: res });
      lines.on('line', (line) => {
        if (!line.trim()) return;
        const event = JSON.parse(line) as {
          timeNano: number;
          Action: string;
          Actor: { Attributes: { name: string; signal?: string } };
        };
        // "docker kill" de bilerek durdurmadır. HUP gibi sinyaller container'ı durdurmaz, bellek sınırı kill event'i üretmez.
        const killed = event.Action === 'kill' && event.Actor.Attributes.signal === '9';
        if (event.Action === 'stop' || killed) onStop(event.Actor.Attributes.name, Math.round(event.timeNano / 1e6));
      });
      lines.on('close', resolve);
      lines.on('error', reject); // yarıda kopan bağlantının hatasını readline da yayar, dinlenmezse program çöker
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end();
  });
}
