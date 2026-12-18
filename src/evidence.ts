import { describeContainer, inspectContainer, readLogs } from './docker.ts';

const WEEK_MS = 7 * 24 * 60 * 60_000; // read_logs tool'unun görebildiği en eski zaman

export const normalizeQuote = (quote: string) =>
  quote
    .trim()
    .replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z\s+/, '')
    .replace(/…$/, '');

// Alıntı logda ya da durum bilgisinde birebir geçmeli
export function isQuoted(quote: string, source: string[]): boolean {
  const text = normalizeQuote(quote);
  return text.length >= 8 && source.some((line) => line.includes(text));
}

export async function evidenceSource(container: string): Promise<string[]> {
  return [
    ...describeContainer(await inspectContainer(container)).split('\n'),
    ...(await readLogs(container, new Date(Date.now() - WEEK_MS))).map((l) => l.text),
  ];
}
