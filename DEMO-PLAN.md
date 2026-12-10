# Demo rejimi — plan (hələ qurulmayıb)

**Məqsəd:** məhsulu müştəriyə əvvəlcə sayt və domen olmadan göstərmək. Müştəri razılaşıb bəyənsə,
eyni şeyi sayt kimi aktiv etmək. Satış alınmasa, domenə və hostinqə boşuna pul xərclənmir.

Eyni kod hər üç mərhələdə işləyir. Ayrıca "demo versiya" və ya "sayt versiyası" yazılmır.

---

## 1-ci mərhələ: noutbukda, tam internetsiz demo

- [ ] `npm run demo` əmri
- [ ] Supabase əvəzinə yaddaşdakı baza: `test-fakedb.js` üzərində
- [ ] Hazır nümunə məlumatlar: "Nümunə Kafe", 2 filial, ~10 işçi, bir aylıq davamiyyət,
      maaş, checklist və imtahan nəticələri
- [ ] Hər işə salınanda təmiz vəziyyətə qayıdır. Müştəri nəyisə pozsa da problem olmur.
- [ ] Demoda WiFi yoxlaması və push bildirişləri söndürülür, çünki onlara real filial
      şəbəkəsi və VAPID açarları lazımdır
- [ ] Açılışda bütün panel linklərini (admin, menecer, işçi, kiosk) konsola yazır
- [ ] Testlər

Müştərinin yanına noutbukla gedib bütün panelləri canlı göstərirsən. Xərc: 0.

## 2-ci mərhələ: müştərinin öz telefonunda sınaq

QR oxuma, kamera, PWA quraşdırması və bildirişlər brauzerdə yalnız HTTPS ünvanda işləyir.
`localhost` müştərinin telefonu üçün HTTPS deyil. Həll: Cloudflare Quick Tunnel.

```bash
npm run demo
cloudflared tunnel --url http://localhost:3000
```

- Müvəqqəti `https://....trycloudflare.com` ünvanı verir. Nə Cloudflare hesabı, nə də domen lazımdır.
- Ctrl-C basanda ünvan yox olur: görüş bitəndə demo da bağlanır.
- **Yalnız demo üçündür.** Cloudflare bu pulsuz tunellərin işləmə müddətinə zəmanət vermir.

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
