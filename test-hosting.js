'use strict';
// ══════════════════════════════════════════════════════════════════════════
//  HOSTİNQ — TESTLƏR  (/healthz, /debug/ip, CLIENT_IP_HEADER)
// ══════════════════════════════════════════════════════════════════════════
//  Bu testlərin cavab verdiyi sual: "Render-ə köçəndə server filialın real
//  IP-sini düzgün görəcəkmi və saxta başlıqla aldadıla bilərmi?"
//
//  `CLIENT_IP_HEADER` və `TRUST_PROXY` modul yüklənəndə oxunur, ona görə hər
//  konfiqurasiya AYRI prosesdə yoxlanılır: əsas proses özünü fərqli env ilə
//  "işçi" rejimində işə salır, işçi serveri təsadüfi portda qaldırır, real
//  HTTP sorğuları atır və nəticəni JSON kimi qaytarır.
//
//      node test-hosting.js
// ══════════════════════════════════════════════════════════════════════════

const { spawnSync } = require('child_process');

// ── İŞÇİ REJİMİ ───────────────────────────────────────────────────────────
if (process.env.__HOSTING_WORKER === '1') {
  process.env.TZ = process.env.TZ || 'Asia/Baku';
  process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'http://test.local';
  process.env.SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || 'test';
  require('./test-fakedb').install();
  const http = require('http');
  const { app } = require('./server');           // port tutmur (require.main)

  const get = (port, path, headers) => new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path, headers }, (res) => {
      let body = '';
      res.on('data', c => { body += c; });
      res.on('end', () => {
        let json = null; try { json = JSON.parse(body); } catch (_) {}
        resolve({ status: res.statusCode, json, cache: res.headers['cache-control'] || '' });
      });
    }).on('error', reject);
  });

  const reqs = JSON.parse(process.env.__HOSTING_REQS || '[]');
  const srv = app.listen(0, '127.0.0.1', async () => {
    const port = srv.address().port;
    const out = [];
    try {
      for (const r of reqs) out.push(await get(port, r.path, r.headers || {}));
      process.stdout.write('@@RESULT@@' + JSON.stringify(out));
    } catch (e) {
      process.stdout.write('@@RESULT@@' + JSON.stringify({ error: e.message }));
    }
    srv.close(() => process.exit(0));
  });
  return;
}

// ── ƏSAS PROSES ───────────────────────────────────────────────────────────
let pass = 0, fail = 0;
function ok(cond, label, detail) {
  if (cond) { pass++; console.log(`  ✓ ${label}`); }
  else      { fail++; console.log(`  ✗ ${label}${detail ? '\n      → ' + detail : ''}`); }
}
const section = (t) => console.log(`\n── ${t} ${'─'.repeat(Math.max(0, 52 - t.length))}`);

// Verilən env ilə işçini işə sal, sorğuların cavablarını qaytar.
function run(env, reqs) {
  const clean = { ...process.env };
  for (const k of ['CLIENT_IP_HEADER', 'TRUST_PROXY', 'IP_DEBUG']) delete clean[k];
  const r = spawnSync(process.execPath, [__filename], {
    env: { ...clean, ...env, __HOSTING_WORKER: '1', __HOSTING_REQS: JSON.stringify(reqs) },
    encoding: 'utf8',
    timeout: 20000,
  });
  const m = String(r.stdout || '').split('@@RESULT@@')[1];
  if (!m) throw new Error('İşçi nəticə qaytarmadı:\n' + (r.stderr || r.stdout || ''));
  return JSON.parse(m);
}

const SPOOF = '6.6.6.6';                 // müştərinin özünün yazdığı "saxta" IP
const EDGE  = '5.5.5.5';                 // proksinin sona əlavə etdiyi dəyər

// ── 1. /healthz ──────────────────────────────────────────────────────────
section('/healthz');
{
  const [h] = run({}, [{ path: '/healthz' }]);
  const pkg = require('./package.json');
  ok(h.status === 200, '200 qaytarır', `status=${h.status}`);
  ok(h.json && h.json.ok === true, '{ ok: true } cavabı');
  ok(h.json && h.json.version === pkg.version, 'versiya package.json-dan gəlir');
  ok(/no-store/.test(h.cache), 'keşlənmir (Cache-Control: no-store)');
}

// ── 2. /debug/ip defolt BAĞLIDIR ─────────────────────────────────────────
section('/debug/ip — defolt bağlı');
{
  const [a, b] = run({}, [{ path: '/debug/ip' }, { path: '/debug/ip' }]);
  ok(a.status === 404, 'IP_DEBUG yoxdursa 404', `status=${a.status}`);
  const [c] = run({ IP_DEBUG: 'false' }, [{ path: '/debug/ip' }]);
  ok(c.status === 404, 'IP_DEBUG=false olsa da 404');
  const [d] = run({ IP_DEBUG: 'yes' }, [{ path: '/debug/ip' }]);
  ok(d.status === 404, 'yalnız dəqiq "true" açır ("yes" açmır)');
  ok(b.json === null, 'bağlı ikən JSON (başlıq məlumatı) qaytarmır');
}

// ── 3. Köhnə davranış dəyişməyib (TRUST_PROXY=1, başlıq yoxdur) ──────────
section('Defolt: trust proxy = 1 (Railway davranışı)');
{
  const [r] = run({ IP_DEBUG: 'true' }, [{
    path: '/debug/ip',
    headers: { 'X-Forwarded-For': `${SPOOF}, ${EDGE}` },
  }]);
  const j = r.json || {};
  ok(r.status === 200, 'IP_DEBUG=true ilə açılır');
  ok(j.trustProxy === 1, 'TRUST_PROXY defoltu 1-dir');
  ok(j.clientIpHeader === null, 'CLIENT_IP_HEADER defolt boşdur');
  ok(j.resolved === EDGE, 'ən sağdakı (proksinin yazdığı) IP götürülür, saxta deyil',
     `resolved=${j.resolved}`);
  ok(j.trustProxyCandidates && j.trustProxyCandidates[1] === EDGE &&
     j.trustProxyCandidates[2] === SPOOF,
     'namizədlər: 1 hop → proksi dəyəri, 2 hop → (bu halda) saxta dəyər');
  ok(j.headers && j.headers['x-forwarded-for'] === `${SPOOF}, ${EDGE}`, 'xam X-Forwarded-For göstərilir');
  ok(/no-store/.test(r.cache), 'diaqnostika keşlənmir');
}

// ── 4. CLIENT_IP_HEADER ──────────────────────────────────────────────────
section('CLIENT_IP_HEADER=cf-connecting-ip');
{
  const [withHdr, without, multi] = run(
    { IP_DEBUG: 'true', CLIENT_IP_HEADER: 'CF-Connecting-IP' },   // böyük hərf də qəbul olunur
    [
      { path: '/debug/ip', headers: { 'CF-Connecting-IP': '7.7.7.7', 'X-Forwarded-For': `${SPOOF}, ${EDGE}` } },
      { path: '/debug/ip', headers: { 'X-Forwarded-For': `${SPOOF}, ${EDGE}` } },
      { path: '/debug/ip', headers: { 'CF-Connecting-IP': ' ::ffff:8.8.4.4 , 9.9.9.9' } },
    ]);
  ok(withHdr.json.clientIpHeader === 'cf-connecting-ip', 'başlıq adı kiçik hərfə salınır');
  ok(withHdr.json.resolved === '7.7.7.7', 'IP başlıqdan oxunur, X-Forwarded-For nəzərə alınmır',
     `resolved=${withHdr.json.resolved}`);
  ok(without.json.resolved === EDGE, 'başlıq gəlməsə trust proxy-yə düşür (saxta dəyərə yox)',
     `resolved=${without.json.resolved}`);
  ok(multi.json.resolved === '8.8.4.4', 'vergüllü dəyərdə birinci götürülür və ::ffff: təmizlənir',
     `resolved=${multi.json.resolved}`);
}

section('CLIENT_IP_HEADER — yanlış dəyər');
{
  const [r] = run({ IP_DEBUG: 'true', CLIENT_IP_HEADER: 'x-ip; drop table' }, [{
    path: '/debug/ip',
    headers: { 'X-Forwarded-For': `${SPOOF}, ${EDGE}` },
  }]);
  ok(r.json.clientIpHeader === null, 'yanlış başlıq adı rədd edilir');
  ok(r.json.resolved === EDGE, 'bu halda köhnə davranış qalır');
}

// ── 5. Render konfiqurasiyası ────────────────────────────────────────────
section('render.yaml / package.json');
{
  const fs = require('fs');
  const y = fs.readFileSync(require('path').join(__dirname, 'render.yaml'), 'utf8');
  ok(/healthCheckPath:\s*\/healthz/.test(y), 'health check /healthz-ə baxır');
  ok(/startCommand:\s*node server\.js/.test(y), 'start əmri node server.js');
  ok(/plan:\s*free/.test(y), 'pulsuz plan');
  // Sirlər faylda dəyər kimi YAZILMAMALIDIR — yalnız `sync: false`.
  for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'PLATFORM_KEY', 'VAPID_PRIVATE_KEY']) {
    const re = new RegExp(`key:\\s*${k}\\s*\\n\\s*sync:\\s*false`);
    ok(re.test(y), `${k} faylda saxlanmır (sync: false)`);
  }
  const pkg = require('./package.json');
  ok(pkg.engines && /^22/.test(pkg.engines.node), 'Node versiyası 22.x kimi sabitlənib');
}

console.log('\n══════════════════════════════════════════');
console.log(`NƏTİCƏ: ${pass} keçdi, ${fail} uğursuz`);
if (fail) process.exit(1);
