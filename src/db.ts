import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import type { Trace } from './agent.ts';
import type { Finding } from './triage.ts';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS container (
  name TEXT PRIMARY KEY,
  mode TEXT NOT NULL DEFAULT 'report' CHECK (mode IN ('report', 'restart')),
  seen_state TEXT,     -- son incelenen bozuk durum, aynısı tekrar tekrar modele gitmesin
  triaged_at INTEGER,
  stopped_at INTEGER   -- son "docker stop" zamanı
);
CREATE TABLE IF NOT EXISTS incident (
  id INTEGER PRIMARY KEY,
  container TEXT NOT NULL,
  opened_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  closed_at INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  restarted_at INTEGER,
  restart_outcome TEXT CHECK (restart_outcome IN ('fixed', 'persists')),
  restart_skipped TEXT,
  findings TEXT NOT NULL DEFAULT '[]',
  root_id INTEGER REFERENCES incident(id),
  root_reason TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_incident ON incident(container) WHERE closed_at IS NULL;
CREATE TABLE IF NOT EXISTS run (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,
  container TEXT,
  incident_id INTEGER REFERENCES incident(id),
  at INTEGER NOT NULL,
  trace TEXT,
  error TEXT
);
`;

const DEFAULT_DIR = fileURLToPath(new URL('../data', import.meta.url));

// MCP sunucusu ayrı bir süreç olduğu için aynı dosyayı iki süreç açar, WAL bunun için.
let open: { dir: string; db: DatabaseSync } | undefined;

export function db(): DatabaseSync {
  const dir = process.env.DATA_DIR || DEFAULT_DIR;
  if (open?.dir !== dir) {
    open?.db.close();
    mkdirSync(dir, { recursive: true });
    const handle = new DatabaseSync(join(dir, 'log-triage.db'));
    handle.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
    handle.exec(SCHEMA);
    open = { dir, db: handle };
  }
  return open.db;
}

export type Mode = 'report' | 'restart';
export type ContainerRow = {
  mode: Mode;
  seen_state: string | null;
  triaged_at: number | null;
  stopped_at: number | null;
};

export function containerRow(name: string): ContainerRow {
  const row = db().prepare('SELECT mode, seen_state, triaged_at, stopped_at FROM container WHERE name = ?').get(name);
  return (row as ContainerRow | undefined) ?? { mode: 'report', seen_state: null, triaged_at: null, stopped_at: null };
}

export function setContainer(name: string, change: Partial<ContainerRow>): void {
  const next = { ...containerRow(name), ...change };
  db()
    .prepare(
      `INSERT INTO container (name, mode, seen_state, triaged_at, stopped_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(name) DO UPDATE SET mode = excluded.mode, seen_state = excluded.seen_state,
         triaged_at = excluded.triaged_at, stopped_at = excluded.stopped_at`,
    )
    .run(name, next.mode, next.seen_state, next.triaged_at, next.stopped_at);
}

export type Incident = {
  id: number;
  container: string;
  opened_at: number;
  last_seen_at: number;
  closed_at: number | null;
  active: boolean;
  restarted_at: number | null;
  restart_outcome: 'fixed' | 'persists' | null;
  restart_skipped: string | null;
  findings: Finding[];
  root_id: number | null;
  root_reason: { tr: string; en: string } | null;
};

const toIncident = (row: Record<string, unknown>): Incident =>
  ({
    ...row,
    active: row.active === 1,
    findings: JSON.parse(row.findings as string),
    root_reason: row.root_reason ? JSON.parse(row.root_reason as string) : null,
  }) as Incident;

export function openIncident(container: string): Incident | null {
  const row = db().prepare('SELECT * FROM incident WHERE container = ? AND closed_at IS NULL').get(container);
  return row ? toIncident(row) : null;
}

export function activeIncidents(): Incident[] {
  return db().prepare('SELECT * FROM incident WHERE closed_at IS NULL AND active = 1 ORDER BY id').all().map(toIncident);
}

export function ensureIncident(container: string, at: number): Incident {
  db()
    .prepare('INSERT INTO incident (container, opened_at, last_seen_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
    .run(container, at, at);
  return openIncident(container)!;
}

// Restart hakkını tek SQL ifadesiyle alır. Docker çağrısı yarıda kalsa bile hak ikinci kez verilmez.
export function claimRestart(container: string, at: number): boolean {
  const { id } = ensureIncident(container, at);
  const result = db().prepare('UPDATE incident SET restarted_at = ? WHERE id = ? AND restarted_at IS NULL').run(at, id);
  return result.changes === 1;
}

export function updateIncident(
  id: number,
  change: Partial<Pick<Incident, 'last_seen_at' | 'closed_at' | 'active' | 'restart_outcome' | 'restart_skipped' | 'findings' | 'root_id' | 'root_reason'>>,
): void {
  for (const [key, value] of Object.entries(change)) {
    const stored = typeof value === 'boolean' ? Number(value) : value && typeof value === 'object' ? JSON.stringify(value) : value;
    // Sütun adı dışarıdan gelmiyor, yukarıdaki tip sınırlıyor
    db().prepare(`UPDATE incident SET ${key} = ? WHERE id = ?`).run(stored as string | number | null, id);
  }
}

export function saveRun(run: {
  kind: 'scan' | 'check' | 'correlate';
  container: string | null;
  incidentId: number | null;
  at: number;
  trace: Trace | null;
  error?: string;
}): void {
  db()
    .prepare('INSERT INTO run (kind, container, incident_id, at, trace, error) VALUES (?, ?, ?, ?, ?, ?)')
    .run(run.kind, run.container, run.incidentId, run.at, run.trace && JSON.stringify(run.trace), run.error ?? null);
}
