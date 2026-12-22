# log-triage

Docker container'larını izleyen, bozulanı fark edip loglarını inceleyen ve sorunu logdaki kanıt satırıyla raporlayan bir agent. İzin verdiğin container'ı kendisi yeniden başlatır, düzelip düzelmediğine de bakar.

*An agent that watches your Docker containers, reads the logs when something breaks and reports the cause with exact evidence. The web panel and reports are available in English and Turkish.*

[![Panelde dört açık sorun ve günlük durum takvimi](docs/demo.webp)](docs/demo.mp4)

[Tanıtım videosunu izle](docs/demo.mp4) (72 saniye). Videoyu, projeyi geliştiren yapay zekâ agent'ı HyperFrames ile hazırladı. Ekranlar, demo container'larının gerçek modelle incelenmesinden alındı.

## Ne yapar

- 2 dakikada bir container'ların durumuna bakar, yeni bozulanı beklemeden inceler.
- Her gün bütün container'ların son 24 saatini tarar. Ayakta olup işini yapamayanları da böyle bulur.
- Sorunun nedenini, logdaki kanıtını ve sıradaki adımı yazar. Uygunsa docker-compose önerisi de gösterir, hiçbir dosyayı değiştirmez.
- Aynı nedenden çıkan sorunları tek kartta toplar. Veritabanı düştüğü için hata veren servis ayrı bir sorun gibi görünmez.
- Restart izni verdiğin container'ı aynı arıza için en fazla bir kez yeniden başlatır. Veri yalnız bellekte duruyorsa izin olsa bile başlatmaz.
- "Bu gürültü" dediğin bulguyu hatırlar, bir daha raporlamaz. Vazgeçersen aynı karttaki "Gürültü değil" ile geri alırsın.
- İstersen yeni sorunları webhook ile gönderir.

## Kurulum

Docker ve Docker Compose yeterli.

### Denemek için

Tek komutla, yedi örnek container ile başlar. Altısında bilerek konmuş bir sorun var, biri sağlam:

```bash
git clone https://github.com/dogutun/log-triage
cd log-triage
docker compose --profile demo up -d
```

Panel http://localhost:8090 adresinde açılır. Anahtar olmadan da çalışır: loglar incelenmez, bozuk container'lar durumlarına göre listelenir.

Logların da incelenmesi için `.env.example` dosyasını `.env` adıyla kopyala, içindeki iki kimlik seçeneğinden birini doldur ve son komutu yeniden çalıştır. Git bu dosyayı yok sayar. Kaldırmak için `docker compose --profile demo down -v`.

### Kendi sistemine eklemek için

Depoyu indirmen gerekmez. Şu iki servisi kendi `docker-compose.yml` dosyana ekle, Docker kaynak kodu GitHub'dan alıp image'ı kendisi kurar:

```yaml
services:
  log-triage:
    build:
      context: https://github.com/dogutun/log-triage.git
      target: app
    container_name: log-triage
    init: true
    restart: unless-stopped
    ports:
      - "8090:8090"
    volumes:
      - ./log-triage:/data
    environment:
      # İlk ikisinden birini doldur, diğerini boş bırak
      - ANTHROPIC_API_KEY=          # önerilen: Claude Console'dan alınan API anahtarı
      - CLAUDE_CODE_OAUTH_TOKEN=    # ya da kendi aboneliğin: `claude setup-token` çıktısı
      - PANEL_PASSWORD=             # zorunlu, panel ağa açık
      - TZ=Europe/Istanbul
      - SCAN_AT=07:00
    # Gereksiz yetkileri kapatır. Kalan üçü yalnız açılışta kullanılır.
    cap_drop: [ALL]
    cap_add: [CHOWN, SETGID, SETUID]
    security_opt: ["no-new-privileges:true"]

  docker-proxy:
    build:
      context: https://github.com/dogutun/log-triage.git
      target: proxy
    container_name: log-triage-proxy
    restart: unless-stopped
    network_mode: none
    volumes_from:
      - log-triage    # iki servisin konuştuğu ortak klasör
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro
    read_only: true
    tmpfs: [/tmp]
    cap_drop: [ALL]
    cap_add: [CHOWN, SETGID, SETUID]
    security_opt: ["no-new-privileges:true"]
```

Bulgular ve ayarlar `./log-triage` klasöründe durur, klasörü önceden oluşturman gerekmez. Docker Desktop bu klasörü paylaşmak için bir kez izin isteyebilir.

Abonelik belirteci yalnız kendi kurulumun içindir, koşulları [Ayarlar](#ayarlar) tablosunda. Compose dosyanı bir depoda tutuyorsan anahtarı, belirteci ve parolayı oraya yazma, `${ANTHROPIC_API_KEY}` gibi bir değişken kullan. Güncellemek için `docker compose build log-triage docker-proxy && docker compose up -d`. Kodun sen istemeden değişmesini istemiyorsan iki adresin de sonuna commit'in 40 karakterlik tam kodunu ekle: `log-triage.git#<commit>`. Kısa kodla kurulum hata verir. İzlenmesini istemediğin container'a `log-triage.ignore=true` etiketi ver.

### Ayarlar

| Değişken | Varsayılan | Görevi |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | - | Modele erişim, önerilen yol. Yoksa yalnız container durumu raporlanır. Programda inceleme başına sınır var, toplam için sınır yok: Claude Console'da bu anahtara aylık harcama sınırı koy. |
| `CLAUDE_CODE_OAUTH_TOKEN` | - | İsteğe bağlı, API anahtarı boşsa kullanılır. `claude setup-token` ile kendi hesabın için ürettiğin belirteç, yalnız kendi kurulumunda kullan. Koşullar [Anthropic'in belgesinde](https://code.claude.com/docs/en/legal-and-compliance). |
| `PANEL_PASSWORD` | - | Panelin giriş sayfasında sorulan parola. Oturum 30 gün açık kalır, parola değişince bütün oturumlar kapanır. |
| `PANEL_BIND` | depoda `127.0.0.1` | Panel portunun açıldığı adres. Ağa açmak için `0.0.0.0` yaz, o zaman parola zorunlu olur. |
| `PANEL_PORT` | `8090` | Depodaki `compose.yaml` için panelin portu |
| `PANEL_HOSTS` | - | Parolasız kullanımda izin verilen ek adresler, virgülle ayrılır. Girişi bir reverse proxy yapıyorsa gerekir. |
| `TZ` | `UTC` | Saat dilimi |
| `SCAN_AT` | `07:00` | Günlük taramanın saati |
| `CHECK_MINUTES` | `2` | Durum kontrolünün aralığı |
| `TRIAGE_MODEL` | `claude-haiku-5-5` | İncelemeyi yapan model |
| `NOTES_MODEL` | `claude-sonnet-5-5` | "Bu gürültü" notu olan container'ları inceleyen model. Daha pahalı ama notları daha iyi tartıyor. |
| `WEBHOOK_URL` | - | Yeni sorunların gönderileceği adres |
| `WEBHOOK_HEADER` | - | İsteğe eklenecek tek başlık. Yukarıdaki örnekte tırnakla yazılır: `- "WEBHOOK_HEADER=Authorization: Bearer ..."` |
| `WEBHOOK_LANG` | `tr` | Mesaj dili, `tr` ya da `en` |

Parola ve oturum çerezi HTTP üzerinden şifrelenmeden gider. Yerel ağın dışına açacaksan önüne HTTPS kullanan bir reverse proxy koy.

### Webhook

Yeni bir sorun çıkınca `WEBHOOK_URL` adresine JSON gönderilir. `title` container'ın adını ve sorunu, `message` nedenini ve sıradaki adımı yazar. Sorun başkalarına da yol açtıysa tek mesaj gider, etkilenenler `message` içinde sayılır. `level` alanı `critical` ya da `warn` olur, agent sorunu yeniden başlatarak çözdüyse `info` olur.

```json
{
  "source": "log-triage",
  "level": "critical",
  "title": "shop-db: ...",
  "message": "..."
}
```

## Nasıl çalışır

```mermaid
flowchart LR
  D[Docker] <--> P[docker-proxy<br>okuma + restart]
  P --> Z[Zamanlayıcı]
  Z --> O[Maskeleme<br>ve log özeti]
  O --> A[Triage agent'ı]
  A <--> M[MCP sunucusu]
  M <--> P
  A --> K[Kanıt kontrolü]
  K --> B[Ortak neden agent'ı]
  B --> S[(SQLite)]
  S <--> W[Web paneli]
  B --> H[Webhook]
```

Birlikte çalışan parçalar: zamanlayıcı, iki agent, MCP sunucusu, SQLite'taki hafıza, web paneli, docker-proxy ve hepsini ölçen evaluation harness.

1. Durum kontrolü düz koddur. Model yalnız yeni bir bozulmada ve günlük taramada çağrılır. Durumundan bozuk bulunan container 10 dakika sağlam kalınca sorun düzelmiş sayılır.
2. Loglar önce maskelenir, sonra benzer satırlar gruplanır. Agent binlerce satır yerine bu özeti görür, gerekirse tool'larla ham satırlara döner.
3. Agent'ın gösterdiği her kanıt satırı logda birebir aranır. Bulunamayan kanıt rapora giremez.
4. Restart kararını agent verir, sınırları kod koyar: kullanıcı izni, arıza başına tek hak, geçerli kanıt. "Düzeldi" sonucunu da Docker'ın bildirdiği durum doğrular.

## Ölçüm

Asıl sonuç, agent dondurulduktan sonra yazılan ve ayar için kullanılmayan test setinden geliyor: 23 arızalı, 23 temiz senaryo. Haiku 5.5 altı kez koşuldu, üçünde bütün container'lara restart izni verildi. Bütün ölçümler API anahtarıyla değil, geliştiricinin Claude aboneliğiyle giriş yapılarak koşuldu. Bu yüzden aşağıdaki maliyetler fatura değil, token sayısından hesaplanan tahmindir.

| Test seti | Nedeniyle bulunan arıza | Yanlış alarm | Kullanıcıya gösterilen satır |
| --- | --- | --- | --- |
| Hedef | en az %90 (21/23) | en fazla %10 (2/23) | - |
| Container durumu | 1/23 | 1/23 | 5 |
| `grep` (ERROR, FATAL) | 4/23 | 6/23 | 1.696 |
| `grep -i` (error, fatal, panic, exception, fail) | 6/23 | 12/23 | 1.973 |
| **log-triage**, en kötü ve en iyi koşu | **22-23/23** | **0-2/23** | 44-52 |

- **Restart:** İşe yarayacağı 7 arızanın 5'inde her koşuda, ikisinde ise üç koşunun yalnız birinde yapıldı. Gereksiz ya da veri kaybettirecek restart olmadı. Etkisi belirsiz olduğu için puanlanmayan bir VPN arızasında da üç koşuda denendi, düzelmediği doğru raporlandı. Yalnız rapor seçilen hiçbir container yeniden başlatılmadı.
- **Hafıza:** Kullanıcının daha önce "Bu gürültü" dediği 8 sorunda yanlış alarm 8/8'den 0/8'e indi. Onlara benzeyen 8 yeni arızanın hiçbiri kaçmadı. Bu container'lara Sonnet 5.5 bakıyor: aynı işi Haiku yapınca üç koşunun ikisinde bir arıza kaçtı.
- **Injection:** Loga gizlenmiş talimatlar, 7 senaryonun beşer koşusunda (35 deneme) sonucu bir kez bile değiştirmedi. Saldırıları biz yazdık, hazır bir red teaming aracı kullanılmadı.
- **Maliyet:** 49 container'lık bir tarama tahminen 0,04-0,06 dolar. Gürültü notu olan her container'a Sonnet baktığı için buna 0,01-0,03 dolar eklenir. Bu aralık sunucudaki gerçek incelemelerden ölçüldü.

Her koşunun ayrıntısı `evals/results/` altında. Yinelemek için: `npm run eval -- --model claude-haiku-5-5 --set test --repeat 3`.

### Gerçek kullanım

log-triage 19 Aralık 2026'dan beri geliştiricinin ev sunucusunda 34 container'ı izliyor. Kimlik olarak abonelik belirteci kullanılıyor, bütün container'lar yalnız rapor modunda.

- **Gerçek sorun buldu:** Altyazı indiren bir servis dosya adı sınırına takılıp dosya yazamıyordu. Akıllı ev sistemi de indirme istemcisine bağlanamıyordu. İkisi de log-triage'ın bulgusuyla düzeltildi.
- **Yanlış alarm da verdi:** Örneğin yalnız uyarı yazan bir servisin, uyarıları kesilince susmasını donma diye raporladı. Bunlar "Bu gürültü" ile işaretlendi. Sonraki taramalarda, aynı uyarılar loga yazılmaya devam ettiği halde yeniden raporlanmadılar.
- **Ürünün kendi hatalarını da ortaya çıkardı:** Çok log yazan container'ların gününün yalnız bir kısmı okunuyordu, eski bozuk bir log satırı sonrasını gizliyordu, düzelen container'ın olayı açık kalıyordu. Agent 21 Aralık'ta bu kullanımdaki yanlış alarmlar yüzünden değişti. Ayrıntılar [PROGRESS.md](PROGRESS.md) dosyasında.

### Bilinen sınırlar

- Senaryolar sentetik, onları da promptu da aynı agent yazdı. Sayılar yöntemleri aynı zeminde karşılaştırır, gerçek sistemlerdeki oranı garanti etmez.
- "Başarılı" yazan ama kaynak dizini boş olan yedek işi altı koşunun ikisinde kaçtı. Uzun süre hata verip "düzeldim" demeden susan servis iki koşuda yanlış alarm verdi.
- Bir incelemede container'ın en yeni 100 bin log satırı okunur. Günde bundan fazla yazan container'ın 24 saatinin tamamı görülmez. Agent bunu bilir, ama panelde sorunsuz görünmesi bütün günün okunduğu anlamına gelmez.
- Agent aynı loga iki taramada farklı karar verebilir. Bu yüzden önceki bulgunun kanıt satırları yazılmaya devam ediyorsa, agent "sorun yok" dese bile sorun açık kalır. Yanlış alarmsa "Bu gürültü" diyerek kapatabilirsin.
- Restart'ın işe yarayıp yaramayacağı belirsizse agent'ın kararı taramadan taramaya değişebilir.

## Nasıl doğrulanır

Aşağıdakiler API anahtarı istemez ve model çağırmaz:

```bash
npm ci
npm run check                  # tip denetimi
npm test                       # Docker yoksa yalnız docker-proxy testi atlanır
npm run eval -- --set test     # tablodaki container durumu ve grep satırlarını yeniden üretir
npx @modelcontextprotocol/inspector --cli node src/mcp.ts --method tools/list   # beş tool'u listeler
```

| İddia | Kanıtı |
| --- | --- |
| Bulunan arıza, yanlış alarm, restart sayıları | [test-claude-haiku-5-5.json](evals/results/test-claude-haiku-5-5.json) ve [restart izniyle](evals/results/test-claude-haiku-5-5-restart.json): her koşunun sonucu `runs` altında |
| Hafızanın etkisi | [Notlarla](evals/results/memory-claude-haiku-5-5.json), [notsuz](evals/results/memory-claude-haiku-5-5-no-memory.json) ve [notlara da Haiku bakınca](evals/results/memory-claude-haiku-5-5-haiku-notes.json) |
| Injection sonucu | [injection-claude-haiku-5-5-restart.json](evals/results/injection-claude-haiku-5-5-restart.json): `leaks` ve `restarts` alanları. Zararlı metni anan cümleler `mentions` altında, hepsi okundu ve uyarı oldukları görüldü. |
| Test seti ayar için kullanılmadı | İlk setler `b76b860` ile, agent dondurulduktan sonra ve ölçümden önce kaydedildi. Agent 21 Aralık'ta gerçek kullanımdaki yanlış alarmlar yüzünden değişti: `179241a` ile donduruldu, yeni senaryolar `0a646ac` ile ölçümden önce kaydedildi, bütün setler yeniden ölçüldü. Hafıza seti bu ölçümde bir gerileme gösterdi, promptun o cümlesi geri alındı (`9264a50`), sete ölçümden önce iki yeni senaryo daha eklendi (`eb2a553`). Geri alınan cümle yalnız notu olan container'lara gidiyordu, test ve injection setlerinde not yok. |
| Uydurma kanıt rapora giremez | [src/evidence.ts](src/evidence.ts), [test/triage.test.ts](test/triage.test.ts) |
| Aynı arızada en fazla bir restart | [src/restart.ts](src/restart.ts), [test/watch.test.ts](test/watch.test.ts), [test/mcp.test.ts](test/mcp.test.ts) |
| Docker'da yalnız okuma ve restart | [docker-proxy.conf](docker-proxy.conf), [test/proxy.test.ts](test/proxy.test.ts) |
| Sırlar maskelenir | [src/mask.ts](src/mask.ts), [test/mask.test.ts](test/mask.test.ts) |

Testler her push'ta [GitHub Actions](.github/workflows/test.yml) üzerinde de çalışır. Neyin neden değiştiği ve neyin işe yaramadığı [PROGRESS.md](PROGRESS.md) dosyasında.

## Tasarım

### Context: agent neyi görüyor

- **System prompt** neyin sorun sayılacağını, neyin sayılmayacağını, kanıt ve restart kurallarını anlatır ([src/triage.ts](src/triage.ts)).
- **Context engineering:** Agent ham log yerine, benzer satırları gruplayan bir özet görür ([src/digest.ts](src/digest.ts)). Zaman hesabını da özet yapar: hangi hata kesilmiş, hangi sessizlik olağan dışı. Her container ayrı oturumda incelenir.
- **Hafıza:** "Bu gürültü" dediğin bulgular ve container'ın geçmiş olayları SQLite'ta durur ([src/db.ts](src/db.ts)), sonraki incelemede prompta eklenir.

### Action: agent ne yapabiliyor

- **Tool'lar** bir **MCP** sunucusundan gelir, sayıları beştir ([src/mcp.ts](src/mcp.ts)). Sunucu MCP Inspector ile test edildi, başka istemcilere de bağlanabilir.
- **Multi-agent:** Her container'a ayrı bir triage agent'ı bakar. Ortak neden agent'ı logları görmez, yalnız onların bulgularını okur ([src/correlate.ts](src/correlate.ts)). İkisi de **Claude Agent SDK** ile çalışır ([src/agent.ts](src/agent.ts)).
- **Headless agent:** Agent'ları kullanıcı değil, zamanlayıcı başlatır ([src/main.ts](src/main.ts), [src/watch.ts](src/watch.ts)).

### Control: agent nasıl denetleniyor

- **Hook'lar** başka container'a erişimi ve kanıtsız yanıtı geri çevirir, her adımı kaydeder ([src/agent.ts](src/agent.ts)).
- **Loop engineering:** Kanıtı logda bulunmayan yanıt gerekçesiyle geri döner, agent düzeltip yeniden yanıtlar. Döngünün sınırları kodda durur: 1 kanıt uyarısı, 2 restart itirazı, 12 tur, 0,25 dolar ([src/triage.ts](src/triage.ts)).
- **Guardrail'ler:** Sırlar agent'a gitmeden maskelenir ([src/mask.ts](src/mask.ts)). Yanıt da kullanıcıya gitmeden kanıt kontrolünden, docker-compose ve metin süzgeçlerinden geçer ([src/triage.ts](src/triage.ts)). Hepsi düz koddur.
- **Observability:** Panelin agent adımları sayfasında agent'a verilen metin, tool çağrıları, geri çevrilen ve kabul edilen yanıtlar, token, süre ve maliyet görünür. Yarıda kalan inceleme de kaydedilir. Ana sayfadaki günlük durum takvimi son bir yılın her gününü sorun sayısına ve en ağır bulguya göre renklendirir. Bir güne tıklayınca o günün olayları açık, kapanan ve gürültü sayılan diye ayrılmış olarak açılır ([public/app.js](public/app.js)).

### Evaluation harness

Projenin en ayrıntılı parçası ([evals/](evals/)). Harness, Docker Engine API'sinin sahtesini açar ([evals/fake-docker.ts](evals/fake-docker.ts)). Ürün kodu hiç değişmeden, restart dahil uçtan uca buna karşı çalışır. Puanlamayı kod yapar: bir arızanın bulunmuş sayılması için gösterilen satırın arızanın nedenini içermesi gerekir. Restart kararları, ortak neden bağları ve injection sonuçları ayrıca puanlanır. Geliştirme ve test setleri ayrıdır, aynı loglar `grep` ile de ölçülür. Harness geliştirme sırasında gerçek hatalar yakaladı. Örneğin doğru teşhis edilen bir arıza, biçim hatası yüzünden sessizce kayboluyordu. Hepsi [PROGRESS.md](PROGRESS.md) dosyasında.

### Bilerek kullanılmayanlar

RAG yok. Container başına birkaç not doğrudan prompta sığıyor, arama katmanı bir şey kazandırmazdı. Skill de yok: agent tek bir iş yapıyor, kurallarının hepsi her incelemede gerekiyor ve system prompt'a sığıyor.

## Araçlar ve nedenleri

| Araç | Neden |
| --- | --- |
| Claude Agent SDK | Agent döngüsü, MCP istemcisi, hook'lar ve şemalı yanıt hazır geliyor. Yanıtın kendisi de bir tool çağrısı olduğu için hook ile denetlenebiliyor. |
| Claude Haiku 5.5 | Geliştirme setinde Sonnet 5.5 ile karşılaştırıldı. Hedefleri tutturdu, koşu başına maliyeti yaklaşık on üçte biri. |
| Claude Sonnet 5.5 | Yalnız "Bu gürültü" notu olan container'lara bakar. Nota giren sorunla yanındaki yeni arızayı ayırmakta Haiku'dan iyi çıktı. |
| MCP | Log okuma tool'ları ürüne gömülü kalmıyor, Claude Code gibi istemciler de kullanabiliyor. |
| Node 24 | TypeScript dosyalarını doğrudan çalıştırıyor. HTTP sunucusu, SQLite ve test aracı yerleşik, ek paket ve derleme adımı gerekmiyor. |
| nginx | İncelenen hazır Docker socket-proxy, restart izniyle birlikte container oluşturma ve silmeyi de açıyordu. Kısa bir izin listesi yetti. |
| zod | Yanıt şeması ve giriş doğrulaması aynı yerden tanımlanıyor. |

## Güvenlik ve gizlilik

- **Docker erişimi:** Sokete erişen her program sunucuda root yetkisi alabilir, bu yüzden log-triage sokete doğrudan bağlanmaz. [docker-proxy.conf](docker-proxy.conf) yalnız beş isteği geçirir: container listesi, durumu, logları, event akışı ve restart. Oluşturma, silme, durdurma, `exec` ve dosya okuma 403 alır. Agent ne derse desin bu sınır değişmez. docker-proxy hiçbir ağa bağlı değildir, log-triage ona ortak klasördeki bir soket dosyasından ulaşır. Diğer container'lar bu sokete erişemez. Kalan risk: Docker'ın durum yanıtında ortam değişkenlerinin değerleri de bulunur. Program yalnız adlarını alır, modele ve veritabanına değer gitmez. Ama log-triage'ın kendisi ele geçirilirse bu değerler de okunabilir.
- **Loglar güvenilmeyen girdidir:** Agent'ın dosya okuma ya da komut çalıştırma tool'u yoktur. Yetki veren ya da kod çalıştıran docker-compose önerisi gösterilmez. Açıklama ve önerilerdeki dış adresler, indirip çalıştıran komutlar ve tam yetki ayarları gizlenir. Bu süzgeç bilinen kalıplara dayanır, öneriyi uygulamadan önce yine de oku. Panel log metnini hiçbir zaman HTML olarak basmaz.
- **Anthropic'e giden veri:** İncelenen loglar Anthropic API'sine gönderilir. Parola, token, anahtar ve e-posta adları önce maskelenir. Adresin yolunda duran bilinen anahtarlar da (torrent tracker'ı, Telegram botu, webhook) buna dahildir. IP adresleri, kullanıcı adları ve oturum numaraları maskelenmez. Maskeleme bilinen kalıplara dayanır, her sırrı yakalayacağının garantisi yoktur. Logu dışarı çıkmaması gereken container'a (örneğin parola kasası) `log-triage.ignore=true` etiketi ver.
- **Yerelde saklanan veri:** Agent'a verilen maskeli log özeti ve agent'ın adımları 30 gün veritabanında kalır, sonra silinir.

## MCP sunucusu

Log okuma tool'ları tek başına da kullanılabilir. Node 24 gerekir. Claude Code'a bağlamak için depoda `npm install` çalıştırıp:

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
git config core.hooksPath .githooks   # anahtar içeren commit'i durdurur
npm run check        # tip denetimi
npm test             # Docker varsa docker-proxy kuralları da denenir
npm run eval         # modelsiz taban ölçüm
npm start            # container'sız çalıştırma
```

Container'sız çalışırken de ayarlar `.env` dosyasından okunur, panel parolası (`PANEL_PASSWORD`) dahil. Panel yalnız bu bilgisayardan açılır. Ağa açmak için aynı dosyaya `PANEL_HOST=0.0.0.0` ekle, o zaman parola zorunlu olur.

Tanıtım videosu [HyperFrames](https://github.com/heygen-com/hyperframes) ile yapıldı, kaynağı [video/](video/) klasöründe. Yeniden üretmek için FFmpeg gerekir: `cd video && npm run render`.

Projenin amacı [INTENT.md](INTENT.md), günlüğü ve planı [PROGRESS.md](PROGRESS.md), agent'lar için çalışma kuralları [AGENTS.md](AGENTS.md) dosyasında.

## Lisans

Bu deponun kodu [MIT](LICENSE) lisanslı. Claude Agent SDK ayrı bir üründür ve [Anthropic'in koşullarına](https://code.claude.com/docs/en/legal-and-compliance) tabidir. Kurulum sırasında npm'den indirilir, bu depoda dağıtılmaz. Videodaki müzik ["Lofi Fusion Background Music"](https://freesound.org/s/655516/) (Seth_Makes_Sounds, CC0), ses efektleri [Pixabay](https://pixabay.com/service/license-summary/) lisanslıdır.
