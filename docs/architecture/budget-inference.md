# Bütçeli inference yolları

| Yol | Bütçeli anahtar | Mutabakat kaynağı |
|---|---|---|
| POST /v1/chat/completions | Metin, açık `max_tokens` | Ham chat JSON `usage`; SSE'de son boş `choices: []` kullanım çerçevesi, ardından `[DONE]` ve temiz akış sonu |
| POST /v1/messages | Anthropic metin mesajları, isteğe bağlı `system`, açık `max_tokens` | Aynı ham chat kullanımı; istemci Anthropic JSON veya `message_stop` ile biten SSE alır |
| POST /v1/responses | Metin veya mesaj dizisi olarak `input`, isteğe bağlı `instructions`, açık `max_output_tokens` | Aynı ham chat kullanımı; istemci Responses JSON veya `response.completed` ile biten SSE alır |
| POST /v1/messages/count_tokens | 403 | Yerel karakter tahmini yapar, sağlayıcıya gitmez; kesin kullanım kaynağı değildir. Bütçeli yol listesine alınmadı |
| Embeddings, images, audio, videos, search, web/fetch, responses/compact ve diğer inference POST yolları | 403 | Rezervasyon ve sağlayıcı çağrısı yok |
| GET/HEAD /v1/videos/* ve /v1/audio/* | 403 | Medya sorgusu sağlayıcıya ulaşmaz |
| GET /v1/models | Anahtarın mevcut keşif izinleri | Inference rezervasyonu yok |

Üç POST yolunun dahili `/api/v1/...` karşılıkları da desteklenir. İzin yalnız tam yol içindir; örneğin `/responses` kısayolu izinli değildir. Bütçe, tek bir OpenAI uyumlu chat düğümüne ve modele bağlıdır. Messages ve Responses **istemci biçimleridir**; yeni sağlayıcı türü veya ayrı fiyat listesi eklenmedi. Metin blokları desteklenir. Araçlar, multimedya, combo genişletme ve relay mevcut bütçeli chat sözleşmesinin dışındadır. Araç isteyen Claude Code veya Codex oturumları bu kapsamda çalışmaz.

Rezervasyon, sağlayıcının doğrulanmış `inputTokenCeiling` sınırının tamamını ve istekteki çıktı tavanını kullanır. Karakter tahmini kullanılmaz. Tarihli giriş/çıkış tarifesi rezervasyonda saklanır. Native SQLite yazma işleminde geçerli anahtar sürümü, izin listesi, model bütçesi, bakiye, TPM, eşzamanlılık ve UTC dakika/saat/gün/ay kotaları birlikte denetlenir. Yalnız kabul edilen istek dönem sayaçlarını artırır. Yetersiz bakiye 429 döndürür; dönem reddi de 429 ile dolu dönemleri ve `Retry-After` değerini bildirir.

Çeviri katmanının ürettiği kullanım değerleri deftere girmez. Geçerli sağlayıcı raporu varsa tek mutabakat yapılır; kullanım geçmişi aynı sunucu `X-Request-Id` ve kesin maliyetle yazılır. İptal, kopma, yarım akış veya eksik kullanımda rezervasyon bakiyeden düşülmüş kalır; açık istek yuvası boşalır. Süreç kaybında yuva kira sonunda açılır, para iade edilmez. Yalnız üretim öncesi açık 401/429 reddi aynı modelin bir sonraki bağlantısında aynı rezervasyonla denenebilir.

[Route ve yük testleri](../../tests/unit/budget-inference-routes.test.js) iki yolda da JSON/SSE için 3 girdi + 2 çıktı tokenına 7 mikro-USD yazıldığını, iptal ve kopmada 20 mikro-USD tutulduğunu doğrular. Her yol için dört WAL bağlantısından 32 istekte bakiye, saat kotası, TPM ve eşzamanlılık ayrı ayrı bağlayıcıyken sırasıyla 4, 3, 2 ve 1 istek kabul edilir. [Defter testleri](../../tests/unit/budget-reservations.test.js) bağımsız worker yarışını ve yeniden açılışı kapsar.

**Doğrulama (yerel, Node 24).** Native SQLite ve sahte sağlayıcıyla hedefli 11 dosyada 217 test geçti. Dış TCP erişimi kapalı tam JSON koşumunda 487 dosya: 5079 geçti, 72 başarısız, 113 atlandı, 1 TODO. Başarısız test ve dosya adları önceki yönlendirme raporuyla bire bir aynı: [72 başarısız testin adları ve dosya/hook hataları](routing.md#tam-koşumda-başarısız-test-adları). Değişen JavaScript dosyalarında ESLint temiz.
