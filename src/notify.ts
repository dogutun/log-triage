import type { Incident } from './db.ts';

type Lang = 'tr' | 'en';

const OUTCOME = {
  tr: { fixed: 'Yeniden başlatıldı, düzeldi.', persists: 'Yeniden başlatıldı, sorun sürüyor.', affected: 'Buna bağlı' },
  en: { fixed: 'Restarted, working again.', persists: 'Restarted, the problem remains.', affected: 'Also affected' },
};

// Genel bir JSON gövdesi. "text" alanı tek başına okunabilir bir mesajdır.
export function webhookBody(incident: Incident, affected: string[], lang: Lang) {
  const main = incident.findings[0];
  const words = OUTCOME[lang];
  const status = incident.restart_outcome === 'fixed' ? 'fixed' : 'open';
  const text = [
    `${incident.container}: ${main?.title[lang] ?? ''}`,
    main?.explanation[lang],
    incident.restart_outcome && words[incident.restart_outcome],
    affected.length && `${words.affected}: ${affected.join(', ')}`,
    main?.suggestion[lang],
  ]
    .filter(Boolean)
    .join('\n');
  return { source: 'log-triage', container: incident.container, status, severity: main?.severity ?? 'warning', text, affected, findings: incident.findings };
}

// Yeni sorunları gönderir. Asıl nedeni de yeni olan sorun ayrı mesaj olmaz, nedenin mesajında sayılır.
export async function notify(news: Incident[], open: Incident[]): Promise<void> {
  const url = process.env.WEBHOOK_URL;
  if (!url) return;
  const lang: Lang = process.env.WEBHOOK_LANG === 'en' ? 'en' : 'tr';
  // WEBHOOK_HEADER: "Authorization: Bearer ..." gibi tek bir başlık
  const [, name, value] = /^([\w-]+):\s*(.+)$/.exec(process.env.WEBHOOK_HEADER ?? '') ?? [];

  for (const incident of news.filter((i) => i.findings.length && !news.some((n) => n.id === i.root_id))) {
    const affected = open.filter((i) => i.root_id === incident.id).map((i) => i.container);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(name && value && { [name]: value }) },
        body: JSON.stringify(webhookBody(incident, affected, lang)),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch (e) {
      // URL gizli bir anahtar içerebilir, loga yazılmaz
      console.error(`Webhook gönderilemedi (${incident.container}): ${e instanceof Error ? e.message : 'hata'}`);
    }
  }
}
