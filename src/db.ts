import { existsSync, mkdirSync } from 'node:fs';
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
CREATE INDEX IF NOT EXISTS run_by_container ON run(container, at);
CREATE TABLE IF NOT EXISTS note (  -- kullanıcının "bu gürültü" dediği bulgular
  id INTEGER PRIMARY KEY,
  container TEXT NOT NULL,
  incident_id INTEGER REFERENCES incident(id),
  at INTEGER NOT NULL,
  title TEXT NOT NULL,
  evidence TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS session (  -- panel oturumları
  id TEXT PRIMARY KEY,  -- çerezdeki belirtecin özeti, kendisi hiçbir yerde durmaz
  expires_at INTEGER NOT NULL
);
`;

const DEFAULT_DIR = fileURLToPath(new URL('../data', import.meta.url));

// MCP sunucusu ayrı bir süreç olduğu için aynı dosyayı iki süreç açar, busy_timeout bunun için.
// Docker Desktop'ta Windows diski için iki önlem var: WAL'ın paylaşımlı belleği programı çökertiyor (SIGBUS),
// yeni dosyanın inode'u da ilk yazışta değiştiği için SQLite sonrakileri reddediyor. İlk yazış bu yüzden ayrı bir bağlantıyla yapılır.
let open: { dir: string; db: DatabaseSync } | undefined;

export function db(): DatabaseSync {
  const dir = process.env.DATA_DIR || DEFAULT_DIR;
  if (open?.dir !== dir) {
    open?.db.close();
    mkdirSync(dir, { recursive: true });
    const file = join(dir, 'log-triage.db');
    if (!existsSync(file)) {
      const first = new DatabaseSync(file);
      first.exec('PRAGMA journal_mode = MEMORY; PRAGMA user_version = 1;');
      first.close();
    }
    const handle = new DatabaseSync(file);
    handle.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = DELETE; PRAGMA foreign_keys = ON;');
    handle.exec(SCHEMA);
    open = { dir, db: handle };
  }
  return open.db;
}

export function addSession(id: string, expiresAt: number): void {
  db().prepare('DELETE FROM session WHERE expires_at <= ?').run(Date.now());
  db().prepare('INSERT INTO session (id, expires_at) VALUES (?, ?)').run(id, expiresAt);
}

export function hasSession(id: string): boolean {
  return db().prepare('SELECT 1 FROM session WHERE id = ? AND expires_at > ?').get(id, Date.now()) !== undefined;
}

export function deleteSession(id: string): void {
  db().prepare('DELETE FROM session WHERE id = ?').run(id);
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

const DAY = 24 * 60 * 60_000;

export type Run = { id: number; kind: string; container: string | null; at: number; trace: Trace | null; error: string | null };

export function runsOf(container: string): Run[] {
  return db()
    .prepare('SELECT id, kind, container, at, trace, error FROM run WHERE container = ? ORDER BY at DESC LIMIT 10')
    .all(container)
    .map((r) => ({ ...r, trace: r.trace ? JSON.parse(r.trace as string) : null }) as Run);
}

// Her container'ın son incelemesi
export function lastRuns(): { container: string; at: number; error: string | null }[] {
  return db()
    .prepare('SELECT container, MAX(at) AS at, error FROM run WHERE container IS NOT NULL GROUP BY container')
    .all() as { container: string; at: number; error: string | null }[];
}

export function lastScanAt(): number | null {
  return db().prepare("SELECT MAX(at) AS at FROM run WHERE kind = 'scan'").get()!.at as number | null;
}

export function pruneRuns(now: number): void {
  db().prepare('DELETE FROM run WHERE at < ?').run(now - 30 * DAY);
}

export function openIncidents(): Incident[] {
  return db().prepare("SELECT * FROM incident WHERE findings <> '[]' AND closed_at IS NULL ORDER BY last_seen_at DESC").all().map(toIncident);
}

// [from, to) aralığında görülen olaylar. Sürmekte olan olay açıldığından bu yana her gün görülmüş sayılır.
export function incidentsBetween(from: number, to: number): Incident[] {
  return db()
    .prepare(
      `SELECT * FROM incident WHERE findings <> '[]' AND opened_at < ?
         AND ((closed_at IS NULL AND active = 1) OR last_seen_at >= ?) ORDER BY last_seen_at DESC`,
    )
    .all(to, from)
    .map(toIncident);
}

export function incidentById(id: number): Incident | null {
  const row = db().prepare('SELECT * FROM incident WHERE id = ?').get(id);
  return row ? toIncident(row) : null;
}

export type Note = { id: number; container: string; incident_id: number | null; at: number; title: { tr: string; en: string }; evidence: string[] };

export function notes(container?: string): Note[] {
  return db()
    .prepare('SELECT * FROM note WHERE ?1 IS NULL OR container = ?1 ORDER BY at DESC')
    .all(container ?? null)
    .map((r) => ({ ...r, title: JSON.parse(r.title as string), evidence: JSON.parse(r.evidence as string) }) as Note);
}

export function addNote(container: string, findings: Pick<Finding, 'title' | 'evidence'>[], incidentId: number | null = null): void {
  for (const f of findings) {
    db()
      .prepare('INSERT INTO note (container, incident_id, at, title, evidence) VALUES (?, ?, ?, ?, ?)')
      .run(container, incidentId, Date.now(), JSON.stringify(f.title), JSON.stringify(f.evidence));
  }
}

// Kapanmış son olaylar. Gürültü sayılanlar gerçek sorun değildir, geçmişe girmez.
export function pastIncidents(container: string): Incident[] {
  return db()
    .prepare(
      `SELECT * FROM incident WHERE container = ? AND closed_at IS NOT NULL AND findings <> '[]'
         AND id NOT IN (SELECT incident_id FROM note WHERE incident_id IS NOT NULL)
       ORDER BY opened_at DESC LIMIT 5`,
    )
    .all(container)
    .map(toIncident);
}

export function deleteNote(id: number): void {
  db().prepare('DELETE FROM note WHERE id = ?').run(id);
}

// Gürültü işaretini geri alır: notlar silinir, olay işaretten önceki haliyle yeniden açılır.
// Container'ın bu arada açılmış başka bir olayı varsa one_open_incident izin vermez, eskisi kapalı kalır.
export function undoNoise(incidentId: number): void {
  const { changes } = db().prepare('DELETE FROM note WHERE incident_id = ?').run(incidentId);
  if (changes) db().prepare('UPDATE OR IGNORE incident SET closed_at = NULL WHERE id = ?').run(incidentId);
}
