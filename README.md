# log-triage

Docker container'larını izleyen, bozulanı fark edip loglarını inceleyen ve sorunu kanıt satırıyla raporlayan bir agent. İstediğin container'lar için yeniden başlatma izni de verebilirsin.

> **Durum:** Geliştiriliyor. Henüz kullanıma hazır değil, ilerleme [PROGRESS.md](PROGRESS.md) dosyasında.

Projenin nedeni ve başarı ölçütleri [INTENT.md](INTENT.md) dosyasında.

## Geliştirme

Node 24 gerekir.

```bash
npm install
npm run check
npm test
npm run eval
```

## MCP sunucusu

Log okuma tool'ları tek başına da kullanılabilir. Claude Code'a bağlamak için:

```bash
claude mcp add log-triage -- node /tam/yol/log-triage/src/mcp.ts
```

Docker'a varsayılan olarak `/var/run/docker.sock` üzerinden bağlanır, farklı bir adres için `DOCKER_HOST` kullanılır. Tool'ları elle denemek için:

```bash
npx @modelcontextprotocol/inspector node src/mcp.ts
```

## Gizlilik

İncelenen loglar Anthropic API'sine gönderilir. Parola, token, anahtar ve e-posta adları gönderilmeden önce maskelenir, ortam değişkenlerinin yalnız adları okunur. Maskeleme bilinen kalıplara dayanır, her sırrı yakalayacağının garantisi yoktur.
