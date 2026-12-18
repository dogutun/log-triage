import http from 'node:http';

// DOCKER_HOST: "tcp://host:port" (socket-proxy, testler) ya da "unix:///var/run/docker.sock"
function target(): http.RequestOptions {
  const host = process.env.DOCKER_HOST || 'unix:///var/run/docker.sock';
  if (host.startsWith('unix://')) return { socketPath: host.slice('unix://'.length) };
  const url = new URL(host);
  return { host: url.hostname, port: url.port || 2375 };
}

function request(method: 'GET' | 'POST', path: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const req = http.request({ ...target(), method, path, timeout: 30_000 }, (res) => {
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

export type ContainerSummary = { name: string; image: string; state: string; status: string };

export async function listContainers(): Promise<ContainerSummary[]> {
  const rows = JSON.parse((await request('GET', '/containers/json?all=1')).toString()) as {
    Names: string[];
    Image: string;
    State: string;
    Status: string;
  }[];
  return rows.map((r) => ({
    name: (r.Names[0] ?? '').replace(/^\//, ''),
    image: r.Image,
    state: r.State,
    status: r.Status,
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
  };
}

// Durumun kanıt olarak alıntılanabilen tek satırlık hali
export function statusLine(c: ContainerDetail): string {
  return (
    `state=${c.state} exitCode=${c.exitCode} oomKilled=${c.oomKilled} health=${c.health} ` +
    `restartCount=${c.restartCount} restartPolicy=${c.restartPolicy}`
  );
}

export type LogLine = { time: string; stream: 'stdout' | 'stderr'; text: string };

// ponytail: cevap bellekte toplanıyor, üst sınır son 20 bin satır. Yetmezse akış olarak işlenir.
const MAX_LINES = 20_000;

export async function readLogs(name: string, since: Date): Promise<LogLine[]> {
  const { tty } = await inspectContainer(name);
  const body = await request(
    'GET',
    `/containers/${encodeURIComponent(name)}/logs?stdout=1&stderr=1&timestamps=1` +
      `&since=${Math.floor(since.getTime() / 1000)}&tail=${MAX_LINES}`,
  );
  return parseLogs(body, tty);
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
