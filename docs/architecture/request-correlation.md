# Request ID ve sağlayıcı bağlantı sağlığı

Sunucu her inference POST için UUID v4 üretir. Yanıtın `X-Request-Id` değeriyle `/api/usage/history?requestId=…` sorgulanır; ayrıntı kaydı açıksa `/api/usage/request-details?requestId=…` da aynı değeri kullanır. İstemci başlığı yalnız desen denetimini geçerse `meta.clientRequestId` olarak saklanır. Admission reddinde kimlik yalnız yanıta gider; usageHistory oluşmaz.

Migration 007, `usageHistory.requestId` ve indeksini ekler; tarihsel satırların kimliği NULL kalır. Sık aranan kimlik ayrı sütundur. Deneme/geçiş sayısı, son bağlantı, gecikme ve hata kategorisi mevcut JSON `meta` içinde tutulur. Bütçeli isteğin kimliği rezervasyonun birincil anahtarıdır; kesin maliyet rezervasyon tarifesindeki `actualMicros` üzerinden yazılır. Eksik kullanımda rezervasyonun mevcut mutabakat politikası korunur.

Chat, Responses, Messages, embeddings, görsel, video oluşturma/düzenleme/uzatma, STT, TTS, arama, web fetch, SystemOne, Ollama ve Gemini POST yolları ortak kapsamı kullanır. SSE gövdesi önceden tüketilmez. Model/ses listeleme ve video işi durum sorgusu inference değildir. Chat hesap/kombo hedef değişimleri ve ortak executor tekrarları sayılır; özel taşıyıcıların iç ağ tekrarları ayrı ayrı görünmeyebilir. Fusion birden çok ücretli üye çalıştırabilir; ortak kimlik altındaki ayrı kullanım kayıtları ek maliyeti korur. Token bildirmeyen medya işlemlerinde kesin token maliyeti çıkarılamaz.

`GET /api/providers/health` admin denetiminden geçer. Her bağlantı için tanımlayıcı etiket sağlayıcı ve kısa bağlantı kimliğinden üretilir; kullanıcı tarafından girilmiş ad e-posta veya anahtar içerebileceğinden kullanılmaz. Hata metni ve kimlik bilgileri yanıta girmez. Kalıcı OAuth hatası yeniden yetkilendirme ihtiyacını işaretler; bağlantıyı pasifleştirmez. Kota/limit zamanları sağlayıcı gözleminden gelir. Yerel cooldown ve Antigravity strike engeli kota ölçümü değildir. Kota hakkında kanıt yoksa `known: false` döner; sağlık sorgusu sağlayıcıya gitmez.

`stats24h` SQLite'ta zaman aralığıyla hesaplanır. `successRate` 0–1 oranıdır. Ortalama ve en yakın sıra p95 yalnız ölçülen gecikmelerden gelir. Örneksiz oran veya gecikme NULL'dır. Hesap değişimiyle sonuçlanan isteğin kullanım satırı son hesaba yazılır; ilk hesaptaki 429 ayrıca o hesabın son hata gözleminde tutulur. Panel, sağlık isteğinden önce rolü denetler; viewer rozet görmez. Tarayıcı ve üretim derlemesi bu çalışma kapsamında doğrulanmadı.

## Yerel test kanıtı

Geçici HOME/DATA_DIR, Node 24, dört Vitest worker; gerçek sağlayıcı kimlik bilgileri kullanılmadı. Kabul testleri giriş noktasından sahte executor'a, gerçek SQLite'a ve HTTP/SSE yanıtına kadar gider. JSON/SSE, paralel kimlik, istemci başlığı, iki hesaplı fallback, bütçe mutabakatı, OAuth refresh, sır sızıntısı, viewer, 24 saatlik pencere ve v6 geçişi doğrulandı. GitHub erişimi kapalı olduğundan kabul kriteri PROJECT_STATUS'tan alındı.

Hedefli: 64 dosyada 715 geçti, 3 bilinen combo testi başarısız. Tam JSON koşumu: 485 dosyada 5006 geçti, 72 başarısız, 113 atlandı, 1 TODO. Başarısız test adları [önceki tam koşumla](rbac-test-results.md) birebir aynı. Rotasyon testindeki rastgele şifreli metnin regex olarak yorumlanması düzeltildi. Snapshot indeks içeriğine döndürüldü. Değişen JavaScript dosyalarında ESLint, HEAD sürümlerinde de bulunan üç hook hatası ve bir bağımlılık uyarısı dışında bulgu vermedi. Tüm literal dosyaları JSON olarak ayrıştırıldı.

## Tam pakette başarısız dosya ve testler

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
