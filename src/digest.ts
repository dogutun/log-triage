import type { LogLine } from './docker.ts';

// Log özeti: yalnız sayıları ve kimlikleri farklı olan satırlar tek kalıpta toplanır.
// Agent binlerce satır yerine her kalıptan bir örnek, kaç kez ve ne zaman geçtiğini görür.

const MAX_PATTERNS = 80;
const MAX_TEXT = 400;
const TAIL = 8;
const ALARM =
  /error|fatal|panic|exception|fail|denied|refused|reject|time(?:d )?out|unable|cannot|warn|critical|unhealthy|expired|exceeded|invalid|kill/i;

export function template(text: string): string {
  return (
    text
      .slice(0, 600)
      // HTTP hataları başarılı isteklerle aynı kalıba düşmesin
      .replace(/(HTTP\/[\d.]{1,3}"? |status\D{1,4}|\b(?:GET|POST|PUT|PATCH|DELETE|HEAD) \S{1,200} )([45])\d\d\b/g, '$1$2xx')
      // Başarılı isteklerde yolun kendisi önemli değil
      .replace(/^(?!.*[45]xx)(.*\b(?:GET|POST|PUT|PATCH|DELETE|HEAD) )\S+/, '$1/…')
      // İçinde rakam geçen her sözcük: sayı, tarih, IP, UUID, hash
      .replace(/\b(?![45]xx\b)(?=\w*\d)\w+/g, '#')
      .replace(/#(?:[.:\-+/]#)+/g, '#')
  );
}

type Pattern = { count: number; first: string; last: string; sample: string };

const minute = (iso: string) => iso.slice(0, 16).replace('T', ' ');
const clip = (text: string) => (text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text);

function median(values: number[]): number {
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
}

export function digest(lines: LogLine[], now = new Date()): string {
  if (!lines.length) return 'No log lines in this window.';

  const patterns = new Map<string, Pattern>();
  for (const { time, text } of lines) {
    const key = template(text);
    const seen = patterns.get(key);
    if (seen) Object.assign(seen, { count: seen.count + 1, last: time, sample: text });
    else patterns.set(key, { count: 1, first: time, last: time, sample: text });
  }

  // Sığmazsa önce uyarı içerenler, sonra seyrek olanlar kalır
  const ranked = [...patterns.values()].sort(
    (a, b) => Number(ALARM.test(b.sample)) - Number(ALARM.test(a.sample)) || a.count - b.count,
  );
  const shown = ranked.slice(0, MAX_PATTERNS).sort((a, b) => (a.first < b.first ? -1 : 1));
  const hidden = ranked.slice(MAX_PATTERNS);

  const times = lines.map((l) => Date.parse(l.time));
  const gap = median(times.slice(1).map((t, i) => t - times[i]!)) / 60_000;
  const silent = (now.getTime() - times.at(-1)!) / 60_000;

  return [
    `${lines.length} lines, ${patterns.size} distinct patterns. Times are UTC, now is ${minute(now.toISOString())}.`,
    `Last line was ${silent.toFixed(0)} min ago. Typical gap between lines: ${gap.toFixed(1)} min.`,
    '',
    'count | first seen | last seen | latest example',
    ...shown.map((p) => `${p.count}x | ${minute(p.first)} | ${minute(p.last)} | ${clip(p.sample)}`),
    ...(hidden.length
      ? [`(${hidden.length} more patterns not shown, ${hidden.reduce((n, p) => n + p.count, 0)} lines)`]
      : []),
    '',
    `Last ${Math.min(TAIL, lines.length)} lines:`,
    ...lines.slice(-TAIL).map((l) => `${l.time.slice(0, 19)}Z ${clip(l.text)}`),
  ].join('\n');
}
