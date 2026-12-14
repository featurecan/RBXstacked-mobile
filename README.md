# RBXstacked mobile

[RBXstacked](https://github.com/featurecan/RBXstacked) eklentisinin Android sürümü. Roblox uygulamasına dokunmaz; onun **üstünde** çalışır.

- Roblox'un üstünde yürüyen pet (avatarın, kedi, uğur böceği): sürükle, fırlat, dokun, uzun bas = emote menüsü
- Yüzen RBX butonu, oyundan çıkmadan açılan panel
- Arama: oyun, limited, item, kullanıcı; link/ID yapıştır
- Oyun: canlı istatistik, sunucu listesi (doluluk/ping/FPS), sunucuya katıl, rastgele/son sunucu
- Profil: hesap bilgileri, durum, ortak arkadaşlar, avatar değeri, limitedlar (Rolimons), rozetler
- Item: fiyat, nakit karşılığı, satış, Rolimons değeri, istek listesi + hedef fiyat
- Robux çevirici, TR/EN, yedekleme, güncelleme kontrolü

**İndir:** [Releases](https://github.com/featurecan/RBXstacked-mobile/releases/latest) → `RBXstacked-mobile.apk`

## Nasıl çalışır

- `OverlayService`: tam ekran, dokunulmaz, şeffaf bir WebView'da pet (`pet.html`). Pet'in kapladığı yerlere küçük dokunma pencereleri konur, dokunuşlar pet sayfasına iletilir; gerisi alttaki oyuna gider.
- Panel (`panel.html`) hem uygulama ekranında hem overlay'de açılır.
- Roblox/Rolimons istekleri Android tarafından, **çerezsiz** atılır (`Web.kt`, izinli alan adları listesiyle). Şifre, giriş, `.ROBLOSECURITY` yok.
- `shim.js`, eklentinin `chrome.*` ve `fetch` kullanımını mobile uyarlar; `common.js`, `pet3d.js`, `pets.js`, `sprites.js`, `settings.js`, `i18n.js` eklentiden alınmıştır.

## Derleme

GitHub Actions her push'ta APK üretir, `v*` etiketinde release açar. Yerelde: JDK 17 + Android SDK + Gradle 8.11 ile `gradle assembleRelease`.

Roblox ile bağlantılı değildir.

---

Android companion for the RBXstacked extension. It draws over the Roblox app (pet, floating button, panel) without modifying it and without logging in.
