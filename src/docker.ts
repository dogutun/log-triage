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
