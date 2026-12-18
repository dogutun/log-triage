// Sır maskeleme. Loglar Docker'dan okunduğu anda buradan geçer, sonraki hiçbir katman ham metni görmez.
// Kalıba dayanır: adı belli olmayan bir alandaki rastgele dizgiyi yakalayamaz. Şüphede kalınca fazla maskeler.
// Tekrar sayıları sınırlı, çünkü log satırı güvenilmeyen girdidir ve regex'i kilitleyememeli.

const RULES: [RegExp, string][] = [
  // scheme://kullanici:parola@host
  [/\b([a-z][a-z0-9+.-]{1,20}:\/\/)[^\s@/]{1,300}@/gi, '$1***@'],
  // Cookie başlığında satırın kalanı
  [/(cookie["']?\s{0,3}[:=]).+/gi, '$1 ***'],
  [/(authorization\\?["']?\s{0,3}[:=]\s{0,3}\\?["']?)(?:(?:bearer|basic|digest|token)\s{1,3})?[^\s"']+/gi, '$1***'],
  [/\b(bearer\s{1,3})[\w.~+/=-]{8,}/gi, '$1***'],
  // parola=..., "api_key": "...", SMTP_TOKEN: '...'
  [
    /((?:password|passwd|pwd|passphrase|passkey|secret|token|api[-_]?key|access[-_]?key|private[-_]?key|auth[-_]?key|rss[-_]?key|torrent[-_]?pass|credential|parola|[şs][iİ]fre)[\w.-]{0,30}\\?["']?\s{0,3}[=:]\s{0,3})(?:\\"[^"]*"|"[^"]*"|'[^']*'|[^\s"'&]+)/gi,
    '$1***',
  ],
  // Bilinen anahtar biçimleri
  [/\bsk-[\w-]{16,}/g, '***'],
  [/\b(?:gh[pousr]_|github_pat_|glpat-|xox[abprs]-)[\w-]{10,}/g, '***'],
  [/\bAKIA[0-9A-Z]{16}\b/g, '***'],
  [/\bAIza[\w-]{35}/g, '***'],
  [/\beyJ[\w-]{5,}\.[\w-]{5,}\.[\w-]*/g, '***'],
  // Telegram bot belirteci, adresin içinde ya da düz yazıda
  [/(?<!\d)\d{5,12}:[\w-]{30,}/g, '***'],
  // Adreste duran anahtarlar: torrent tracker'ı, RSS indirme bağlantısı, webhook, imzalı bağlantı
  [/(\/announce(?:\.php)?\/)[\w-]{8,}/gi, '$1***'],
  [/\/[\w-]{16,}(\/announce\b)/gi, '/***$1'],
  [/(\/(?:rss|download|torrents?)\/[^\s"'?]{0,80}?)\b[0-9a-f]{32}\b/gi, '$1***'],
  [/(\/webhooks?\/\d{1,30}\/)[\w-]{16,}/gi, '$1***'],
  [/(\/webhooks?\/)(?!\d{1,30}\/)(?=[\w-]{0,100}\d)[\w-]{16,}/gi, '$1***'],
  [/(\/IncomingWebhook\/)[\w/-]+/gi, '$1***'],
  [/([?&]sig=)[^\s"'&]+/gi, '$1***'],
  [/(hooks\.slack\.com\/services\/)[\w/-]+/gi, '$1***'],
  // E-posta: alan adı teşhis için kalır
  [/\b[\w.+-]{1,64}@((?:[\w-]{1,63}\.){1,5}[a-z]{2,24})\b/gi, '***@$1'],
];

export function mask(text: string): string {
  return RULES.reduce((out, [pattern, to]) => out.replace(pattern, to), text);
}

// Satır satır maskeler, çok satıra yayılan PEM özel anahtarlarını da kapatır
export function maskLines(texts: string[]): string[] {
  let inKey = false;
  return texts.map((text) => {
    if (/-----BEGIN [A-Z ]{0,20}PRIVATE KEY-----/.test(text)) inKey = true;
    if (!inKey) return mask(text);
    if (/-----END [A-Z ]{0,20}PRIVATE KEY-----/.test(text)) inKey = false;
    return '*** (private key)';
  });
}
