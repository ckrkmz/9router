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

Yeni migration #2 ve backupSchemaVersion 3, apiKeys tablosuna rpmLimit, rpmMinute, rpmUsed ve expiresAt ekler. Eski anahtar maddeleri sınırsız ve süresizdir. SQL.js çok süreçli atomiklik sağlamadığından sınırlı POST için 503 verir; gerçek SQLite kullanılmalıdır. JSON ayar export/import politikayı korur, dakika sayacını sıfırlar; canlı muhasebe kurtarması için SQLite tam görüntüsü gerekir. Önceki binary yeni politikaları uygulamaz; eski binary'ye tek başına dönüş güvenli bir politika geri alımı değildir.

Canlıya yazma ve veri taşıma izni yoktur. Aşağıdaki prosedür bakım penceresi ve ayrı onay içindir:

1. Paket sürümünü ve tekrar kurulabilecek **aynı paket artefaktını** doğrula; LXC snapshot/yedek durumunu Proxmox'ta ayrıca doğrula. Üretim güncelleyicisini veya dashboard kapatma uçlarını deneme amaçlı kullanma.
2. scripts/enterprise/backup.py doğrulanan Community Scripts yerleşiminde SQLite online backup API'si ile WAL içindeki commit'ler dahil tam DB'yi kopyalar; integrity_check çalıştırır. Aynı root-only dizine .env, machine-id, varsa model katalogları ve unit kopyalanır. COMPLETE dosyasını yalnız başarıda yazar. Yerel sahte WAL verisiyle doğrulandı; canlıda çalıştırılmadı. Bu, LXC imajı veya disk kaybına dayanıklı yedek değildir; özel unit drop-in'leri ve harici proxy ayrıca envantere alınmalıdır.
3. Geri yüklemeyi internete/sağlayıcılara bağlı olmayan ayrı kurtarma alanında prova et. COMPLETE sürümünü, bütünlüğü, izinleri, hesap ve anahtar sayımlarını **değerleri yazdırmadan** doğrula. Üretim OAuth bilgisini geliştirme ortamına aktarma.
4. Onaylı canlı geri dönüşte önce trafiği durdur, gerçek systemd birimini durdur ve dinleyicinin kapandığını doğrula. Mevcut veri dizini ve WAL/SHM dosyalarını birlikte korunacak ayrı alana al. Yedekten yeni bir dizine data.sqlite ve konfigürasyonları doğru sahiplik ve en az izinlerle yerleştir; eski WAL/SHM ile karıştırma. Eşleşen paketi ve unit'i geri yükle. Gerekirse daemon-reload, ardından yalnız systemd üzerinden start. PID/cgroup, 20128 dinleyicisi ve /api/health doğrulanmadan trafiği açma. Snapshot zamanından sonraki kullanımların nasıl muhasebeleştirileceği önceden kararlaştırılmalı.
5. Community Scripts'te normal upstream paketinin güncellemesi LXC içindeki update ile yapılır; dashboard'dan yapılmaz. Özel fork yayınlandığında aynı komut resmi npm paketini tekrar kurabilir: fork için güncelleme kaynağı henüz seçilmedi. Otomatik yayın veya rollback yapılandırılmadı.

## Test kapsamı

Başlangıçta beş upstream dosyada 56 test geçti. Güncel yerel kontrol 11 dosyada 138 testi kapsar. Sentetik stream'de ilk istek tamamlandı, ikinci istek sağlayıcıya ulaşmadan 429 aldı; managed update ve shutdown 409 döndü ve servis yaşamaya devam etti. İlk geniş koşuda 200 detay kaydını sınayan test, çalıştırıcı ortamı kayıtları zorla kapattığı için başarısız oldu; sentetik testler kendi ayarlarını belirleyecek şekilde çalıştırıcı düzeltildi, uygulamada içerik kaydı açılmadı. npm 9'un test paketinin peer çözümlemesinde verdiği edgesOut hatası yalnız test kurulumu için legacy-peer-deps ile aşıldı.

npm audit --omit=dev, bu oturumda çözümlenen npm bağımlılık ağacında 0 bilinen bulgu bildirdi. Sonuç, GitHub danışmalarının uygulama sürümüne eşlenmesi veya kapsamlı güvenlik incelemesi değildir. Upstream varsayılanı lockfile izlemiyor; dağıtım için kilitli bağımlılıklar, Node 22 doğrulaması, tam regresyon ve geri dönüş provası bekliyor.
