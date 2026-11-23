# Bildirimler ve konsol araması (#5794, #5798)

Panelde zil son olayları ve sistem genelindeki okunmamış sayısını gösterir. Viewer yalnız okuyabilir. Admin **Ayarlar → Bildirimler** bölümünde webhook/Telegram kanalı ekler, test eder veya siler; hata eşiklerini değiştirir ve süreli susturma tanımlar. E-posta kapsam dışıdır. Yeni npm bağımlılığı yoktur.

| Olay | Ölçüm ve sınır |
| --- | --- |
| `key.quota.80`, `key.quota.100` | Etkin, süresi geçmemiş anahtarın geçerli UTC dakika/saat/gün/ay sayaçlarından veya token/maliyet bütçesinden herhangi biri sınıra ulaşır. Bütçe hesabına kesinleşmemiş rezervasyonlar dahildir. %100'de iki eşik de aktiftir. |
| `key.expiring` | Bitiş anı ile şimdi arasında 0–72 saat (iki sınır dahil). |
| `provider.unavailable` | Bağlantı art arda 15 dakika boyunca `unavailable` veya `rate_limited` gözlenir. İzleme ilk olumsuz örnekle başlar; son hata zamanına bakarak kesinti süresi tahmin edilmez. |
| `provider.needs_reauth` | Bağlantının sağlık durumu yeniden giriş gerektirir. |
| `errors.high` | Son 15 dakika, varsayılan en az 20 istek ve en az %25 hata. İki eşik yönetici tarafından ayarlanabilir. Hata tanımı kullanım analiziyle aynıdır. |
| `health.failed` | Sabit loopback adresinde `/api/health` beş saniye içinde başarılı HTTP ve `{"ok":true}` vermedi. |
| `disk.critical` | `fs.statfs(DATA_DIR)`: kullanılabilir bloklara göre doluluk en az %90. Ölçülemeyen disk sağlıklı sayılmaz. |
| `backup.failed` | Enterprise yedek betiği `DATA_DIR/backup-status.json` dosyasını atomik değiştirir; tek alan `status` (`failed` veya `ok`). Dosya yoksa/okunamazsa yeni alarm veya kurtarma üretilmez. |

Migration 009 eklemelidir. Node instrumentation isteklerden bağımsız olarak 60 saniyede bir çalışır. Süreçte tek zamanlayıcı, çakışan turlara karşı kilit ve ortak SQLite zaman damgası kullanılır. Olay türü ve kalıcı hedef başına bir açık kayıt vardır. Tekrarlanan örnek yalnızca son görülme ve sayacı günceller. Düzelme aynı kaydı bir defa çözer, tekrar okunmamış yapar. İkinci kesinti yeni kayıt açar. Bağlantı kimliğinin yalnız öneki, anahtarın kimliği ve güvenli görünen kısa adı gösterilir; şüpheli adlar atılır. İçe aktarılmış serbest kimlikler özetlenir.

Susturma olay türü, hedef veya ikisinin kesişimine uygulanır. Susturulmuş yeni sorun kaydedilmez; süre sonunda hâlâ sürüyorsa açılır. Önceden açık sorun için kurtarma kaydedilir, susturma sürerken dış kanala gönderilmez. Kanal başına son 60 saniyedeki testler ve otomatik denemeler aynı limiti tüketir. Hız sınırına takılan geçişler SQLite kuyruğunda bekler. Her hedefe POST en fazla bir kez denenir: süreç kaybı, ağ hatası veya belirsiz yanıtta tekrar gönderim garantisi yoktur. Gateway tamamen durmuşsa kendi sağlık alarmını gönderemez; dış izleme gerekir.

Webhook varsayılan olarak HTTPS ister. `allowInsecureLocal=true` yalnız **genel** adreslerde HTTP'ye izin verir. DNS'in tüm sonuçları ortak SSRF denetiminden geçer; soket aynı sonuçları kullanır, ikinci DNS çözümlemesi yapmaz. Redirect izlenmez, beş saniyelik süre DNS dahil geçerlidir. Yanıt gövdesi okunmadan iptal edilir. İmza, gönderilen JSON baytları üzerinden `X-9Router-Signature: sha256=<hex HMAC-SHA256>` başlığındadır. Telegram yalnız `api.telegram.org` kullanır. Kanal yapılandırmasının tamamı (URL, HMAC, token, chat id dahil) gateway KEK'i ve kanala özgü AES-GCM AAD ile şifrelidir; liste API'si yalnız kanal kimliği, türü ve limiti verir. Ekleme/silme/test denetimi form içeriğini kaydetmez. Kanal kurtarmak için eşleşen SQLite + KEK gerekir; JSON ayar aktarımı kanal sırlarını içermez.

Konsolda maskelenmiş satırlar metin, düzey ve istek kimliğine göre tarayıcıda süzülür. `console.log` bilgi düzeyidir. İstek kimliği bağlantısı ayrıntılar sekmesine aynı filtreyle gider. Duraklatma görünümü dondurur; alım devam eder. Temizleme yalnız açık sekmeyi etkiler. Görüntü sınırı 25/50/100/200 satırdır.

## Yerel doğrulama

Node 24, ayrı HOME/DATA_DIR. Yedi dosyada **156/156** hedefli test geçti: dokuz olayın açılış/kurtarma sınırları, beş turda tek gönderim, aynı önekli iki bağlantı, kota/bütçe defteri, susturma ve kanal sınırı, DNS/HMAC, şifreli yapılandırma, JWT ile erişim, log filtreleri ve eski şema yükseltmesi. Kanal testleri DNS ve HTTP taşımasını taklit eder. Yedek betiğinin hata ve başarı dosyaları ayrıca geçici SQLite ve dosyalarla doğrulandı. Değişen JS dosyalarında ESLint temiz.

Tam Vitest JSON: 491 dosya, **5159 geçti, 72 başarısız, 113 atlandı, 1 TODO**. Başarısız testlerin dosya ve tam adları önceki [72 ad ve beş dosya/hook hatası](log-privacy.md#tam-koşumda-başarısız-adlar) ile birebir aynı. Golden snapshot indeksle aynı. Tarayıcıda görsel kabul veya canlı kanal gönderimi yapılmadı.
