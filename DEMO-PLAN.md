# Demo rejimi — plan

> **Vəziyyət:** 1-ci mərhələ quruldu (`npm run demo`), 2-ci mərhələ üçün təlimat və köməkçi skript hazırdır.
> 3-cü mərhələ (Render) ayrıca işdir — PR #6.

**Məqsəd:** məhsulu müştəriyə əvvəlcə sayt və domen olmadan göstərmək. Müştəri razılaşıb bəyənsə,
eyni şeyi sayt kimi aktiv etmək. Satış alınmasa, domenə və hostinqə boşuna pul xərclənmir.

Eyni kod hər üç mərhələdə işləyir. Ayrıca "demo versiya" və ya "sayt versiyası" yazılmır.

---

## 1-ci mərhələ: noutbukda, tam internetsiz demo

- [x] `npm run demo` əmri
- [x] Supabase əvəzinə yaddaşdakı baza: `test-fakedb.js` üzərində
- [x] Hazır nümunə məlumatlar: "Nümunə Kafe", 2 filial, ~10 işçi, bir aylıq davamiyyət,
      maaş, checklist və imtahan nəticələri
- [x] Hər işə salınanda təmiz vəziyyətə qayıdır. Müştəri nəyisə pozsa da problem olmur.
- [x] Demoda WiFi yoxlaması və push bildirişləri söndürülür, çünki onlara real filial
      şəbəkəsi və VAPID açarları lazımdır
- [x] Açılışda bütün panel linklərini (admin, menecer, işçi, kiosk) konsola yazır
- [x] Testlər

Müştərinin yanına noutbukla gedib bütün panelləri canlı göstərirsən. Xərc: 0.

### Necə işə salınır

```bash
npm ci          # yalnız ilk dəfə
npm run demo    # PORT=4000 npm run demo — başqa port üçün
```

Konsolda bütün panel linkləri çap olunur. Hamısı bir səhifədə: `http://localhost:3000/demo`.

### Necə qurulub

| Fayl | Nə edir |
|---|---|
| `demo.js` | Giriş nöqtəsi. `.env`-i söndürür, yaddaş bazasını server kodundan **əvvəl** quraşdırır, sonra `server.js`-i olduğu kimi yükləyir. `server.js`-də dəyişiklik yoxdur. |
| `demo-store.js` | Yaddaş bazasına sxemdəki `DEFAULT` dəyərlərini (məs. `auth_keys.revoked = false`) və Storage əvəzini (ops fotoları, yaddaşda) əlavə edir. |
| `demo-seed.js` | Nümunə data. Müştəri real yol ilə — `platform.createTenant` — yaradılır; streak/XP serverin öz funksiyaları ilə hesablanır. |
| `demo-tunnel.js` | 2-ci mərhələ üçün: demo + cloudflared, telefon linkini çap edir. |
| `test-demo.js` | `npm test`-in bir hissəsi. |

**Real bazaya toxunmamaq.** Demo `.env`-i ümumiyyətlə oxumur və `SUPABASE_*`-i zərərsiz dəyərlə
üstələyir; `./db` require keşində yaddaş bazası ilə əvəz olunur. `test-demo.js` bunu iki yolla
sübut edir: (1) real `createClient` casusla əvəz olunur — bir dəfə çağırılsa test düşür;
(2) demo `.env`-i olan qovluqdan ayrıca prosesdə işə salınır, `.env`-dəki `SUPABASE_URL` yerli
«tələ» serverinə baxır — bir sorğu gəlsə test düşür.

**Nümunə data** (bütün adlar uydurmadır): 2 filial (Mərkəz, Sahil), 10 işçi, 4 vəzifə və maaş
dərəcələri, son 30 günün cədvəli (istirahət günləri ilə) və davamiyyəti (bəzi gecikmələr və onlardan
doğan avtomatik cərimə/töhmətlər), 2 təsdiqlənmiş + 1 gözləyən izin, gec gəliş icazələri, avanslar,
menecer cərimələri, çeklist jurnalı, imtahan sualları və nəticələri, treninq materialları, ops
yoxlamaları və problemləri, məhsul itkisi, elanlar. Tarixlər **bu günə nisbətən** qurulur
(`TZ=Asia/Baku`, məntiqi gün sərhədi nəzərə alınır) — demo hansı gün açılsa dolu görünür.

### Demoda nə işləyir, nə fərqlidir

- **Hamısı işləyir:** admin, menecer, çeklist, icraçı, treninq, ops, işçi kartı, imtahan, maaş hesabatı,
  kiosk. Müştəri istədiyini dəyişə bilər — yenidən işə salanda hər şey ilkin vəziyyətə qayıdır.
- **WiFi yoxlaması bloklamır** (`WIFI_ENFORCE=false`). Filialların IP-si `127.0.0.1`-dir; başqa IP-dən
  gələn giriş buraxılır və yalnız loga yazılır.
- **Push və Telegram söndürülüb** (VAPID açarı yoxdur, Telegram parametri boşdur).
- **Ops fotoları** yaddaşda saxlanılır və `/demo-photos/...` altında verilir.
- **Kiosk cihazı təsdiq tələb edir — qəsdən.** Kiosk səhifəsi cihaz ID-sini hər brauzerdə təsadüfi
  yaradır, ona görə əvvəlcədən yazılmış cihaz işləməz. Avtomatik təsdiq əvəzinə real axın saxlanılıb:
  kiosku açın → «Admin təsdiqi gözlənilir» → Admin → **Cihazlar** → filial seçib təsdiqləyin.
  Bu iki klikdir və müştəriyə «yad cihaz sistemə öz-özünə qoşula bilməz» qorumasını göstərir.
  Demo kodu da istehsaldakının eynisi qalır.
- **İşçi kartı ilk açıldığı brauzerə bağlanır** (real qayda). Eyni kartı sonra telefonda açsanız
  «başqa cihazda qeydiyyatlıdır» görünür: Admin → İşçilər → narıncı telefon düyməsi («telefon kilidini sıfırla»), ya da telefonda başqa
  işçinin kartını açın.
- **Canlı vəziyyət real saata baxır:** gecə açsanız «işdə 0 nəfər» görünür — bu düzgündür.
- ⚠️ **İkonlar, şrift və QR kitabxanaları CDN-dən yüklənir** (cdnjs, unpkg, Google Fonts). Tam
  internetsiz görüşdən əvvəl hər paneli **bir dəfə internetlə** açın — brauzer onları keşləyir.
  Keşsiz internetsiz açılışda ikonlar görünməz, kiosk QR-ı və işçi kartının kamerası işləməz.
  (Bu faylları layihəyə daxil etmək ayrıca iş kimi təklif olunub.)

## 2-ci mərhələ: müştərinin öz telefonunda sınaq

QR oxuma, kamera, PWA quraşdırması və bildirişlər brauzerdə yalnız HTTPS ünvanda işləyir.
`localhost` müştərinin telefonu üçün HTTPS deyil. Həll: Cloudflare Quick Tunnel.

- Müvəqqəti `https://....trycloudflare.com` ünvanı verir. Nə Cloudflare hesabı, nə də domen lazımdır.
- Ctrl-C basanda ünvan yox olur: görüş bitəndə demo da bağlanır.
- **Yalnız demo üçündür.** Cloudflare bu pulsuz tunellərin işləmə müddətinə zəmanət vermir.

### Bir dəfəlik hazırlıq

`cloudflared` quraşdırın (hesab lazım deyil):

| Sistem | Əmr |
|---|---|
| macOS | `brew install cloudflared` |
| Windows | `winget install --id Cloudflare.cloudflared` |
| Linux | [Cloudflare yükləmə səhifəsi](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) (`.deb`/`.rpm`) |

Yoxlamaq: `cloudflared --version`.

### Görüşdə — bir əmr

```bash
npm run demo:tunnel
```

Demo qalxır, tunel açılır və konsolda belə bir blok çıxır:

```
📱  TELEFONDA AÇIN:
    https://<təsadüfi-sözlər>.trycloudflare.com/demo
```

Bu linki telefona göndərin (və ya mesajla/QR ilə paylaşın). `/demo` səhifəsində bütün panellər
düymə şəklindədir — uzun açarları yazmaq lazım deyil.

Əl ilə eyni şey (iki terminal):

```bash
npm run demo
cloudflared tunnel --url http://localhost:3000
```

və cloudflared-in çap etdiyi `https://….trycloudflare.com` ünvanının sonuna `/demo` əlavə edin.

### Ən yaxşı ssenari (kiosk + telefon)

1. **Noutbukda** kiosku açın: `/demo` → «Kiosk». «Admin təsdiqi gözlənilir» görünəcək.
2. **Noutbukda** admin panelini açın → Menyu → **Cihazlar** → yeni cihazı filiala (məs. Mərkəz)
   təsdiqləyin. Kiosk ekranında «Yenidən yoxla» → QR kodu görünür.
3. **Müştərinin telefonunda** `/demo` → həmin filialın işçisinin kartını açın (məs. «Aysel — Mərkəz»).
   Kamera icazəsi verin və kiosk ekranındakı QR-ı oxudun → giriş qeyd olunur.
4. **Noutbukda** admin → Canlı Monitor / menecer paneli → Canlı → işçi «işdədir» görünür.

### Bilmək lazım olanlar

- **WiFi:** telefon tuneldən öz IP-si ilə gəlir — demoda bu bloklanmır (`WIFI_ENFORCE=false`).
- **İşçi kartı bir cihaza bağlanır.** Kartı əvvəl noutbukda açmısınızsa, telefonda başqa işçinin
  kartını açın və ya Admin → İşçilər → narıncı telefon düyməsi ilə kilidi sıfırlayın. Hər müştəri telefonuna ayrı işçi verin.
- **Kiosk və işçi eyni filialdan olmalıdır** (real qayda: Mərkəz kioskunda Sahil işçisi qeyd olunmur).
- **Push bildirişləri demoda yoxdur** (VAPID açarı qəsdən verilmir). PWA quraşdırması («Ana ekrana
  əlavə et») HTTPS sayəsində işləyir.
- **Təhlükəsizlik:** `/demo` səhifəsi bütün açarları göstərir və ünvanı bilən hər kəs onu aça bilər.
  Data uydurmadır və yalnız yaddaşdadır, amma tuneli yalnız görüş müddətində açıq saxlayın.
- Telefonda tunel ilə hər sorğu internetdən keçir — noutbuk internetə qoşulu olmalıdır.

Xərc: 0.

## 3-cü mərhələ: müştəri razılaşdı

- Eyni kod Render-də işə düşür (bax `RENDER.md`, PR #6).
- Müştəri üçün ayrıca tenant açılır. Demo məlumatları real bazaya düşmür, çünki demo ayrı,
  yaddaşdakı bazada işləyir.
- Ünvan əvvəlcə pulsuz `xxx.onrender.com` olur.
- **Domen yalnız müştəri ödəməyə başlayandan sonra alınır** və sonradan qoşulur.

| Mərhələ | Xərc |
|---|---|
| Noutbukda demo | 0 |
| Telefonda sınaq (tunel) | 0 |
| İlk müştəri: Render Free + Supabase Free, `onrender.com` ünvanı | 0 |
| Müştəri ödəyəndən sonra: domen + yatmayan plan | Bu xərci müştərinin abunəsi ödəyir |

---

_Qeyd: 10 dekabr 2026. Demo rejimi ayrıca branch-da qurulacaq və Pull Request ilə əlavə olunacaq._
_12 dekabr 2026: 1-ci mərhələ və 2-ci mərhələnin təlimatı `feat/demo-rejimi` branch-ında quruldu._
