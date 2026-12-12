'use strict';
// ══════════════════════════════════════════════════════════════════════════
//  DEMO REJİMİ  —  `npm run demo`
// ══════════════════════════════════════════════════════════════════════════
//  Məhsulu müştəriyə internetsiz, saytsız, real bazasız göstərmək üçün.
//  Plan: DEMO-PLAN.md (1-ci və 2-ci mərhələ).
//
//  NİYƏ AYRICA GİRİŞ NÖQTƏSİ (server.js-ə bayraq əlavə etmək yerinə)
//  ──────────────────────────────────────────────────────────────────
//  `server.js` artıq `{ API, app }` ixrac edir və yalnız birbaşa işə
//  salınanda dinləyir. Demo onu OLDUĞU KİMİ yükləyir — yəni müştəriyə
//  göstərilən kod istehsaldakı kodun eynisidir, «demo versiya» yoxdur.
//  server.js-in başlanğıc blokuna da toxunulmur (başqa PR-lar onu dəyişir).
//
//  ⚠️ ƏN VACİB QAYDA: DEMO REAL BAZAYA HEÇ VAXT QOŞULMUR.
//  Aşağıdakı addımların SIRASI bunun təminatıdır:
//    1. `.env` oxunmur (dotenv söndürülür) — orada real SUPABASE_* olsa belə.
//    2. `./db` require keşində yaddaş bazası ilə əvəz olunur — bu, `tenant.js`,
//       `tdb.js`, `utils.js`, `server.js` yüklənməzdən ƏVVƏL olmalıdır, çünki
//       onlar `require('./db')`-ni yükləndikləri anda bir dəfə çağırırlar.
//    3. Yalnız bundan sonra server kodu yüklənir.
//  `test-demo.js` bunu sübut edir: real `createClient` çağırılsa test düşür.
//
//  Hər işə salınma TƏMİZ başlayır: baza yalnız prosesin yaddaşındadır, diskə
//  heç nə yazılmır. Müştəri nəyisə silsə/pozsa — Ctrl-C və yenidən `npm run demo`.
// ══════════════════════════════════════════════════════════════════════════

// ── 0) Saat qurşağı ────────────────────────────────────────────────────
//  Nümunə data «bu günə nisbətən» yaradılır və gecikmə/gün sərhədi məntiqi
//  yerli saata güvənir. Noutbuk başqa qurşaqda olsa da demo Bakı vaxtı ilə
//  işləsin — istənilən Date əməliyyatından ƏVVƏL qoyulmalıdır.
process.env.TZ = 'Asia/Baku';


// ── 1) `.env`-i tamamilə söndür ────────────────────────────────────────
//  `db.js`, `utils.js`, `server.js` hər biri `require('dotenv').config()`
//  çağırır. dotenv mövcud dəyişəni ÜSTƏLƏMİR, amma SİLİNMİŞ dəyişəni
//  yenidən yazar — yəni `delete process.env.VAPID_PUBLIC_KEY` kifayət etməz,
//  növbəti `config()` onu `.env`-dən geri gətirərdi. Ona görə dotenv-in özü
//  heç nə etməyən versiya ilə əvəz olunur: demo `.env`-dən asılı deyil.
(function disableDotenv() {
  const p = require.resolve('dotenv');
  const noop = () => ({ parsed: {} });
  require.cache[p] = {
    id: p, filename: p, loaded: true,
    exports: { config: noop, configDotenv: noop, parse: () => ({}), populate: () => ({}) },
  };
})();

// Demo üçün məcburi mühit. Qabıqdan (shell) gələn dəyərlər də ÜSTƏLƏNİR —
// bunlar seçim deyil, demonun təhlükəsizliyidir.
const DEMO_ENV = {
  // Real ünvan yox — hər ehtimala qarşı: nəsə səhvən real klient qursa belə
  // heç yerə qoşula bilməsin (`.invalid` DNS-də heç vaxt həll olunmur).
  SUPABASE_URL:         'http://demo.invalid',
  SUPABASE_SERVICE_KEY: 'demo-no-real-db',
  // Push: VAPID açarı yoxdursa server push-u özü söndürür (server.js başı).
  VAPID_PUBLIC_KEY:  '',
  VAPID_PRIVATE_KEY: '',
  VAPID_EMAIL:       '',
  // WiFi: tunel ilə telefonda `req.ip` telefonun real IP-sidir, filialın
  // qeydə alınmış IP-si ilə heç vaxt üst-üstə düşməz. `false` → uyğunsuzluq
  // BLOKLAMIR, yalnız loga yazılır. (Filialın `wifi_ips`-i BOŞ olsa
  // `checkWifiIp` bu bayraqdan asılı olmayaraq rədd edir — ona görə nümunə
  // filiallara `127.0.0.1` yazılır, bax demo-seed.js.)
  WIFI_ENFORCE: 'false',
  // Platforma paneli (bütün müştərilər) demoda göstərilmir.
  PLATFORM_KEY: '',
};
Object.assign(process.env, DEMO_ENV);

// ── 2) Yaddaş bazası — server kodundan ƏVVƏL ──────────────────────────
const fake = require('./test-fakedb').install();
require('./demo-store').extend(fake);

// ── 3) Yalnız indi server kodu ────────────────────────────────────────
const T        = require('./tenant');
const U        = require('./utils');
const platform = require('./platform');
const { API, app } = require('./server');
const { seedDemo } = require('./demo-seed');

// Qoruyucu: kimsə sıranı dəyişsə (məs. yuxarıda `./server`-i əvvəl require
// etsə) `./db` real klient olardı. Səssiz davam etmək əvəzinə DAYAN.
if (require('./db') !== fake.sb || require('./tdb').raw !== fake.sb) {
  throw new Error('DEMO: ./db yaddaş bazası deyil — real bazaya qoşulma riski. Dayandırıldı.');
}

const { htmlEscape } = require('./tpl');

// ── Panel linkləri ─────────────────────────────────────────────────────
//  Nisbi yollar — eyni siyahı həm konsolda (localhost ilə), həm də `/demo`
//  səhifəsində (tunel ünvanı ilə) işləyir.
function buildLinks(info) {
  const k = info.keys;
  const links = [
    { group: 'İdarəetmə', label: 'Admin paneli',            path: `/admin?key=${k.admin}` },
  ];
  for (const [dept, key] of Object.entries(k.branches)) {
    links.push({ group: 'İdarəetmə', label: `Menecer — ${dept}`, path: `/manager?key=${key}` });
  }
  for (const [dept, key] of Object.entries(k.branches)) {
    links.push({ group: 'İdarəetmə', label: `Çeklist — ${dept}`, path: `/checklist?key=${key}` });
  }
  links.push(
    { group: 'İdarəetmə', label: 'İcraçı paneli',          path: `/icraci?key=${k.exec}` },
    { group: 'İdarəetmə', label: 'Treninq meneceri',       path: `/trainer?key=${k.trainer}` },
    { group: 'İdarəetmə', label: 'Əməliyyat meneceri (ops)', path: `/ops?key=${k.ops}` },
    { group: 'Filial',    label: 'Kiosk (giriş ekranı)',   path: `/scan?t=${info.tenantId}` },
  );
  for (const e of info.showcase) {
    links.push({
      group: 'İşçi', label: `İşçi kartı — ${e.name} (${e.dept})`,
      path: `/mycode?secret=${encodeURIComponent(e.secret)}&name=${encodeURIComponent(e.name)}`,
    });
  }
  const ex = info.showcase[0];
  links.push({ group: 'İşçi', label: `İmtahan — ${ex.name}`, path: `/exam?secret=${encodeURIComponent(ex.secret)}` });
  return links;
}

// `/demo` — bütün linklər bir səhifədə. Telefonda uzun açarı yazmaq mümkün
// deyil; tunel ünvanına `/demo` əlavə edib buradan seçmək kifayətdir.
// ⚠️ Bu səhifə açarları göstərir. Real sistemdə belə səhifə OLMAZ — burada
// məqbuldur, çünki data uydurmadır və proses bağlananda hər şey yox olur.
function demoIndexHtml(links, tenantName) {
  const groups = {};
  for (const l of links) (groups[l.group] = groups[l.group] || []).push(l);
  const sections = Object.entries(groups).map(([g, ls]) => `
    <h2>${htmlEscape(g)}</h2>
    <ul>${ls.map(l => `<li><a href="${htmlEscape(l.path)}">${htmlEscape(l.label)}</a></li>`).join('')}</ul>`).join('');
  return `<!doctype html><html lang="az"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Demo — ${htmlEscape(tenantName)}</title>
<style>
  body{font-family:system-ui,-apple-system,sans-serif;background:#f1f5f9;color:#0f172a;margin:0;padding:16px}
  main{max-width:560px;margin:0 auto}
  h1{font-size:1.3rem;margin:.2rem 0}
  .note{background:#fef9c3;border:1px solid #fde047;border-radius:10px;padding:10px 12px;font-size:.88rem;margin:12px 0}
  h2{font-size:.8rem;text-transform:uppercase;letter-spacing:.06em;color:#64748b;margin:18px 0 6px}
  ul{list-style:none;margin:0;padding:0;display:grid;gap:8px}
  a{display:block;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;
    color:#4338ca;text-decoration:none;font-weight:600}
  a:active{background:#eef2ff}
</style></head><body><main>
<h1>${htmlEscape(tenantName)} — demo</h1>
<div class="note">Bu, nümunə datadır və yalnız yaddaşda yaşayır. Server yenidən işə salınanda hər şey ilkin vəziyyətə qayıdır.</div>
${sections}
</main></body></html>`;
}

// ── Başlat ─────────────────────────────────────────────────────────────
//  `opts.port` — 0 verilsə boş port seçilir (testlər üçün).
//  `opts.quiet` — konsola link çap etmə.
async function start(opts = {}) {
  // `PORT=0` qəsdən dəstəklənir (boş port) — `|| 3000` onu udardı.
  const envPort = process.env.PORT;
  const port = opts.port !== undefined ? opts.port
    : (envPort !== undefined && envPort !== '' && Number.isFinite(Number(envPort)) ? Number(envPort) : 3000);

  const info = await seedDemo({ T, U, API, platform, fake });
  await T.loadAll();

  const links = buildLinks(info);
  app.get('/demo', (_req, res) => res.type('html').send(demoIndexHtml(links, info.tenantName)));
  // Ops fotoları yaddaşdadır (demo-store.js) — buradan verilir.
  app.get(/^\/demo-photos\/(.+)$/, (req, res) => {
    const f = fake.photos.get(req.params[0]);
    if (!f) return res.status(404).end();
    res.type(f.contentType || 'image/jpeg').send(f.buf);
  });

  const server = await new Promise((resolve, reject) => {
    const s = app.listen(port, () => resolve(s));
    s.on('error', reject);
  });
  const realPort = server.address().port;
  const base = `http://localhost:${realPort}`;

  if (!opts.quiet) {
    const pad = Math.max(...links.map(l => l.label.length)) + 2;
    console.log('\n══════════════════════════════════════════════════════════════');
    console.log(`  🎬  DEMO REJİMİ — «${info.tenantName}»`);
    console.log('  Baza: YADDAŞDA (real Supabase-ə qoşulmur) · .env oxunmur');
    console.log('  WiFi yoxlaması: bloklamır · Push: söndürülüb · Telegram: söndürülüb');
    console.log('  Yenidən işə salanda hər şey ilkin vəziyyətə qayıdır.');
    console.log('══════════════════════════════════════════════════════════════\n');
    let g = '';
    for (const l of links) {
      if (l.group !== g) { g = l.group; console.log(`  ── ${g}`); }
      console.log(`   ${l.label.padEnd(pad)} ${base}${l.path}`);
    }
    console.log(`\n  📱  Hamısı bir səhifədə: ${base}/demo`);
    console.log('      Telefonda sınaq: DEMO-PLAN.md → 2-ci mərhələ (cloudflared tunel).');
    console.log('  ℹ️   Kiosku ilk dəfə açanda cihaz «təsdiq gözləyir» görünəcək —');
    console.log('      Admin → Cihazlar bölməsindən təsdiqləyin (real axının eynisi).\n');
  }

  return { server, port: realPort, base, links, info, fake, API, T };
}

module.exports = { start, DEMO_ENV };

if (require.main === module) {
  start().catch((e) => {
    console.error('❌  Demo başlamadı:', e.stack || e.message);
    process.exit(1);
  });
}
