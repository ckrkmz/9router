# İstek ve denetim kayıtları (#3160, #5794)

- Yeni kurulumda SQLite `requestDetails` yalnız sunucu istek kimliği, UTC zaman, sağlayıcı, model, bağlantı kimliği, durum, sayısal gecikme/token ölçümleri ve hata kategorisi saklar. Açıkça kapalı meta veri ayarı korunur. `ENABLE_REQUEST_LOGS` yalnız meta veri için panel ayarını geçersiz kılar. Eski ham `logs/` yazıcısı kapalıdır; eski dosyaları veya harici yedekleri bu değişiklik silmez.
- Profil → **Gövde kaydı (debug)**, doğrulanmış admin oturumu veya geçerli CLI kimliği gerektirir. `POST /api/settings/debug-logging` gövdesi `{"minutes":15}`; 1–1440 arası tamsayı. Yanıt `debugBodyLoggingUntil` (UTC ISO); `DELETE` bu değeri null yapar. Mod, meta veri anahtarından bağımsızdır. Genel ayar PATCH'i, JSON yedeği veya ortam değişkeni bu izni veremez. Viewer API'de 403 alır, paneli görmez.
- Kuyruğa yalnız izinli ve maskelenmiş gövde alınır. Yazma işleminde güncel SQLite ayarı ve zaman tekrar kontrol edilir. Maskeleme kırpmadan öncedir: iç içe nesneler, diziler, başlıklar, JSON metinleri ve hata mesajları aynı fonksiyondan geçer. Debug kaydı kişisel bilgi içerebilir. Mevcut liste API'si debug açıkken de istem ve yanıt içeriğini göstermez.
- Gövde saklama sonu ilgili pencerenin bitişi + 24 saattir. Erken durdurma/yenileme önceki canlı pencerenin saklama süresini kısaltır. DB açılışında ve açıkken dakikada bir süre dolan gövdeler temizlenir; meta veri mevcut kayıt sayısı sınırına tabidir (yeni kurulumda 200). Temizlik satır düzeyindedir, disk blokları veya harici kopyalar için güvenli silme garantisi vermez. Migration 008, izinsiz eski gövdeleri meta veriye indirger.
- `auditLog` giriş sonucunu (parola, OIDC, SAML), çıkışı, toplu oturum sonlandırmayı, parola değişimini/sıfırlamayı, anahtar ve sağlayıcı bağlantısı yönetimini, ayar değişimini, debug aç/kapa ve DB aktarımını kaydeder. SSO kimliği maskelidir. Ayarlar için alan adları kaydedilir, değerler kaydedilmez. Denetim yazılamazsa sabit eylem adı ile uyarı üretilir; asıl işlem sonucu değişmez.
- `GET /api/audit-log?startDate=2026-11-01T00:00:00Z&endDate=2026-12-01T00:00:00Z&action=key.rotate&page=1&pageSize=25`: doğrulanmış admin, iki sınır dahil, yeniden eskiye, aynı zamanda id azalan. Sayfa boyu 1–100. JSON DB dışa aktarımı denetim geçmişini taşımaz; içe aktarım yerel geçmişi korur.
- `auditRetentionDays`, kullanım geçmişi ve günlük toplamları, istek ayrıntılarını ve denetim kayıtlarını kapsar. Varsayılan 90 gündür; Profil veya ayar PATCH'i üzerinden 1–90 gün. Üst sınır `LOG_RETENTION_MAX_DAYS` ile değiştirilebilir (1–3650; geçersiz değerde uyarı verilir ve 90 kullanılır). Sınır yükseltilse de ayarlanmamış saklama süresi 90 gün kalır; sınır 90'ın altına indirilirse varsayılan ve kayıtlı değerler bu sınıra çekilir. Temizlik her dakika sınırlı sayıda satır siler; bütçe rezervasyonlarına ve kota sayaçlarına dokunmaz.
- Yönetici paneli, boş alan %15 veya 2 GiB altına indiğinde uyarır. %5 veya 512 MiB altında temizlik görevi, kayıt gövdelerini süreleri dolmadan kaldırır. `GET /api/settings/database/disk-space` doğrulanmış yöneticiye boş alanı ve SQLite dosyalarının toplam boyutunu döndürür. Silinen verilerin sayfalarını SQLite yeniden kullanabilir; dosya boyutu hemen küçülmeyebilir.
- IP yalnız custom-server tarafından doğrulama damgasıyla aktarılan TCP eş adresidir. Yerel proxy arkasında proxy'nin adresi, damgasız Next.js çalıştırmasında NULL kaydedilir. X-Forwarded-For denetim IP'si olarak kullanılmaz.

Konsol araması, düzey ve requestId filtresi mevcut maskeli akış üzerinde çalışır. Görünümü temizlemek sunucu tamponunu değiştirmez. Bildirimlerin kanal sırları denetim girişine veya konsola yazılmaz; [kapsam ve teslimat davranışı](notifications.md).

## Yerel doğrulama

Geçici HOME/DATA_DIR, Node 24 ve sentetik kimliklerle 10 dosyada 174 hedefli test geçti. Ham SQLite satırlarında sır taraması; 24 saat sınırı, açılış ve boşta temizlik, kuyrukta kapatma/yenileme, admin/viewer JWT, CLI ve SSO aktörü, sahte forwarding başlığı, filtreleme, retention ve yazmayı reddeden audit trigger'ı kapsandı. Native SQLite ve sql.js eski şema testleri geçti.

Değişen JavaScript dosyalarında ESLint temiz. Ayrı proje kopyasında yerel Inter ile Next.js webpack compile geçti; tarayıcıda görsel kabul ve standalone dağıtım denenmedi.

Tam Vitest JSON: 490 dosya, 5119 geçti, 72 başarısız, 113 atlandı, 1 TODO. Başarısız adları önceki analiz JSON raporuyla birebir aynı. Koleksiyon/hook hataları da aşağıda belirtilmiştir. Golden snapshot indeks içeriğine döndürüldü.

## Tam koşumda başarısız adlar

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
