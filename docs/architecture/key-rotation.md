# Gateway anahtar rotasyonu: uyumluluk envanteri

23 Kasım 2026. Kapsam: istemcinin 9Router'a sunduğu API anahtarı. Sağlayıcı kimlik bilgileri, dashboard oturumu ve makineye bağlı CLI yönetim belirteci ayrı yaşam döngülerine sahiptir. Envanter kaynak kodundan çıkarıldı; üretim verisi okunmadı. Migration 006 ham `apiKeys.key` sütununu kaldırır. **Kabul kararı (24 Kasım):** Tek seferlik ham gösterim şartı admin için kaldırıldı. Admin paneli ve yetkili CLI güncel sırrı tam listeden tekrar okuyabilir. Viewer hiçbir zaman ham anahtarı göremez; oluşturma, değiştirme, silme ve rotasyon yapamaz. DB ham sütun yerine AES-256-GCM şifreli değer ve HMAC-SHA256 doğrulayıcı saklar.

| Akış | Sözleşme |
|---|---|
| Doğrulama | `keyVerifier.js` yalnız `idx_key_verifier` üzerinden HMAC-SHA256 ile arar. Eşleşmede sabit uzunluktaki özeti karşılaştırır ve tek satırın GCM etiketini denetler. Geçersiz bearer tarama, şifre çözme veya onarım başlatmaz. |
| Yönetim API'si, panel ve CLI | Tam GET listesi, ayrıntı ve güncelleme güncel `key` ve `keyVersion` döndürür; yanıtlar `no-store`. Özet görünümü sır döndürmez. Bozuk ciphertext için tam listede `key: null`, `keyError: "decryption_failed"`, `isActive: false`; diğer kayıtlar kullanılabilir. |
| Araçlar ve dahili istemciler | Panelden kopyalama, CLI araç seçimi, MITM ve model ping işlemleri aynı tam kayıt sözleşmesini kullanır. Rotasyon daha önce yazılmış araç dosyalarını değiştirmez. Bu çalışmada gerçek MITM veya sağlayıcı bağlantısı sınanmadı. |
| Muhasebe | Bütçe rezervasyonları sabit id kullanır. Kullanım raporları güncel sırrın kullanım parmak izini ve geçmiş sürümlerin `retiredKeyFingerprints` kayıtlarını aynı id'ye bağlar. Kullanım parmak izi bearer değildir. |
| JSON | Yetkili JSON dışa aktarımı mevcut sözleşme gereği ham sır içerir. İçe aktarım yeni nonce ile şifreler, HMAC hesaplar. Bütçe defteri veya rotasyon geçmişinin yerine JSON kurulamaz. |

## Kabul kapıları

1. **Özet okuma (yerelde geçti):** Yetkisiz GET 401; tanınmayan görünüm 400; yetkili özette tam alan kümesi ve `no-store` doğrulandı. Ham anahtar yanıt baytlarında yok. CLI ana başlığı eski biçimli yanıtla bile yalnız adedi gösterir.
2. **Teslim ve istemci (kısmen geçti):** `connect` geçici HOME ve gerçek yerel gateway ile doğrulandı; araçtaki sır korunarak model güncellendi. Özetle normal tekrar ve aynı adla ikinci oluşturma dosyayı değiştirmedi. Ortak çözümleyiciyi kullanan OpenCode, Copilot, DeepSeek TUI, Grok Build, Pi, Oh My Pi, Crush, Forge, Smelt ve CodeWhale panel ayarları da geçti: boş seçim aynı hedefte kayıtlı sırrı korur. İlk kurulumda veya hedef değişince açık anahtar seçimi gerekir; aksi halde 400 ve dosya değişmez. Claude Code ve Codex için de aynı kontrol geçti. İki aracın durum GET yanıtları sadece panelde ve CLI model seçiminde gereken alanları içerir. Codex panel sıfırlaması ayrı oturum dosyasını korur. Cline ve Kilo da geçti: adres değişirken seçim yoksa iki dosya da olduğu gibi kalır. Kilo aynı adresteki VS Code anahtarını ayrı korur; eklentiye yazma, önceki gibi, isteğe bağlıdır. Panelden anahtar kopyalama admin için desteklenen bir işlemdir; tek seferlik teslim artık kabul kapısı değildir. Geçici HOME ile oluştur, araca yaz, tekrar bağlan. Değer yeniden listelenmeden araç çalışmalı; eksik sırda mevcut yapılandırma korunmalı. Araç ayarlarının durum yanıtlarında, özet listede ve hata kayıtlarında sır bulunmamalı. Anahtar yönetiminin tam liste, ayrıntı ve güncelleme yanıtları uyumluluk için güncel ham anahtarı içerir.
3. **Kesim anı (yerel native SQLite ve route testleri geçti):** Eski bearer için GET ve POST 401, yeni bearer için 200; aynı sürümü gören iki bağımsız WAL bağlantısından bir başarı ve bir 409. Kaybedenin ürettiği aday da geçersiz. Giriş zorunluluğu kapalıyken anonim 401, imzalı Viewer 403. Açık SSE okuyucusu kesimden sonra son kullanım çerçevesiyle bir kez mutabık kaldı. Standalone HTTP/sağlayıcı testi de bu senaryoyu içerir; bu çalışmada sandbox loopback soketi açmaya izin vermedi (EPERM), ağ üzerinden doğrulanmadı.
4. **Muhasebe (yerelde geçti):** Aynı id, dört dönem sayacı, politika, harcama ve bekleyen rezervasyon kesimde aynı kaldı. 24 saatlik ve tüm zamanlar raporları ile kullanım geçmişinde iki farklı sır tek id'ye bağlı. Rezervasyon eski istek id'siyle kapandı; ikinci mutabakat reddedildi. Kimlik değişiminden sonraki parmak izi yazımında enjekte edilen SQLite hatası bütün işlemi geri aldı.
5. **Kurtarma (yerel):** Geçici dizinde v5 yedeğinin bağımsız SQLite okuyucusuyla açıldığı ve ham satırları içerdiği doğrulandı. Kopya sonrası hata şemayı geri alır. Eksik, kısa veya farklı 32 baytlık KEK ile şifreli DB açılmaz. Sentetik, şifreli native SQLite yedeği `backup.py` ile alındı; kopyalanan DB + KEK ile anahtar doğrulandı. Aynı uzunlukta yanlış KEK, `COMPLETE` işareti oluşmadan reddedildi. Üretim yedeği ve canlı kurtarma provası yapılmadı.

## Rotasyon sözleşmesi ve kurtarma sınırı

`GET /api/keys/[id]` ile okunan `key.keyVersion` değerini `POST /api/keys/[id]/rotate` gövdesinde gönder: örnek `{"keyVersion":1}`. Eksik/geçersiz sürüm 400, bulunmayan id 404, değişmiş sürüm 409. Başarıda 200, `{id,key,keyVersion}` ve `Cache-Control: no-store`. Bu geçişte güncel sır yetkili tam listeden veya ayrıntıdan tekrar okunabilir. Rotasyon araç yapılandırma dosyalarını güncellemez: eski sırla yapılan yeni istek 401 alır. Panelden güncel anahtarı araca yeniden atayıp ayarları kaydedin. Native SQLite gerekir; bağımsız bellek kullanan sql.js rotasyonu 503 ile reddeder. Geçerli admin oturumu veya CLI yönetim belirteci gerekir. Rol taşımayan eski çerezler geçersizdir; [panel RBAC sözleşmesi](rbac.md) uygulanır.

## Depolama ve açılış

Her sır AES-256-GCM ile, rastgele 12 bayt nonce ve 16 bayt etiketle saklanır: `v1:<base64 nonce>:<base64 ciphertext+tag>`. AAD tam olarak `9router:gateway-key:v1|<id>|<key_version>`; başka satıra veya sürüme kopyalanan veri açılamaz. Rotasyon yeni sürüm, ciphertext ve doğrulayıcıyı aynı transaction içinde yazar.

KEK, `DATA_DIR/key-encryption-key` içinde 32 rastgele bayttır; `API_KEY_SECRET` ile ilişkisi yoktur. İlk oluşturma özel dizinde (0700), özel geçici dosyadan (0600) atomik hard link ile yapılır. Şifreli satır varken KEK yoksa, okunamıyorsa, uzunluğu yanlışsa veya DB'deki KEK kontrol değeriyle eşleşmiyorsa açılış durur; yeni KEK yazılmaz. **Eşleşen dosyayı yedekten geri yükleyin.**

Doğrulayıcı için özel `API_KEY_SECRET`, yoksa veya herkese açık örnek değerse `DATA_DIR/key-verifier-pepper` kullanılır. Açılışta bu sırrın ayrı HMAC parmak izi `_meta` ile karşılaştırılır. Değiştiyse **istek kabulünden önce**, tüm okunabilir satırların doğrulayıcıları transaction içinde yenilenir; bozuk satırın doğrulayıcısı boş kalır. Tüm süreçlerde aynı sırrı kullanın ve değiştirirken birlikte yeniden başlatın.

## Migration ve yedek

006 başlamadan önce hafif SQLite yedeği zorunludur; yalnız `requestDetails` hariç tutulur. Yedek alınamazsa eski şema kalır. Yeniden kurma, transaction dışında FK denetimini kapatır; satırları şifreleyip kopyalar, tabloyu değiştirir, indeksleri kurar ve commit öncesi `foreign_key_check` çalıştırır. Bağlantının önceki FK ayarı geri yüklenir. Eski kullanım geçmişi ve günlük sayaçlardaki ham anahtar kimlikleri parmak izlerine çevrilir.

Commit sonrası `VACUUM` ve native SQLite'ta `wal_checkpoint(TRUNCATE)` çalışır. Temizlik bitmeden süreç durursa işaret sonraki açılışta yeniden denenir. Disk alanı ve yazma kilidi için bakım penceresi ayırın. sql.js kalıcı bir native WAL kullanmaz: bellek içi DB sıkıştırılır ve diske geçici dosyadan atomik yeniden adlandırmayla yazılır. sql.js yedeği de WASM sanal dosya sisteminde bırakılmaz; ayrı DB kopyası dışa aktarılır.

**Sürüm geri alma:** Migration 006 tek yönlüdür. Bu sürümden önceki bir uygulama ham `apiKeys.key` sütununu beklediği için şifreli DB ile çalışmaz. Geri dönüş, uygulamayla birlikte migration öncesi yedeğin (`DATA_DIR/db/backups/schema-*/data.sqlite`) geri yüklenmesini gerektirir. O andan sonra oluşturulan veya döndürülen anahtarlar bu yedekte yoktur. Bu yedeğin içindeki eski sırlar yeniden geçerli olur.

**Tam yedek = tutarlı SQLite DB + eşleşen KEK.** `scripts/enterprise/backup.py` KEK'i ve varsa pepper'ı kopyalar. DB veya KEK tek başına geri yükleme için yeterli değildir. **Migration öncesi yedekler ham sır içerir.** Çalışan DB'nin sıkıştırılması bu yedekleri, eski JSON'u, araç ayarlarını, dosya sistemi snapshot'larını veya bağımsız günlükleri temizlemez. Bunlara erişimi sınırlayın; saklama süresi dolunca güvenli biçimde kaldırın. Rotasyon öncesi bir DB yedeği eski bearer'ı yeniden etkinleştirebilir; trafik açılmadan iptalleri karşılaştırın.

Yerel kanıt: `tests/unit/encrypted-gateway-keys.test.js` (node:sqlite ve sql.js, sentezlenmiş v5 DB, DB/WAL bayt denetimi, geri alma ve temizlik tekrarı); `tests/unit/gateway-key-rotation.test.js` (HTTP handler, 401/409, sayaç, kullanım ve rotasyon yarışı). Bunlar canlı sunucu veya fiziksel diskte adli silme doğrulaması değildir.


## Anahtar sahipliği (migration 010)

Admin Endpoint ekranında anahtarı oluştururken veya satırı düzenlerken açıklama (500 karakter), sahip (kişi/ekip, 120) ve proje (120) girebilir. Alanlar isteğe bağlıdır. POST/PUT tür ve uzunluğu denetler; eksik alan PUT sırasında korunur, boş metin veya `null` temizler. Eski anahtarların üç alanı da NULL başlar. Anahtar kimliği, şifreli değer ve rotasyon sürümü değişmez.

Tam yönetim listesi girilen metni gösterir. Özette ad, sahip ve proje bulunur; açıklama yoktur. E-posta, `sk-`, bearer, parmak izi veya URL içeren etiketler özet/rapor alanlarında yayımlanmaz. Admin JSON yedeği geçerli metadata ile gidiş-dönüşü korur; hassas sahip/proje/açıklama yedekte `null` olur. Yedekteki **anahtar sırrı** halen yönetim sözleşmesine dahildir.

`/api/usage/analytics?project=Blue` ve CSV/JSON kullanım aktarımı projeyi tam adla filtreler. Güncel proje geçmiş kullanıma da uygulanır; emekli parmak izleri aynı anahtara sayılır. Analiz, bağlantı sağlığı ve kullanım aktarımı uyumlu sağlayıcıların güvenli node adını gösterir; eksik veya hassas adda kimliğe döner. Yapılandırma yedeği ise geri yükleme için sağlayıcı kimliklerini korur.
