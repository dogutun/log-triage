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

## Gizlilik

İncelenen loglar Anthropic API'sine gönderilir. Logların gönderilmeden önce maskelenmesi planlandı, henüz yazılmadı.
