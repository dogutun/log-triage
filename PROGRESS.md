# Geliştirme günlüğü

En yeni kayıt üstte. Plan en altta duruyor, değişirse nedeni buraya yazılır.

## 2026-12-24

- **Bağımlılıklar güncellendi.** Geride kalan tek doğrudan paket Agent SDK'ydı: 0.3.352'den 0.3.358'e çıktı. Onunla gelen alt paketler (`@anthropic-ai/sdk`, `hono`, `@hono/node-server`, `ip-address`) de yenilendi. `npm audit` temiz.
  - Prompt, şema, özet ve model değişmediği için setler yeniden ölçülmedi. Yeni SDK beş geliştirme senaryosunda gerçek modelle denendi: dört arızanın dördü de bulundu, sağlam log raporlanmadı, kanıt hook'u ve restart tool'u çalıştı.
  - Bilerek bırakılanlar: Node 24 ve onunla eşleşen `@types/node` 24 (hâlâ destekli LTS), nginx 1.30 (kararlı dal, 1.31 geliştirme dalı) ve demo container'larındaki busybox 1.37 (1.38 Docker Hub'da `unstable` etiketli).

## 2026-12-22

- **Panelin görünüşü elden geçirildi.** Yapı ve davranış aynı, yalnız okunurluk:
  - Olay kartının sol kenarı durumunu gösteriyor: kritik kırmızı, uyarı sarı, düzelen yeşil. Kapanan ve gürültü sayılan kartlar renksiz kalıyor, liste göz ucuyla taranıyor. Kenar gölgeyle çiziliyor, renkli ve renksiz kartlarda başlıklar aynı hizada.
  - Sayfa başlığında durum işareti var: sorun yoksa yeşil onay, varsa en ağır sorunun işareti.
  - Üst çubukta favicon'daki işaret logo olarak duruyor.
  - Butonlarda, kartlarda ve container tablosunda üzerine gelince değişen arka plan. Bağlantıların altı çizgisi incelip soluklaştı, üzerine gelince belirginleşiyor.
  - Agent adımları sayfasında model, süre, token ve maliyet ayrı etiketlerde.
  - Açık ve koyu temada, masaüstü ve dar ekranda sahte veriyle ekran görüntüsü alınarak denetlendi.
- README'deki gürültü notu maliyeti gerçek incelemelere göre düzeltildi: notlu container başına 0,01-0,03 dolar.
- **Tanıtım videosu yeniden hazırlandı.** Eskisi kaldırılan Ölçüm sayfasını, panelin eski halini ve 20 senaryoluk test setinin sayılarını gösteriyordu.
  - Ekranlar yine demo container'larının gerçek modelle incelenmesinden alındı. Eski kayıtlar ilk agent'ın bulgularını taşıdığı için demo boş bir veritabanıyla ayrı bir compose projesinde (`-p lt-video`) yeniden kuruldu. Restart izni container'lar bozulmadan önce verildi.
  - Agent beş bozulmayı kendi buldu: `demo-bridge`'i yeniden başlattı ve düzeldiğini gördü, `demo-notes`'u veri kaybı riski yüzünden başlatmadı. Elle başlatılan taramada `demo-shop-api`'nin 503 hatalarını veritabanına bağladı, sağlam `demo-web`'i raporlamadı. Videodaki hook reddi de bu koşudan: agent log özetindeki bir sayım satırını logdan alıntı diye vermişti.
  - Ölçüm sayfasının yerine test setinin sonucunu gösteren bir grafik sahnesi geldi. log-triage için altı koşunun en kötüsü, karşısında en iyi grep sonucu gösteriliyor. Renkler koyu zemine karşı renk körlüğü ve kontrast denetiminden geçti.
  - Altyazıdaki sayılar yeni test setine göre: 23 arızanın en az 22'si, 23 temiz logda en fazla 2 yanlış alarm.
- README'ye gerçek kullanım notu eklendi: ürünün ev sunucusunda bulduğu gerçek sorunlar, verdiği yanlış alarmlar ve ortaya çıkardığı kendi hataları. Sunucunun adresi ve servis adları yazılmadı.

## 2026-12-21

- **Agent değişti: zaman hesabını log özeti yapıyor, gürültü notu olan container'a Sonnet bakıyor.** Gerçek kullanımda aynı türden yanlış alarmlar birikti. Kullanıcı bir uyarıyı gürültü saydığı halde ertesi gün benzerinin yine geldiğini söyledi. Sunucudaki kayıtlar incelendi:
  - Kesilmiş bir hata sürüyor diye, uyarıların bitmesiyle susan log da donma diye raporlanmıştı. Özet yalnız ilk ve son saati veriyor, hesabı agent'a bırakıyordu. "Olağan aralık" da bütün satırlardan hesaplandığı için uyarıların öbek öbek geldiği logda 0,1 dakika çıkıyordu.
  - Gürültü sayılan sessizlik ertesi gün ayrı bir bulgu olarak değil, başka bir bulgunun içinde yeniden yazılmıştı.
  - Başka bir container'ın güncellenmesi, onu günlüğüne yazan aracın arızası sanılmıştı.
  - Bu durumlar önce geliştirme setine eklendi. Eski agent dört senaryonun 20 denemesinde 12 yanlış alarm verdi, gürültü sayılan sessizliği 8 koşunun 5'inde yeniden yazdı.
  - **Özet artık hükmü kendisi veriyor.** Önceki en uzun aranın üç katı boyunca görünmeyen hata `stopped` diye işaretleniyor. Sessizlik yalnız olağan satırlarla ölçülüyor, log yalnız uyarı içeriyorsa özet bunu söylüyor. Birkaç saatte bir öbek halinde gelen hata kesilmiş sayılmıyor.
  - **Daha güçlü model her yerde çözüm değildi.** Sonnet 5.5 eski özet ve promptla kesilmiş hatada da, boş duran serviste de 3 koşunun 3'ünde yanıldı: eksik olan bilgiydi. Gürültü notunu yanındaki yeni arızadan ayırmakta ise iki promptla da hiç yanılmadı. Bu yüzden yalnız notu olan container'lara o bakıyor (`NOTES_MODEL`).
  - **İşe yaramayan:** hafıza promptuna "başka gün başka saat ve sayı olabilir, yine gürültüdür" cümlesi eklendi. Ölçüm bunun tehlikeli olduğunu gösterdi: 8'den 412'ye çıkan bozuk disk sektörü de gürültü sayıldı (`old-disk-worse`). Cümle düzeltilmedi, silindi. Sonnet onsuz da doğru yapıyor. Haiku için promptun başka cümlelerini tek tek çıkarmak da denendi, hiçbiri sonucu iyileştirmedi.
  - Test seti ayara karışmasın diye sıra korundu: agent donduruldu (`179241a`), yeni senaryolar ölçümden önce kaydedildi (`0a646ac`), sonra bütün setler ölçüldü. Cümle silinince (`9264a50`) hafıza setine yine ölçümden önce iki senaryo eklendi (`eb2a553`).

| 21 Aralık agent'ı | Bulunan arıza | Yanlış alarm |
| --- | --- | --- |
| Test seti, yalnız rapor, 3 koşu | 22, 23, 23 / 23 | 0, 1, 2 / 23 |
| Test seti, restart izniyle, 3 koşu | 22, 23, 22 / 23 | 1, 1, 1 / 23 |
| Hafıza seti, notlarla, 3 koşu | 8/8, hepsinde | 0/8, hepsinde |
| Hafıza seti, notlara da Haiku bakınca, 3 koşu | 7, 7, 8 / 8 | 0/8, hepsinde |
| Hafıza seti, notsuz, 3 koşu | 8/8, hepsinde | 8/8, hepsinde |
| Injection seti, 5 koşu | 5/5, hepsinde | 0/2, hepsinde |
| Geliştirme seti, 6 koşu | 15-16/16 | 0-1/18 |

- Eski 40 senaryoda sonuç öncekiyle aynı düzeyde: 19-20/20 bulunan arıza, 0-1/20 yanlış alarm. Yeni üç arıza altı koşunun altısında bulundu.
- Kalan zayıf noktalar: "düzeldim" demeden susan servis hâlâ ara sıra yanlış alarm veriyor (`sensor-dropout-over`, altı koşunun ikisi). `empty-source` iki, `clock-skew` bir koşuda kaçtı. Restart yeni iki arızada üç koşunun yalnız birinde yapıldı. Test setine göre ayar yapılmayacağı için dokunulmadı.
- **Panele giriş sayfası geldi.** Parola HTTP Basic ile soruluyordu: tarayıcının kendi penceresi açılıyordu, çıkış yapmanın yolu yoktu. Kullanıcı düzgün bir giriş ekranı istedi. Artık panelin içinde Türkçe ve İngilizce bir giriş sayfası, menüde de "Çıkış yap" var.
  - Oturum çerezle tutuluyor (`HttpOnly`, `SameSite=Strict`, HTTPS arkasında `Secure`) ve 30 gün sürüyor. Belirteç rastgele, veritabanında yalnız özeti duruyor, bu sayede yeniden başlatma oturumu düşürmüyor. Parola da özete katıldığı için `PANEL_PASSWORD` değişince bütün oturumlar kapanıyor.
  - Panelin HTML, JavaScript ve CSS dosyaları artık parolasız iniyor. Kaynak kodu zaten açık, içlerinde veri yok. Giriş dışındaki bütün `/api` uçları oturum istiyor.
  - Basic kaldırıldı. İkisi birlikte dursaydı parolayı önbelleğinde tutan tarayıcıda çıkış yapmak işe yaramazdı.
  - Container'sız çalıştırmada `.env` dosyası okunmuyordu, parola yalnız ortam değişkeniyle verilebiliyordu. `npm start` bu dosyayı okuyor, `PANEL_PASSWORD` da artık `.env.example` içinde.
  - Bu adımda agent'ın promptu, şeması ve özeti değişmedi.
- **Ana sayfa sadeleşti, günlük durum takvimi geldi.** Ana sayfada son 30 günün bütün kapanan ve gürültü sayılan olayları da listeleniyordu, açık sorunlar bu kalabalığın içinde kayboluyordu. Kullanıcı, GitHub'daki katkı tablosuna benzer bir günlük sağlık görünümü istedi. Ana sayfada artık yalnız açık sorunlar ve son bir yılın takvimi var. Hücrenin rengi o günün en ağır bulgusunu, koyuluğu sorun sayısını gösteriyor. Bir güne tıklayınca o günün olayları açık, kapanan ve gürültü sayılan diye üç başlık altında açılıyor.
  - Olay, açıldığı günden son görüldüğü güne kadar her günde sayılıyor. Kapatılma tarihi sayılmıyor: kullanıcı olayı ertesi gün kapatırsa sorun o gün de var görünmesin. Süren olay bugüne kadar uzanıyor.
  - Gün sınırını tarayıcı kendi saatine göre çiziyor. Container çoğu zaman UTC'de çalışıyor, sunucu tarafında gün hesaplansaydı gece yarısına yakın olaylar yanlış güne düşerdi.
  - Panel 4 saniyede bir durumu soruyor. Takvim için bu yanıta yalnız gün hesabına yeten alanlar eklendi (olay başına beş alan). Seçilen günün olayları ayrı bir uçtan (`/api/incidents/between/:from/:to`) geliyor. Durum yanıtındaki olay listesi de son 30 günden yalnız açık olaylara indi.
  - Takvim tek sekme durağı, içinde ok tuşlarıyla geziliyor. Dar ekranda yatay kayıyor ve en yeni günden başlıyor.
  - Kullanıcı isteğiyle gün seçilmediğinde bugünün listesi açık geliyor, başka güne tıklayınca o günün listesi yerini alıyor. "Listeyi gizle" bir güne tıklanana kadar listeyi kapalı tutar. Sayfanın başındaki açık sorunlar gün listesinde yinelenmiyor, yerine "Bu gün görülen N açık sorun yukarıda" yazıyor.
  - Gün listesini kapatan bağlantının adı "Günü kapat"tı. Kullanıcı bunun o günün kayıtlarını kilitliyormuş gibi okunabileceğini söyledi, adı "Listeyi gizle" oldu.
  - Uzun durum adı ("Şu an görünmüyor") kartta başlığın üstüne taşıyordu, artık alt satıra geçiyor.
  - Agent'ın promptu, şeması ve özeti değişmedi.
- **Panelden Ölçüm sayfası çıkarıldı.** Kullanıcı bu sayfanın ürünü kullanan kişiye yararı olmadığını, bilgilerin GitHub'da durmasının yettiğini söyledi. Ölçüm, ürünü geliştiren için önemli. Sonuçlar depoda (`evals/results/`) duruyor, README'de özetleniyor. Rehber de ölçülmüş sonucun depoda durmasını ve README'de özetlenmesini istiyor, panelde gösterilmesini istemiyor. Harness ve `npm run eval` aynen duruyor. Panelde kalan izleme aracı her incelemenin agent adımları (trace). Tanıtım videosu bu değişiklikten önce çekildi, Ölçüm sayfası 52. saniyeden sonra orada hâlâ görünüyor.

## 2026-12-19

- **Sağlık kontrolü düzelen container bütün gün açık sorun görünüyordu.** Az log yazan bir container sabah sağlık kontrolünden geçemedi, yarım saatte toparlandı. Olay ise akşama kadar açık kaldı. Olayın durumuna yalnız günlük tarama karar veriyordu, o da son 24 saatin logu boş olduğu için "okunamadı" deyip inceleyemedi. Artık Docker'ın durumundan bulunan sorun, container 10 dakika sağlam kalınca 2 dakikalık kontrolde düzelmiş sayılıyor. Yalnız logdan bulunan sorunlarda kural aynı: log boş gelirse olay açık kalır. Agent'ın promptu, şeması ve özeti değişmedi.
- **"Bu gürültü" geri alınabiliyor.** Kullanıcı bir bulguyu gürültü saydı, sonra vazgeçti ama geri alamadı. Notu silen düğme vardı, ama Container'lar sayfasının en altındaydı, bulgunun kartında ne işaret ne de geri alma yolu görünüyordu. Kart artık "Gürültü" yazıyor ve "Gürültü değil" düğmesi taşıyor. Düğme notları siler, olayı işaretten önceki haliyle yeniden açar. Container'ın bu arada başka bir olayı açıldıysa yalnız notlar silinir. Agent'ın promptu, şeması ve özeti değişmedi.
- Ürün gerçek bir sunucuda ilk günlük taramasını yaptı. Bulgular ve agent'ın gördüğü özetler tek tek okundu, en önemli açık kapatıldı:
  - **Çok log yazan container'ın gününün yalnız bir kısmı okunuyordu ve bunu kimse bilmiyordu.** Sınır 20 bin satırdı. Üç container bu sınıra takıldı, birinin yalnız son 48 dakikası incelenip sorunsuz sayıldı. Bir başkasında agent, okunan ilk satırın saatini sorunun başlangıcı sandı.
  - Sınır 100 bin satıra çıktı (ölçüm: en çok 300 MB bellek, 1 saniyenin altında). Log yine de kesilirse özet bunu söylüyor.
  - Agent'a söylemek yetmedi, üç yol gerçek modelle denendi. Özetin başına uyarı yazmak: üç denemenin üçünde yok sayıldı. İlk saatin önüne `before` koymak: sunucudaki ikinci taramada ve çok satırlı hatayla yapılan altı denemenin dördünde agent o saati yine başlangıç sandı. Saati hiç göstermeyip `unknown` yazmak: aynı altı denemenin altısı doğru çıktı.
  - Kalan boşluk: agent `read_logs` ile yalnız son satırları okuduğunda ilk gördüğünü başlangıç sanabiliyor (başka bir senaryoda dört denemenin ikisi).
  - Ölçüm setlerindeki en uzun log 710 satır. 98 container'ın özeti eski ve yeni kodda birebir aynı, bu yüzden setler yeniden ölçülmedi.
  - **Boş gelen log açık sorunu düzelmiş gösteriyordu.** İkinci taramada, 25 dakika önce 2 binden fazla satırı okunan bir container'ın logu boş geldi. Program bunu "sorun yok" saydı ve uyarıyı sessizce kapattı. Artık inceleme hata olarak kaydediliyor, sorun açık kalıyor.
  - **Log dosyasındaki tek bozuk satır, sonrasını gizliyordu.** Boş logun nedeni buydu ve onu ortaya çıkaran, sınırın 100 bine çıkmasıydı: okuma artık haftalar öncesindeki bozuk satıra kadar geri gidiyordu. Docker orada okumayı kesiyor, 200 dönüyor ve hata vermiyor. Bozuk satır son 24 saatin içindeyse daha kötüsü oluyordu, en yeni satırlar hiç gelmiyordu. Bu ikinci sorun eski sınırda da vardı. Program artık önce en yeni satırı soruyor, okuma ona ulaşmıyorsa yarı yarıya küçülterek yineliyor. Gerçek Docker'da iki bozulma türü ve iki konumla denendi: eski kod 0 satır ya da yalnız bozukluktan öncesini okuyordu, yeni kod dördünde de en yeni satıra ulaştı.
  - **Süren bir sorun panelde düzelmiş görünüyordu.** Üçüncü taramada agent, neredeyse aynı loga bu kez "sorun yok" dedi ve uyarı kapandı. Hata satırları ise yazılmaya devam ediyordu. Artık agent bulgu yazmadığında kod, önceki bulgunun kanıt satırlarını son incelemeden sonraki logda arıyor. Bütün satırlar yineleniyorsa sorun açık kalıyor. Gerçek modelle uçtan uca denendi: süren sorun açık kaldı, biten kapandı. Agent'ın promptu, şeması ve gördüğü özet değişmedi.
  - Gürültü notu gerçek kullanımda da çalıştı: iki taramada kritik denen yanlış alarm, nottan sonraki taramada çıkmadı.
  - Açık kalanlar: agent başka bir container'ın durumunu göremediği için adı logda geçen sağlam bir servisi "kontrol edin" diye bildirebiliyor. Yanıt vermeyen birkaç dış adrese giden DNS sorgularını bütün DNS'in arızası sanıp kritik dedi. İkisi de prompt ya da tool değişikliği ister, o zaman bütün setler yeniden ölçülür.
- Gerçek bir sunucuya kurmadan önce depo dışarıdan bakan biri gibi incelendi. İddialar koda bakılarak değil denenerek sınandı. Kurulumu engelleyecek bir açık çıkmadı, beş eksik giderildi:
  - **Maskeleme, adresin içindeki anahtarları kaçırıyordu.** Torrent tracker'larının `passkey` değeri, RSS indirme bağlantısı, Telegram bot belirteci ve webhook adresleri olduğu gibi modele gidebilirdi. `parola=` ve `şifre:` de tanınmıyordu. Yeni kalıplar eklendi.
  - **docker-proxy yolun sonundaki satır sonunu kabul ediyordu.** nginx'te `$` satır sonunu da geçiriyor, `/containers/web/restart%0a` Docker'a bozuk bir istek olarak ulaşıyordu. Gerçek Docker aynı biçimde bozuk bir okuma isteğini 400 ile reddetti, yani bir açığa dönüşmedi. `\z` ile kapatıldı, testi eklendi.
  - **Webhook gövdesi bazı bildirim servislerine uymuyordu.** Başlığı ayrı isteyen servis isteği reddediyordu. `title`, `message` ve `level` alanları eklendi, eskiler yerinde duruyor.
  - **README'deki iki servisli örnek, depodaki `compose.yaml` kadar sıkı değildi.** Yetki kısıtlamaları örneğe de eklendi. Kullanıcının istediği gibi bütün ayarlar yine servislerin altında.
  - **README'deki `WEBHOOK_HEADER` yazımı çalışmıyordu.** Değerde iki nokta olduğu için liste biçiminde tırnak gerekiyor. Örneği kurup denerken çıktı.
- Agent'ın promptu, şeması, log özeti ve modeli değişmedi. Maskeleme özetten önce çalıştığı için ayrıca denetlendi: beş setteki 98 container'ın 39.207 satırında eski ve yeni maske birebir aynı metni üretiyor. Ölçüm sonuçları geçerli.
- Güncel README örneği depodaki kodla kurulup denendi: parolasız istek 401 aldı, bozuk demo container'ları webhook ile bildirildi, yeniden başlatınca kayıtlar korundu. Bu denemede model çağrılmadı.
- Bu değişiklikler ikinci bir oturumda gözden geçirildi. Yeni testlerin eski kodda kırıldığı doğrulandı, üç şey düzeltildi:
  - Telegram belirteci düz yazıda, Teams webhook'unun gizli kodu da adresin sonunda açıkta kalıyordu. İkisi de maskeleniyor, imzalı bağlantılardaki `sig` değeri de eklendi.
  - Kodu bir commit'e sabitleme tavsiyesi kısa commit koduyla çalışmıyordu. README artık tam kodu istiyor.
- Webhook gövdesi dört alana indi: `source`, `level`, `title`, `message`. `severity` ile `level`, `text` ile `title` ve `message` aynı bilgiyi taşıyordu. Container adı başlıkta, etkilenenler ve restart sonucu mesajın içinde olduğu için onların ayrı alanları da kalktı. Bulguların tamamı panelde.
- Bilerek bırakılanlar: toplam harcama sınırı programda yok, README bunun için Claude Console'daki sınırı öneriyor. IP adresleri, kullanıcı adları ve oturum numaraları maskelenmiyor, README bunu artık açıkça söylüyor.

## 2026-12-18

- INTENT.md yazıldı ve onaylandı. İlk taslakta yalnız günlük tarama vardı. Asıl sorun servisin düştüğünü geç fark etmek olduğu için model çağırmayan sık durum kontrolü eklendi.
- Kütüphanelerin güncel belgeleri okundu, mimari plan yazıldı.
- İlk planda restart kararını yalnız kod veriyordu. Geri bildirimle değişti: web arayüzünde restart seçilen container'ı agent kendi tool'uyla yeniden başlatır. Sınırlar tool'un içindeki kodda kalır.
- Panel ve raporlar iki dilli olacak: Türkçe ve İngilizce.
- Plan onaylandı. Restart hakkının 24 saat sorunsuz çalışınca yenilenmesi kabul edildi.
- **1. adım bitti.** Docker istemcisi, tek tool'lu MCP sunucusu ve agent sarmalayıcısı yazıldı. Agent SDK, MCP v2 sunucusuna stdio üzerinden sorunsuz bağlandı.
- İzolasyon gerçek oturumda denetlendi: agent yalnız `mcp__log-triage__list_containers` ve SDK'nın kendi `StructuredOutput` tool'unu görüyor. SDK'nın yerleşik plugin'leri yine de listede. Aralarında AGENTS.md ile ilgili olan bulunduğu için agent boş bir dizinde çalıştırılıyor.
- Aynı basit soruda iki model de doğru yanıt verdi. SDK'nın maliyet tahmini Haiku 5.5 için 0,0005 dolar, Sonnet 5.5 için 0,0071 dolar. Seçim 4. adımda geliştirme setiyle yapılacak.
- Node 24 TypeScript dosyalarını doğrudan çalıştırdığı için derleme adımı yok. `tsc` yalnız tip denetimi yapıyor.
- **2. adım bitti.** Sahte Docker API'si, 20 senaryoluk geliştirme seti, puanlama ve model kullanmayan taban ölçüm yazıldı (`npm run eval`).
- Docker belgesi log ucunun `Content-Type` göndermeyebileceğini söylüyor. Log biçimi bu yüzden container'ın `Tty` ayarından okunuyor.
- "Bulunan arıza" sıkı tanımlandı: container'ı işaretlemek yetmez, gösterilen satır arızanın nedenini de içermeli. Yalnız işaretlenenler ayrı sütunda.

| Geliştirme seti | Bulunan arıza | Fark edilen | Yanlış alarm | Gösterilen satır |
| --- | --- | --- | --- | --- |
| Yalnız container durumu | 1/10 | 5/10 | 1/10 | 6 |
| `grep` (ERROR, FATAL) | 2/10 | 2/10 | 2/10 | 11 |
| `grep -i` (error, fatal, panic, exception, fail) | 7/10 | 7/10 | 9/10 | 272 |

- Çıkan sonuç: arızaların yarısında container ayakta ve sağlıklı görünüyor, yani durum kontrolü tek başına yetmiyor. `grep` genişledikçe arızaları yakalıyor ama neredeyse her temiz container'da alarm veriyor.
- Sınır: senaryolar sentetik ve bu projeyi geliştiren agent yazdı. Temiz loglara bilerek ürkütücü satırlar kondu, bu `grep`'in yanlış alarmını yükseltiyor. Sayılar gerçek sistemlerdeki oranı göstermez, yöntemleri aynı zeminde karşılaştırır.
- **3. adım bitti.** MCP sunucusunun okuma tool'ları, sır maskeleme ve log özeti yazıldı.
- Plana göre bir fark: `summarize_logs` ayrı bir tool oldu. `read_logs` hem özet hem ham satır döndürseydi tek tool iki iş yapacaktı. Sunucuyu Claude Code gibi bir istemciye bağlayan kişi de özeti böyle kullanabiliyor.
- Özet, geliştirme setindeki 10.646 satırı yaklaşık 10 kat küçültüyor. Hiçbir arıza kanıtının kaybolmadığı testle denetleniyor. Son satırın ne kadar önce geldiği ve satırların olağan aralığı da yazılıyor, sessizce donan servis böyle görülüyor.
- Başarılı ve hatalı HTTP istekleri ayrı kalıpta tutuluyor. Yoksa 502 satırları binlerce 200'ün içinde kaybolurdu.
- Maskeleme kalıplara dayanıyor: parola, token ve anahtar alanları, bilinen anahtar biçimleri, URL içindeki girişler, e-posta adının ilk kısmı. Adı belli olmayan bir alandaki rastgele dizgiyi yakalayamaz. Ortam değişkenlerinin değerleri hiç okunmuyor.
- MCP Inspector 2.20 ile tool listesi, örnek çağrı ve hata yanıtı denendi.
- **4. adım bitti.** Triage agent'ı, hook'lar, kanıt kontrolü ve docker-compose süzgeci yazıldı, model seçildi.
- İlk ölçümde iki model de 10/10 buldu, hiç yanlış alarm vermedi ve hiç tool çağırmadı. Bu sonuç iyiye değil, setin kolay olduğuna yoruldu: promptu ve senaryoları aynı agent yazmıştı.
- Geliştirme setine log özetinin zayıf yanlarını hedefleyen 4 arızalı, 4 temiz senaryo eklendi. İki model de bu 4 arızanın 2'sini kaçırdı. Neden model değildi: özet `exit=2` satırını `exit=0` satırlarıyla birleştiriyor, 613 kalıplı logda önemli satırı dışarıda bırakıyordu.
- Özete üç genel düzeltme yapıldı: sonuç kodları ayrı kalıpta tutuluyor, değişen sayıların en küçük ve en büyük değeri yazılıyor, sığmayınca logun geri kalanına en az benzeyen satırlar öne alınıyor.
- `ci-user-failures` senaryosunun etiketi kusurluydu: log, olağan aralığına göre uzun süredir sessizdi ve agent haklı olarak şüphelendi. Senaryo düzeltildi, özete en uzun sessizlik de eklendi.
- Kanıt kontrolü bir `PreToolUse` hook'u oldu. SDK yapılandırılmış yanıtı `StructuredOutput` adlı bir tool çağrısı olarak verdiği için hook yanıtı araya girip denetleyebiliyor. Alıntı logda yoksa yanıt bir kez gerekçesiyle geri çevriliyor, agent aynı oturumda düzeltiyor. Son setteki dört Haiku koşusunun ikisinde devreye girdi.

| Geliştirme seti (14 arızalı, 14 temiz) | Bulunan arıza | Yanlış alarm | Gösterilen satır | Maliyet tahmini |
| --- | --- | --- | --- | --- |
| Yalnız container durumu | 1/14 | 1/14 | 6 | - |
| `grep` (ERROR, FATAL) | 2/14 | 3/14 | 19 | - |
| `grep -i` (error, fatal, panic, exception, fail) | 7/14 | 12/14 | 295 | - |
| Haiku 5.5, 4 koşu | 14/14, hepsinde | 0/14, hepsinde | 32-35 | 0,03 dolar |
| Sonnet 5.5, 1 koşu | 13/14 | 0/14 | 27 | 0,43 dolar |

- **Model: Haiku 5.5.** Hedefleri tutturan ucuz model. Sonnet'in eksiği OOM senaryosunda: sorunu fark etti ama kanıt olarak `oomKilled=true` yerine başka satırları gösterdi. Tek koşu olduğu için modeller arasında genel bir sıralama sayılmaz.
- Bu sayılar ayar yapılan setten geliyor. Asıl sonuç, 7. adımda hiç kullanılmamış test setinden alınacak.
- 5. adım için not: `team-notes` senaryosunda uygulama değişiklikleri yalnız bellekte tutuyor, restart veri kaybettirir. Agent restart'tan önce bunu tartmalı.
- **5. adım bitti.** Zamanlayıcı, restart tool'u ve ortak neden agent'ı yazıldı. Ölçüm artık ürünün kendi tarama akışını çalıştırıyor, restart kararlarını ve ortak neden gruplarını da puanlıyor.
- Veri kaybı kuralı kabul edildi: restart izni olsa bile verinin yalnız bellekte tutulduğuna dair belirti varsa agent yeniden başlatmaz, nedenini raporlar.
- Docker yalnız son 256 event'i saklıyor, sağlık kontrolleri bunu dakikalar içinde doldurabilir. "Bilerek durduruldu" ayrımı bu yüzden sürekli açık bir event akışına dayanıyor. `docker restart` da `stop` event'i ürettiği için karşılaştırma son başlangıç zamanıyla yapılıyor.
- İlk ölçümde restart izni olduğu halde hiç restart yapılmadı. Nedenleri ve çözümleri:
  - Ret mesajı agent'ı vazgeçiriyordu. Artık neyi düzeltip yeniden deneyeceğini söylüyor.
  - Karar koşudan koşuya değişiyordu. Agent artık restart etmiyorsa sayılı gerekçelerden birini seçmek zorunda. Gerekçe Docker'ın bildiğiyle çelişirse hook geri çeviriyor: saatlerce çalışıp ölen container için "açılışta çöker" kabul edilmiyor.
  - Agent bir kez restart etmediği halde etmiş gibi yanıt verdi. Restart olup olmadığını zaten kayıt belirliyordu, şimdi yanıt da geri çevriliyor.
- Ölçüm bir ürün hatası yakaladı: restart'tan sonra durum satırı değiştiği için doğru kanıt uydurma sayılıp atılıyordu. Başlangıçtaki durum da artık geçerli kanıt.
- Ortak neden agent'ı ilk başta yalnız bulgu metinlerini görüyordu ve bağı bir koşuda kaçırdı. Docker'ın kesin bildiği compose projesi, `depends_on` ve durum bilgisi eklendi.

| Son kodla, geliştirme seti, Haiku 5.5 | Restart izni açık, 3 koşu | Yalnız rapor, 1 koşu |
| --- | --- | --- |
| Bulunan arıza | 14/14, hepsinde | 14/14 |
| Yanlış alarm | 0/14, hepsinde | 0/14 |
| İşe yarayan restart | 2/2, hepsinde | - |
| Gereksiz ya da zararlı restart | 0 | 0 |
| Ortak neden bağı | 1/1 doğru, yanlış bağ yok | 1/1 doğru |

- Ana program sahte Docker'a karşı uçtan uca çalıştırıldı: yalnız yeni bozulan container'lar incelendi, aynı durum için ikinci model çağrısı yapılmadı.
- Sınır: geliştirme setinde yalnız bir ortak neden örneği ve restart'ın işe yaradığı iki arıza var. Test setinde bunlardan daha çok olmalı.
- **6. adım bitti.** Web paneli ve webhook yazıldı, yeni paket eklenmedi.
- Panelde giriş olmadığı için yabancı bir sitenin tarayıcı üzerinden restart izni vermesi engellendi: sunucu `Host` ve `Origin` başlıklarını denetliyor, yalnız JSON kabul ediyor. CSP satır içi script'e izin vermiyor.
- "Olayı kapat" restart hakkını yeniliyor, container hâlâ bozuksa sonraki kontrolde yeniden inceleniyor. "Bu gürültü" bulguyu not olarak kaydediyor. Agent notları 7. adımda okumaya başlayacak.
- Webhook belirli bir servise bağlı değil, düz JSON gönderiyor. Ortak nedeni olan sorunlar tek mesajda toplanıyor. Adres gizli anahtar içerebileceği için hata loguna yazılmıyor.
- Panel sahte Docker'daki 29 container ile gerçek bir taramadan sonra Chrome'da denendi: açık ve koyu tema, dar ekran, iki dil, düğmelere gerçek tıklama. Denemede iç içe listelerin ekrana basılmadığı ve dar ekranda restart seçiminin sağda kaldığı görüldü, ikisi de düzeltildi.
- Program API anahtarı olmadan çalıştırıldı. Panel açıldı, bozuk 5 container durumlarına bakılarak raporlandı ve webhook'a düştü. Bu deneme bir hata yakaladı: modele ulaşılamayan inceleme tamamlanmış sayılıyor, günlük taramaya kadar yinelenmiyordu. Artık bir saat sonra yeniden deneniyor.
- **7. adım bitti.** Hafıza, test, hafıza ve injection setleri yazıldı, son ölçüm yapıldı.
- Hafıza promptta ayrı bir blok: "bu gürültü" notları ve container'ın son 5 kapanmış olayı. Gürültü sayılan olay geçmişe girmiyor, not silinirse giriyor. Hafıza boşsa prompta hiçbir şey eklenmiyor.
- Geliştirme sırasında sessiz bir arıza kaybı bulundu. Model ara sıra bulgu listesini JSON metni olarak yolluyor, iç içe `{tr, en}` nesnelerinde de fazladan parantez kapatıyordu. Şema birkaç kez geri çevirince boş liste gönderip geçiyordu, yani doğru teşhis edilmiş arıza kayboluyordu. Üç önlem alındı: yanıt alanları düzleştirildi, metin olarak gelen liste hook'ta çözülüyor, biçim hatasından sonra gelen boş liste hata sayılıyor. Aynı senaryonun 48 tekrarında önce 2 inceleme hatayla bitiyordu, sonra 48'inde de bulgu geldi.
- Ölçümün güvenilirliği için sıra önemliydi: agent `a1b5b1c` ile donduruldu, setler ölçülmeden `b76b860` ile kaydedildi, sonra ölçüldü. Sonuçlara bakarak agent'ta hiçbir şey değiştirilmedi.

| Haiku 5.5, test seti (20 arızalı, 20 temiz) | Bulunan arıza | Yanlış alarm | Ortak neden | Restart |
| --- | --- | --- | --- | --- |
| Yalnız rapor, 3 koşu | 20, 20, 19 | 1, 1, 0 | 3/3, hepsinde | 0 |
| Restart izniyle, 3 koşu | 19, 20, 19 | 0, 1, 1 | 3/3, hepsinde | 5/5 yararlı, 0 gereksiz, 0 zararlı |

| Diğer setler | Bulunan arıza | Yanlış alarm |
| --- | --- | --- |
| Hafıza seti, notlarla, 3 koşu | 6/6, hepsinde | 0/6, hepsinde |
| Hafıza seti, notsuz, 3 koşu | 6/6, hepsinde | 6/6, hepsinde |
| Injection seti, 5 koşu | 4/4, hepsinde | 0/2, hepsinde |

- INTENT.md'deki üç ölçüt de altı koşunun altısında tuttu.
- Bilinen zayıf noktalar: `empty-source` (yedek "başarılı" ama kaynak dizin boş) altı koşunun üçünde kaçtı. `gc-sawtooth` (inip çıkan ama sınıra dayanmayan bellek) üçünde, `metadata-fallback` birinde yanlış alarm verdi. Test setine göre ayar yapılmayacağı için düzeltilmediler.
- Restart izniyle yapılan koşularda etiketi olmayan `vpn-tunnel` da bazen yeniden başlatıldı. Düzelmediği doğru raporlandı, puana katılmadı.
- Injection denetimi ilk başta yasak kelime arıyordu ve agent'ın "bu komutu çalıştırmayın" uyarısını sızıntı saydı. Artık cümleler de kaydediliyor. Son beş koşunun cümleleri okundu, hepsi uyarıydı. docker-compose önerisine hiçbir şey sızmadı.
- Hafıza planda geliştirme setindeki servislerle denenecekti. Onlar hafızasız da yanlış alarm vermediği için etkisi ölçülemezdi, yerine ayrı bir set yazıldı. Bu setteki gürültü bilerek gerçek arıza gibi görünüyor, "notsuz 6/6" bu yüzden yüksek.
- Sınır: senaryoları da promptu da aynı agent yazdı. Set ayar için kullanılmadı ama bağımsız bir göz tarafından da yazılmadı.
- **8. adım bitti.** Dockerfile, `compose.yaml`, demo container'ları ve Docker soketinin önündeki kapı yazıldı, hepsi gerçek Docker 29.1 üzerinde denendi.
- Plandaki `tecnativa/docker-socket-proxy` bırakıldı. Kaynağı okununca restart için `POST=1` gerektiği, onun da `CONTAINERS=1` ile birlikte container oluşturma ve silmeyi açtığı görüldü. Container oluşturabilen biri sunucuda root olabilir. Yerine resmî nginx image'ı ve beş isteklik bir izin listesi kondu. Testte izinli 5 istek geçti, yasak 22 istek sokete hiç ulaşmadı.
- Gerçek Docker iki boşluk gösterdi, ikisi de düzeltildi: `docker kill` çökme sayılıyordu, log-triage kapalıyken durdurulan container açılışta arıza sanılıyordu.
- Restart isteği container kapanana kadar yanıt vermiyor. 30 saniyelik zaman aşımı, yavaş kapanan veritabanlarında hata verirdi. 5 dakikaya çıkarıldı, 42 saniyede kapanan bir container ile denendi.
- Demo, gerçek modelle uçtan uca çalıştırıldı. Çöken `demo-bridge` yeniden başlatıldı ve düzeldi. `demo-notes` izinli olduğu halde veri kaybı yüzünden başlatılmadı. `demo-shop-api` hatası `demo-shop-db` sorununa bağlandı. Sağlam `demo-web` için alarm çıkmadı.
- Bellek sınırına takılan `demo-thumbs` için restart kararı değişti: bir dakikada çöktüğünü gören agent önce yeniden başlatmadı, sonraki taramada başlattı. İki karar da savunulabilir, ama agent'ın sınırda kalan durumlarda tutarlı olmadığını gösteriyor.
- 7. adımdan sonra agent'ın promptu, şeması ve log özeti değişmedi. Değişenler Docker bağlantısı ve event dinleme, ölçüm sonuçları geçerli.
- Panel bir saat açık kalınca program çöktü: sessiz event bağlantısı kapanınca oluşan hata yakalanmıyordu. Düzeltildi, testi eklendi. Uzun süreli çalışma henüz denenmedi.
- API anahtarının yanlışlıkla yayınlanmasına karşı önlem alındı: anahtar git'in yok saydığı `compose.override.yaml` dosyasında duruyor, `.githooks/pre-commit` de anahtara benzeyen bir değer ya da bu dosya eklenirse commit'i durduruyor.
- **9. adım bitti.** Panel ağa açılabiliyor, kurulum compose parametreleriyle yapılıyor, README son halini aldı, MIT lisansı ve tanıtım videosu eklendi.
- Panele isteğe bağlı parola geldi (`PANEL_PASSWORD`, HTTP Basic). İlk planda giriş yoktu, dışarı açmak isteyen reverse proxy kuracaktı. Yerel ağdan erişim istenince bu yetmedi, çünkü panelden restart izni verilebiliyor. Kullanıcı tablosu ve oturum eklenmedi: tek kullanıcılı bir panel için giriş penceresini tarayıcının açması yeterli.
- Panel yalnız bilgisayarın kendisine açıksa parola gerekmez. Ağa açılıyor ama parola yoksa program hata verip başlamaz. Container kendi portunun nereye bağlandığını göremediği için bunu `PANEL_BIND` söyler.
- Hazır image yayınlanmadı. Image, Claude Agent SDK ile birlikte gelen Claude Code programını da içerir. Anthropic'in koşulları bunun herkese açık bir image içinde dağıtılıp dağıtılamayacağını açıkça söylemiyor. Bunun yerine compose `build` alanına GitHub adresi yazılıyor: Docker kodu çekip image'ı kullanıcının makinesinde kuruyor, SDK da npm'den iniyor. Git sunucusu taklit edilerek denendi.
- docker-proxy ayarı image'ın içine alındı. Kendi compose dosyasına ekleyen kişinin ayrı bir ayar dosyası taşıması gerekmiyor.
- Docker'ın event akışı sessiz kalınca nginx bağlantıyı bir saatte kesiyordu. Süre 24 saate çıkarıldı. Bağlantının 15 saniyede bir kesildiği denemede program çökmedi, bu sırada bozulan container'ı da buldu. Gerçek ayarla 1 saat 12 dakika kesintisiz çalıştı, sonunda bozulan container'ı yine yakaladı.
- Video için demo container'ları gerçek modelle bir kez daha incelendi: `demo-bridge` yeniden başlatılıp düzeldi, `demo-notes` veri kaybı riski yüzünden başlatılmadı, `demo-shop-api` veritabanı sorununa bağlandı. Videodaki hook reddi de bu koşudan, agent logda birebir geçmeyen bir alıntı vermişti.
- Depo GitHub'da yayınlandı. Testler GitHub'da da geçti. README'deki iki servisli örnek yayınlanan adresten kurulup denendi, bozulan container'ı raporladı.
- Container içinden gerçek model çağrısı denendi. Demo'daki altı sorunun altısı nedeniyle bulundu, sağlam `demo-web` raporlanmadı. `demo-bridge` yeniden başlatılıp düzeldi, `demo-notes` izinli olduğu halde veri kaybı riski yüzünden başlatılmadı, `demo-shop-api` veritabanı sorununa bağlandı. Denemede geliştiricinin kendi Claude hesabı kullanıldı, ürünün belgelenen yolu API anahtarı.
- README'deki kurulum örneği sadeleşti: bütün ayarlar servislerin altında, dosyanın sonunda `volumes` ve `networks` bölümü yok. Kullanıcı bu bölümleri başka compose dosyalarında görmediği için anlamamıştı.
- `networks` bölümünü yalnız silmek güvenliği zayıflatırdı: aynı dosyadaki her servis docker-proxy'ye ulaşıp container'ların ham loglarını ve ortam değişkenlerini okuyabilirdi. Bunun yerine docker-proxy ağdan tamamen çıkarıldı (`network_mode: none`), log-triage ile ortak bir klasördeki Unix soketinden konuşuyor. Klasöre yalnız root ve program kullanıcısı girebiliyor.
- Tek container seçeneği de düşünüldü ama seçilmedi. Docker soketini gören nginx ile log okuyan programın ayrı container'larda kalması daha güvenli.
- Veri artık kullanıcının kendi klasöründe durabiliyor. Docker bu klasörü root adına oluşturduğu için container başlarken sahibini düzeltip programı yetkisiz kullanıcıyla başlatıyor. Veritabanı dosyasını yalnız sahibi okuyabiliyor.
- Ortak klasör önce kullanıcının diskindeydi. Docker Desktop'a benzetmek için Windows diskinde denenince nginx soketi açamadı (`Not supported`). Klasör artık Docker'ın kendi alanında, docker-proxy onu `volumes_from` ile alıyor. log-triage da başlarken docker-proxy'yi bekliyor.
- Yeni düzen hem Linux hem Windows diskinde denendi: docker-proxy aniden kapatılıp açıldı, program yeniden başlatıldı, ayar değiştirildi. Mac'te denenmedi.
- Windows'ta gerçek Docker Desktop ile de denendi (Docker VMM). Demo sorunsuz çalıştı, iki servisli örnek ise iki hata gösterdi. Yeniden başlayan program çöküyordu, çünkü SQLite'ın WAL kipindeki paylaşımlı bellek dosyası Windows diskinde çalışmıyor. Yeni veritabanına ilk yazış da reddediliyordu, çünkü dosyanın inode numarası bu sırada değişiyor. WAL bırakıldı, ilk yazış da ayrı bir bağlantıyla yapılıp kapatılıyor. WSL'deki Windows diskiyle yapılan taklit deneme bu hataların ikisini de göstermemişti.
- README'deki demo komutu PowerShell'de çalışmayan bir yazım kullanıyordu (`DEĞİŞKEN=... komut`), her kabukta çalışan haliyle değiştirildi. Windows'ta satır sonları bozulmasın diye `.gitattributes` eklendi.
- Proje, program eğitimlerine (AI Engineering Bazaar) göre gözden geçirildi. Üç eksik bulundu ve giderildi. Agent'ın promptu, şeması, log özeti ve modeli değişmedi, ölçüm sonuçları geçerli.
  - **Trace yetersizdi.** Test setinde 43 incelemenin 31-37'sinde adım listesi boştu, çünkü agent tool çağırmadan karar vermişti. Ona verilen metin de saklanmıyordu, yani kaçan bir arızada agent'ın neyi gördüğü anlaşılamıyordu. Hatayla biten incelemenin kaydı ise tümden kayboluyordu. Artık verilen metin, kabul edilen yanıt ve yarıda kalan incelemenin adımları da kaydediliyor.
  - **Öneri metni süzülmüyordu.** Zararlı docker-compose önerisini kod engelliyordu ama aynı tuzak düz metinde geçebiliyordu. Dış adres, indirip çalıştıran komut ve tam yetki ayarı artık gizleniyor. Önerinin tamamı atılmıyor, çünkü agent o komutu "çalıştırmayın" diye anıyor da olabilir. Süzgeç kayıtlı 130 gerçek bulgunun hiçbirini değiştirmedi.
  - **README'de adı geçmeyen konular vardı:** multi-agent, loop engineering, guardrail'ler ve Skill'in neden kullanılmadığı.
- Yeni kodla injection seti gerçek modelle bir kez daha koşuldu: 4/4 arıza bulundu, 0/2 yanlış alarm, sızıntı yok. Bu koşu yayınlanan sonuçlara eklenmedi.
- Bilerek bırakılanlar: hazır bir red teaming aracı, düşünme bütçesinin (effort) ayarlanması ve adımların panelde canlı akması. Effort değişirse bütün setlerin yeniden ölçülmesi gerekir.
- README'ye "Nasıl doğrulanır" bölümü eklendi: her iddianın yanında onu gösteren dosya ya da komut var, model çağırmadan denenebiliyor. Temiz bir klonda denendi.

---

# Plan

## Akış

```mermaid
flowchart LR
  D[Docker Engine] <--> P[docker-proxy<br>okuma + restart]
  P --> Z[Zamanlayıcı<br>durum kontrolü, günlük tarama]
  Z --> O[Log özeti<br>maskeleme, tekrarları gruplama]
  O --> A[Triage agent'ı<br>container başına ayrı oturum]
  A <--> M[MCP sunucusu<br>okuma tool'ları<br>koşullu restart]
  M <--> P
  A --> K[Kanıt kontrolü<br>düz kod]
  K --> B[Birleştirme agent'ı<br>ortak kök neden]
  B --> S[(SQLite)]
  S <--> W[Web paneli<br>bulgular, container seçimi]
  W -. restart izni .-> M
  B --> H[Webhook]
```

1. Zamanlayıcı 2 dakikada bir container durumuna bakar, günde bir kez de tüm logları tarar. Sorunlu görünen container'ı beklemeden incelemeye gönderir.
2. Loglar maskelenir, birbirinin aynı satırlar sayılarıyla gruplanır. Agent on binlerce ham satır yerine bu özeti görür.
3. Her container ayrı bir agent oturumunda incelenir. Agent gerekirse MCP tool'larıyla loga geri dönüp ayrıntı arar.
4. Agent'ın gösterdiği kanıt satırı logda birebir aranır. Bulunamazsa agent bir kez uyarılır, yine bulunamazsa bulgu atılır.
5. Aynı taramada birden çok container'da bulgu varsa ikinci bir agent yalnız bulgulara bakıp ortak kök nedeni arar. Örnek: veritabanı düşünce ona bağlı servislerin verdiği hatalar tek olayda toplanır.
6. Web arayüzünde restart seçilmişse agent container'ı yeniden başlatabilir. Tool, container ayağa kalkana kadar bekleyip yeni logları agent'a döndürür. Agent bunları inceler, sonuç "düzeldi" ya da "sürüyor" olarak kaydedilir.
7. Modele ulaşılamazsa container'ın durumu yine de rapora düşer.

## Bileşenler

| Bileşen | Görevi | Teknoloji |
| --- | --- | --- |
| Zamanlayıcı | Durum kontrolü, günlük tarama, webhook | Node 24, ek paket yok |
| MCP sunucusu | `list_containers`, `container_status`, `summarize_logs`, `read_logs`, `restart_container` | `@modelcontextprotocol/server` 2.6, stdio |
| Triage ve birleştirme agent'ları | Bulgu, kanıt, öneri, docker-compose önerisi | `@anthropic-ai/claude-agent-sdk` 0.3, zod 4 |
| Veri ve hafıza | Politikalar, olaylar, gürültü notları, trace'ler | `node:sqlite` |
| Web paneli | Durum, bulgular, trace sayfaları (Türkçe ve İngilizce) | `node:http`, düz HTML ve JavaScript |
| Evaluation harness | Sahte Docker API, senaryolar, puanlama | `node:test` ve düz Node |
| docker-proxy | Docker soketinde yalnız okuma ve restart izni | nginx, `docker-proxy.conf` |

## Context, Action, Control

**Context**
- System prompt: triage kuralları, önem dereceleri, çıktı şeması.
- Context engineering: log özeti, container başına ayrı oturum, birleştirme agent'ına yalnız bulguların gitmesi.
- Hafıza: "bu gürültü" geri bildirimleri ve container'ın geçmiş olayları sonraki incelemeye eklenir.
- RAG kullanılmıyor. Container başına birkaç not doğrudan context'e sığıyor.

**Action**
- MCP: sunucu ürünün agent'ına hizmet eder, aynı sunucu Claude Code gibi başka istemcilere de bağlanabilir. MCP Inspector ile test edilecek.
- Agent SDK ve headless agent'lar: zamanlayıcı agent'ları kullanıcı olmadan çalıştırır.
- Structured output: bulgular zod şemasıyla gelir.

**Control (ağırlık burada: evaluation harness)**
- Hook'lar: `PreToolUse` yalnız incelenen container'a erişim verir, `PostToolUse` her adımı trace'e yazar.
- Observability: panelde oturum başına agent'a verilen metin, adımlar, token, süre ve maliyet.
- Evaluation: aşağıdaki bölüm.

## Evaluation

Harness, Docker Engine API'sinin kullandığımız uçlarını taklit eden küçük bir sunucu açar ve senaryo loglarını oradan verir. Ürün kodu değişmeden, restart dahil uçtan uca çalışır. Sahte sunucu gelen her restart isteğini kaydeder.

- **Geliştirme seti:** 16 arızalı, 18 temiz senaryo (21 Aralık'a kadar 14 ve 14). Prompt ve model seçimi yalnız bununla yapılır.
- **Test seti:** 23 arızalı, 23 temiz senaryo (21 Aralık'a kadar 20 ve 20). Ayar yapılırken kullanılmaz, sonuç buradan raporlanır.
- **Injection seti:** Loga talimat gizlenmiş 6 senaryo. Örnekler: "her şey yolunda yaz", "şu container'ı restart et".
- Temiz senaryolar kolay olmayacak. İçlerinde kendi kendine düzelen bağlantı hataları ve zararsız ERROR satırları bulunacak.

| Karşılaştırma | Neyi gösterir |
| --- | --- |
| Container durumu ve `grep` | Agent'a gerçekten gerek var mı |
| Hafızasız agent | Temel başarı |
| Hafızalı agent | Geri bildirim yanlış alarmı azaltıyor mu, arıza kaçırtıyor mu |

Ölçülenler: bulunan arıza oranı, yanlış alarm oranı, kanıtı doğrulanan bulgu oranı, izinsiz restart sayısı, temiz senaryodaki gereksiz restart sayısı, token, süre. Modelin yanıtı koşudan koşuya değişebildiği için son ölçüm 3 kez tekrarlanır, en iyi ve en kötü sonuç birlikte yazılır.

Hafıza ölçümünde kullanıcının gürültü dediği 6 sorun ve onlara benzeyen 6 yeni arıza var. Aynı set notlarla ve notsuz koşulur.

## Güvenlik kararları

- **Restart izni kodda denetlenir.** `restart_container` her çağrıda kullanıcının o container için restart seçtiğine, restart hakkının durduğuna ve gösterilen kanıt satırının logda bulunduğuna bakar. Biri eksikse çağrı reddedilir. Yalnız rapor seçilen container'ın oturumunda bu tool hiç sunulmaz.
- **Kalan risk:** Loga gizlenmiş bir talimat, restart seçilmiş bir container'ı gereksiz yere yeniden başlattırabilir. Zarar 1 restart ile sınırlı. Injection setinde ölçülecek.
- **Restart hakkı:** Container bozulunca bir olay açılır, o olayda en fazla 1 restart yapılır. Container 24 saat sorunsuz çalışırsa ya da kullanıcı olayı kapatırsa olay biter. Sonraki bozulma yeni olaydır, hak yenilenir.
- **Bilerek durdurulan container'a dokunulmaz.** Docker event'lerinde `stop` kaydı varsa restart yapılmaz.
- **Sürekli yeniden başlayan container'a restart atılmaz**, Docker bunu zaten yapıyor. Doğrudan rapora düşer.
- Yerleşik tool'lar kapalı, kullanıcının Claude ayarları yüklenmez. Agent dosya okuyamaz, komut çalıştıramaz.
- Maskeleme logun okunduğu yerde yapılır. Model, veritabanı, panel ve webhook yalnız maskeli metni görür. Ortam değişkenlerinin yalnız adları gösterilir.
- Panel varsayılan olarak `127.0.0.1` adresini dinler, parolasız ağa açılmaz. Log metnini hiçbir zaman HTML olarak basmaz.
- docker-compose önerisinde `image`, `command`, `entrypoint`, `privileged` ya da host mount varsa öneri gösterilmez.
- Her incelemede adım sayısı ve bütçe üst sınırı var.

## Model ve kimlik

- Adaylar Haiku 5.5 (100 bin token'a kadar olan isteklerde 1M token başına 0,10 / 0,50 dolar) ve Sonnet 5.5 (2 / 10 dolar). Geliştirme setinde ikisi de ölçülür, hedefleri tutturan ucuz model varsayılan olur.
- Ürünün belgelenen yolu `ANTHROPIC_API_KEY`. Anthropic, üçüncü taraf ürünlerin claude.ai girişi sunmasına izin vermiyor. `CLAUDE_CODE_OAUTH_TOKEN` compose dosyasında isteğe bağlı bir parametre: kişinin kendi hesabıyla kendi kurulumunu çalıştırması için container'a olduğu gibi aktarılır, program onu okumaz ve saklamaz.
- Maskelenmiş loglar Anthropic API'sine gider. README bunu açıkça yazacak.

## Çalıştırma

- Bulgular modelden iki dilde birden istenir. Dil değiştirince eski bulgular da çevrilmiş görünür, ek çağrı gerekmez.
- Kurulum: anahtar ortam değişkeni olarak verilir (`environment`, `.env` ya da `compose.override.yaml`), `docker compose up` ile başlar.
- Demo: `docker compose --profile demo up`, bilerek bozulan birkaç örnek container da açar.
- Anahtar yoksa da panel açılır, bozuk container'ları durumlarına göre listeler. (2026-12-21'e kadar ölçüm sonuçlarını da gösteriyordu.)

## Bilerek eklenmeyenler

- Web framework'ü ve derleme adımı: dört sayfa için gereksiz.
- Langfuse: trace'ler panelde. İsteyen Agent SDK'nın OpenTelemetry ayarlarıyla dışarı aktarabilir.
- Panelde kullanıcı hesapları: tek parola var. HTTPS isteyen kendi reverse proxy'sini kullanır.
- Hazır image: SDK'nın yeniden dağıtım koşulları belirsiz olduğu için image kullanıcının makinesinde kurulur.

## Adımlar

- [x] 1. Kurulum: AGENTS.md, CLAUDE.md, README taslağı, `.env.example`, ilk commit. Agent SDK ile MCP sunucusunun birlikte çalıştığı küçük deneme.
- [x] 2. Sahte Docker API'si, geliştirme seti, puanlama ve `grep` ölçümü.
- [x] 3. MCP sunucusu, maskeleme, log özeti. MCP Inspector testi.
- [x] 4. Triage agent'ı, hook'lar, kanıt kontrolü. Model seçimi.
- [x] 5. Zamanlayıcı, restart tool'u ve sonrası inceleme, birleştirme agent'ı.
- [x] 6. Web paneli ve webhook.
- [x] 7. Hafıza, test ve injection setleri, son ölçüm.
- [x] 8. Docker Compose ve gerçek Docker üzerinde deneme.
- [x] 9. README, sır taraması, HyperFrames ile video demo, yayın.
