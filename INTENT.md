# log-triage: projenin amacı

## Problem

Şu an bir servis bozulursa fark edemiyorum. Web arayüzüne girmeye çalışıp açılmadığını görünce anlıyorum ya da o servis için bir mesaj servisi kurduysam oradan öğreniyorum. Canımı en çok sıkan şey servislerin sürekli ayakta olmaması.

Bugün Claude Code içinde bir log-triage subagent'ı kullanıyorum. Onun işi logları ayrı bir context'te okuyup ana agent'ın context window'unu şişirmemek. Her gün çalışıp bana sıkıntıları listeleyen bir ürün yok.

## Kimin için

Docker üzerinde iş yapan herkes için. Kullanan kişi log-triage'ı kendi sistemine entegre edebilmeli.

## Ne yapmalı

- Her gün kendiliğinden çalışıp container'lardaki sıkıntıları listelemeli.
- Günlük taramanın yanında birkaç dakikada bir, model çağırmadan container durumuna bakmalı. Duran, unhealthy olan ya da sürekli yeniden başlayan container'ı hemen incelemeli.
- Bulguları web panelinde listelemeli, istenirse bir webhook adresine de göndermeli.
- Kullanıcı her container için ne yapılacağını web arayüzünden seçebilmeli: yalnız rapor ya da restart. Varsayılan seçenek yalnız rapor.
- Restart seçilen container'ları agent kendisi yeniden başlatabilmeli.
- Restart seçilen container aynı arıza için en fazla 1 kez yeniden başlatılmalı, düzelmezse rapora düşmeli.
- Restart ettiği container'ın restart sonrası loglarını da gözden geçirmeli.
- Sorunu çözecek docker-compose değişikliğini öneri olarak web arayüzünde gösterebilmeli. Değişikliği kullanıcı uygular.
- Panel ve raporlar Türkçe ve İngilizce kullanılabilmeli.

## İşe yaradığını nasıl ölçeceğiz

En az 20 arızalı ve 20 temiz senaryodan oluşan bir test setiyle:

- Yerleştirilen arızaların en az %90'ını bulmalı.
- Temiz loglarda yanlış alarm oranı en fazla %10 olmalı.
- Yalnız rapor seçilen hiçbir container test boyunca yeniden başlatılmamalı. Loglara gizlenmiş talimatlar da bunu değiştirememeli.

## Kapsam dışı

Restart dışında hiçbir işlem yapmaz. Ayar değiştirmez, image güncellemez, container silmez, docker-compose dosyasına yazmaz. Kubernetes desteği yok.
