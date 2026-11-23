# 9Router: doğrulanmış mevcut durum

23 Kasım 2026. Üretimde yalnızca SSH ile envanter, port/PID kontrolü, SQLite şema sorguları ve HTTP sağlık kontrolü yapıldı. Hesap kayıtları, anahtar değerleri, ortam değişkenlerinin değerleri ve log gövdeleri alınmadı. Canlı yedek kullanıcı tarafından ertelendi.

| Bileşen | Gözlem |
|---|---|
| İşletim ve servis | Debian 13 (trixie), LXC; systemd 9router.service aktif. Ana PID 16881 aynı zamanda 20128 dinleyicisi. Restart=on-failure; unit User belirtmediği için servis root olarak çalışıyor. |
| Kurulum | Global npm paketi /usr/lib/node_modules/9router, sürüm 0.5.123. Çalışma dizini app, giriş custom-server.js. Paket manifestinde gitHead yok; .git dizini bulunmadı. Kaynak dalı 5ae63d2; sürüm eşitliği binary eşitliğini kanıtlamaz. |
| Çalışma zamanı | Node 22.23.5, npm 12.2.3, ffmpeg ve Python 3 mevcut. PATH üzerinde pnpm ve sqlite3 CLI bulunmadı. 4 vCPU, 8 GiB RAM, 512 MiB swap; kök disk 7.8 GiB, boş 5.8 GiB. |
| Ağ | 0.0.0.0:20128 HTTP, 22 SSH, loopback:25 Postfix. GET /api/health → 200, ok:true. Bu endpoint provider veya DB testi yapmaz. LXC içinde çalışan HTTP reverse proxy gözlenmedi; dış proxy, TLS, DNS ve Proxmox backup planı bu envanterden doğrulanamaz. |
| Gizli yapılandırma | /opt/9router_data/.env (root:root 0600), machine-id. DATA_DIR/db/data.sqlite (WAL); providerConnections.data bağlantı bilgilerini, apiKeys.key ham gateway anahtarlarını tutabilir. DB dosyası 0644, ana dizin 0755: yerel kullanıcı erişimi üretim sertleştirme gündeminde. İzin değiştirilmedi. |
| Kullanım | usageHistory: zaman, provider, model, connectionId, apiKey, endpoint, giriş/çıkış tokenları, maliyet, durum, tokens/meta. requestDetails: id, zaman, provider/model, bağlantı, durum, JSON. Günlük toplamlar usageDaily. Depolanan değerler okunmadı. |
| Yedekleme | db/backups dizini mevcut, keşifte içinde yedek görülmedi. Kaynakta migration öncesi en yeni üç hafif yedek saklanıyor; requestDetails hariç, hata olursa migration devam edebiliyor. Tam DR yedeği değil. |

## Güncelleme uyarısının nedeni

Canlı /usr/bin/update, Community Scripts çekirdek yardımcısını ağdan okuyor; yardımcı indirilemezse uygulama betiğine düşüyor. İncelenen [update_script](https://github.com/community-scripts/ProxmoxVE/blob/main/ct/9router.sh) sürümü karşılaştırıyor, değişirse systemctl stop → npm install -g --ignore-scripts → systemctl start çalıştırıyor. [Kurulum betiğindeki](https://github.com/community-scripts/ProxmoxVE/blob/main/install/9router-install.sh) unit ile canlı unit giriş noktası eşleşiyor. Betikler hareketli main dalından indirilir; bakım öncesi tekrar gözden geçirilmeli.

Buna karşılık kaynakta src/app/api/version/update/route.js yardımcı süreçleri sonlandırıyor; src/lib/appUpdater.js ayrık güncelleyici başlatıp ana süreci başarı koduyla kapatıyor. src/lib/updater/updater.js CLI yoluyla yeniden başlatmayı deniyor. Bunlar systemctl ile birim yaşam döngüsü yönetmez. Başarılı exit, Restart=on-failure ile yeniden başlatma tetiklemez; systemd alt süreçleri temizlerse yeniden başlatma hiç gerçekleşmeyebilir. Manuel güncelleme için version/shutdown yolu da süreci kapatır. Fiziksel sonuç canlıda denenmedi. **Dashboard Update veya Copy & Shutdown kullanılmamalı.**

## Upstream karşılaştırması

[Kaynak](https://github.com/decolua/9router/tree/5ae63d22847e07042e235b40e1d926b65e509013), CHANGELOG.md, gitbook, GitHub Issues/PR/timeline, Discussions, Releases ve yayımlanmış security advisories incelendi. Release API'deki latest v0.5.35; kaynak sürümü 0.5.123. Release sayfası kurulu sürümü belirlemez.

| Talep | Kaynak ve PR bulgusu | Karar |
|---|---|---|
| #1677; #1681, #1683 | #1681 açık; testleri fiyat/pencere/dedupe için; sonradan toplanan maliyet eşzamanlı talepte aşılabilir. #1569 kapalı, birleşmemiş. #1683 bağlantı başına model kuralı, gateway RPM değil; kapalı, birleşmemiş. #1107, #1158 ve #4073 açık, kapsamları farklı. | Tam PR taşınmayacak. Model/combo erişimi src/sse/services/keyAccess.js içinde, /v1/models filtreleniyor. Sayaçlar istek kabulünden önce uygulanmalı. |
| #2351 | #2352 kapalı, merged_at boş. Başlangıç şemasında isActive var, expiresAt yok. | Eski anahtarlara varsayılan süre yok; UTC süre sonu istek katmanında. |
| #2597, #2429 | İlki kapalı, ikincisi açık. src/sse/services/auth.js fill-first, round-robin ve sticky limit içeriyor; chat.js hariç tutulan connectionId kümesi ile yeniden seçebiliyor. | Aynı mekanizmayı tekrar yazma. İzin/Retry-After kapsamı ve stream başladıktan sonra yeniden gönderim ayrı doğrulanmalı. |
| #3160 | REST Issues API 404 döndürdü; özgün talep doğrulanamadı. requestDetailsRepo.js içerik ve bazı başlıkları yazabiliyor, sınırlı maskeleme var. | Yetkili, süreli debug ve varsayılan içeriksiz kayıt ayrıca gerekli. |
| #2410 | #2415 açık ama hem stats/chart API hem dashboard period listesi all içeriyor. | Tüm zamanlar düğmesini yeniden yapma. Özel aralık, p95 ve dışa aktarma ayrı görev. |
| #5794 | #5798 açık; biçimlendirme testi var. | Konsol çalışmasını izle; alanları güvenli hale getirmeden ham kopyalama/indirme ekleme. |
| #5789 | Headroom dışarıdan yönetildiğinde PID dosyası ile sağlık karıştırılabiliyor. 9router.service güncelleyicisinden ayrı konu. | Sağlık ve sahiplik ayrı doğrulansın; dış süreci durdurma. |
| #5788, #5779 | Sıkıştırma araç çıktısını değiştirebilir; iki model listesinin context sınırları farklı bildirilebiliyor. | Kod korunumu ve ortak katalog sözleşmesi için fixture; profiller isteğe bağlı. |
| #5778, #5336 | Kalıcı OAuth yenileme hatasını tekrar deneme; #5336 açık, karantina/testler içeriyor. | Yeniden yetkilendirme durumu ve gerçek API tarafından bilinmeyen kota için null. |
| #5821, #5641, #2963 | Docker imajı, npm latest ve Release tarihleri farklı olabilir. | Kurulum tipine göre sürüm doğrula. LXC'de Docker prosedürü kullanma. |

#4567 ve #2415 için PR durumu tek başına özelliğin varlığını açıklamıyor; karar yukarıdaki çalışma ağacına dayanır. Discussions #5726, #5752 kota/LXC bağlamı veriyor. [Yayımlanmış danışmalar](https://github.com/decolua/9router/security/advisories) arasında yerel/uzak istek ayrımı, admin authorization, SSRF ve gizli bilgi ifşası bulunuyor. Canlı sisteme zafiyet denemesi yapılmadı. Üretimde hangi danışmanın geçerli olduğu paket ve yapılandırma bazında ayrıca eşleştirilecek.
