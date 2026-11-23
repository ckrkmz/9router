# Headroom sahipliği, sıkıştırma profilleri ve model limitleri

Başlatma, ayarlardaki `headroomUrl` üzerinde önce `GET /health` çağırır. Başarılı HTTP yanıtı ve bu gateway'in başlattığı çocuk süreç birlikte varsa durum `running`; yalnızca sağlık varsa `external`. Sağlıksız yerel adreste çocuk yoksa `stopped`; sağlıksız dış adres veya sağlıksız yönetilen çocukta `unreachable`. Eşzamanlı start/stop/restart işlemleri sıraya alınır. Başarı için yeni çocuğun sağlık kontrolünü geçmesi gerekir; erken çıkış `EARLY_EXIT` döner. Gateway yeniden başlatılırsa kalan süreç harici sayılır. Eski PID dosyası durdurma yetkisi vermez.

Durum, sıkıştırma ve dashboard proxy aynı adres politikasını kullanır. Yerel istisna HTTP(S) ile `localhost`, `127.0.0.1`, `[::1]`; diğer hedefler yönetici ayarından gelir. Sokete verilen DNS sonuçlarının **tamamı** ortak SSRF denetiminden geçer. Yönlendirme izlenmez, özel Docker IP'leri ve metadata hedefleri kabul edilmez. Başlatma, durdurma, yeniden başlatma, extras ve dashboard proxy yerel yönetici/CLI korumasındadır; viewer 403 alır.

| Yönetici profili | Girdi sıkıştırması |
|---|---|
| off | Headroom, RTK ve PXPIPE kapalı. |
| chat | Headroom açık; kullanıcı metinleri dahil. |
| agent | RTK araç çıktılarında, Headroom geçmişte açık; kullanıcı mesajı sıkıştırma seçeneği kapalı. |
| dev | Yalnızca asistanın tek satırlık yalın düzyazısı, çeviriden önce Headroom'a gönderilir. Kod, diff, yollar, kullanıcı mesajları ve araç sonuçları seçime girmez. Uygun metin yoksa istek sıkıştırılmaz. |
| özel (custom) | Saklı elle ayarlara döner; eski kurulumların varsayılanıdır. |

Hazır profiller 3000 ms kullanır; proxy URL'si değişmez. Yeni sıkıştırma algoritması yoktur. Bu dalda `open-sse/services/compact.js` combo fallback içerir. İstemcinin açıkça çağırdığı `/v1/responses/compact` ayrı bir sağlayıcı işlemidir; otomatik profil seçimi bunu açmaz veya kapatmaz.

`/api/models` ve `/v1/models` aynı sağlayıcı kimliğini ve limit çözümleyicisini kullanır: geçerli özel alan, katalog satırındaki açık değer, ardından sağlayıcı/model yetenekleri. Yalnız canlı listede bulunan modeller kendi bildirilen limitlerini korur. Genel API'de `context_length` ve `max_completion_tokens` iç içe `capabilities.contextWindow` ve `capabilities.maxOutput` ile aynıdır. Uçların bağlantı, servis türü ve anahtar erişim filtreleri ayrı kalır.

Yerel kabul: gerçek Headroom veya üretim erişimi olmadan, sahte çocuk süreç ve HTTP ile sahiplik ve erken çıkış; gerçek JWT/SQLite ile viewer ve profil geçişi; aynı istekte düzyazının kısalması ve kod baytlarının korunması; gerçek katalogda bağlantısız ve bağlı GET eşitliği sınandı. Üç upstream issue için istenen `gh issue view … --comments` çağrıları GitHub API'sine ulaşamadı. Doğrulama görev tarifi ve dalın [önceki keşfi](current-state.md) ile sınırlı.

Hedefli Vitest: 49 dosya, **645 geçti, 1 başarısız, 31 atlandı**. Tek başarısız ad: `compressWithHeadroom openai-responses format (#1998) skips Responses tool/reasoning history instead of collapsing it into a message (#2132)`. Bu test önceki dal raporunda da başarısızdı. Tam JSON: 495 dosya, **5203 geçti, 72 başarısız, 113 atlandı, 1 TODO**. Dosya ve tam test adı karşılaştırmasında [önceki 72 ad ve beş dosya/hook hatası](log-privacy.md#tam-koşumda-başarısız-adlar) ile fark yok. Değişen JS dosyalarında ESLint temiz. Golden snapshot indeksle bayt düzeyinde aynı.
