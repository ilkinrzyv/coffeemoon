'use strict';
// ══════════════════════════════════════════════════════════════════════════
//  DEMO NÜMUNƏ DATASI  —  «Nümunə Kafe»
// ══════════════════════════════════════════════════════════════════════════
//  Bütün adlar UYDURMADIR. Real şəxs/şirkət datası burada olmamalıdır.
//
//  NİYƏ TARİXLƏR «BU GÜNƏ NİSBƏTƏN»
//  ────────────────────────────────
//  Demo hansı gün açılsa da panellər dolu görünməlidir. Sabit tarixlər
//  (məs. «noyabr 2026») bir aydan sonra boş hesabat göstərərdi. Ona görə
//  hər şey `U.getLogicalYMD(now)`-dan geriyə — son 30 MƏNTİQİ gün — qurulur
//  (gün sərhədi `dayCutoffHour`-dadır, təqvim gecəyarısında yox).
//
//  NİYƏ MÜŞTƏRİ `platform.createTenant` İLƏ YARADILIR
//  ──────────────────────────────────────────────────
//  Real müştəri məhz belə yaradılır (seed-tenant.js da bunu edir): filiallar,
//  vəzifələr, ilkin çeklist, SHIFT/SALARY konfiqurasiyası və açarlar. Demo
//  əl ilə yığılmış «oxşar» qurulum yox, istehsaldakı yolun eynisini işlədir.
//
//  Təsadüf DETERMİNİSTİKDİR (sabit toxum): hər işə salınmada eyni şəkil —
//  müştəriyə göstərilən hekayə (kim gecikir, kim əla işləyir) dəyişmir.
// ══════════════════════════════════════════════════════════════════════════

const TENANT_ID   = 'demo';
const TENANT_NAME = 'Nümunə Kafe';
const BRANCHES    = ['Mərkəz', 'Sahil'];
const POSITIONS   = ['Menecer', 'Barista', 'Kassir', 'Təmizlikçi'];
const DAYS_BACK   = 30;
const DAYS_AHEAD  = 7;

// lateRate — gecikmə ehtimalı; hekayə üçün fərqli profillər
const EMPLOYEES = [
  { name: 'Aysel Nəbiyeva',    dept: 'Mərkəz', position: 'Barista',    lateRate: 0.00 },
  { name: 'Orxan Quliyev',     dept: 'Mərkəz', position: 'Kassir',     lateRate: 0.25 },
  { name: 'Leyla Həsənli',     dept: 'Mərkəz', position: 'Barista',    lateRate: 0.05 },
  { name: 'Tural Əhmədov',     dept: 'Mərkəz', position: 'Menecer',    lateRate: 0.03 },
  { name: 'Nigar Səfərova',    dept: 'Mərkəz', position: 'Təmizlikçi', lateRate: 0.06 },
  { name: 'Elvin Kərimov',     dept: 'Sahil',  position: 'Barista',    lateRate: 0.10 },
  { name: 'Günay Abbasova',    dept: 'Sahil',  position: 'Kassir',     lateRate: 0.04 },
  { name: 'Rəşad Məmmədli',    dept: 'Sahil',  position: 'Barista',    lateRate: 0.12 },
  { name: 'Səbinə Vəliyeva',   dept: 'Sahil',  position: 'Menecer',    lateRate: 0.00 },
  { name: 'Fərid Hüseynzadə',  dept: 'Sahil',  position: 'Təmizlikçi', lateRate: 0.08 },
];

// Kiçik deterministik PRNG (mulberry32)
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function seedDemo({ T, U, API, platform, fake }) {
  const rand = rng(20261210);
  const ri   = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const pad  = (n) => String(n).padStart(2, '0');
  const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const must = (label, r) => { if (r && r.error) throw new Error(`DEMO seed (${label}): ${r.error.message}`); return r; };

  // ── 1) Müştəri — real yaradılma yolu ilə ─────────────────────────────
  fake.reset({});
  await T.loadAll();
  const created = await platform.createTenant({
    tenantId: TENANT_ID,
    name: TENANT_NAME,
    plan: 'pro',
    branches: BRANCHES.map((name, i) => ({
      name,
      color: ['#bfdbfe', '#fbcfe8'][i],
      // ⚠️ BOŞ QALMAMALIDIR: `checkWifiIp` boş siyahını WIFI_ENFORCE-dan
      // asılı olmayaraq rədd edir (fail-closed). Noutbukda localhost uyğun
      // gəlir; tuneldən gələn telefon IP-si uyğun gəlmir, amma
      // WIFI_ENFORCE=false olduğu üçün yalnız loga yazılır.
      wifiIps: '127.0.0.1',
      wasteLimit: 3.5,
    })),
    positions: POSITIONS,
    brand: { displayName: TENANT_NAME, icon: 'fa-solid fa-mug-hot', themeColor: '#7c3aed' },
  });
  const tid = created.tenantId;
  const { dbFor } = require('./tdb');
  const d = dbFor(tid);

  return T.run({ tenantId: tid, role: 'system', branchId: null }, async () => {
    // ── 2) Parametrlər ─────────────────────────────────────────────────
    const sal = JSON.parse(T.getSetting('SALARY_CONFIG') || '{}');
    sal.rates = { 'Menecer': 35, 'Barista': 25, 'Kassir': 22, 'Təmizlikçi': 18 };
    sal.taxi = 6;
    sal.taxiDepts = ['Sahil'];
    await U.setSetting('SALARY_CONFIG', JSON.stringify(sal));
    await U.setSetting('EXAM_ACTIVE', 'true');
    await U.setSetting('TRAINER_NAME', 'Kamran Əliyev');
    await U.setSetting('EXEC_NAME', 'İcraçı direktor');
    await U.setSetting('OPS_NAME', 'Əməliyyat meneceri');

    // ── 3) İşçilər ─────────────────────────────────────────────────────
    const emps = EMPLOYEES.map((e, i) => ({
      ...e,
      id: U.newId('E', i),
      secret: T.randomKey('E', 17),
    }));
    must('employees', await d.from('employees').insert(
      emps.map(e => ({ id: e.id, name: e.name, dept: e.dept, position: e.position, secret: e.secret }))
    ));
    for (const e of emps) T.cacheEmployeeSecret(e.secret, tid);

    // ── 4) Kiosklar — hər filialda bir təsdiqlənmiş cihaz ────────────────
    //  Brauzerin öz cihaz ID-si təsadüfidir (passpage.html, localStorage),
    //  yəni bunlar noutbukdakı kiosk deyil — admin panelinin «Cihazlar»
    //  siyahısı boş görünməsin deyə. Yeni açılan kiosk təsdiq gözləyir.
    must('scan_devices', await d.from('scan_devices').insert(BRANCHES.map((b, i) => ({
      device_id: `DEMO-KIOSK-${i + 1}`, branch: b, status: 'active', label: `${b} — giriş planşeti`,
    }))));

    // ── 5) Gün siyahısı ────────────────────────────────────────────────
    const now      = new Date();
    const disc0    = U.getDisciplineConfig();
    const todayYMD = U.getLogicalYMD(now);
    const dayAt    = (offset, h = 0, m = 0) => {
      const x = new Date(`${todayYMD}T00:00:00`);
      x.setDate(x.getDate() + offset);
      x.setHours(h, m, 0, 0);
      return x;
    };
    const ymdOf = (offset) => U.toYMD(dayAt(offset));
    // Keçmiş an: həmin günün `h:m`-i, amma «bu gün» üçün hələ gəlməyibsə
    // indidən bir az əvvəl (məntiqi günün başlanğıcından tez olmamaq şərti ilə).
    // Gün-gün baxan bölmələr (icraçı → Training) bu gün də dolu görünsün.
    const pastAt = (offset, h, m = 0) => {
      const t = dayAt(offset, h, m);
      if (t <= now) return t;
      const floor = dayAt(offset, disc0.dayCutoffHour, 1);
      return new Date(Math.max(floor.getTime(), now.getTime() - 5 * 60000));
    };

    // ── 6) Cədvəl (smenlər) ────────────────────────────────────────────
    //  Hər işçinin həftədə bir istirahət günü var (həftənin fərqli günü).
    //  Smen həftəlik növbələşir: səhər ↔ axşam; menecerlər «Səhər Full».
    const shiftOf = (e, k, offset) => {
      const date = dayAt(offset);
      if (date.getDay() === (k * 3) % 7) return 'istirahetsm';
      if (e.position === 'Menecer') return 'seherfullsm';
      const week = Math.floor((offset + 400) / 7);
      return (week + k) % 2 ? 'sehersm' : 'axsamsm';
    };
    const cedvel = [];
    emps.forEach((e, k) => {
      for (let off = -DAYS_BACK; off <= DAYS_AHEAD; off++) {
        cedvel.push({
          cedvel_id: `CV-${e.id}-${ymdOf(off)}`, emp_id: e.id, emp_name: e.name, dept: e.dept,
          date_str: ymdOf(off), shift_type: shiftOf(e, k, off),
        });
      }
    });
    must('cedvel', await d.from('cedvel').insert(cedvel));

    // ── 7) İzinlər və gec gəliş icazələri ──────────────────────────────
    const byName = (n) => emps.find(e => e.name.startsWith(n));
    const leyla = byName('Leyla'), elvin = byName('Elvin'), resad = byName('Rəşad'),
          orxan = byName('Orxan'), gunay = byName('Günay'), aysel = byName('Aysel'),
          ferid = byName('Fərid'), sebine = byName('Səbinə'), tural = byName('Tural'),
          nigar = byName('Nigar');
    const izinRows = [
      { izin_id: 'IZ-1', emp: leyla, start: -13, end: -12, type: 'Xəstəlik', note: 'Həkim arayışı təqdim olunub', status: 'approved' },
      { izin_id: 'IZ-2', emp: ferid, start: -6,  end: -6,  type: 'İzin',     note: 'Ailə tədbiri',                status: 'approved' },
      { izin_id: 'IZ-3', emp: elvin, start: 3,   end: 4,   type: 'İzin',     note: 'Universitet imtahanı',        status: 'pending'  },
    ];
    must('izin', await d.from('izin').insert(izinRows.map(r => ({
      izin_id: r.izin_id, emp_id: r.emp.id, emp_name: r.emp.name, dept: r.emp.dept,
      start_date: ymdOf(r.start), end_date: ymdOf(r.end), type: r.type, note: r.note, status: r.status,
      created_at: dayAt(r.start - 4, 12).toISOString(),
    }))));
    const onLeave = (e, off) => izinRows.some(r => r.emp === e && r.status === 'approved' && off >= r.start && off <= r.end);

    const permDay = -9;
    must('late_perms', await d.from('late_perms').insert([
      { perm_id: 'LP-1', emp_id: resad.id, emp_name: resad.name, dept: resad.dept, date_str: ymdOf(permDay),
        requested_time: '16:00', status: 'approved', created_at: dayAt(permDay - 1, 20).toISOString(),
        approved_at: dayAt(permDay - 1, 21).toISOString() },
      { perm_id: 'LP-2', emp_id: gunay.id, emp_name: gunay.name, dept: gunay.dept, date_str: ymdOf(1),
        requested_time: '08:30', status: 'pending', created_at: dayAt(0, 9).toISOString() },
    ]));

    // ── 8) Davamiyyət + avtomatik cərimələr ────────────────────────────
    //  Cərimə qaydası server.js `validateAndLog`-dakının eynisidir:
    //  ayda `fineAfterLates` gecikmə güzəştdir, sonrakılar `cezaKind` pilləsi.
    const disc = U.getDisciplineConfig();
    const attendance = [], fines = [], nahar = [];
    const lateCount = new Map();   // `${emp}|${YYYY-MM}` → say
    let att = 0;
    emps.forEach((e, k) => {
      for (let off = -DAYS_BACK; off <= 0; off++) {
        const shift = shiftOf(e, k, off);
        if (shift === 'istirahetsm' || onLeave(e, off)) continue;
        const info = U.getShiftInfo(e.dept, shift);
        if (!info) continue;
        const lateAt = dayAt(off, info.lateH, info.lateM);
        // İcazəli gün: icazə saatından əvvəl gəlir (gecikmə sayılmır)
        const hasPerm = e === resad && off === permDay;
        let arrive;
        let late = false;
        if (hasPerm) arrive = dayAt(off, 15, 50);
        else if (rand() < e.lateRate) { late = true; arrive = new Date(lateAt.getTime() + ri(4, 38) * 60000); }
        else arrive = new Date(lateAt.getTime() - ri(2, 22) * 60000);
        if (arrive > now) continue;                            // bu günün hələ gəlməmiş smeni
        const ymd = U.getLogicalYMD(arrive);
        attendance.push({ id: ++att, emp_id: e.id, emp_name: e.name, dept: e.dept,
          timestamp: arrive.toISOString(), type: 'GƏLİŞ', overtime: '', shift_type: shift,
          device_id: `DEMO-KIOSK-${BRANCHES.indexOf(e.dept) + 1}` });

        if (late) {
          const mk = `${e.id}|${ymd.slice(0, 7)}`;
          const prev = lateCount.get(mk) || 0;
          lateCount.set(mk, prev + 1);
          if (prev >= disc.fineAfterLates) {
            const kind = U.cezaKind(prev + 1 - disc.fineAfterLates, disc);
            const pul  = kind === 'fine';
            const mins = Math.round((arrive - lateAt) / 60000);
            fines.push({
              fine_id: `FN-${e.id}-${ymd}`, emp_id: e.id, emp_name: e.name, dept: e.dept, date_str: ymd,
              amount: pul ? disc.fineAmount : 0, late_num: prev + 1, late_mins: mins,
              reason: pul ? `Bu ay ${prev + 1}-ci gecikmə (${mins} dəq)`
                          : `${U.TOHMET_NAMES[kind]} — bu ay ${prev + 1}-ci gecikmə (${mins} dəq)`,
              status: 'unpaid', kind, expires_ymd: pul ? null : U.tohmetExpiry(ymd, disc),
              acked: off < -3, created_at: arrive.toISOString(),
            });
          }
        }

        // Nahar — bəzi günlər (tam smen işləyənlərdə)
        if (off < 0 && rand() < 0.35) {
          const ng = new Date(arrive.getTime() + ri(3, 5) * 3600000);
          const nq = new Date(ng.getTime() + ri(18, 38) * 60000);
          nahar.push({ nahar_id: `NH-${e.id}-${ymd}-G`, emp_id: e.id, emp_name: e.name, dept: e.dept, timestamp: ng.toISOString(), type: 'NAHAR_GET' });
          nahar.push({ nahar_id: `NH-${e.id}-${ymd}-Q`, emp_id: e.id, emp_name: e.name, dept: e.dept, timestamp: nq.toISOString(), type: 'NAHAR_QAY' });
        }

        // Çıxış — keçmiş günlərdə HƏMİŞƏ (açıq smen ertəsi gün girişi bloklayardı)
        const leave = new Date(dayAt(off, info.startH, info.startM).getTime() + info.durH * 3600000 + ri(-6, 35) * 60000);
        if (leave <= now) {
          const diff = leave - arrive - info.durH * 3600000;
          const ab = Math.abs(diff), h = Math.floor(ab / 3600000), m = Math.floor((ab % 3600000) / 60000);
          attendance.push({ id: ++att, emp_id: e.id, emp_name: e.name, dept: e.dept,
            timestamp: leave.toISOString(), type: 'CIXIS', shift_type: shift,
            overtime: (h === 0 && m === 0) ? 'Tam vaxtında' : `${diff >= 0 ? '+' : '-'}${h} saat ${m} dəq`,
            device_id: `DEMO-KIOSK-${BRANCHES.indexOf(e.dept) + 1}` });
        }
      }
    });
    must('attendance', await d.from('attendance').insert(attendance));
    if (fines.length) must('fines', await d.from('fines').insert(fines));
    if (nahar.length) must('nahar', await d.from('nahar').insert(nahar));

    // ── 9) Menecer cərimələri və avanslar ──────────────────────────────
    must('mgr_fines', await d.from('mgr_fines').insert([
      { fine_id: 'MF-1', emp_id: orxan.id, emp_name: orxan.name, dept: orxan.dept, amount: 10,
        reason: 'Forma geyinilməyib', status: 'acknowledged', created_by: `menecer (${orxan.dept})`,
        created_at: dayAt(-8, 11).toISOString(), acked_at: dayAt(-8, 18).toISOString() },
      { fine_id: 'MF-2', emp_id: ferid.id, emp_name: ferid.name, dept: ferid.dept, amount: 5,
        reason: 'Növbə təhvili yazılmayıb', status: 'pending', created_by: `menecer (${ferid.dept})`,
        created_at: dayAt(-1, 19).toISOString() },
    ]));
    must('avans', await d.from('avans').insert([
      { avans_id: 'AV-1', emp_id: aysel.id, emp_name: aysel.name, dept: aysel.dept, amount: 100,
        note: 'Kommunal ödəniş', status: 'approved', date_str: ymdOf(-11), decided_ymd: ymdOf(-10) },
      { avans_id: 'AV-2', emp_id: elvin.id, emp_name: elvin.name, dept: elvin.dept, amount: 80,
        note: '', status: 'paid', date_str: ymdOf(-6), decided_ymd: ymdOf(-5) },
      { avans_id: 'AV-3', emp_id: gunay.id, emp_name: gunay.name, dept: gunay.dept, amount: 150,
        note: 'Təhsil haqqı', status: 'pending', date_str: ymdOf(0) },
    ]));

    // ── 10) Çeklist jurnalı — son 7 gün, hər filial ────────────────────
    const { data: items } = await d.from('checklist_items').select('*').order('sort_order');
    const clogs = [];
    for (let off = -6; off <= 0; off++) {
      for (const b of BRANCHES) {
        for (const it of items || []) {
          // Bu gün: yalnız səhər bəndləri işarələnib (gün hələ bitməyib)
          const checked = off < 0 ? rand() > 0.08 : (it.category === 'Açılış' || it.category === 'Gigiyena');
          clogs.push({
            log_id: `CL-${b}-${ymdOf(off)}-${it.item_id}`, date: ymdOf(off), dept: b,
            item_id: it.item_id, item_text: it.text, checked,
            checked_at: checked ? `${pad(ri(8, 21))}:${pad(ri(0, 59))}` : '',
            mgr_note: (!checked && off < 0) ? 'Növbəti smenə ötürüldü' : '',
          });
        }
      }
    }
    must('checklist_logs', await d.from('checklist_logs').insert(clogs));

    // ── 11) İmtahan sualları və nəticələri ─────────────────────────────
    const Q = [
      { id: 'EQ-1', text: 'Espresso üçün standart ekstraksiya müddəti nə qədərdir?', type: 'test', role: 'barista', category: 'Qəhvə',
        options: [{ label: 'A', text: '10–15 saniyə' }, { label: 'B', text: '25–30 saniyə' }, { label: 'C', text: '45–60 saniyə' }], correct: 'B' },
      { id: 'EQ-2', text: 'Süd köpükləndirmədə ideal temperatur?', type: 'test', role: 'barista', category: 'Qəhvə',
        options: [{ label: 'A', text: '40–45 °C' }, { label: 'B', text: '60–65 °C' }, { label: 'C', text: '85–90 °C' }], correct: 'B' },
      { id: 'EQ-3', text: 'Müştəri çeki istəməsə nə edilməlidir?', type: 'test', role: 'kassir', category: 'Kassa',
        options: [{ label: 'A', text: 'Çek vurulmur' }, { label: 'B', text: 'Çek yenə də vurulur' }], correct: 'B' },
      { id: 'EQ-4', text: 'Kassa balansı nə vaxt yoxlanılır?', type: 'test', role: 'kassir', category: 'Kassa',
        options: [{ label: 'A', text: 'Smen başında və sonunda' }, { label: 'B', text: 'Yalnız ay sonunda' }], correct: 'A' },
      { id: 'EQ-5', text: 'Allergen soruşan müştəriyə necə cavab verərsiniz?', type: 'open', role: 'umumi', category: 'Xidmət',
        options: [], correct: '' },
      { id: 'EQ-6', text: 'Soyuducunun temperaturu hansı aralıqda olmalıdır?', type: 'test', role: 'umumi', category: 'Gigiyena',
        options: [{ label: 'A', text: '0–4 °C' }, { label: 'B', text: '8–12 °C' }], correct: 'A' },
    ];
    must('exam_questions', await d.from('exam_questions').insert(Q.map((q, i) => ({
      question_id: q.id, text: q.text, type: q.type, options: q.options, correct: q.correct,
      category: q.category, role: q.role, active: true, sort_order: i + 1,
    }))));

    const examFor = [[aysel, -20, 'Kamran Əliyev'], [elvin, -15, 'Kamran Əliyev'], [orxan, -12, 'Özü'],
                     [gunay, -9, 'Kamran Əliyev'], [resad, -5, 'Özü'], [leyla, -2, 'Kamran Əliyev'],
                     [tural, 0, 'Kamran Əliyev']];
    const tests = Q.filter(q => q.type === 'test');
    must('trainer_exams', await d.from('trainer_exams').insert(examFor.map(([e, off, who], i) => {
      const answers = tests.map(q => {
        const given = rand() < 0.78 ? q.correct : q.options.find(o => o.label !== q.correct).label;
        return { questionId: q.id, text: q.text, category: q.category, options: q.options,
                 correct: q.correct, given, passed: given === q.correct, type: 'test' };
      });
      const score = answers.filter(a => a.passed).length;
      return { exam_id: `EX-${i + 1}`, trainer_name: who, dept: e.dept, emp_id: e.id, emp_name: e.name,
               score, max_score: answers.length, answers, note: '', date_str: ymdOf(off),
               created_at: pastAt(off, 14, 10).toISOString() };
    })));

    // ── 12) Treninq: çeklist, jurnal, materiallar ───────────────────────
    const TCI = ['Qəhvə hazırlığı standartı', 'Müştəri ilə ünsiyyət', 'Gigiyena qaydaları', 'Kassa əməliyyatları', 'Menyu bilikləri'];
    must('trainer_checklist_items', await d.from('trainer_checklist_items').insert(TCI.map((t, i) => ({
      item_id: `TCI-${i + 1}`, text: t, category: i < 2 ? 'Xidmət' : 'Standart', active: true, sort_order: i + 1,
    }))));
    must('trainer_logs', await d.from('trainer_logs').insert([[aysel, -4], [elvin, -2], [orxan, -1], [nigar, 0]].map(([e, off], i) => ({
      log_id: `TL-${i + 1}`, trainer_name: 'Kamran Əliyev', dept: e.dept, emp_id: e.id, emp_name: e.name,
      date_str: ymdOf(off), general_note: i === 2 ? 'Kassa əməliyyatlarını təkrarlamalıdır' : 'Yaxşı irəliləyiş',
      items: TCI.map((t, j) => ({ itemId: `TCI-${j + 1}`, text: t, ok: !(i === 2 && j === 3) })),
      created_at: pastAt(off, 13).toISOString(),
    }))));
    must('trainer_materials', await d.from('trainer_materials').insert([
      { material_id: 'TM-1', title: 'Espresso resepti', category: 'Qəhvə', sort_order: 1,
        body: '18 q qəhvə → 36 q espresso, 25–30 saniyə. Hər səhər ilk iki fincan dequstasiya üçündür.' },
      { material_id: 'TM-2', title: 'Açılış qaydası', category: 'Standart', sort_order: 2,
        body: 'Kassa balansı, soyuducu temperaturu, vitrinin təmizliyi — açılışdan 15 dəqiqə əvvəl.' },
    ]));
    must('xp_audit_log', await d.from('xp_audit_log').insert([
      { trainer_name: 'Kamran Əliyev', emp_id: aysel.id, emp_name: aysel.name, dept: aysel.dept, amount: 50, type: 'manual', created_at: dayAt(-7, 15).toISOString() },
      { trainer_name: 'Kamran Əliyev', emp_id: sebine.id, emp_name: sebine.name, dept: sebine.dept, amount: 30, type: 'manual', created_at: dayAt(-3, 15).toISOString() },
    ]));

    // ── 13) Əməliyyat (ops) ziyarətləri və problemlər ──────────────────
    const CATS = ['Təmizlik / gigiyena', 'Personal', 'Məhsul / qəhvə keyfiyyəti', 'Xidmət', 'Avadanlıq', 'Stok / itki'];
    const visits = [['V-1', 'Mərkəz', -5], ['V-2', 'Sahil', -3], ['V-3', 'Mərkəz', -1]];
    const ratings = [];
    for (const [vid] of visits) CATS.forEach((c, i) => ratings.push({
      rating_id: `R-${vid}-${i}`, visit_id: vid, category: c, score: ri(3, 5),
      note: i === 4 && vid === 'V-2' ? 'Qəhvə maşınının təzyiqi aşağıdır' : '',
    }));
    must('ops_visits', await d.from('ops_visits').insert(visits.map(([vid, dept, off]) => {
      const rs = ratings.filter(r => r.visit_id === vid);
      return { visit_id: vid, dept, ops_name: 'Əməliyyat meneceri', visit_date: ymdOf(off),
               overall_score: Math.round(rs.reduce((s, r) => s + r.score, 0) / rs.length * 10) / 10,
               summary: 'Ümumi vəziyyət qənaətbəxşdir.', created_at: dayAt(off, 12).toISOString() };
    })));
    must('ops_ratings', await d.from('ops_ratings').insert(ratings));
    must('ops_emp_notes', await d.from('ops_emp_notes').insert([
      { note_id: 'EN-1', visit_id: 'V-1', dept: aysel.dept, emp_id: aysel.id, emp_name: aysel.name, sentiment: 'pos', note: 'Müştərilərlə çox nəzakətlidir' },
      { note_id: 'EN-2', visit_id: 'V-2', dept: resad.dept, emp_id: resad.id, emp_name: resad.name, sentiment: 'neg', note: 'İş yerində telefonla məşğul idi' },
    ]));
    must('ops_issues', await d.from('ops_issues').insert([
      { issue_id: 'IS-1', dept: 'Sahil', title: 'Qəhvə maşınının təzyiqi aşağıdır', detail: 'Servis çağırılmalıdır',
        severity: 'kritik', status: 'open', assigned_to: sebine.name, due_date: ymdOf(2), source_visit_id: 'V-2',
        created_at: dayAt(-3, 12).toISOString() },
      { issue_id: 'IS-2', dept: 'Mərkəz', title: 'Vitrin işığı yanmır', severity: 'orta', status: 'resolved',
        assigned_to: tural.name, due_date: ymdOf(-3), source_visit_id: 'V-1',
        created_at: dayAt(-5, 12).toISOString(), resolved_at: dayAt(-4, 10).toISOString() },
    ]));

    // ── 14) Məhsul itkisi, elanlar ─────────────────────────────────────
    const PRODUCTS = [['P-1', 'Kruassan'], ['P-2', 'Çizkeyk'], ['P-3', 'Sendviç'], ['P-4', 'Maffin']];
    must('products', await d.from('products').insert(PRODUCTS.map(([id, name]) => ({ product_id: id, name, unit: 'ədəd' }))));
    const plogs = [];
    for (let off = -6; off <= -1; off++) for (const b of BRANCHES) for (const [pid, pname] of PRODUCTS) {
      plogs.push({ log_id: `PL-${b}-${ymdOf(off)}-${pid}`, date_str: ymdOf(off), dept: b, product_id: pid,
                   product_name: pname, incoming: ri(15, 30), wasted: ri(0, 2), saved_at: dayAt(off, 22).toISOString() });
    }
    must('product_logs', await d.from('product_logs').insert(plogs));
    must('announcements', await d.from('announcements').insert([
      { id: 'AN-1', title: 'Yeni payız menyusu', body: 'Balqabaqlı latte bazar ertəsindən menyudadır. Resept treninq bölməsindədir.',
        type: 'info', pinned: true, date: dayAt(-4, 10).toISOString() },
      { id: 'AN-2', title: 'Ayın ən yaxşı işçisi', body: 'Təbriklər! Bu ay heç bir gecikməsi olmayan işçilərə bonus XP verildi.',
        type: 'success', pinned: false, date: dayAt(-1, 18).toISOString() },
    ]));

    // ── 15) Streak və XP — serverin öz hesablama funksiyaları ilə ──────
    //  Rəqəmləri əl ilə uydurmuruq: panel «Yenidən hesabla» basılanda eyni
    //  nəticəni verməlidir.
    await API.recalcAllStreaks();
    await API.recalcAllXP(false);

    // Kartları göstəriləcək işçilər: əla işçi, gecikən, fərqli filial
    const showcase = [aysel, orxan, elvin].map(e => ({ id: e.id, name: e.name, dept: e.dept, secret: e.secret }));

    return {
      tenantId: tid, tenantName: TENANT_NAME, keys: created.keys, showcase,
      counts: { employees: emps.length, attendance: attendance.length, fines: fines.length },
    };
  });
}

module.exports = { seedDemo, TENANT_ID, TENANT_NAME, BRANCHES, EMPLOYEES };
