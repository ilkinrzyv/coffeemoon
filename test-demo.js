'use strict';
// ══════════════════════════════════════════════════════════════════════════
//  DEMO REJİMİNİN TESTİ  —  node test-demo.js
// ══════════════════════════════════════════════════════════════════════════
//  Ən vacib iddia: DEMO REAL BAZAYA HEÇ VAXT QOŞULMUR — hətta mühitdə/.env-də
//  real SUPABASE_* olsa belə. İki müstəqil yolla yoxlanılır:
//
//   A) Eyni prosesdə: `@supabase/supabase-js` require keşində CASUS ilə
//      əvəz olunur və mühitə «real» görünən dəyərlər yazılır. Sonra demo
//      yüklənir. `createClient` BİR DƏFƏ belə çağırılsa test düşür.
//      (Demo `./db`-ni server kodundan SONRA əvəz etsəydi, `db.js` yüklənib
//      `createClient`-i çağırardı — bu test məhz o səhvi tutur.)
//
//   B) Ayrı prosesdə, `.env` faylı olan qovluqdan: `.env`-də SUPABASE_URL
//      yerli «tələ» serverinə baxır. Tələyə bir sorğu belə gəlsə test düşür.
//      Həmçinin `.env`-dəki VAPID/PLATFORM_KEY demoya sızmamalıdır.
//
//  Qalanı: nümunə data dolu və ardıcıldır, hər panel linki açılır, panellərin
//  açılışda çağırdığı əsas API-lər işləyir, kiosk → işçi girişi uçdan-uca
//  keçir (WiFi bloklamır), ops foto yükləmə sınmır, diskə heç nə yazılmır.
// ══════════════════════════════════════════════════════════════════════════

const path  = require('path');
const fs    = require('fs');
const os    = require('os');
const http  = require('http');
const { spawn } = require('child_process');

let pass = 0, fail = 0;
function check(ok, label, extra) {
  if (ok) { pass++; console.log('  ✓ ' + label); }
  else    { fail++; console.log('  ✗ ' + label + (extra !== undefined ? '  → ' + JSON.stringify(extra).slice(0, 300) : '')); }
}
const section = (t) => console.log('\n── ' + t + ' ' + '─'.repeat(Math.max(0, 60 - t.length)));

// ── Casus: real Supabase klienti ──────────────────────────────────────────
//  DEMO-dan ƏVVƏL quraşdırılır. Real paket yüklənmir — yalnız çağırış sayılır.
const spy = { calls: 0 };
{
  const p = require.resolve('@supabase/supabase-js');
  require.cache[p] = {
    id: p, filename: p, loaded: true,
    exports: { createClient: (...a) => { spy.calls++; spy.lastUrl = a[0]; return { from() { throw new Error('REAL DB'); } }; } },
  };
}
// Mühit «real» quraşdırma kimi görünür — demo bunları ÜSTƏLƏMƏLİDİR.
process.env.SUPABASE_URL         = 'https://real-project.supabase.co';
process.env.SUPABASE_SERVICE_KEY = 'real-service-key';
process.env.VAPID_PUBLIC_KEY     = 'REAL-VAPID-PUBLIC';
process.env.VAPID_PRIVATE_KEY    = 'REAL-VAPID-PRIVATE';
process.env.WIFI_ENFORCE         = 'true';
process.env.PLATFORM_KEY         = 'REAL-PLATFORM-KEY';

// Repo kökündəki faylların «barmaq izi» — demo diskə yazmamalıdır.
const ROOT = __dirname;
const snapshot = () => fs.readdirSync(ROOT).filter(f => f !== 'node_modules' && f !== '.git')
  .map(f => { const st = fs.statSync(path.join(ROOT, f)); return `${f}|${st.size}|${st.mtimeMs}`; }).sort().join('\n');
const before = snapshot();

// HTTP köməkçiləri
function request(base, method, p, { body, headers } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(base + p);
    const data = body !== undefined ? Buffer.from(JSON.stringify(body)) : null;
    const req = http.request({ hostname: u.hostname, port: u.port, path: u.pathname + u.search, method,
      headers: { ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}), ...(headers || {}) } },
      (res) => { const ch = []; res.on('data', c => ch.push(c)); res.on('end', () => resolve({ status: res.statusCode, buf: Buffer.concat(ch), text: Buffer.concat(ch).toString('utf8') })); });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

(async () => {
  // ════════════════════════════════════════════════════════════════════
  section('A) Real baza — eyni proses, casus ilə');
  let demo, d;
  try {
    demo = require('./demo');
    d = await demo.start({ port: 0, quiet: true });
  } catch (e) {
    check(false, 'demo başladı', e.message);
  }
  check(spy.calls === 0, 'real `createClient` HEÇ VAXT çağırılmadı', { calls: spy.calls, url: spy.lastUrl });
  if (!d) return finish();

  const fake = d.fake;
  check(require('./db') === fake.sb, '`./db` yaddaş bazasıdır');
  check(require('./tdb').raw === fake.sb, '`tdb.raw` yaddaş bazasıdır');
  check(process.env.SUPABASE_URL === 'http://demo.invalid', 'SUPABASE_URL demo üçün zərərsizləşdirilib');
  check(require('./utils').WIFI_ENFORCE === false, 'WIFI_ENFORCE söndürülüb (mühitdə `true` olsa belə)');
  const vk = await request(d.base, 'GET', '/vapid-public-key');
  check(JSON.parse(vk.text).publicKey === '', 'push söndürülüb: VAPID açarı verilmir', vk.text);
  const pf = await request(d.base, 'GET', '/platform?key=REAL-PLATFORM-KEY');
  check(pf.status === 403, 'platforma paneli demoda bağlıdır (PLATFORM_KEY sızmır)', pf.status);

  // ════════════════════════════════════════════════════════════════════
  section('Nümunə data');
  const S = fake.store;
  const T = d.T, U = require('./utils');
  const tid = d.info.tenantId;
  check((S.tenants || []).length === 1 && S.tenants[0].name === 'Nümunə Kafe', '«Nümunə Kafe» müştərisi var');
  check((S.branches || []).length === 2, '2 filial');
  check((S.employees || []).length === 10, '10 işçi', (S.employees || []).length);
  check((S.branches || []).every(b => String(b.wifi_ips || '').trim() !== ''),
        'filialların wifi_ips-i BOŞ deyil (boş olsa checkWifiIp bayraqdan asılı olmayaraq rədd edir)');

  await T.run({ tenantId: tid, role: 'admin', branchId: null }, async () => {
    const now = new Date();
    const today = U.getLogicalYMD(now);
    const att = S.attendance || [];
    const days = new Set(att.map(r => U.getLogicalYMD(new Date(r.timestamp))));
    const minus = (n) => { const x = new Date(`${today}T12:00:00`); x.setDate(x.getDate() - n); return U.toYMD(x); };
    check(days.size >= 25, `davamiyyət ən azı 25 fərqli gündə (${days.size})`);
    check([...days].every(x => x >= minus(31) && x <= today), 'davamiyyət son bir ay içindədir — gələcəkdə qeyd yoxdur');
    check(att.every(r => new Date(r.timestamp) <= now), 'heç bir qeyd «indidən» sonra deyil');
    check(days.has(minus(1)) || days.has(minus(2)), 'son günlərdə də qeyd var (demo hansı gün açılsa dolu görünür)');

    // Gecikmələr və avtomatik cərimələr
    let late = 0;
    for (const r of att.filter(x => x.type === 'GƏLİŞ')) {
      const t = new Date(r.timestamp), m = t.getHours() * 60 + t.getMinutes();
      if (m > U.getLateLimit(r.dept, r.shift_type, m)) late++;
    }
    check(late >= 3, `bəzi gecikmələr var (${late})`);
    check((S.fines || []).length >= 1, `sistem cəriməsi/töhməti var (${(S.fines || []).length})`);

    // Keçmiş günlərdə açıq smen OLMAMALIDIR — yoxsa işçi girişi bloklanar
    const open = await d.API.getOpenShifts(30);
    check(open.blocking === 0, 'girişi bloklayan açıq smen yoxdur', open);

    check((S.izin || []).some(r => r.status === 'approved') && (S.izin || []).some(r => r.status === 'pending'),
          'izinlər: təsdiqlənmiş + gözləyən');
    check((S.cedvel || []).some(r => r.shift_type === 'istirahetsm'), 'cədvəldə istirahət günləri var');
    check((S.avans || []).length >= 2, 'avans qeydləri var');
    check((S.mgr_fines || []).length >= 1, 'menecer cəriməsi var');
    check((S.checklist_items || []).length >= 5 && (S.checklist_logs || []).length > 0, 'çeklist bəndləri və jurnalı var');
    check((S.exam_questions || []).length >= 4 && (S.trainer_exams || []).length >= 3, 'imtahan sualları və nəticələri var');
    check(T.getSetting('EXAM_ACTIVE') === 'true', 'imtahan açıqdır (işçi kartından başlamaq olur)');
    const sal = U.getSalaryConfig();
    check(Object.values(sal.rates || {}).some(v => v > 0), 'maaş dərəcələri doldurulub', sal.rates);
    check((S.employees || []).some(e => e.streak > 5) && (S.employees || []).some(e => e.xp > 0),
          'streak/XP serverin öz funksiyası ilə hesablanıb');

    const ay = new Date(`${today}T12:00:00`);
    const rep = await d.API.getSalaryReport(ay.getFullYear(), ay.getMonth() + 1);
    const prev = new Date(ay); prev.setDate(0);
    const rep2 = await d.API.getSalaryReport(prev.getFullYear(), prev.getMonth() + 1);
    const total = (r) => (r.rows || []).reduce((s, x) => s + (Number(x.gross || x.brut || x.total || x.net || 0)), 0);
    check(((rep.rows || []).length + (rep2.rows || []).length) > 0, 'maaş hesabatında sətirlər var', { cur: (rep.rows || []).length, prev: (rep2.rows || []).length });
    check((rep.rows || []).concat(rep2.rows || []).some(r => JSON.stringify(r).match(/"(maas|salary|gross|brut)"\s*:\s*[1-9]/i)) || total(rep) + total(rep2) > 0,
          'maaş məbləğləri sıfır deyil');
  });

  // ════════════════════════════════════════════════════════════════════
  section('Hər panel linki açılır');
  for (const l of d.links) {
    const r = await request(d.base, 'GET', l.path);
    // Rədd səhifəsi (server.js `denied()`) qırmızı <h2> ilə başlayır. Mətnə görə
    // axtarmaq olmaz: panellərin öz JS-ində «Sistem xətası» sətri var.
    const deniedPage = /^<h2 style="color:#b91c1c/.test(r.text.trim());
    check(r.status === 200 && !deniedPage && /<html/i.test(r.text), `${l.label} → 200`, { status: r.status, head: r.text.slice(0, 120) });
  }
  const idx = await request(d.base, 'GET', '/demo');
  check(idx.status === 200 && d.links.every(l => idx.text.includes(l.path.replace(/&/g, '&amp;'))),
        '/demo səhifəsi bütün linkləri göstərir');

  // ════════════════════════════════════════════════════════════════════
  section('Panellərin açılışda çağırdığı API-lər');
  const k = d.info.keys;
  const emp = d.info.showcase[0];
  const call = async (fn, key, args = [], extraHeaders = {}) => {
    const r = await request(d.base, 'POST', '/api/' + fn, {
      body: { args }, headers: { ...(key ? { 'X-CM-Key': key } : {}), ...extraHeaders } });
    let j = null; try { j = JSON.parse(r.text); } catch (_) {}
    return { status: r.status, j };
  };
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth() + 1;
  const cases = [
    ['getEmployees',         k.admin, [],                        j => Array.isArray(j) && j.length === 10],
    ['getBranches',          k.admin, [],                        j => Array.isArray(j) ? j.length === 2 : !!j],
    ['getScanDevices',       k.admin, [],                        j => Array.isArray(j) && j.length >= 2],
    ['getIzinList',          k.admin, [],                        j => JSON.stringify(j).includes('Xəstəlik')],
    ['getChecklistItems',    k.admin, [],                        j => Array.isArray(j) && j.length >= 5],
    ['getMonthlyReport',     k.admin, [y, m],                    j => !!j],
    ['getAnnouncements',     k.admin, [],                        j => JSON.stringify(j).includes('payız')],
    ['getManagerDashboard',  Object.values(k.branches)[0], [Object.values(k.branches)[0]], j => !!j && !j.error],
    ['getChecklistForBranch',Object.values(k.branches)[0], [Object.values(k.branches)[0]], j => j && j.valid && j.items.length >= 5],
    ['getOnlineEmployees',   k.exec,  [],                        j => Array.isArray(j)],
    ['getMgrFinesForAdmin',  k.exec,  [],                        j => !!j],
    ['getExamQuestions',     k.trainer, [],                      j => Array.isArray(j) && j.length >= 4],
    ['getTrainerMaterials',  k.trainer, [k.trainer],             j => JSON.stringify(j).includes('Espresso')],
    ['getOpsBootstrap',      k.ops,   [k.ops],                   j => !!j && !j.error],
    ['getDashboardData',     emp.secret, [emp.secret],           j => j && j.dept === emp.dept && (j.weekSchedule || []).length === 7],
    ['getMyFines',           emp.secret, [emp.secret],           j => !!j],
    ['getExamStatus',        emp.secret, [emp.secret],           j => !!j],
    ['getMyExamQuestions',   emp.secret, [emp.secret, 'barista'], j => Array.isArray(j) && j.length >= 2],
  ];
  for (const [fn, key, args, ok] of cases) {
    const r = await call(fn, key, args);
    check(r.status === 200 && ok(r.j), `${fn}`, { status: r.status, body: r.j });
  }

  // ════════════════════════════════════════════════════════════════════
  section('Kiosk → işçi girişi (uçdan-uca)');
  //  Brauzerin cihaz ID-si təsadüfidir → yeni kiosk «gözləyir», admin təsdiqləyir.
  //  Bu, demoda QƏSDƏN avtomatlaşdırılmayıb: real axının eynisidir və
  //  müştəriyə «yad cihaz sistemə öz-özünə qoşula bilməz» təhlükəsizliyini göstərir.
  const DEV = 'SCN-TEST-DEMO';
  const hint = { 'X-CM-Tenant': tid };
  let r = await call('checkScanDevice', null, [DEV], hint);
  check(r.j && r.j.pending === true && r.j.allowed === false, 'yeni kiosk cihazı təsdiq gözləyir', r.j);
  r = await call('approveScanDevice', k.admin, [DEV, 'Mərkəz', 'Test kiosk']);
  check(r.j && r.j.success, 'admin cihazı təsdiqləyir', r.j);
  r = await call('checkScanDevice', null, [DEV], hint);
  check(r.j && r.j.allowed === true, 'təsdiqdən sonra kiosk aktivdir', r.j);

  // Cədvəli olmayan təzə işçi — nəticə həftənin gününə/saata bağlı olmasın
  r = await call('addEmployee', k.admin, ['Test İşçi', 'Mərkəz', 'Barista']);
  check(r.j && r.j.success, 'admin yeni işçi əlavə edir', r.j);
  const newEmp = fake.store.employees.find(e => e.name === 'Test İşçi');
  const qr = `CMQR:${DEV}:${Math.floor(Date.now() / 30000)}`;
  // Tunel ssenarisi: telefon xarici IP ilə gəlir (filialın 127.0.0.1-i ilə uyğun deyil)
  const warns = [];
  const ow = console.warn; console.warn = (...a) => { warns.push(a.join(' ')); };
  r = await call('validateAndLog', newEmp.secret, [newEmp.secret, qr], { 'X-Forwarded-For': '203.0.113.7' });
  console.warn = ow;
  check(r.j && r.j.valid === true && r.j.type === 'GƏLİŞ', 'yad IP-dən giriş BLOKLANMIR (WIFI_ENFORCE=false)', r.j);
  check(warns.some(w => /WiFi.*203\.0\.113\.7.*BURAXILDI/.test(w)), 'uyğunsuzluq loga yazılır', warns);

  // ════════════════════════════════════════════════════════════════════
  section('Ops foto yükləmə (Storage əvəzi)');
  const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  r = await call('uploadOpsPhoto', k.ops, [k.ops, 'data:image/png;base64,' + PNG, 'png']);
  check(r.j && r.j.success && /^\/demo-photos\//.test(r.j.url || ''), 'foto yüklənir, ünvan qaytarılır', r.j);
  if (r.j && r.j.url) {
    const img = await request(d.base, 'GET', r.j.url);
    check(img.status === 200 && img.buf.equals(Buffer.from(PNG, 'base64')), 'yüklənmiş foto geri oxunur');
  }

  d.server.close();
  check(snapshot() === before, 'demo diskə heç nə yazmadı (repo kökü dəyişməyib)');

  // ════════════════════════════════════════════════════════════════════
  section('B) Ayrı proses — .env-də real dəyərlər, tələ serveri');
  await childProcessCheck();

  finish();
})().catch((e) => { console.error(e); fail++; finish(); });

async function childProcessCheck() {
  let trapHits = 0;
  const trap = http.createServer((req, res) => { trapHits++; res.end('{}'); });
  await new Promise(r => trap.listen(0, '127.0.0.1', r));
  const trapUrl = `http://127.0.0.1:${trap.address().port}`;

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-env-'));
  fs.writeFileSync(path.join(dir, '.env'), [
    `SUPABASE_URL=${trapUrl}`, 'SUPABASE_SERVICE_KEY=real-looking-key',
    'VAPID_PUBLIC_KEY=ENV-FILE-VAPID', 'VAPID_PRIVATE_KEY=ENV-FILE-VAPID-PRIV',
    'PLATFORM_KEY=ENV-FILE-PLATFORM', 'WIFI_ENFORCE=true',
    // DEMO_ENV-in ÜSTƏLƏMƏDİYİ dəyişən: yalnız `.env` HEÇ OXUNMURSA təsirsiz qalır.
    // Oxunsaydı rol yoxlaması «log-only» olardı — yad açar admin datasını alardı.
    'AUTH_ENFORCE=false',
  ].join('\n'));

  // Uşaq prosesin mühiti: yuxarıdakı «real» dəyərlər ÖTÜRÜLMÜR — yalnız .env faylı yoxlanılır.
  const env = { ...process.env, PORT: '0' };
  for (const kk of ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'PLATFORM_KEY', 'WIFI_ENFORCE']) delete env[kk];
  const child = spawn(process.execPath, [path.join(ROOT, 'demo.js')], { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', c => { out += c; });
  child.stderr.on('data', c => { out += c; });

  const base = await new Promise((resolve) => {
    const t = setTimeout(() => resolve(null), 20000);
    const tick = setInterval(() => {
      const mm = /Hamısı bir səhifədə: (http:\/\/localhost:\d+)\/demo/.exec(out);
      if (mm) { clearTimeout(t); clearInterval(tick); resolve(mm[1]); }
    }, 100);
    child.on('exit', () => { clearTimeout(t); clearInterval(tick); resolve(null); });
  });
  check(!!base, 'demo ayrı prosesdə başladı və linkləri çap etdi', base ? undefined : out.slice(-800));
  if (base) {
    const vk = await request(base, 'GET', '/vapid-public-key');
    check(JSON.parse(vk.text).publicKey === '', '.env-dəki VAPID açarı demoya sızmadı', vk.text);
    const pf = await request(base, 'GET', '/platform?key=ENV-FILE-PLATFORM');
    check(pf.status === 403, '.env-dəki PLATFORM_KEY demoya sızmadı', pf.status);
    const execKey = (/\/icraci\?key=(\w+)/.exec(out) || [])[1];
    const ae = await request(base, 'POST', '/api/getEmployees', { body: { args: [] }, headers: { 'X-CM-Key': execKey } });
    check(ae.status === 403, '.env ümumiyyətlə oxunmur (AUTH_ENFORCE=false təsirsizdir: icraçı açarı admin funksiyasına 403 alır)', ae.status);
    const ix = await request(base, 'GET', '/demo');
    check(ix.status === 200 && ix.text.includes('Nümunə Kafe'), '/demo səhifəsi açılır');
    // Təmiz başlanğıc: A hissəsində əlavə olunan «Test İşçi» burada YOXDUR
    check(!/Test İşçi/.test(ix.text) && /admin\?key=/.test(ix.text), 'hər işə salınma təmiz vəziyyətdən başlayır');
    check(/BLOKLAMIR|bloklamır/.test(out) && /YADDAŞDA/.test(out), 'açılış banneri demo rejimini bildirir');
    check(/\/admin\?key=AK/.test(out) && /\/manager\?key=SK/.test(out) && /\/scan\?t=demo/.test(out) &&
          /\/mycode\?secret=/.test(out) && /\/exam\?secret=/.test(out) && /\/trainer\?key=/.test(out) &&
          /\/icraci\?key=/.test(out) && /\/ops\?key=/.test(out),
          'konsola bütün panel linkləri çap olunur (admin, menecer, kiosk, işçi, imtahan, trainer, icraçı, ops)');
  }
  child.kill();
  await new Promise(r => child.once('exit', r).once('error', r) && setTimeout(r, 2000));
  check(trapHits === 0, 'tələ serverinə (.env-dəki SUPABASE_URL) HEÇ BİR sorğu gəlmədi', trapHits);
  trap.close();
  fs.rmSync(dir, { recursive: true, force: true });
}

function finish() {
  console.log('\n══════════════════════════════════════════');
  console.log(`NƏTİCƏ: ${pass} keçdi, ${fail} uğursuz`);
  process.exit(fail ? 1 : 0);
}
