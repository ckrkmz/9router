# Hesap ve combo yönlendirmesi

## Değişiklik öncesi denetim

Satırlar `280ac73` sürümüne aittir. #2597 kapalı: sticky round-robin zaten var. #2429 açık: aynı sağlayıcının diğer hesabını deneme döngüsü zaten var.

| Ölçüt | Durum | Kod kanıtı ve test (tests/unit) |
|---|---|---|
| a. Aynı sağlayıcıda hesap değiştirme | Kısmen | `src/sse/handlers/chat.js:284,404` denenen hesabı dışlar. `open-sse/services/accountFallback.js:34,69` 401/429/5xx ve ağ hatasını geçirir; olağan 400 geçmez. HTTP 408 ise istemci hatasına düşer; “improperly formed request” yanlışlıkla hesabı kilitler. `account-fallback-4xx.test.js`, `inference-correlation.test.js`. |
| b. Reset ve kilit kapsamı | Kısmen | `open-sse/utils/error.js:73,93` başlıkları gözleme verir; yönlendirme yalnız executor gövde süresini alır. `src/sse/services/auth.js:253,275` GitHub aylık kotasını tüm modellere, olağan hatayı tek modele yazar. `open-sse/services/accountFallback.js:147` süresi bitmiş model kilidiyle etkin ortak kilidi maskeleyebilir. `github-monthly-usage-lock.test.js`, `inference-health.test.js`. |
| c. İlk istemci baytından sonra kopma | Karşılanıyor | `src/sse/handlers/chat.js:375` başarılı Response ile hesap döngüsünden çıkar. `open-sse/services/combo.js:526` içerik kontrolden geçince stream'i döndürür; sonraki okuma hatasında döngüye dönüş yok. `combo-empty-failover.test.js`; bayt sonrası deneme sayısı için yeni entegrasyon testi aşağıda. |
| d. Combo kotası ve izinler | Kısmen | `src/sse/handlers/chat.js:104,122` combo iznini genişletmeden önce denetler, dış adaptörleri süzer. İzinli combo kendi üyelerine dolaylı erişim verir; üyeyi doğrudan çağırma izni vermez. Fusion hakemi ve smart sınıflandırıcı bu filtreden geçmiyordu (`chat.js:140,167,233,262`). `combo-credit-fallback.test.js`, `key-access-handlers.test.js`. |
| e. Bütçe rezervasyonu | Karşılanıyor (tek deneme); güvenli ret sonrası fallback yok | `src/sse/handlers/budgetChat.js:78,90,106` bir rezervasyon, idempotent mutabakat, tek POST. Belirsiz tüketimde rezervasyon tutulur. `budget-reservations.test.js`, `inference-correlation.test.js`. |
| f. Seçilemeyen hesaplar | Kısmen | `src/sse/services/auth.js:74,87` devre dışı hesapları ve model kilidini eler; `rateLimitedUntil`, `unavailableUntil` ve `providerHealth.js:32` tarafından türetilen needs_reauth seçimde yok. `github-monthly-usage-lock.test.js`, `inference-health.test.js`. |

## Son davranış ve kabul kanıtı

| Ölçüt | Durum | Doğrulama |
|---|---|---|
| a | Karşılanıyor | `src/sse/handlers/chat.js:290`: 401 (refresh sonuçsuz), 408, 503 ve ağ zaman aşımında ikinci hesap; sıradan 400'de tek hesap. `tests/unit/inference-correlation.test.js:143`. Sağlayıcıya özel kota/kredi bildiren 400 istisnaları korunur; bazı executor'lar hesap değişmeden önce kendi tekrarlarını yapar. |
| b | Karşılanıyor | `open-sse/utils/error.js:69`, `open-sse/services/accountFallback.js:150`, `src/sse/services/auth.js:88`. 429 + Retry-After=30 aynı hesabın diğer modellerini de yaklaşık 30 saniye kilitler. `tests/unit/inference-correlation.test.js:191`, `account-fallback-4xx.test.js` (reset başlıkları), `github-monthly-usage-lock.test.js` (aylık), `antigravity-quota-routing.test.js` (model ailesinin ortak kotası). |
| c | Karşılanıyor | `src/sse/handlers/chat.js:388`, `open-sse/services/combo.js:526`. Gerçek Response okuyucusu ilk baytı aldıktan sonra sahte upstream kopar; tek modelde ve iki üyeli combo'da bir executor çağrısı, attempts=1, fallbacks=0, bekleyen sayaç=0. `tests/unit/inference-correlation.test.js:106`. |
| d | Karşılanıyor | `src/sse/handlers/chat.js:39,120,156,180`. İzinli combo üyeleri arasında kota geçişi çalışır. Dış adaptör için ayrı izin gerekir; izinsiz hakem yerine panelin ilk üyesi kullanılır, izinsiz smart sınıflandırıcı atlanır. İç içe çağrılar aynı anahtar bağlamını taşır. `tests/unit/key-access-handlers.test.js:145`, `tests/unit/key-access-handlers.test.js:153`, `key-access.test.js`. |
| e | Karşılanıyor | `src/sse/handlers/budgetChat.js:80,94,128`. Aynı model/tarife, istek kimliği, rezervasyon ve son süre korunur. Yalnız açık 401/429 reddi ikinci bağlantıya izin verir. 503, taşıma hatası veya yarım stream'de yeniden gönderim yok; kesinleşmeyen tüketim iade edilmez. 429 ardından başarıda iki deneme, tek defter satırı ve 7 µ$; 503'te tek deneme ve unconfirmed rezervasyon. `tests/unit/inference-correlation.test.js:128`, `tests/unit/inference-correlation.test.js:160`. |
| f | Karşılanıyor | `src/sse/services/auth.js:76,88` ağırlık, öncelik ve sabitlemeden önce uygunluğu belirler. Devre dışı, needs_reauth, model/hesap kilidi veya geçerli kota engeli olan hesap seçilmez. Başarılı yeniden yetkilendirme kalıcı kimlik hatasını temizler. `tests/unit/inference-correlation.test.js:81`, `inference-health.test.js`. |

**Kilit kapsamı.** Başlıksız olağan 429 için model bazlı artan bekleme korunur. Genel 429'da geçerli Retry-After (saniye veya HTTP tarihi) veya sağlayıcı reset başlığı bağlantının paylaşılan kotası olarak yorumlanır. 503 başlığı model bazlıdır. Antigravity'nin model/aile kota verisi ve GitHub'ın bilinen aylık hesap limiti korunur. Executor'ın gövdeden çıkardığı özel reset öncelikle kendi kapsamındadır; eski 30 dakika tavanı yalnız gövdeden gelen, Antigravity dışı sürelere uygulanır. Bağlantı için geçerli kilitlerin en geç biteni, uygun bağlantılar arasında en erken tekrar zamanı esas alınır. Paralel kısa hata uzun kilidi kısaltmaz; eski başarı yeni hata durumunu temizleyemez. Ayrı bağlantı kayıtlarının aynı kuruluş kotasını paylaştığını çıkarmak için güvenilir kimlik yoktur; bağlantılar bu varsayımla topluca kilitlenmez.

**Hesap stratejileri.** Varsayılan fill-first ve sticky round-robin korunur. Sağlayıcı ayarı genel ayarı geçersiz kılar. `src/sse/services/accountLoad.js:8` seçim kilidinden dispatch'e kadar hesabı tutar. Least-connections bekleyen istekleri tüm modeller üzerinden toplar; eşitlikte mevcut öncelik sırası kazanır. JSON gövdesi okunana veya SSE tamamlanıp/kopana kadar chatCore sayacı tutulur; açık stream 60 saniyede sıfırlanmaz. Weighted her seçimde uygun hesaplara ağırlığını ekler ve kazananın puanından toplamı düşer. İki algoritmanın yük/puan durumu süreç içidir; worker'lar arasında adil dağılım garantisi yoktur. Model dışı yollarda yük bilgisi mevcut chat sayacıyla sınırlıdır.

**Panel ve veri.** Sağlayıcı ve medya sağlayıcısı sayfalarında admin rolü için seçim ve bağlantı ağırlığı bulunur. 1–100 tamsayı girişleri sunucuda da doğrulanır. Ağırlık `providerConnections.data.weight` alanında kalır; olmayan veya geçersiz tarihsel değer 1 okunur, migration gerekmez. Sağlayıcı stratejisi SQLite işlemi içinde yalnız ilgili kaydı değiştirir. Viewer yazma yasağı `src/dashboardGuard.js:67` ve `tests/unit/dashboard-rbac.test.js:126` ile kapsanır. İngilizce kaynak etiketleri ve Türkçe dahil 34 dilin literal dosyaları kullanılır. Strateji seçiminde 3 eşzamanlı istek 3 ayrı hesaba gitti; 3:1 ağırlıkta 400 seçimde 300/100, her kayan dört seçimde bir düşük ağırlıklı hesap: `tests/unit/inference-correlation.test.js:59,81`. Ayarların API üzerinden doğrulanması: aynı dosyada satır 172.

## Yerel doğrulama

Node 24, dört Vitest worker, boş HOME ve geçici DATA_DIR. Dış TCP bağlantıları test sürecinde engellendi; kabul testleri sahte executor/transport ve geçici SQLite kullandı. Dashboard tarayıcıda uçtan uca çalıştırılmadı.

- Hedefli: 31 dosyada 481 geçti, 3 başarısız. Üçü de önceki koşumda mevcut: `detectRequiredCapabilities web_search tool -> search`, `reorderByCapabilities keeps order when no model matches`, `combo credit fallback routes a 400 response correctly: Bad request`. Son test combo'nun 400'de durmasını beklerken mevcut request-scoped combo fallback üye değiştiriyor. Aynı sağlayıcının hesapları arasında sıradan 400'de geçiş yapılmaması ayrı entegrasyon testiyle doğrulandı.
- Tam JSON: 485 dosya, 5031 geçti, 72 başarısız, 113 atlandı, 1 TODO. Başarısız testlerin ve başarısız dosyaların ad kümeleri [önceki dal raporuyla](request-correlation.md) aynı. Aşağıdaki liste JSON çıktısından üretildi.
- Değişen JavaScript dosyalarına ESLint uygulandı. İki panel dosyasındaki 4 hook hatası ve 1 bağımlılık uyarısı aynı dosyaların HEAD içeriğinde de mevcut; yeni bulgu yok. Çeviri dosyaları JSON olarak doğrulandı.
- Snapshot için istenen checkout, salt okunur Git indeksinde kilit oluşturamadı. İndeksteki blob çalışma dosyasına geri yazıldı; snapshot diff'i boş. Kök AGENTS.md değiştirilmedi, commit yok.

## Tam koşumda başarısız test adları

`translator/golden-url-header.test.js`

- GOLDEN buildHeaders (default executor providers) cline → headers (apiKey / oauth)
- GOLDEN buildHeaders (default executor providers) clinepass → headers (apiKey / oauth)
- GOLDEN buildHeaders (default executor providers) codebuddy-cn → headers (apiKey / oauth)
- GOLDEN buildHeaders (default executor providers) codebuddy-intl → headers (apiKey / oauth)
- GOLDEN buildHeaders (default executor providers) kimi → headers (apiKey / oauth)
- GOLDEN buildHeaders (default executor providers) minimax-code → headers (apiKey / oauth)
- GOLDEN buildHeaders (default executor providers) minimax-code-global → headers (apiKey / oauth)

`unit/claude-header-forwarding.test.js`

- proxyAwareFetch — api.anthropic.com routing routes api.anthropic.com to gotScraping (non-streaming) and returns ok response
- proxyAwareFetch — api.anthropic.com routing falls back gracefully when got-scraping throws on non-streaming path
- proxyAwareFetch — api.anthropic.com routing does NOT route non-Anthropic hosts through gotScraping

`unit/cli-launcher-process.test.js`

- port helpers isPortInUse is true for a listening port and false once closed
- port helpers waitForPortFree resolves immediately when the port is already free
- port helpers waitForPortFree resolves as soon as the port is released
- port helpers waitForPortFree gives up after the timeout

`unit/cli-xai-video.test.js`

- run (against a mock gateway) creates, polls to done, downloads the MP4, and exits 0
- run (against a mock gateway) exits non-zero when the job fails, without leaving files
- run (against a mock gateway) exits non-zero when polling exceeds the timeout
- run (against a mock gateway) reports a helpful error when no xAI account is connected
- downloadToFile downloads via .part and renames atomically
- downloadToFile follows redirects
- downloadToFile removes the .part file when the download fails

`unit/codex-refresh-token.test.js`

- Codex Refresh Token refreshCodexToken should return new refresh_token when server provides one (token rotation)
- Codex Refresh Token refreshCodexToken should keep old refresh_token when server does not return new one
- Codex Refresh Token CodexExecutor credential lifecycle should refresh Codex credentials and preserve omitted id_token
- Codex Refresh Token CodexExecutor credential lifecycle should de-duplicate concurrent refreshes for the same Codex connection

`unit/codex-stt-persisted-refresh.test.js`

- uses the real persisted refresh service before sending expired-account OAuth audio

`unit/codex-stt-transport.test.js`

- converts real stereo 48k WAV to mono24k PCM16 and removes temporary files
- rejects malformed and overlong audio and cleans up
- sends only the converted file and projects upstream metadata out of the response through a local relay

`unit/combo-autoswitch.test.js`

- detectRequiredCapabilities web_search tool -> search
- reorderByCapabilities keeps order when no model matches

`unit/combo-credit-fallback.test.js`

- combo credit fallback routes a 400 response correctly: Bad request

`unit/custom-server-peer-headers.test.js`

- Dosya/hook: Hook timed out in 10000ms.

`unit/db-benchmark.test.js`

- Dosya/hook: Cannot find package 'lowdb' imported from tests/unit/db-benchmark.test.js

`unit/econnreset-repro.test.js`

- Dosya/hook: Hook timed out in 10000ms.

`unit/embeddings.cloud.test.js`

- Dosya/hook: Cannot find module '/cloud/src/handlers/embeddings.js' imported from tests/unit/embeddings.cloud.test.js

`unit/headroom-responses-format.test.js`

- compressWithHeadroom openai-responses format (#1998) skips Responses tool/reasoning history instead of collapsing it into a message (#2132)

`unit/kiro-external-idp.test.js`

- Kiro external_idp (CLIProxyAPI) import and refresh refreshes Microsoft external_idp tokens with form-encoded OAuth body

`unit/lazy-runtime-esm-entry.test.js`

- lazyRuntime runtime-dir fallback keeps named exports exposes a named export from a CJS package installed in the runtime dir

`unit/mimo-free.live.test.js`

- MiMo Free bootstrap (live) bootstrap returns 200 with JWT
- MiMo Free anti-abuse gate (live) chat WITH Chrome User-Agent → 200

`unit/nvidia-params.test.js`

- Dosya/hook: No test suite found in file tests/unit/nvidia-params.test.js

`unit/oauth-cursor-auto-import.test.js`

- GET /api/oauth/cursor/auto-import returns not-found when no macOS cursor db paths are accessible
- GET /api/oauth/cursor/auto-import returns descriptive error if macOS db file exists but cannot be opened
- GET /api/oauth/cursor/auto-import extracts tokens using exact keys
- GET /api/oauth/cursor/auto-import unwraps JSON-encoded string values
- GET /api/oauth/cursor/auto-import falls back to fuzzy key matching on macOS when exact keys are missing
- GET /api/oauth/cursor/auto-import returns login-prompt error when tokens are missing even after fallback
- GET /api/oauth/cursor/auto-import linux uses single hardcoded path and original error message
- GET /api/oauth/cursor/auto-import unsupported platform returns 400

`unit/openai-to-claude.test.js`

- openaiToClaudeResponse omits empty Read pages tool argument before emitting Claude input deltas

`unit/qoder-proxy-replay.test.js`

- Qoder signed inference transport does not replay a signed POST after proxy response loss (null)
- Qoder signed inference transport does not replay a signed POST after proxy response loss ({"strictProxy":false})
- Qoder signed inference transport generates a fresh COSY identity when the caller retries after transport failure
- Qoder signed inference transport still supports successful inference with proxy=true
- Qoder signed inference transport still supports successful inference with proxy=false
- Qoder signed inference transport preserves caller cancellation without replaying the request

`unit/runtime-install-scope.test.js`

- runtime install scope (#5443) installs locally with inherited npm global=true
- runtime install scope (#5443) installs locally with inherited npm global=false
- runtime install scope (#5443) installs locally with inherited npm global=undefined

`unit/token-refresh-generic.test.js`

- refreshAccessToken — config-driven profiles iflow: Basic Auth header from clientId:clientSecret, form body keeps client_secret
- refreshAccessToken — config-driven profiles github: omits client_secret when config has none
- refreshAccessToken — config-driven profiles kimi: merges X-Msh-* headers from credentials.providerSpecificData.deviceId
- refreshAccessToken — config-driven profiles claude: JSON body, client_id only (no client_secret)
- refreshAccessToken — config-driven profiles dedupes concurrent calls with same refresh token (same dedupKey)
- Cline refresh uses the extension JSON refresh contract

`unit/translator-request-normalization.test.js`

- request normalization claudeToOpenAIRequest flattens text-only content arrays into string
- request normalization filterToOpenAIFormat flattens text-only arrays to string
- request normalization translateRequest keeps /v1/messages Claude->OpenAI text payloads string-safe
- request normalization parseSSELine supports provider raw NDJSON stream lines

`unit/xai-oauth-service.test.js`

- xai/oauth service generates dashboard auth data with CLIProxyAPI PKCE size and discovered endpoints
- xai/oauth service exchanges dashboard codes against the discovered xAI token endpoint

`unit/zed-native-auth.test.js`

- criterion 1 — Zed proxy starts binds 127.0.0.1 and reports a usable callback URL
- criterion 2 — stray callback MUST NOT kill session bare GET / leaves session pending and proxy listening
- criterion 2 — stray callback MUST NOT kill session GET /callback with unrelated params leaves session pending
- criterion 3 — real callback completes session + saves connection user_id + access_token → done, decrypted token persisted
- criterion L — decrypt failure errors the session but keeps the server wrong-key token → session error, listener survives for the live attempt
