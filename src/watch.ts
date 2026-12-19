import { AgentError } from './agent.ts';
import { correlate } from './correlate.ts';
import {
  activeIncidents,
  containerRow,
  ensureIncident,
  incidentById,
  openIncident,
  pruneRuns,
  saveRun,
  setContainer,
  updateIncident,
  type Incident,
} from './db.ts';
import { template } from './digest.ts';
import { inspectContainer, isBroken, listContainers, readLogs, statusLine, type ContainerDetail } from './docker.ts';
import { normalizeQuote } from './evidence.ts';
import { notify } from './notify.ts';
import { stoppedByUser } from './restart.ts';
import { triage, type Finding, type TriageResult } from './triage.ts';

const MINUTE = 60_000;
const CONCURRENCY = 3;
// 24 saat sorunsuz çalışınca olay kapanır. Günlük tarama birkaç dakika erken koşabilir diye pay var.
const CLOSE_AFTER = 23.5 * 60 * MINUTE;
const COOLDOWN = 10 * MINUTE; // aynı container için iki durum incelemesi arasındaki en kısa süre
const FAILED = 'failed'; // son inceleme hata verdi
const RETRY_FAILED = 60 * MINUTE; // yarıda kalan inceleme de para harcamış olabilir, sık denenmez
const STABLE_AFTER = 10 * MINUTE; // bu kadar ayakta kalmadan "düzeldi" sayılmaz

export async function pool<T, R>(items: T[], size: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await work(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: size }, lane));
  return results;
}

// Modele ulaşılamadığında kullanıcı yine de container'ın durduğunu öğrensin
function stateFinding(c: ContainerDetail): Finding {
  return {
    severity: 'critical',
    title:
      c.state === 'running'
        ? { tr: `${c.name} sağlık kontrolünden geçemiyor`, en: `${c.name} is failing its health check` }
        : { tr: `${c.name} çalışmıyor`, en: `${c.name} is not running` },
    explanation: {
      tr: 'Modele ulaşılamadığı için loglar incelenemedi. Bu kayıt yalnız container durumuna dayanıyor.',
      en: 'The model could not be reached, so the log was not analysed. This record is based on container state only.',
    },
    suggestion: { tr: 'Container loglarına bakın.', en: 'Check the container logs.' },
    evidence: [statusLine(c)],
    compose_suggestion: null,
  };
}

// İnceleme sonucunu olaya işler, yeni ya da yeniden başlayan bir sorunsa olayı döndürür
export function record(result: Pick<TriageResult, 'container' | 'findings' | 'restart' | 'restartSkipped'>, at: number): Incident | null {
  const before = openIncident(result.container);
  if (!result.findings.length && !result.restart) {
    if (before && at - before.last_seen_at >= CLOSE_AFTER) updateIncident(before.id, { active: false, closed_at: at });
    else if (before) updateIncident(before.id, { active: false });
    return null;
  }
  const incident = before ?? ensureIncident(result.container, at);
  const wasNews = !before?.findings.length || !before.active;
  updateIncident(incident.id, {
    last_seen_at: at,
    active: result.restart !== 'fixed',
    ...(result.findings.length && { findings: result.findings }),
    ...(result.restart && { restart_outcome: result.restart }),
    restart_skipped: result.restartSkipped,
    // Restart'tan sonra sorun geri geldiyse restart çözmemiş demektir
    ...(!result.restart && incident.restart_outcome === 'fixed' && { restart_outcome: 'persists' as const }),
  });
  return wasNews ? openIncident(result.container) : null;
}

// Agent aynı loga bir taramada "sorun var", sonrakinde "sorun yok" diyebiliyor. Önceki incelemeden sonra bulgunun bütün
// kanıt satırları yeniden yazıldıysa sorun sürüyordur, agent'ın sözüyle düzelmiş sayılmaz.
export async function stillLogged({ container, findings, last_seen_at }: Incident): Promise<Finding[]> {
  const lines = (await readLogs(container, new Date(last_seen_at))).map((l) => template(l.text));
  const repeats = (quote: string) => lines.some((line) => line.includes(template(normalizeQuote(quote))));
  return findings.filter((f) => f.evidence.length > 0 && f.evidence.every(repeats));
}

const busy = new Set<string>();

// Panelin gösterdiği ilerleme
export const progress = { scanning: false, nextScanAt: null as number | null };

type Outcome = { result: TriageResult | null; news: Incident | null; error: string | null };

async function inspectOne(container: string, kind: 'scan' | 'check', model: string): Promise<Outcome> {
  if (busy.has(container)) return { result: null, news: null, error: null };
  busy.add(container);
  const at = Date.now();
  let failed = false;
  try {
    const result = await triage(container, { model });
    const before = openIncident(container);
    if (before?.active && !result.findings.length && !result.restart) result.findings = await stillLogged(before);
    const news = record(result, at);
    if (result.trace) {
      saveRun({ kind, container, incidentId: openIncident(container)?.id ?? null, at, trace: result.trace });
    }
    return { result, news, error: null };
  } catch (e) {
    failed = true;
    const error = String(e);
    console.error(`${container} incelenemedi: ${error}`);
    const detail = await inspectContainer(container).catch(() => null);
    const broken = detail && isBroken(detail) && !stoppedByUser(detail);
    // Daha önce yapılmış gerçek bir incelemenin üstüne yazma
    const findings = broken && !openIncident(container)?.findings.length ? [stateFinding(detail)] : [];
    const news = findings.length ? record({ container, findings, restart: null, restartSkipped: null }, at) : null;
    saveRun({ kind, container, incidentId: openIncident(container)?.id ?? null, at, trace: e instanceof AgentError ? e.trace : null, error });
    return { result: null, news, error };
  } finally {
    // İncelenen son durum, restart olduysa sonrası. İnceleme tamamlandıysa aynı durum için bir daha model çağrılmaz.
    const last = await inspectContainer(container).catch(() => null);
    setContainer(container, { triaged_at: at, seen_state: last && isBroken(last) ? (failed ? FAILED : signature(last)) : null });
    busy.delete(container);
  }
}

async function linkIncidents(model: string): Promise<void> {
  const open = activeIncidents().filter((i) => i.findings.length);
  if (open.length < 2) return;
  const at = Date.now();
  try {
    const { groups, trace } = await correlate(open, model);
    const id = (name: string) => open.find((i) => i.container === name)!.id;
    for (const i of open) updateIncident(i.id, { root_id: null, root_reason: null });
    for (const g of groups) {
      for (const name of g.affected) updateIncident(id(name), { root_id: id(g.root), root_reason: g.reason });
    }
    saveRun({ kind: 'correlate', container: null, incidentId: null, at, trace });
  } catch (e) {
    console.error(`Birleştirme yapılamadı: ${e}`);
    saveRun({ kind: 'correlate', container: null, incidentId: null, at, trace: e instanceof AgentError ? e.trace : null, error: String(e) });
  }
}

async function inspectMany(names: string[], kind: 'scan' | 'check', model: string): Promise<Outcome[]> {
  const outcomes = await pool(names, CONCURRENCY, (name) => inspectOne(name, kind, model));
  const news = outcomes.flatMap((o) => (o.news ? [o.news.id] : []));
  if (news.length) {
    await linkIncidents(model);
    const current = news.flatMap((id) => incidentById(id) ?? []);
    await notify(current, activeIncidents());
  }
  return outcomes;
}

// Günlük tarama: bütün container'ların son 24 saati
export async function scan(model: string): Promise<Outcome[]> {
  if (progress.scanning) return []; // elle başlatılan ile günlük tarama üst üste binmesin
  progress.scanning = true;
  try {
    const names = (await listContainers()).filter((c) => !c.ignored).map((c) => c.name);
    const outcomes = await inspectMany(names, 'scan', model);
    pruneRuns(Date.now());
    return outcomes;
  } finally {
    progress.scanning = false;
  }
}

// Sürekli yeniden başlayan container'da bitiş zamanı her turda değişir, imzaya girerse her turda model çağrılır
const signature = (c: ContainerDetail) =>
  c.state === 'restarting' ? 'restarting' : `${c.state}|${c.exitCode}|${c.health}|${c.state === 'exited' ? c.finishedAt : ''}`;

// Yeni bozulan container'lar. Yalnız durum okunur, model çağrılmaz.
export async function newlyBroken(now = Date.now()): Promise<string[]> {
  const todo: string[] = [];
  for (const { name, ignored } of await listContainers()) {
    if (ignored) continue;
    const c = await inspectContainer(name).catch(() => null); // liste ile okuma arasında silinmiş olabilir
    if (!c) continue;
    const row = containerRow(name);
    const open = openIncident(name);
    if (!isBroken(c) || stoppedByUser(c)) {
      // last_seen_at bozuk kaldıkça ilerler: sağlık kontrolü kısa süre düzelip bozulan container da düzelmiş sayılmaz
      const since = Math.max(Date.parse(c.startedAt), open?.last_seen_at ?? 0);
      if (row.seen_state && (c.state !== 'running' || now - since >= STABLE_AFTER)) {
        setContainer(name, { seen_state: null });
        // Sorunu Docker'ın durumu göstermişti, düzeldiğini de o gösterir. Logda süren başka sorunu günlük tarama yine açar.
        if (open && !isBroken(c)) updateIncident(open.id, { active: false });
      }
      continue;
    }
    if (row.seen_state === signature(c)) {
      if (open) updateIncident(open.id, { last_seen_at: now });
      continue;
    }
    if (row.triaged_at && now - row.triaged_at < (row.seen_state === FAILED ? RETRY_FAILED : COOLDOWN)) continue;
    todo.push(name);
  }
  return todo;
}

// Sık kontrol
export async function check(model: string): Promise<Outcome[]> {
  return inspectMany(await newlyBroken(), 'check', model);
}

// Yerel saatle bir sonraki "HH:MM"
export function nextAt(time: string, now = new Date()): Date {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match) throw new Error(`Saat HH:MM biçiminde olmalı: ${time}`);
  const next = new Date(now);
  next.setHours(Number(match[1]), Number(match[2]), 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  return next;
}
