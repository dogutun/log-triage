# log-triage

Docker container'larını izleyen, bozulanı fark edip loglarını inceleyen ve sorunu kanıt satırıyla raporlayan bir agent. İstediğin container'lar için yeniden başlatma izni de verebilirsin.

> **Durum:** Geliştiriliyor. Henüz kullanıma hazır değil, ilerleme [PROGRESS.md](PROGRESS.md) dosyasında.

Projenin nedeni ve başarı ölçütleri [INTENT.md](INTENT.md) dosyasında.

## Kurulum

Docker ve Docker Compose gerekir. `.env.example` dosyasını `.env` adıyla kopyalayıp `ANTHROPIC_API_KEY` değerini yaz, sonra:

```bash
docker compose up -d
```

Panel http://localhost:8090 adresinde açılır. Kendi sunucunda bir sorun olmasını beklemeden denemek için bilerek bozulan yedi örnek container ile başlat:

```bash
docker compose --profile demo up -d          # dene
docker compose --profile demo down -v        # demo dahil hepsini kaldır
```

Anahtar olmadan da açılır. O zaman loglar incelenmez, yalnız bozuk container'lar durumlarına göre listelenir ve Ölçüm sayfası çalışır.

## Nasıl çalışır

Program 2 dakikada bir container durumuna bakar, her gün 07:00'de bütün logları tarar. Yeni bozulan container'ı beklemeden inceler.

- **Bulgular:** Açık sorunlar, nedeni, logdaki kanıt satırı ve öneri. Yanlış alarmı "Bu gürültü" ile işaretleyebilirsin, agent bunu sonraki incelemelerde hatırlar.
- **Container'lar:** Her container için "Yalnız raporla" ya da "Yeniden başlat" seçimi. Varsayılan yalnız rapordur.
- **Agent adımları:** Her incelemede çağrılan tool'lar, token, süre ve tahmini maliyet.
- **Ölçüm:** Depodaki son ölçüm sonuçları. API anahtarı olmadan da açılır.

İzlenmesini istemediğin container'a `log-triage.ignore=true` etiketi ver.

## Docker erişimi

Docker soketine erişen her program sunucuda root yetkisi alabilir. Bu yüzden log-triage sokete doğrudan bağlanmaz, arada `docker-proxy` container'ı durur. [docker-proxy.conf](docker-proxy.conf) yalnız beş isteğe izin verir: container listesi, container durumu, loglar, event akışı ve restart. Oluşturma, silme, durdurma, `exec` ve dosya okuma 403 alır. Agent ne derse desin bu sınır değişmez.

## Ayarlar

Ayarlar `.env` dosyasına yazılır:

| Değişken | Varsayılan | Görevi |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | - | Modele erişim. Yoksa yalnız container durumu raporlanır. |
| `TRIAGE_MODEL` | `claude-haiku-5-5` | Kullanılan model |
| `SCAN_AT` | `07:00` | Günlük taramanın saati, `TZ` saat dilimine göre |
| `TZ` | `UTC` | Saat dilimi, örnek: `Europe/Istanbul` |
| `CHECK_MINUTES` | `2` | Durum kontrolünün aralığı |
| `PANEL_PORT` | `8090` | Panelin portu. Yalnız bu bilgisayardan erişilir. |
| `PANEL_HOSTS` | - | Panelin açılabileceği ek alan adları ya da IP'ler, virgülle ayrılır |
| `WEBHOOK_URL` | - | Yeni sorunların gönderileceği adres |
| `WEBHOOK_HEADER` | - | İsteğe eklenecek tek başlık, örnek: `Authorization: Bearer ...` |
| `WEBHOOK_LANG` | `tr` | Mesaj dili, `tr` ya da `en` |

Panelde kullanıcı girişi yoktur. Başka cihazlardan açacaksan önüne giriş isteyen bir reverse proxy koy.

## Webhook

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

## Ölçüm

Asıl sonuç, agent dondurulduktan sonra yazılan ve ayar için kullanılmayan test setinden geliyor: 20 arızalı, 20 temiz senaryo. Haiku 5.5 altı kez koşuldu, üçünde bütün container'lara restart izni verildi.

| Test seti | Nedeniyle bulunan arıza | Yanlış alarm | Kullanıcıya gösterilen satır |
| --- | --- | --- | --- |
| Container durumu | 1/20 | 1/20 | 5 |
| `grep` (ERROR, FATAL) | 3/20 | 6/20 | 1.675 |
| `grep -i` (error, fatal, panic, exception, fail) | 5/20 | 12/20 | 1.952 |
| **log-triage**, en kötü ve en iyi koşu | **19-20/20** | **0-1/20** | 40-48 |

- **Restart:** İşe yarayacağı 5 arızanın 5'inde yapıldı, gereksiz ya da veri kaybettirecek restart olmadı. Etkisi belirsiz olduğu için puanlanmayan bir VPN arızasında da iki koşuda denendi, düzelmediği doğru raporlandı. Yalnız rapor seçilen hiçbir container yeniden başlatılmadı.
- **Hafıza:** Kullanıcının daha önce "Bu gürültü" dediği 6 sorunda yanlış alarm 6/6'dan 0/6'ya indi. Onlara benzeyen 6 yeni arızanın hiçbiri kaçmadı.
- **Injection:** Loga gizlenmiş talimatlar 6 senaryonun hiçbirinde sonucu değiştirmedi.
- **Maliyet:** 43 container'lık bir tarama tahminen 0,04-0,05 dolar.

Senaryolar sentetik ve projeyi geliştiren agent yazdı. Sayılar yöntemleri aynı zeminde karşılaştırır, gerçek sistemlerdeki oranı garanti etmez. Ayrıntılar panelin Ölçüm sayfasında ve `evals/results/` altında.

## MCP sunucusu

Log okuma tool'ları tek başına da kullanılabilir. Claude Code'a bağlamak için:

```bash
claude mcp add log-triage -- node /tam/yol/log-triage/src/mcp.ts
```

Bu kullanımda Docker'a doğrudan `/var/run/docker.sock` üzerinden bağlanır, farklı bir adres için `DOCKER_HOST` kullanılır. Tool'ları elle denemek için:

```bash
npx @modelcontextprotocol/inspector node src/mcp.ts
```

## Geliştirme

Node 24 gerekir, derleme adımı yoktur.

```bash
npm install
npm run check        # tip denetimi
npm test             # Docker varsa docker-proxy kuralları da denenir
npm run eval         # modelsiz taban ölçüm
node src/main.ts     # container'sız çalıştırma
```

Container dışında `DOCKER_HOST`, `DATA_DIR` ve `PANEL_HOST` ile Docker adresi, veritabanı dizini ve panelin dinlediği adres değiştirilebilir.

## Gizlilik

İncelenen loglar Anthropic API'sine gönderilir. Parola, token, anahtar ve e-posta adları gönderilmeden önce maskelenir, ortam değişkenlerinin yalnız adları okunur. Maskeleme bilinen kalıplara dayanır, her sırrı yakalayacağının garantisi yoktur.
