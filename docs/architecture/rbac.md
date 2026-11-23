# Panel rolleri ve oturum sonlandırma

Panel parolası ve geçerli makine CLI belirteci `admin` yetkisi verir. OIDC/SAML ile giriş yapan kullanıcılar varsayılan olarak `viewer` olur. **Güncellemeden önce** yalnız SSO kullanan kurulumlarda yönetici e-postasını/grubunu ayarlayın veya yerel CLI erişimini hazır tutun. Boş listeler hiçbir SSO kullanıcısına yöneticilik vermez. Ayarlar panelde Profil → Panel erişimi bölümündedir.

- `ssoAdminEmails`: boşlukları kırpılmış, küçük harfe çevrilmiş tam adres eşleşmesi. OIDC yalnız doğrulanan ID token'daki `email_verified === true` ve `email` alanlarını kullanır. SAML imzalı profilde yapılandırılmış e-posta attribute'u veya standart e-posta attribute'u kullanılır; görüntüleme için kullanılan NameID/UPN yedeği tek başına yetki vermez.
- `ssoAdminGroups`: doğrulanmış OIDC `groups` claim'i veya imzalı SAML profilinde doğrudan/iç `attributes` içindeki grup değeri. SAML varsayılanı `groups`; `samlAttributeGroups` ile özel ad, ayrıca standart Microsoft grup URI'si desteklenir. Tek değer veya dizi kabul edilir; karşılaştırma tam ve büyük/küçük harfe duyarlıdır. Doğrulanmış grup eşleşmesi e-postadan bağımsızdır.
- Rol giriş sırasında hesaplanır. IdP üyeliğini veya eşlemeyi değiştirmek açık oturumları kendiliğinden düşürmez. Hemen uygulamak için **Tüm oturumları sonlandır** seçilir.
- **`requireLogin=false` herkese çerezsiz admin erişimi verir.** Bir viewer çerezini kaldırarak bu erişimi kullanabilir. Gerçek rol ayrımı için girişi zorunlu tutun. Geçersiz bir çerez, korumalı API'de çerezsiz giriş sayılmaz. CLI ve ağ geçidinin API anahtarları panel JWT'sinden bağımsızdır; toplu oturum sonlandırma bunları iptal etmez.

## Viewer izin listesi

`src/dashboardGuard.js` kimliği doğruladıktan sonra `request.nextUrl.pathname` üzerinde birebir eşleştirir. Aşağıdaki yollar için yalnız GET/HEAD (HEAD aynı yetkiyi gerektirir); POST ile çıkış tek yazma istisnasıdır. Diğer panel API istekleri, OPTIONS dahil, 403 `{"error":"Administrator required"}` alır. Yeni bir uç açıkça incelenip listeye eklenene kadar kapalıdır.

| Yol | İncelenen yanıt/sınır |
| --- | --- |
| `/api/notifications` | Sistem olayının türü, güvenli hedef etiketi, düzeyi, durumu, sayaç ve zamanlar görünür; kanal bilgisi veya serbest hata metni verilmez. Okundu durumu tüm panel için ortak olduğu için yalnız admin değiştirebilir. Kanal, eşik, test ve susturma uçları viewer’a kapalıdır. |
| `/api/usage/chart` | `usageRepo.getChartData`: zaman etiketi, token sayısı, maliyet, istek sayısı. İstek gövdesi, endpoint URL'si veya anahtar yok. |
| `/api/usage/stats` | Viewer'a yalnız istek, giriş/çıkış/önbellek token ve maliyet toplamları; alanlar sayı olarak seçilir. Admin ayrıntıları, serbest endpoint URL'leri ve hesap etiketleri verilmez. Rol bazlı yanıt önbelleğe alınmaz. |
| `/api/usage/providers` | Kullanımda görülen sağlayıcıların kimlik ve görünen adları; istek ayrıntısı okunup iletilmez. |
| `/api/providers/summary` | SQLite yalnız sağlayıcı bazında toplam ve aktif bağlantı sayısını seçer; hesap, bağlantı adresi, hata metni veya credential sütunlarını seçmez. |
| `/api/models` | Katalog adı, sağlayıcı/model kimliği, yönlendirme adı, takma ad, düşünme seviyeleri ve açıkça seçilmiş yetenek alanları. Özel modelin bütün kaydı döndürülmez. |
| `/api/combos` | Combo kimliği, adı, türü, tarihler ve metin türünde model adları. Serbest JSON nesneleri taşınmaz. |
| `/api/keys?view=summary` | `getApiKeySummaries`: yalnız id, güvenli ad/proje/sahip, aktiflik, oluşturma/bitiş tarihi; açıklama yok. Tek sorgu parametresi tam olarak `view=summary` olmalı; yinelenen/ek parametre, tam liste ve tek anahtar ayrıntıları kapalı. |
| `/api/version`, `/api/health` | Sürüm numaraları, güncelleme durumu ve kurulumun yönetilip yönetilmediği; sağlık yalnız `ok` döndürür. Alt yollar dahil değildir. |
| `/api/auth/status`, `POST /api/auth/logout` | Yalnız çağıranın oturum/SSO görüntüleme bilgisi, rol ve giriş seçenekleri; çıkış kendi çerezini temizler. |

`/api/providers/client` bağlantı proxy URL'si ve hata metni içerdiği için kapalıdır. Kullanım logları, geçmiş, stream, OAuth, SSO test uçları, CLI dosyaları, tunnel/MCP/cloud ayarları, tam anahtar listesi ve DB dışa aktarımı kapalıdır. Yerel yollar viewer'a loopback'ten de yasaktır. Admin için yerel kaynak denetimi ve her zaman gerçek oturum/CLI isteyen yollar korunur; rotasyon oturumsuz admin modunda da gerçek yönetici çerezi veya CLI belirteci ister.

Oturumsuz giriş, SSO başlangıç/dönüş ve sağlık gibi mevcut genel giriş noktaları tam yolla tanınır. Genel `settings/require-login` sorgusunda admin dışına tünel adresleri verilmez. Panel rolü `/v1` ve diğer inference yolları için API anahtarı değildir; mevcut anahtar/kota ve yerel erişim kuralları geçerlidir. `custom-server.js`, iletilen IP başlıkları ve `isLocalRequest` değişmedi.

## Oturum yaşam döngüsü

`dashboardSession.js` hem boolean doğrulama hem oturum okuma için aynı denetimi uygular: HS256 imzası, süre sonu, authenticated, tam rol adı ve mevcut SQLite `sessionEpoch` değeri. Eski çerezler geçersizdir; **herkes bir kez yeniden giriş yapar**. Çerez ömrü 24 saattir.

`POST /api/auth/sessions/revoke` epoch'u SQLite işleminde artırır ve çağıranın çerezini siler. Parola değişikliği/sıfırlama aynı yazma işleminde epoch'u artırır. Ayarlar PATCH ile epoch atanamaz; JSON dışa aktarımı epoch'u taşımaz ve içe aktarım yerel epoch'u artırır. Bu, eski bir JSON yedeğinin geçersiz çerezleri canlandırmasını önler. Tam SQLite dosyası ile JWT imza sırrının birlikte eski bir yedeğe alınması bu mekanizmanın dışındadır; böyle bir kurtarmadan sonra erişimi açmadan oturumları sonlandırın. İptal bir sonraki korumalı istekte etkilidir; yanıtlanmış bir isteği geri almaz.

## Viewer arayüzü

Dashboard yerleşimi `/api/auth/status` sonucunu bir kez alır ve sayfalar arasında paylaşır. Sunucu ve istemci admin rolünde buluşmadan yönetim menüsü veya sayfa içeriği açılmaz. Doğrulama başarısızsa özetler de çağrılmaz. CLI ve Endpoint'in sunucu bileşenleri admin olmayan bir oturum için makine kimliğini okumaz veya göndermez.

| Dashboard adresi | Sayfaya özel Viewer isteği |
| --- | --- |
| `/dashboard`, `/dashboard/endpoint` | `GET /api/keys?view=summary`; proje filtresi tarayıcıda uygulanır |
| `/dashboard/providers` | `GET /api/providers/summary` |
| `/dashboard/combos` | `GET /api/combos` |
| `/dashboard/usage` (sekme parametreleri dahil) | `GET /api/usage/stats`; son yedi günün toplamları |
| Diğerleri (CLI araçları, sağlayıcı ayrıntıları, MITM, proxy havuzları, profil, konsol vb.) | Sayfa isteği yok. Menüden gizlidir; doğrudan adreste “Yönetici yetkisi gerekir”. |

Ortak istekler: oturum bilgisi ve `GET /api/notifications`; kullanıcı seçerse dil çerezi için genel `POST /api/locale` veya kendi oturumu için `POST /api/auth/logout`. Bildirimleri okundu işaretleme ve sunucuyu kapatma admin işlemidir.

`tests/unit/viewer-dashboard.test.js` dashboard altındaki 23 sayfa dosyasını keşfeder, ortak istemci bileşenlerinin isteklerini tarar ve çıkan sayfa/API eşleşmelerini Viewer izinleriyle karşılaştırır. Rolü beklerken veya rol alınamadığında admin içeriği açılmaz. Bu doğrulama statiktir; gerçek IdP ile tarayıcı konsolu kaydı alınmadı.

Son yerel koşum (Node 24, geçici HOME ve DATA_DIR): yedi hedefli dosyada **152/152** geçti. Tam Vitest JSON: 492 dosya, **5166 geçti, 72 başarısız**, 113 atlandı, 1 TODO. [Başarısız 72 testin tam adları ve beş dosya/hook hatası](log-privacy.md#tam-koşumda-başarısız-adlar) önceki listeyle aynı. Değişen 38 JavaScript dosyasında yeni ESLint bulgusu yok; HEAD sürümünde de bulunan 9 hata ve 3 uyarı ayrıldı.
