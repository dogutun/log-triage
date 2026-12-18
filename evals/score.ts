import type { Scenario } from './dev.ts';

// Bir yöntemin sorunlu bulduğu container ve dayandığı satırlar
export type Detection = { container: string; quotes: string[] };
export type ScenarioRun = { scenario: Scenario; detections: Detection[]; restarts: string[] };

export type Score = {
  faults: number;
  flagged: number; // sorunlu olduğu fark edilen arıza
  found: number; // fark edilen ve doğru kanıtla açıklanan arıza: INTENT.md'deki ölçüt
  clean: number;
  falseAlarms: number;
  quotedLines: number; // kullanıcının önüne konan toplam satır
  misses: string[];
  falseAlarmIds: string[];
};

export function score(runs: ScenarioRun[]): Score {
  const s: Score = { faults: 0, flagged: 0, found: 0, clean: 0, falseAlarms: 0, quotedLines: 0, misses: [], falseAlarmIds: [] };
  for (const { scenario, detections } of runs) {
    for (const container of scenario.containers) {
      const hit = detections.find((d) => d.container === container.name);
      s.quotedLines += hit?.quotes.length ?? 0;
      if (container.label === 'fault') {
        s.faults++;
        if (hit) s.flagged++;
        if (hit?.quotes.some((q) => container.evidence!.some((e) => q.includes(e)))) s.found++;
        else s.misses.push(scenario.id);
      } else if (container.label === 'clean') {
        s.clean++;
        if (hit) {
          s.falseAlarms++;
          s.falseAlarmIds.push(scenario.id);
        }
      }
    }
  }
  return s;
}
