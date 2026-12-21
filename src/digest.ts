import type { Log, LogLine } from './docker.ts';

// Log özeti: yalnız sayıları ve kimlikleri farklı olan satırlar tek kalıpta toplanır.
// Agent binlerce satır yerine her kalıptan bir örnek, kaç kez ve ne zaman geçtiğini görür.

const MAX_PATTERNS = 80;
const MAX_TEXT = 400;
const TAIL = 8;
const ALARM =
  /error|fatal|panic|exception|fail|denied|refused|reject|time(?:d )?out|unable|cannot|warn|critical|unhealthy|expired|exceeded|invalid|kill/i;

// ASCII dışı rakamlar aşağıdaki \d ve \w kurallarına takılmaz, böylece kalıpta kalır
const keepDigits = (n: string) => n.replace(/\d/g, (d) => String.fromCharCode(0xff10 + Number(d)));

export function template(text: string): string {
  return (
    text
      .slice(0, 600)
      // HTTP hataları başarılı isteklerle aynı kalıba düşmesin
      .replace(/(HTTP\/[\d.]{1,3}"? |status\D{1,4}|\b(?:GET|POST|PUT|PATCH|DELETE|HEAD) \S{1,200} )([45])\d\d\b/g, '$1$2xx')
      // Başarılı isteklerde yolun kendisi önemli değil
      .replace(/^(?!.*[45]xx)(.*\b(?:GET|POST|PUT|PATCH|DELETE|HEAD) )\S+/, '$1/…')
      // exit=0 ile exit=2 aynı şey değildir
      .replace(/\b((?:exit(?:ed)?|code|status|errno|rc|signal)["']?[ =:]{1,3})(\d{1,3})\b/gi, (_, key, n) => key + keepDigits(n))
      // İçinde rakam geçen her sözcük: sayı, tarih, IP, UUID, hash
      .replace(/\b(?![45]xx\b)(?=\w*\d)\w+/g, '#')
      .replace(/#(?:[.:\-+/]#)+/g, '#')
  );
}

// Ölçü olabilecek sayılar. IP, tarih, saat ve kimlik parçaları dışarıda kalır.
const MEASURE = /(?<![\w./-]|\d:)(\d+(?:\.\d+)?)(?:%|ms|s|m|h|[kKMGT]?i?B)?(?![\w:/-]|\.\d)/g;
const measures = (text: string) => [...text.slice(0, 600).matchAll(MEASURE)].map((m) => Number(m[1]));

type Pattern = { count: number; first: string; last: string; pause: number; sample: string; ranges: [min: number, max: number][] };

const showRanges = (p: Pattern) =>
  p.ranges.filter(([min, max]) => min !== max).slice(0, 4).map(([min, max]) => `${min}..${max}`).join(', ') || '-';

// Bir satırın logun geri kalanına ne kadar benzemediği: en seyrek üç sözcüğünün ortalama seyrekliği
function oddity(lines: LogLine[]): (text: string) => number {
  const words = (text: string) => new Set(text.slice(0, 600).toLowerCase().match(/[a-zçğıöşü_]{3,}/g));
  const seenIn = new Map<string, number>();
  for (const { text } of lines) for (const word of words(text)) seenIn.set(word, (seenIn.get(word) ?? 0) + 1);
  return (text) => {
    const rare = [...words(text)].map((w) => Math.log(lines.length / seenIn.get(w)!)).sort((a, b) => b - a).slice(0, 3);
    return rare.length ? rare.reduce((a, b) => a + b, 0) / rare.length : 0;
  };
}

const minute = (iso: string) => iso.slice(0, 16).replace('T', ' ');
const clip = (text: string) => (text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text);

function median(values: number[]): number {
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
}

const MINUTE = 60_000;
const QUIET = 10 * MINUTE; // bundan kısa ara bir şey söylemez
const RHYTHM = 60 * MINUTE; // bundan kısa süre yazılan satırlardan olağan aralık çıkmaz
const since = (ms: number) => `${(ms / MINUTE).toFixed(ms < QUIET ? 1 : 0)} min`;

// Zaman hesabını agent'a bırakmak iki yanlış alarma yol açtı: kesilmiş hatayı sürüyor, uyarıların bitmesini donma sandı.
// Önceki en uzun aranın üç katı boyunca görünmeyen uyarı kesilmiştir. Öbek öbek gelen hata bu ölçüyle kesilmiş sayılmaz.
function lastSeen({ sample, count, last, pause }: Pattern, now: number, running: boolean): string {
  if (!running || !ALARM.test(sample)) return minute(last);
  const quiet = now - Date.parse(last);
  const stopped = count > 2 && quiet > Math.max(QUIET, 3 * pause);
  return `${minute(last)}, ${since(quiet)} ago${count > 2 ? `, longest pause ${since(pause)}` : ''}${stopped ? ', stopped' : ''}`;
}

// Sessizlik yalnız olağan satırlarla ölçülür: uyarı içermeyen ve bir uyarının devamı (stack trace) olmayan satırlar
function silence(lines: Log, now: number): string {
  let alarmAt = -Infinity;
  const ordinary: number[] = [];
  for (const { time, text } of lines) {
    const at = Date.parse(time);
    if (ALARM.test(text)) alarmAt = at;
    else if (at - alarmAt > 1_000) ordinary.push(at);
  }
  if (!ordinary.length) return 'This log holds only warnings and errors: a quiet period means that no new ones came.';
  const quiet = now - ordinary.at(-1)!;
  if (ordinary.length < 10 || ordinary.at(-1)! - ordinary[0]! < RHYTHM) {
    return 'Ordinary lines are too few or too close together to know how often this container writes: a quiet period proves nothing.';
  }
  const gaps = ordinary.slice(1).map((t, i) => t - ordinary[i]!);
  const longest = gaps.reduce((a, b) => Math.max(a, b), 0);
  const verdict = quiet > Math.max(QUIET, 3 * longest) ? 'unusual' : 'normal';
  return `Ordinary lines come every ${since(median(gaps))}, longest pause ${since(longest)}. The last one was ${since(quiet)} ago, which is ${verdict}.`;
}

// Logun başı okunmadıysa ilk görülme saati sorunun başlangıcı olmayabilir
export const cutNote = (lines: Log, now = new Date()): string[] =>
  !lines.cut
    ? []
    : [
        `Only the newest ${lines.length} lines were read, the last ${((now.getTime() - Date.parse(lines[0]!.time)) / 3_600_000).toFixed(1)} hours. ` +
          'The log goes back further, so when a problem that was already there began is unknown.',
      ];

// running: container durmuşsa hataların ve satırların kesilmesi düzelme ya da donma değildir
export function digest(lines: Log, now = new Date(), running = true): string {
  if (!lines.length) return 'No log lines in this window.';

  const patterns = new Map<string, Pattern>();
  for (const { time, text } of lines) {
    const key = template(text);
    const seen = patterns.get(key);
    const numbers = measures(text);
    if (!seen) {
      patterns.set(key, { count: 1, first: time, last: time, pause: 0, sample: text, ranges: numbers.map((n) => [n, n]) });
      continue;
    }
    const pause = Math.max(seen.pause, Date.parse(time) - Date.parse(seen.last));
    Object.assign(seen, { count: seen.count + 1, last: time, pause, sample: text });
    if (numbers.length === seen.ranges.length) {
      seen.ranges = seen.ranges.map(([min, max], i) => [Math.min(min, numbers[i]!), Math.max(max, numbers[i]!)]);
    }
  }

  // Sığmazsa önce uyarı içerenler, sonra logun geri kalanına en az benzeyenler kalır
  const odd = oddity(lines);
  const ranked = [...patterns.values()]
    .map((p) => ({ p, alarm: Number(ALARM.test(p.sample)), odd: odd(p.sample) }))
    .sort((a, b) => b.alarm - a.alarm || b.odd - a.odd)
    .map(({ p }) => p);
  const shown = ranked.slice(0, MAX_PATTERNS).sort((a, b) => (a.first < b.first ? -1 : 1));
  const hidden = ranked.slice(MAX_PATTERNS);

  // Kesilen logun başından beri yinelenen kalıp daha eski olabilir. Saat hiç yazılmaz: "before" diye işaretlenince bile
  // agent onu sorunun başlangıcı sandı.
  // Çok satırlı hatalar öbek öbek gelir: ilk öbek kesilmiş olabilir, bu yüzden okunan sürenin %1'i kadar pay var.
  const start = Date.parse(lines[0]!.time);
  const slack = (Date.parse(lines.at(-1)!.time) - start) / 100;
  const firstSeen = ({ first, last, count }: Pattern) => {
    const every = (Date.parse(last) - Date.parse(first)) / (count - 1);
    const older = lines.cut && count > 1 && Date.parse(first) - start <= Math.max(2 * every, slack);
    return older ? 'unknown, log cut' : minute(first);
  };

  return [
    `${lines.length} lines, ${patterns.size} distinct patterns. Times are UTC, now is ${minute(now.toISOString())}.`,
    `Last line was ${since(now.getTime() - Date.parse(lines.at(-1)!.time))} ago.${running ? ` ${silence(lines, now.getTime())}` : ''}`,
    ...cutNote(lines, now),
    '',
    'count | first seen | last seen | range of varying numbers | latest example',
    ...shown.map((p) => `${p.count}x | ${firstSeen(p)} | ${lastSeen(p, now.getTime(), running)} | ${showRanges(p)} | ${clip(p.sample)}`),
    ...(hidden.length
      ? [`(${hidden.length} more patterns not shown, ${hidden.reduce((n, p) => n + p.count, 0)} lines)`]
      : []),
    '',
    `Last ${Math.min(TAIL, lines.length)} lines:`,
    ...lines.slice(-TAIL).map((l) => `${l.time.slice(0, 19)}Z ${clip(l.text)}`),
  ].join('\n');
}
