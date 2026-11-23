# Yerel geliştirme ve kurtarma

Üretim uygulamasına bağlanmadan repo kökünden çalışın. Geliştirme dalı enterprise/development; upstream yalnız kaynak takibi için. Yerelde Node 24.22.1 kullanıldı. Üretimde Node 22.23.5 kullanılıyor; dağıtım öncesi bu çalışma zamanında ayrıca doğrulanmalı.

```bash
npm install --ignore-scripts --no-audit --no-fund
npm --prefix tests install --ignore-scripts --legacy-peer-deps --no-audit --no-fund
scripts/enterprise/check.sh
(umask 077; mkdir -p .scratch/home .scratch/data; env -i PATH="$PATH" HOME="$PWD/.scratch/home" DATA_DIR="$PWD/.scratch/data" NEXT_TELEMETRY_DISABLED=1 ENABLE_REQUEST_LOGS=false npm run build)
python3 scripts/enterprise/http-smoke.py
python3 scripts/enterprise/local-dev.py
```

Adres http://127.0.0.1:21128/dashboard. Dashboard başlangıç parolası yalnızca yerel kullanıcıya açık .scratch/gateway/local-secrets.json içindeki INITIAL_PASSWORD alanındadır. Dosyayı paylaşmayın. Başlatıcı üretim ortam değişkenlerini devralmaz; ayrı HOME ve DATA_DIR kullanır. Üretim sağlayıcıları eklenmemelidir. Geliştirme süreci ön planda çalışır, oturumdan bağımsız bir systemd servisi kurulmaz. Değişiklikten sonra yalnız yerel süreci kapatıp yeniden derleyin. Tekrar üretilebilir streaming testi ayrı geçici portlar, HOME, SQLite ve taklit SSE sağlayıcı kullanır; bitince yalnız kendi sürecini kapatır.

## Migration ve geri dönüş

Migration #2 (backupSchemaVersion 3) apiKeys tablosuna rpmLimit, rpmMinute, rpmUsed ve expiresAt ekler. Eski anahtar maddeleri sınırsız ve süresizdir. SQL.js çok süreçli atomiklik sağlamadığından sınırlı POST için 503 verir; gerçek SQLite kullanılmalıdır. Migration #4 (backupSchemaVersion 5) saat, gün ve ay sayaçlarını ekler; mevcut dakika sayacını korur. Yeni JSON çıktısı limitleri ve dört dönem sayacını taşır. Sayaçsız eski JSON içe aktarılırsa sayaçlar sıfırdan başlar. JSON, bütçe defterini içermez; canlı muhasebe kurtarması için tam SQLite görüntüsü gerekir. Önceki binary yeni politikaları uygulamaz; eski binary'ye tek başına dönüş güvenli bir politika geri alımı değildir.

Canlıya yazma ve veri taşıma izni yoktur. Aşağıdaki prosedür bakım penceresi ve ayrı onay içindir:

1. Paket sürümünü ve tekrar kurulabilecek **aynı paket artefaktını** doğrula; LXC snapshot/yedek durumunu Proxmox'ta ayrıca doğrula. Üretim güncelleyicisini veya dashboard kapatma uçlarını deneme amaçlı kullanma.
2. scripts/enterprise/backup.py doğrulanan Community Scripts yerleşiminde SQLite online backup API'si ile WAL içindeki commit'ler dahil tam DB'yi kopyalar; integrity_check çalıştırır. Aynı root-only dizine .env, machine-id, varsa model katalogları ve unit kopyalanır. COMPLETE dosyasını yalnız başarıda yazar. Yerel sahte WAL verisiyle doğrulandı; canlıda çalıştırılmadı. Bu, LXC imajı veya disk kaybına dayanıklı yedek değildir; özel unit drop-in'leri ve harici proxy ayrıca envantere alınmalıdır.
3. Geri yüklemeyi internete/sağlayıcılara bağlı olmayan ayrı kurtarma alanında prova et. COMPLETE sürümünü, bütünlüğü, izinleri, hesap ve anahtar sayımlarını **değerleri yazdırmadan** doğrula. Üretim OAuth bilgisini geliştirme ortamına aktarma.
4. Onaylı canlı geri dönüşte önce trafiği durdur, gerçek systemd birimini durdur ve dinleyicinin kapandığını doğrula. Mevcut veri dizini ve WAL/SHM dosyalarını birlikte korunacak ayrı alana al. Yedekten yeni bir dizine data.sqlite ve konfigürasyonları doğru sahiplik ve en az izinlerle yerleştir; eski WAL/SHM ile karıştırma. Eşleşen paketi ve unit'i geri yükle. Gerekirse daemon-reload, ardından yalnız systemd üzerinden start. PID/cgroup, 20128 dinleyicisi ve /api/health doğrulanmadan trafiği açma. Snapshot zamanından sonraki kullanımların nasıl muhasebeleştirileceği önceden kararlaştırılmalı.
5. Community Scripts'te normal upstream paketinin güncellemesi LXC içindeki update ile yapılır; dashboard'dan yapılmaz. Özel fork yayınlandığında aynı komut resmi npm paketini tekrar kurabilir: fork için güncelleme kaynağı henüz seçilmedi. Otomatik yayın veya rollback yapılandırılmadı.

## Test kapsamı

Başlangıçta beş upstream dosyada 56 test geçti. Güncel yerel kontrol 13 dosyada 177 testi kapsar. Sentetik stream'de ilk istek tamamlandı, ikinci istek sağlayıcıya ulaşmadan 429 aldı; managed update ve shutdown 409 döndü ve servis yaşamaya devam etti. İlk geniş koşuda 200 detay kaydını sınayan test, çalıştırıcı ortamı kayıtları zorla kapattığı için başarısız oldu; sentetik testler kendi ayarlarını belirleyecek şekilde çalıştırıcı düzeltildi, uygulamada içerik kaydı açılmadı. npm 9'un test paketinin peer çözümlemesinde verdiği edgesOut hatası yalnız test kurulumu için legacy-peer-deps ile aşıldı.

npm audit --omit=dev, bu oturumda çözümlenen npm bağımlılık ağacında 0 bilinen bulgu bildirdi. Sonuç, GitHub danışmalarının uygulama sürümüne eşlenmesi veya kapsamlı güvenlik incelemesi değildir. Upstream varsayılanı lockfile izlemiyor; dağıtım için kilitli bağımlılıklar, Node 22 doğrulaması, tam regresyon ve geri dönüş provası bekliyor.

## Kota ve süre ile anahtar oluşturma

Endpoint → API Keys → **Anahtar oluştur** formunda ad zorunludur. Dakika, saat, gün ve ay kotaları ile yerel son kullanma zamanı isteğe bağlıdır. Boş bırakılan dönem sınırsız, boş bırakılan süre süresizdir. Doldurulan alanlar ilk POST içinde aynı anahtar kaydıyla yazılır. Geçmiş bir bitiş girilmişse ilk çağrı 401 alır ve kota tüketmez. Tarayıcı oluşturma sonucunu doğrulayamazsa tekrar denemeden önce anahtar listesini kontrol edin.

**Model ve combo erişimini kısıtla** seçiliyse **Combo veya model ekle** ile izinleri anahtarı oluşturmadan seçin. Kısıtlama açık ve liste boşsa hiçbir hedefe izin verilmez. Combo izni, üyelerini ancak o combo üzerinden çağırmaya izin verir. Üyeye doğrudan erişim için modeli ayrıca ekleyin. API örneği: `{"name":"ekip","monthlyRequestLimit":500,"access":{"restricted":true,"allow":["TeamChat"]}}`. Hatalı erişim nesnesi HTTP 400 döndürür ve anahtar oluşturulmaz. Alan gönderilmezse önceki sınırsız model erişimi korunur.

## Panelden anahtar süresi

Endpoint → API Keys altında **Anahtarın son kullanma zamanı** alanı, kayıtlı bitişi tarayıcının yerel saatinde gösterir. Formda kullanılan saat dilimi yazılıdır. Örneğin İstanbul’da 1 Ocak 2030 01:30, API’de `2029-12-31T22:30:00.000Z` olarak saklanır. Son kullanma anından itibaren anahtarlı istek 401 alır. Saat geçişlerinde atlanan veya iki kez yaşanan yeni bir saat reddedilir. Belirli bir tekrar anını seçmek gerekiyorsa yönetim API’sine UTC gönderin. **Süre sınırını kaldır** yalnızca `expiresAt` alanını temizler; duraklatma, erişim ve kota ayarları korunur.

## Anahtar başına istek kotaları

`POST /api/keys` veya `PUT /api/keys/:id` ile her dönem için bağımsız limit verilebilir:

```json
{"rpmLimit": 10, "hourlyRequestLimit": 100, "dailyRequestLimit": 500, "monthlyRequestLimit": 5000}
```

Aynı limitler panelde Endpoint → API Keys altında, ilgili anahtarın **İstek kotaları** bölümünden düzenlenir. Boş alan sınırsızdır. Kalan kapasite bölümü açıldığında ve kaydedildiğinde sunucudan yenilenir.

Her değer pozitif güvenli tamsayı veya `null` olmalıdır. PUT isteğinde eksik alan korunur; `null` o limiti kapatır. Politika değişikliği mevcut sayacı sıfırlamaz. Kapalı olduğu sürede o dönem için istek sayılmaz.

Dönemler sabit UTC dakikası, saati, günü ve takvim ayıdır. Anahtarlı inference POST isteği kabul edildiğinde etkin sayaçlar birlikte artar. Bütçesiz anahtarda sonraki gövde doğrulaması başarısız olsa da bu deneme sayılır. Bütçeli anahtarda sayaçlar rezervasyonla aynı işlemde artar; kabul reddedilirse sayaçlar değişmez. Sağlayıcı tarafına yapılan dahili tekrarlar aynı kabul noktasına dönmez; istemcinin gönderdiği yeni POST ayrı sayılır. GET ve OPTIONS istek sayacını tüketmez.

Bir dönem dolduğunda hiçbir sayaç artmaz. HTTP 429 gövdesindeki `windows` dolu dönemleri, `Retry-After` tüm engellerin kalkması için gereken saniyeyi bildirir. Yönetim ucu `GET /api/keys/:id/request-quotas`, her dönem için `limit`, `used`, `remaining` ve UTC `resetsAt` döndürür. Sınırsız dönemde `remaining` değeri `null` olur.

## Toplam token ve maliyet bütçesi (yerel, isteğe bağlı)

POST /api/keys veya PUT /api/keys/:id isteğine aşağıdaki gibi bir budget nesnesi eklenir. provider, yönetim ekranındaki OpenAI uyumlu **chat düğümünün gerçek kimliği**; model ise upstream model adıdır. Buradaki sayılar örnektir, bir sağlayıcı tarifesi değildir.

```json
{
  "budget": {
    "provider": "openai-compatible-chat-ornek",
    "model": "ornek-model",
    "tokenLimit": 500000,
    "costLimitMicros": 2000000,
    "inputTokenCeiling": 32000,
    "inputRate": 1000000,
    "outputRate": 2000000,
    "tariffDate": "2026-11-23"
  }
}
```

1 USD = 1.000.000 mikro-USD. Tarife alanları **milyon token başına mikro-USD** cinsindendir; örnekte girdi 1 USD/milyon, çıktı 2 USD/milyon. Bu yerel, iki kalemli tahmini tarifedir; indirim, araç ücreti ve değişken tarife içeren bir faturayı doğrulamaz. Sabit bir üst sınırı ve tarifesi bilinen sağlayıcıda etkinleştirin. inputTokenCeiling, sağlayıcının gerçekten uyguladığı model girdi tavanıdır; ortalama prompt uzunluğu veya istemcinin tahmini değildir.

Bütçeli anahtar /v1/chat/completions, /v1/messages ve /v1/responses üzerinde tek modele metin isteği gönderir. Açık çıktı tavanı Responses için max_output_tokens, diğer ikisi için max_tokens alanıdır. [Yol kapsamı ve mutabakat kaynakları](architecture/budget-inference.md). Girdi tavanı + max_tokens ve bu miktarın tahmini maliyeti SQLite içinde tek yazımla ayrılır. Birim yuvarlama istek başına yukarı doğrudur. Yalnız açık 401/429 sağlayıcı reddinde aynı rezervasyonla diğer bağlantı denenebilir. Combo, araç/multimedya ve relay desteklenmez. Bu anahtar tipinde normal chatCore çeviri ve prompt dönüştürme hattı çalışmaz. Sıradan anahtarların yönlendirmesi aynı kalır. Sunucu her kabul için ayrı X-Request-Id üretir; ağ kesintisinden sonra istemcinin yeni POST göndermesi yeni istektir.

JSON kullanım raporu veya eksiksiz SSE kullanım çerçevesi ve [DONE] geldikten sonra ayrılan tutar gerçek tokenlarla bir kez uzlaştırılır. Eksik yanıt, iptal, timeout veya belirsiz hata tutarı kesin harcama olarak göstermez; rezervasyon kullanılabilir bütçeden düşmeye devam eder. İşlem çökerse kayıt pending kalır. Otomatik süre aşımıyla bütçe iadesi yapılmaz. Sağlayıcı teyidiyle operasyonel mutabakat arayüzü henüz yoktur. Sağlayıcı bildirimi tanımlanan girdi/çıktı sınırını aşarsa gerçek kullanım kaydedilir ve aynı politika ile sonraki çağrılar 503 alır. Harici sağlayıcının hatalı üst sınır bildirmesi daha önce gönderilmiş çağrının maliyetini geri alamaz.

GET /api/keys/:id/budget yönetim ucunda kesinleşmiş ve bekleyen token/mikro-USD, istek sayısı ve kalan bütçe ayrı alanlardır. İki bütçeden biri rezervasyona yetmezse sağlayıcıya gönderim yapılmadan 429 döner; toplam bütçe zamana bağlı yenilenmez. Politika kaldırılıp tekrar etkinleştirilse bile eski kullanım anahtar kimliğinde kalır. Bütçesiz dönemdeki istekler bu deftere yazılmaz.

Migration #3 (backupSchemaVersion 4) eski anahtarları budget=NULL ile korur. Hesap ayarlarının JSON çıktısı muhasebe defterini içermez; bütçeli anahtar veya defter bulunan durumda JSON import bilinçli reddedilir. Yedek ve geri dönüş için tam SQLite görüntüsü gerekir. Önceki bir binary bütçeyi uygulayamaz.

### Dakikalık token ve eşzamanlı istek sınırları

Bütçeli sohbet anahtarının tam `budget` nesnesine isteğe bağlı `tpmLimit` ve `concurrencyLimit` ekleyin. Örneğin `"tpmLimit": 100000, "concurrencyLimit": 3`. Alan verilmezse veya null ise o sınır uygulanmaz. İki alan da pozitif tamsayı kabul eder. Bu özellik için yeni şema veya ayrı sayaç servisi gerekmez.

- Dakika, rezervasyonun başladığı sabit UTC takvim dakikasıdır. Kabulde girdi tavanı + max_tokens ayrılır. Kesinleşen kullanım rezervasyonun yerini **aynı dakikada** alır. Sonraki dakikaya geçen stream o dakikadan ikinci kez token düşmez. Bilinmeyen kullanım ilk dakikanın kapasitesini dolu tutar; toplam maliyet rezervasyonu ise dakika değişince silinmez.
- O dakikadaki kapasite yetersizse HTTP 429, `code: key_tpm_limit` ve sonraki dakika sınırına kadar saniye cinsinden Retry-After döner. İstek tek başına tüm dakika limitini aşıyorsa beklemek işe yaramaz: HTTP 422, `request_exceeds_tpm_limit`. Bu durumda max_tokens değerini düşürün veya key politikasını değiştirin.
- Açık istek sayısı dolduğunda HTTP 429, `key_concurrency_limit` ve Retry-After: 1 döner. Başarılı bitiş, hata, iptal ve eksik stream bağlantı yuvasını serbest bırakır. Süreç çökerse beş dakikalık gateway istek zaman aşımı ve 30 saniye ek süreden sonra yuva yeniden kullanılabilir. Bu koruma upstream sağlayıcının arka plan işlerini saymaz ve para iadesi yapmaz.
- GET /api/keys/:id/budget yanıtında `minuteTokens`, `remainingMinuteTokens`, `minuteResetsAt`, `activeRequests` ve `availableSlots` bulunur. Kalan kapasite alanı null ise ilgili sınır tanımlı değildir. Toplam bütçe yetersizse geçici pencere hataları yerine `insufficient_key_budget` döner.

## Panelde araç anahtarını koruma

Cline, Kilo, Claude Code, Codex, OpenCode, Copilot, DeepSeek TUI, Grok Build, Pi, Oh My Pi, Crush, Forge, Smelt ve CodeWhale için varsayılan seçim **Bu adres için kayıtlı anahtarı koru** olur. İlk kurulumda anahtar seçin. Model ayarını değiştirirken aynı hedef adresi ve boş seçimi kullanabilirsiniz. Hedef adresi değiştirirken yeni hedef için açıkça anahtar seçilmezse kayıt reddedilir. Bu davranış diğer özel araç kartlarına henüz taşınmadı.

Codex panel sıfırlaması yalnızca yönetilen TOML ayarlarını kaldırır; ayrı oturum dosyasına dokunmaz. Claude yapılandırmasında başka API anahtarı, özel kimlik başlıkları veya bir kimlik bilgisi sağlayıcısı varsa adresi değiştirmeden önce bu ayarları gözden geçirin.
