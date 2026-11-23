# 9Router Enterprise Gateway — 23 Kasım 2026

Yalnız yerel geliştirme. Üretim servisi, paketleri ve hesap ayarları değiştirilmedi. Son doğrulama: 13 dosyada 177 test, production build ve geçici sağlayıcıyla HTTP streaming testi başarılı. Bunlar tüm upstream testleri değildir.

| Görev | Öncelik | Durum | Issue/PR | Bağımlılık | Kabul kriteri | Test/kanıt | Commit |
|---|---|---|---|---|---|---|---|
| Üretim keşfi ve mimari envanter | P0 | DONE | #5789, #5821 | SSH | Gerçek unit, PID, sürüm, DB şeması, update betiği ve sağlık kaydedildi | current-state.md | Bu belgeyle aynı commit |
| Yerel çalışma alanı, izolasyon ve CI | P0 | DONE | — | Kaynak 5ae63d2 | Loopback, ayrı SQLite/HOME; tekrarlanabilir test komutu | 56 baseline; build; CI yerelde çalıştırıldı, uzak CI tetiklenmedi | 4c55015, 4034cc7 |
| Üretim yedeği ve restore provası | P0 | BLOCKED | — | Kullanıcı yalnız yerel geliştirme seçti | Doğrulanmış güvenli yedek, bağımsız bir kurtarma provası | Yerel fixture ile WAL ve izin testi; canlı yedek yok | 4c55015 |
| Dakikalık istek kotası | P0 | DONE | #1677, #1681 | Yerel SQLite | API'den ayarlanır; önce sayar; paralel aşım engellenir | 4 bağlantıda 7/40 kabul; 429, Retry-After, SSE | 38a9f58, a34c654 |
| API key son kullanma zamanı | P0 | DONE | #2351, #2352 | Migration #2 | POST/PUT ile UTC zaman; limitte 401; null ile süreyi kaldır | Gerçek HTTP, migration, export/import | 38a9f58 |
| Kullanımda ham anahtarı kaldırma | P0 | DONE | #1677 | usageHistory, usageDaily | Yeni satırlar parmak izi; tarihsel satırlar raporda ham anahtarı sızdırmaz | 24h/all ve aynı maskeli öneke sahip iki anahtar | acd0ff8 |
| Yönetilen güncelleme engeli | P0 | DONE | #5821 ilişkili | Kurulum tespiti | İki dashboard uç noktası süreç değiştirmeden reddedilir, doğru yöntem görünür | 409 + ardından çalışan stream | 94bed6e, a34c654 |
| Toplam token/maliyet: tek modele bütçeli chat | P0 | DONE | #1677, #1681 | Native SQLite, doğrulanmış girdi tavanı ve sabit tarife | Tek upstream çağrısından önce rezervasyon, kesin kullanımda bir kez hesaplama; belirsiz tüketimde iade yok | Dört WAL bağlantısından 32 çağrıda 4 kabul; kapanma/yeniden açma, JSON/SSE, eksik stream ve bakiye HTTP testleri geçti | ac6a609 |
| Bütçeli chat için TPM ve eşzamanlı istek sınırı | P0 | DONE | #1677 | Bütçe defteri | Limitler aynı SQLite kabul işleminde uygulanır; belirsiz maliyet tutulurken bağlantı yuvası boşalır | 32 paralel deneme; UTC dakika geçişi, süreç kaybı ve açık SSE sırasında HTTP 429 | 57ac8c2 |
| Saat/gün/ay istek kotaları | P0 | DONE | #1677 | Native SQLite, migration #4 | Dönemler birlikte sayılır; red diğer sayaçları değiştirmez | Dört bağlantıdan 40 deneme, 7 kabul; UTC sınırları, JSON geri yükleme ve gerçek HTTP doğrulandı | 7a13888 |
| Diğer inference yollarında bütçe | P0 | TODO | #1677, #4073 | Rezervasyon ve tarife | Kabul/iptal/stream sonu mutabakatı; limitler yük altında korunur | Bekliyor | — |
| Panelden istek kotası yönetimi | P0 | DONE | #1677 | Kota API | Dört limiti düzenleme, kalan kapasite, boş değerle kaldırma | Chrome ile geçici DB üzerinde İngilizce masaüstü ve Türkçe mobil görünüm; 0 reddi, kaydetme ve diğer dönemi koruma | e73fe2f |
| Panelden son kullanma zamanı | P0 | DONE | #2351, #2352 | Anahtar politika API | Yerel saatten UTC kaydı; bitişi kaldırırken diğer alanları koru | İstanbul/TR mobil, New York/EN saat geçişleri, Temporal olmayan tarayıcı; süre dolduğunda HTTP 401 | dddb47c |
| Oluştururken istek kotası ve süre | P0 | DONE | #1677, #2351 | Anahtar politika API | Kota ve bitiş tek POST ile ilk çağrıdan itibaren uygulanır | TR mobil / EN masaüstü: tek POST, ek PUT yok; geçersiz formda POST yok; kota 429, geçmiş bitiş ilk çağrıda 401 ve sayaç 0 | d088c15 |
| Oluştururken model ve combo izinleri | P0 | DONE | #2351 | Mevcut erişim denetimi | İlk kayıt kota, süre ve izinleri birlikte taşır; boş kısıtlı liste kapalıdır | TR/EN tarayıcıda tek POST; hatalı politikada kayıt yok; ilk liste dışı istek 403 ve sıfır sağlayıcı çağrısı; izinli hedefte SSE 200 | 7e9f038 |
| Anahtar yönetimi ve roller | P0 | IN PROGRESS | #2351, #4567 | CLI/UI uyumluluğu, migration | Tek seferlik ham gösterim, veritabanında hash, rotation, proje sahipliği, Viewer yazamaz | [Rotasyon envanteri ve kabul kapıları](architecture/key-rotation.md); CLI ana başlığı yalnız özet alır; connect aynı sunucunun araç anahtarını korur, yeni anahtar için açık seçim gerekir. 14 panel ayar ucunda aynı adres için sır koruma, adres değişiminde açık seçim ve dosya bütünlüğü doğrulandı. Rotasyon ve tam RBAC bekliyor | 7d426c3, bc93bf7, 7fc2a79, 7a2fa3d, 1139d20 |
| Request ID ve sağlayıcı sağlığı | P1 | TODO | #5778, #5336 | İstek yaşam döngüsü | İstek, maliyet ve hata ilişkilendirilir; kalıcı OAuth hatası ve bilinmeyen kota ayırt edilir | Bekliyor | — |
| Yönlendirme ve fallback | P1 | IN PROGRESS | #2597, #2429 | Mevcut auth/combos | Retry-After, ortak kota, izinler ve ilk stream baytı sonrası güvenli davranış | Mevcut combo erişim regresyonları geçti; yeni yük stratejileri doğrulanmadı | upstream 5ae63d2 |
| Analiz ve log güvenliği | P1 | IN PROGRESS | #2410, #3160, #5794 | Atıf ve retention | Yüzdelikler, özel aralık, tarihli fiyat, CSV/JSON; süreli debug ve redaction | Tüm zamanlar upstream, parmak izi testleri geçti | acd0ff8 |
| Yönetim paneli, TR/EN, arama ve bildirimler | P2 | TODO | #5794, #5798 | Analiz, rol modeli | Rol bazlı ekranlar; eşik/susturma/dedupe testleri | Yönetilen güncelleme uyarısı ve TR/EN kota düzenleme alanı eklendi | 94bed6e |
| Headroom ve katalog uyumu | P2 | TODO | #5788, #5789, #5779 | Sentetik katalog ve sağlık API | Dış servis tanınır; kaynak kodu koruyan profil; context limitleri uyumlu | Bekliyor | — |
| Dağıtım, rollback ve performans | P0 | BLOCKED | #5821 | Tam yedek, Node 22, onaylı fork paket kaynağı | Üretim benzeri restore ve yükseltme doğrulanır, bakım penceresi onaylanır | Canlıda denenmedi | — |

**Bir sonraki kod işi:** Droid ve Jcode için kayıtlı anahtarların doğru modele ve hedef adrese bağlı kalmasını doğrulama. Ardından anahtar doğrulayıcısına geçiş, rotasyon ve rol modeli kabul kapıları açık. Üretim yedeği ve dağıtım ayrıca onay gerektirir.

İlerleme raporları: yapılan ve doğrulanan iş, sıradaki somut görev ve yukarıdaki tablodan hesaplanan kalan ana iş sayısı (yerel / üretim) birlikte bildirilir. Bir alt adım bitince ana kalem yalnızca kendi kabul kriterleri tamamlanmışsa DONE olur.
