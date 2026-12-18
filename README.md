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

## Çalıştırma

```bash
node src/main.ts
```

Panel http://localhost:8090 adresinde açılır. Program 2 dakikada bir container durumuna bakar, her gün 07:00'de bütün logları tarar. Yeni bozulan container'ı beklemeden inceler.

- **Bulgular:** Açık sorunlar, nedeni, logdaki kanıt satırı ve öneri. Yanlış alarmı "Bu gürültü" ile işaretleyebilirsin.
- **Container'lar:** Her container için "Yalnız raporla" ya da "Yeniden başlat" seçimi. Varsayılan yalnız rapordur.
- **Agent adımları:** Her incelemede çağrılan tool'lar, token, süre ve tahmini maliyet.
- **Ölçüm:** Depodaki son ölçüm sonuçları. API anahtarı olmadan da açılır.

Ayarlar ortam değişkenleriyle verilir:

| Değişken | Varsayılan | Görevi |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | - | Modele erişim. Yoksa yalnız container durumu raporlanır. |
| `DOCKER_HOST` | `/var/run/docker.sock` | Docker adresi |
| `TRIAGE_MODEL` | `claude-haiku-5-5` | Kullanılan model |
| `SCAN_AT` | `07:00` | Günlük taramanın saati |
| `CHECK_MINUTES` | `2` | Durum kontrolünün aralığı |
| `PANEL_HOST`, `PANEL_PORT` | `127.0.0.1`, `8090` | Panelin dinlediği adres |
| `PANEL_HOSTS` | - | Panelin açılabileceği ek alan adları ya da IP'ler, virgülle ayrılır |
| `WEBHOOK_URL` | - | Yeni sorunların gönderileceği adres |
| `WEBHOOK_HEADER` | - | İsteğe eklenecek tek başlık, örnek: `Authorization: Bearer ...` |
| `WEBHOOK_LANG` | `tr` | Mesaj dili, `tr` ya da `en` |
| `DATA_DIR` | `data/` | Veritabanının yeri |

Panelde kullanıcı girişi yoktur. Başka cihazlardan açacaksan önüne giriş isteyen bir reverse proxy koy.

### Webhook

Yeni bir sorun çıkınca `WEBHOOK_URL` adresine JSON gönderilir. Bir sorun başkalarına da yol açtıysa tek mesaj gider, etkilenenler `affected` alanında sayılır.

```json
{
  "source": "log-triage",
  "container": "shop-db",
  "status": "open",
  "severity": "critical",
  "text": "shop-db: ...",
  "affected": ["shop-api"],
  "findings": []
}
```

`status`, agent sorunu yeniden başlatarak çözdüyse `fixed`, çözmediyse `open` olur. `text` tek başına okunabilir bir mesajdır.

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
