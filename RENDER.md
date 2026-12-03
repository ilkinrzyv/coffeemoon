# Railway → Render köçməsi

Baza (Supabase) **yerində qalır** — heç bir məlumat köçürülmür. Dəyişən yalnız
serverin işlədiyi yerdir: `xxx.up.railway.app` → `xxx.onrender.com`.

Köçmə ~1 saatlıq işdir, amma **5-ci addım filialda, filialın WiFi-ı ilə** edilməlidir.

---

## Nə dəyişir — qısa

| | Nə olur | Nə etmək lazımdır |
|---|---|---|
| Baza, işçilər, maaş, tarixçə | Dəyişmir | — |
| Panel linkləri | Domen dəyişir, **açarlar eyni qalır** | Linkləri yeni domenlə yenidən paylamaq (addım 7) |
| İşçi telefon kilidi | Brauzer yaddaşı domenə bağlıdır → əksər işçi "başqa cihazda qeydiyyatlıdır" görəcək | Kilidləri bir dəfə sıfırlamaq (addım 8) |
| Kiosk planşetləri | Yeni cihaz kimi görünəcək | Admin paneldən yenidən təsdiq (addım 8) |
| Push bildirişlər | Yeni domendə yenidən icazə lazımdır | İşçilər bildirişi yenidən açır, köhnə abunəliklər silinir (addım 8) |
| Real IP / WiFi yoxlaması | **Render başqa cür işləyir** | Addım 4–6 — ən vacib hissə |

> **Niyə IP addımları vacibdir:** Railway `X-Forwarded-For` başlığını hər sorğuda
> yenidən yazır, ona görə `TRUST_PROXY=1` orada düzgün idi. Render isə müştərinin
> göndərdiyi başlığı silmir, sadəcə sona əlavə edir. Yanlış ayarla ya bütün filial
> bloklanır (22 avqust hadisəsi kimi), ya da işçi evdən saxta başlıqla "filialdayam"
> deyə bilər.

---

## 1. Hazırlıq

- [ ] **Railway → Variables**-dan bu dəyərləri təhlükəsiz yerə köçür
      (Railway-ə girə bilmirsənsə — lokal `.env` faylında var):
  - `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`
  - `PLATFORM_KEY`, `VENDOR_NAME`
  - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_EMAIL`
- [ ] ⚠️ **VAPID açarlarını YENİDƏN YARATMA.** Köhnələri köçür — yenisi bütün push abunəliklərini sındırır.
- [ ] **Supabase layihəsi aktivdirmi?** Dashboard-da "Paused" yazırsa → *Resume project*.
      Server açılanda bazadan müştəriləri yükləyir; baza dayanıbsa server başlamır
      və Render-də deploy "failed" görünür.
- [ ] Repo **private** deyilsə, indi private et (GitHub → Settings → Danger Zone).
      Render private repo ilə işləyir — sadəcə 2-ci addımda GitHub-a giriş icazəsi verirsən.

## 2. Render-də servisi yarat

- [ ] render.com → **GitHub ilə qeydiyyat** (kart tələb olunmur).
- [ ] **New → Blueprint** → `coffeemoon` reposunu seç. Render `render.yaml`-ı özü oxuyur.
- [ ] Soruşulan dəyərləri doldur:

| Dəyişən | Nə yazmalı |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` | Railway-dəki dəyərlərin eynisi |
| `PLATFORM_KEY`, `VENDOR_NAME` | Railway-dəki dəyərlərin eynisi |
| `VAPID_*` (3 ədəd) | Railway-dəki dəyərlərin eynisi |
| `PUBLIC_URL` | `https://workforce.onrender.com` (sonra real URL ilə düzəldə bilərsən — yalnız skriptlərin çap etdiyi linklər üçündür) |
| `WIFI_ENFORCE` | `false` — **kiçik hərflə, dəqiq belə** |
| `IP_DEBUG` | `true` |

- [ ] **Apply** → ilk deploy başlayır (2–5 dəqiqə).

> Region `frankfurt` seçilib — Bakıya ən yaxınıdır və **sonradan dəyişmir**.

## 3. İlk deploy-u yoxla

- [ ] Render → servis → **Logs**-da bunlar görünməlidir:
  - `✅  Supabase bağlantısı hazırdır`
  - `🛡️   trust proxy: 1 · WiFi LOG-ONLY · …`
  - `⚠️  IP_DEBUG=true — /debug/ip açıqdır…`
- [ ] Brauzerdə `https://<sənin-url>/healthz` → `{"ok":true,"version":"3.0.0"}`
- [ ] ⚠️ Server açılanda **admin və menecer linklərini (açarları ilə) loga yazır.**
      Render loglarının skrinşotunu heç kimə göndərmə.

## 4. Filialın real IP-sini tap — FİLİALDA, FİLİAL WiFi-ı İLƏ

- [ ] Telefonu filialın WiFi-ına qoş (mobil internet **söndürülmüş**).
- [ ] `https://api.ipify.org` aç → filialın IPv4 ünvanı. Yaz: `A = ______`
- [ ] `https://api64.ipify.org` aç → fərqli (`:` işarəli) rəqəm çıxsa, bu, filialın IPv6 ünvanıdır.
      Yaz: `A6 = ______`. Server hansı ailəni görürsə, o sayılır — aşağıda `A` və ya `A6`-dan
      hansı görünsə, düzgündür.
- [ ] Eyni telefonda `https://<sənin-url>/debug/ip` aç. Belə bir cavab görəcəksən:

```json
{
  "resolved": "...",                 ← server HAZIRDA bunu görür
  "headers": {
    "x-forwarded-for": "...",
    "cf-connecting-ip": "...",
    ...
  },
  "trustProxyCandidates": { "1": "...", "2": "...", "3": "...", "4": "..." }
}
```

- [ ] `A`-nın harada göründüyünü qeyd et.

## 5. Ayarı seç və saxtalaşdırma testini et

**Seçim** (yuxarıdan aşağı, ilk uyğun gələni götür):

1. `headers.cf-connecting-ip` = `A` → Render → Environment → əlavə et: `CLIENT_IP_HEADER` = `cf-connecting-ip`
2. `trustProxyCandidates.N` = `A` → əlavə et: `TRUST_PROXY` = `N` (rəqəm)
3. Heç biri `A` deyil → **dayan**, `WIFI_ENFORCE`-u `false` saxla və problemi araşdır.

Dəyişəni saxlayanda **"Save and deploy"** seç — servis yeni ayarla yenidən başlayır (~1–2 dəq).

**Saxtalaşdırma testi** — bu, ən vacib yoxlamadır. Kompüterdən (istənilən şəbəkədən) işlət:

```bash
curl -s -H "X-Forwarded-For: 6.6.6.6" -H "CF-Connecting-IP: 6.6.6.6" -H "True-Client-IP: 6.6.6.6" https://<sənin-url>/debug/ip
```

> Windows PowerShell-də `curl` əvəzinə **`curl.exe`** yaz (sadə `curl` orada başqa əmrdir).

- [ ] `resolved` **sənin real IP-n olmalıdır, heç vaxt `6.6.6.6` yox.**
- [ ] `6.6.6.6` görünürsə, seçdiyin ayar **təhlükəlidir**: işçi evdən özünü filialda göstərə bilər.
      Növbəti variantı yoxla. Heç biri təhlükəsiz deyilsə — `WIFI_ENFORCE=false` saxla, davam etmə.
- [ ] Filialda telefondan `/debug/ip`-ni yenidən aç: `resolved` = `A` olmalıdır.

## 6. Qorumanı yandır, diaqnostikanı bağla

- [ ] Filialda, filial WiFi-ı ilə admin paneli aç → **WiFi** tabı → "Mənim cari IP-m"
      `A` (və ya `A6`) göstərməlidir. Filialın IP sahəsinə **məhz bu rəqəmi** yaz və saxla —
      yoxlama ipify-ın yox, serverin gördüyü IP ilə aparılır. Kiosk da hər filialın
      IP-sini panelə təklif kimi göndərir.
- [ ] Render → Environment:
  - `WIFI_ENFORCE` dəyişənini **sil** (və ya `true` et)
  - `IP_DEBUG` dəyişənini **sil**
- [ ] Logda `WiFi İCBARİ` görünür, `/debug/ip` artıq `Not found` qaytarır.
- [ ] **Mənfi test:** telefonda WiFi-ı söndür, mobil internetlə QR oxut → **rədd olunmalıdır.**
- [ ] **Müsbət test:** filial WiFi-ı ilə QR oxut → qəbul olunmalıdır.

## 7. Linkləri yenilə

Bütün linklərdə yalnız **domen** dəyişir, yol və açar eyni qalır:

```
köhnə:  https://xxx.up.railway.app/manager?key=ABC123
yeni:   https://<sənin-url>/manager?key=ABC123
```

- [ ] Admin, menecer, trainer, ops, icraçı linkləri
- [ ] İşçi kartları (`/mycode?...`) — hər işçiyə yeni link
- [ ] Kiosk planşetlərində `/scan` səhifəsi
- [ ] Sistemdən hazırda real şəbəkə istifadə edirsə: keçidi **gecə**, filiallar bağlı olanda et
      və menecerlərə əvvəlcədən xəbər ver.

## 8. Cihazlar və bildirişlər

Brauzer yaddaşı (localStorage) domenə bağlıdır — yeni domendə telefonlar və planşetlər
"yeni cihaz" kimi görünəcək.

- [ ] **İşçi telefon kilidləri** — hər birini admin paneldən tək-tək sıfırlamaq əvəzinə
      Supabase → SQL Editor-da **bir dəfə** (`cm` əvəzinə öz müştəri ID-ni yaz):

```sql
update employees set device_id = '' where tenant_id = 'cm';
```

  Bundan sonra hər işçinin linki **ilk açıldığı telefona** yenidən bağlanır.
  Ona görə bunu linkləri paylamadan **dərhal əvvəl** et.

- [ ] **Kiosklar:** planşetdə yeni `/scan` açılanda "gözləmədə" ekranı çıxır →
      admin panel → kiosk cihazları → **təsdiqlə**. Köhnə kiosk qeydlərini oradan sil.
- [ ] **Push bildirişlər:** işçilər və menecerlər yeni linkdə bildirişə yenidən icazə verir.
      Hamı keçəndən sonra köhnə domenin abunəliklərini sil
      (tarix = köçmə günü; `cm` əvəzinə öz ID-n):

```sql
delete from push_subscriptions where tenant_id = 'cm' and created_at < '2026-12-10';
```

## 9. Pulsuz planın davranışı — bilməli olduqların

- **Yuxu:** 15 dəqiqə heç bir sorğu gəlməsə server yatır, ilk sorğuda ~1 dəqiqəyə oyanır.
  Kiosk ekranı açıq olanda hər 5 dəqiqədən bir serverə siqnal göndərir — yəni filialda
  planşet yanılı qaldıqca server **yatmır**. Gecikmə adətən yalnız səhər ilk açılışda olur.
- **Restart:** Render pulsuz servisi istənilən vaxt yenidən başlada bilər. Rate limit sayğacları
  sıfırlanır — başqa heç nə itmir (fayllar Supabase Storage-dadır, diskdə deyil).
- **Supabase pause:** baza həftə boyu demək olar ki, istifadə olunmasa dayanır.
  Gündəlik işlədilən sistemdə bu olmur; müştəri olmayan dövrdə həftədə bir dashboard-u aç.
- **Ödənişliyə keçid:** ilk ödənişli müştəri gələndə Render → servis → *Instance type* →
  yatmayan plan. Kod və ayarlar dəyişmir.

## 10. Railway-i bağla

- [ ] Render-də hər şey ən azı **bir tam iş günü** problemsiz işlədikdən sonra Railway servisini dayandır.
- [ ] Railway-də `SUPABASE_SERVICE_KEY` qalıbsa, servisi sil ki, açar orada qalmasın.

---

### Əlaqəli fayllar

- `render.yaml` — Render Blueprint
- `server.js` → `/healthz`, `/debug/ip`, `CLIENT_IP_HEADER` (bölmə: «ƏKS-PROKSİ VƏ REAL IP»)
- `test-hosting.js` — bu dəyişikliklərin testləri (`node test-hosting.js`)
