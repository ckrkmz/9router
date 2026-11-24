# API anahtarı için sağlayıcı hesabı seçimi

Uç Nokta sayfasında anahtar oluştururken veya mevcut anahtarı düzenlerken **İzin verilen hesaplar** bölümünden hesap seçilir. Ortak seçici hesapları sağlayıcıya göre gruplar. Seçim yapılan sağlayıcılarda yalnızca seçilen hesaplar kullanılabilir; diğer sağlayıcıların tüm hesapları kullanılabilir. Örneğin yalnızca Codex 1 seçilmişse Codex 2 kullanılamaz, Gemini hesapları etkilenmez. Model/combo erişimini ayrı `access` alanı yönetir.

**Oluşturma.** Seçilen hesap kimlikleri ilk `POST /api/keys` isteğinde `allowedConnections` olarak gönderilir. Anahtar ve seçim aynı işlemde kaydedilir. Boş seçimde alan gönderilmez; anahtar kısıtsız oluşturulur.

**Düzenleme.** `PUT /api/keys/[id]` için örnek gövde: `{"allowedConnections":["connection-id"]}`. Alan gönderilmezse seçim korunur; `null` ve `[]` tüm sağlayıcılardaki kısıtı kaldırır. En fazla 200 benzersiz, mevcut hesap kimliği kabul edilir. Bu alanı yazmak için giriş yapmış yönetici veya CLI kimliği gerekir. `key.connections` denetim kaydında hedef anahtar, alan adı ve seçim sayısı bulunur; hesap kimlikleri kaydedilmez.

**CLI.** API Keys Management → anahtar → Allowed accounts mevcut seçimi “sağlayıcı · hesap” olarak gösterir. Boşluk ile seçimi değiştirin, Enter ile kaydedin. Boş seçimi kaydetmek `[]` gönderir; Esc kayıt yapmadan çıkar. İstemci `GET /api/providers` ve `PUT /api/keys/[id]` isteklerine mevcut `x-9r-cli-token` başlığını ekler. 401/403 durumunda yönetici erişimi gerektiği gösterilir.

**Bağlı anahtarlar.** Yönetici sağlayıcı sayfasında “Bağlı anahtarlar” rozetinin üzerine geldiğinde adları görür. `GET /api/providers` yönetici rolünü denetler. Repository tek sorguda anahtar kimliğini, adı ve seçili bağlantıları okur; anahtar değeri veya şifreli sütunlar okunmaz. Her bağlantıya `pinnedKeys: [{id, name}]` ve bu dizinin uzunluğu olan `pinnedKeyCount` eklenir. Güvenli etiket denetiminden geçmeyen ad yerine kimlik gösterilir. Viewer tam uçtan 403 alır; `GET /api/providers/summary` yalnızca sağlayıcı düzeyindeki hesap sayılarını içerir.

**Yönlendirme.** Dış inference rotası doğrulanmış anahtar kaydını tek kez okur. Sağlayıcıya göre gruplanan seçim AsyncLocalStorage ile alt çağrılara taşınır. `getProviderCredentials` önceliği, sağlık/kota kilitlerini, açık hesap tercihini ve dağıtım stratejisini bu küme içinde değerlendirir. İzinli hesaplar tükenirse mevcut kullanılamıyor yanıtı döner; gerçek kota süresi biliniyorsa yeniden deneme süresi korunur. Aramanın ödünç aldığı hesap ve combo'nun sonraki sağlayıcısı kendi kısıtlarına tabidir.

| Giriş | Bağlamın kapsadığı seçim |
| --- | --- |
| Chat, Messages, Responses | Normal chat, bütçeli seçim ve aynı sağlayıcıdaki tekrarlar |
| Combo | Üyeler, fusion ve smart System One sınıflandırıcısı üst isteği paylaşır |
| Embeddings, image, video, TTS, STT | Üretim ve hesap tercihi; video durum GET'i ayrıca bağlam kurar, yeni kullanım kaydı üretmez |
| Search, fetch, System One, v1beta Gemini | Doğrudan seçim, search için ikincil sağlayıcı ve Gemini'nin yerel ses yolu |

**Bağlamsız kullanım.** Üretimde seçiciyi çağıran bağımsız bir cron, CLI veya bakım görevi yok. Doğrudan seçici/strateji birim testleri HTTP isteği olmadan çalışır; ilişkilendirilecek anahtar olmadığından tüm uygun hesapları görür. Anahtarsız erişime zaten izin veren HTTP isteklerinde de seçim yoktur. Smart sınıflandırıcı bağımsız bir istisna değildir. Hiç sağlayıcı hesabı kullanmayan anonim medya sağlayıcıları için hesap seçimi yapılmaz.

**Silme ve yedek.** Migration 011, `apiKeys.allowedConnections` (JSON kimlik dizisi) ve seçim anındaki sağlayıcı eşlemesini (`connectionProviders`) ekler. İki alan aynı SQLite işleminde yazılır. Hesap silinirse son seçimin hangi sağlayıcıyı kısıtladığı unutulmaz; panelde “Silinmiş hesap” olarak kaldırılabilir. JSON dışa/içe aktarımı iki alanı birlikte taşır; eski yedekler kısıtsız açılır. SQLite yedeği ve migration geri alma prosedürü 010 ile aynıdır.

Kabul testleri: `tests/unit/key-account-picker.test.js`, `tests/unit/cli-allowed-accounts.test.js`, `tests/unit/key-connections.test.js`, `tests/unit/key-connection-routes.test.js`, `tests/unit/db-migration-chain.test.js`.

Yerel doğrulama (Node 24, geçici HOME ve DATA_DIR): 8 hedefli dosyada 135/135 geçti. Tam pakette 499 dosyada 5235 geçti, 72 başarısız, 113 atlandı, 1 TODO. [Başarısız testlerin adları ve beş dosya/kanca hatası](routing.md#tam-koşumda-başarısız-test-adları) önceki koşumla aynı. Değişen JavaScript ve JSX dosyalarında yeni ESLint bulgusu yok; 5 hata ve 3 uyarı HEAD üzerinde de mevcut.
