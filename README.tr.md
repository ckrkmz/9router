<div align="center">

# 9Router Enterprise

**Ekipler için kendi sunucunuzda çalışan yapay zekâ ağ geçidi. Tek OpenAI uyumlu uç nokta, çok sayıda sağlayıcı ve bir şirketin ihtiyaç duyduğu denetimler: anahtar başına bütçe, roller, denetim kaydı, canlı görünürlük.**

[Özellikler](#özellikler) · [Hızlı başlangıç](#hızlı-başlangıç) · [Belgeler](#belgeler) · [English](./README.md)

<img src="./docs/images/readme/dashboard.png" alt="9Router Enterprise paneli" width="900" />

</div>

---

## Nedir?

9Router Enterprise, [decolua/9router](https://github.com/decolua/9router) (MIT) projesinin kendi ürünümüz olarak sürdürülen çatalıdır. Üst proje yerel bir yönlendirme ağ geçididir: Claude Code, Codex, Cursor, Cline veya OpenAI uyumlu herhangi bir istemciyi tek bir adrese yöneltirsiniz; trafik 40'tan fazla sağlayıcıya biçim çevirisi, model kombinasyonları ve çoklu hesap yedeklemesiyle dağıtılır.

Bu çatal motoru korur ve birden çok kişi ile CI işi aynı sağlayıcı hesaplarını paylaştığında gereken katmanı ekler:

- kim neyi kullanıyor, şu anda ve geçmişte
- her kişi ya da anahtar ne kadar harcayabilir
- ağ geçidini kim değiştirebilir ve ne değiştirdi
- bir hesap bozulduğunda, kotası bittiğinde ya da tokenı kaybolduğunda ne olur

Her şey kendi sunucunuzda çalışır. Sağlayıcı kimlik bilgileri sunucudan çıkmaz.

## Özellikler

### Canlı görünürlük

<img src="./docs/images/readme/live-routes.png" alt="Live Routes" width="900" />

- **Live Routes**, uçuş halindeki her isteği hesap → model → istemci → oturum olarak canlı çizer. Çizgiler birbirini kesmeyecek biçimde sıralanır, istemciler ad, sürüm, işletim sistemi ve anahtara göre ayrılır, uzun oturum kimlikleri kısaltılır.
- Panelde **ağ geçidi sağlığı** göstergesi ve son istekler akışı.
- Kenar çubuğundaki **sağlayıcı uyarı rozeti**, tokenı süresi dolmuş ya da testi başarısız bağlantıları sayar; ölü bir hesap gizli kalmaz.
- **İstek ilişkilendirme**: her isteğin kimliği panel satırını, günlük satırını ve yukarı akış denemesini birbirine bağlar.

### Kullanım, maliyet ve analiz

<img src="./docs/images/readme/usage-details.png" alt="Kullanım ayrıntıları" width="900" />

- İstek, token ve maliyet grafikleri; gecikme yüzdelikleri ve dışa aktarma.
- **Fiyatlar [models.dev](https://models.dev) kaynağından** gelir ve her istek önbellek token oranları dahil ayrı fiyatlanır. Değerler tahmindir, fatura değildir.
- Abonelik tabanlı sağlayıcılar için kota izleyici ve bir sonraki pencereyi zamanında başlatan otomatik ping.

### Anahtarlar, bütçeler ve sınırlar

<img src="./docs/images/readme/endpoint-keys.png" alt="API anahtarları" width="900" />

- Sahibi, bitiş tarihi ve dakika, saat, gün, ay bazında istek kotaları olan **kişi başına ağ geçidi anahtarları**.
- Anahtar başına **token ve maliyet bütçesi**; istek gönderilmeden önce atomik olarak uygulanır (sohbet, `/v1/messages` ve `/v1/responses`). İsteğe bağlı dakikalık token ve eşzamanlı istek sınırı.
- Anahtarı belirli sağlayıcı hesaplarına **sabitleme** ya da bir sağlayıcının tamamını o anahtar için kapatma.
- **Diskte şifreli**: anahtarlar şifreli saklanır, HMAC doğrulayıcılarla denetlenir, ham değer bir kez gösterilir. Döndürme atomiktir; panelden ve CLI'dan yapılır.

### Yönlendirme

<img src="./docs/images/readme/combos.png" alt="Kombinasyonlar" width="900" />

- **Combo**: sıralı bir listeden aşağı düşen tek model adı (abonelik → ucuz → ücretsiz).
- Hesap stratejileri: round-robin, ağırlıklı, en az bağlantı; hız sınırı ve hatada yedekleme.
- OpenAI, Claude, Gemini ve sağlayıcıya özgü protokoller arasında biçim çevirisi.
- **RTK token tasarrufu**, gürültülü araç çıktısını (git diff, grep, ls) modele ulaşmadan sıkıştırır.

### Yönetim ve güvenlik

- **Roller**: yönetici ve izleyici; oturum iptali. Sayfalar izleyicinin yetkisine göre uyarlanır.
- Parola girişinin yanında **SAML tek oturum açma**.
- Yönetici işlemlerinin **denetim kaydı**. İstek gövdeleri **varsayılan olarak kapalıdır**; bkz. [günlük gizliliği](./docs/architecture/log-privacy.md).
- Panel zili, webhook ve Telegram'a **uyarılar**: anahtar kotası %80 ve %100, bitmek üzere olan anahtarlar, erişilemeyen ya da yeniden giriş isteyen sağlayıcılar, yüksek hata oranı, başarısız sağlık denetimi, dolan disk ve başarısız yedek. Webhook hedefleri SSRF'ye karşı denetlenir. Bkz. [bildirimler](./docs/architecture/notifications.md).
- İstemci IP'si TCP soketinden alınır; saldırgan kontrollü `X-Forwarded-For`, loopback proxy'den gelmedikçe atılır.

### Panel

Günlük kullanım için koyu bir konsol: rozetli kenar çubuğu, aranabilir anahtar listesi, ağırlık ve otomatik ping içeren bağlantı satırları ve arayüzün tamamının Türkçe çevirisi.

<img src="./docs/images/readme/quota.png" alt="Kota izleyici" width="900" />

## Hızlı başlangıç

Gereksinim: Node.js 20.18.1 veya üzeri (22 önerilir).

```bash
git clone https://github.com/ckrkmz/9router.git
cd 9router
git checkout enterprise/development   # varsayılan dal

cp .env.example .env                  # aşağıdaki gizli değerleri ayarlayın
npm install
npm run build
PORT=20128 HOSTNAME=0.0.0.0 npm run start
```

`http://localhost:20128/dashboard` adresini açın, bir sağlayıcı ekleyin, anahtar oluşturun ve istemcinizi `http://localhost:20128/v1` adresine yöneltin.

Sunucuyu dışarı açmadan önce `.env` içinde şunları ayarlayın; varsayılanlar yalnızca yerel deneme içindir:

| Değişken | Amaç |
|---|---|
| `INITIAL_PASSWORD` | İlk panel parolası. Varsayılan `123456` mutlaka değiştirilmelidir. |
| `JWT_SECRET` | Oturum çerezini imzalar. |
| `API_KEY_SECRET` | Ağ geçidi anahtarları için gizli değer. Örnek değeri değiştirin. |
| `MACHINE_ID_SALT` | Makineye bağlı kimlikler için tuz. |
| `DATA_DIR` | SQLite veritabanının yeri (varsayılan `~/.9router`). |

Sunucuya kurulacak paket üretmek için:

```bash
npm run cli:pack      # 9router-<sürüm>.tgz üretir
```

Durum SQLite'ta tutulur; şema geçişleri açılışta uygulanır. Her yükseltmeden önce `DATA_DIR` yedeklenmelidir.

## Belgeler

- [Mimari](./docs/ARCHITECTURE.md) ve [mevcut durum](./docs/architecture/current-state.md)
- [Live Routes](./docs/architecture/live-routes.md) · [Yönlendirme](./docs/architecture/routing.md) · [Anahtar döndürme](./docs/architecture/key-rotation.md) · [RBAC](./docs/architecture/rbac.md) · [Bildirimler](./docs/architecture/notifications.md) · [Kullanım analizi](./docs/architecture/usage-analytics.md)
- [İşletim: yedek, geri yükleme, bütçeler](./docs/enterprise-operations.md)
- [Değişiklik günlüğü](./CHANGELOG.md)

## Dallar ve üst proje

| Dal | Amaç |
|---|---|
| `enterprise/development` | Varsayılan. Enterprise ürünün geliştirildiği ve yayımlandığı dal. |
| `master` | Üst proje `decolua/9router`'ın temiz yansısı; üst proje değişikliklerini almak için tutulur. |

Sürümler `0.5.<üst proje>-enterprise.<n>` biçimindedir. Üst proje değişiklikleri bilinçli olarak birleştirilir, otomatik değil.

## Güvenlik

Açıkları herkese açık issue yerine deponun güvenlik danışma sayfasından özel olarak bildirin. Sağlayıcı tokenlarını, ağ geçidi anahtarlarını ya da bunları içeren günlükleri paylaşmayın.

## Lisans ve emeği geçenler

MIT, bkz. [LICENSE](./LICENSE). [9Router](https://github.com/decolua/9router) (decolua ve katkıda bulunanlar) üzerine kuruludur. Yönlendirme motoru ve sağlayıcı kataloğu onlarındır; yukarıdaki ekip özellikleri bu çatala aittir.
