# Hedef mimari ve kabul sözleşmeleri

Tek Next.js uygulaması ve mevcut open-sse sağlayıcı adaptörleri korunur. İlk geliştirme sunucusu geliştirici bilgisayarında 127.0.0.1:21128'dir. Üretimde global npm paketi yerine bir fork dağıtılması bakım modelini değiştirir; paket kaynağı, güncelleme ve rollback kararlaştırılmadan canlıya geçilmez.

| Katman | Sözleşme ve kabul koşulu |
|---|---|
| Anahtar ve erişim (A,F) | Yönetim API'si politika yazar; public inference girişinde kimlik, süre, model/provider izni ve kota değerlendirilir. GET/OPTIONS kota tüketmez. Anahtarlı POST denemesi upstream sonucu ne olursa olsun bir kez sayılır. Yerel anahtarsız çağrılar için mevcut güven sınırı korunur. |
| Kota muhasebesi (A) | İlk dilim: UTC sabit dakika, aynı SQLite satırında koşullu UPDATE. Sınırsız anahtarda yazım yok. Tek modelli bütçeli chat için requestId ile rezervasyon ve JSON/SSE mutabakatı yerelde var. Bütçeli chat, kabul dakikasına ait token toplamını ve açık istekleri aynı SQLite işleminde sınırlar. Sonraki dilim: saat/gün/ay istek sayaçları; token için girdi ve sınırlandırılmış çıktı, maliyet için tarihli tarife üst sınırı. Güvenilir üst sınır yoksa sert bütçe ile kabul etme. Bitiş/iptal/timeout işlemleri idempotent olmalı. |
| Bağlantı ve yönlendirme (B,C) | İzinli modeller → etkin/sağlıklı bağlantılar → kota ve ortak cooldown → kullanıcı stratejisi. Provider kotası bilinmiyorsa null. Hesap değiştirerek provider kısıtını aşma. İlk çıktıdan sonra retry yok. Rotalar sentetik provider ile test edilir. |
| Analiz ve log (D,E) | requestId, keyId, connectionId birbirinden farklıdır. Özetler yalnız sayısal kullanım ve güvenli kimlik taşır. Fiyat bilinmiyorsa sıfır maliyet gibi gösterme. Gecikme yüzdelikleri örneklem büyüklüğü ve aralıkla döner. Gövdeler varsayılan kapalı; içerik debug modu ayrıca rol ve TTL gerektirir. |
| Yönetim ve bildirim (F,G,H) | Administrator yazar; Viewer yalnız yetkili proje özetini okur. Anahtar rotasyonu ve veri aktarımı ayrıca denetlenir. TR/EN mevcut UI ile geliştirilir. Bildirim olay kimliği, eşik, susturma ve tekrar aralığına sahip olur. Harici kanal varsayılan kapalı. |
| Operasyon (I) | Güncelleme yöntemi server tarafında belirlenmeli; yönetilen kurulumda update ve update-shutdown istekleri süreç işlemlerinden önce reddedilmeli. Arayüz doğru işlemi bildirir; HTTP üzerinden root shell yoktur. |

İlk sözleşme: POST /api/keys veya PUT /api/keys/:id için rpmLimit pozitif tamsayı veya null, expiresAt UTC ISO tarih veya null. Örneğin {"name":"ci","rpmLimit":20,"expiresAt":"2027-01-01T00:00:00Z"}. PUT üzerinde verilmeyen alan korunur. Dakika dolunca 429 ve Retry-After saniye, geçersiz/duraklatılmış/süresi bitmiş anahtarda 401. Eski anahtarlar sınırsız ve süresiz kalır. İstek sayısına dayalı sabit pencere kayan pencere değildir. Ardışık iki dakika sınırında çift tepe mümkündür.

Hedef tablo uzantıları: keyPolicies (sahip/proje, sınırlar, izinler); quotaReservations (requestId UNIQUE, keyId, state, deadline, ayrılmış ve gerçekleşen kullanım); usageEvents (requestId, policy/priceRevision); auditEvents (actor, action, target, time); notificationState (ruleId, subject, lastSentAt). Mevcut veri modeli yeterli olduğunda ayrı tablo açılmaz. Anahtar hash geçişi ve legacy kayıtların temizlenmesi, geri yükleme provası ve CLI/dashboard uyumluluğu gerektirir.

Dağıtım kapıları: doğrulanmış tam backup ve restore, kilitlenmiş sürüm, sentetik HTTP/stream testleri, rol matrisi, maliyet ve token eşzamanlılık testleri, uzun çalışma testi ve açık kullanıcı onayı.
