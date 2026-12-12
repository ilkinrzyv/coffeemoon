'use strict';
// ══════════════════════════════════════════════════════════════════════════
//  DEMO ÜÇÜN YADDAŞ BAZASININ ƏLAVƏLƏRİ
// ══════════════════════════════════════════════════════════════════════════
//  `test-fakedb.js` testlər üçündür: testlər sətri TAM yazır, ona görə orada
//  sütun defoltlarına ehtiyac yoxdur. Demoda isə sətirləri server kodu özü
//  yazır və Postgres-in `DEFAULT`-larına güvənir. Məsələn:
//
//    tenant.issueKey → auth_keys.insert({ key, tenant_id, role, … })
//                      `revoked` YAZILMIR, çünki bazada DEFAULT FALSE-dur.
//    tenant.loadAll  → .eq('revoked', false)
//
//  Defolt olmasa açar yüklənmir və heç bir panel açılmır. Ona görə burada
//  `schema-v3-multitenant.sql`-dəki defoltlar INSERT anında doldurulur.
//
//  ⚠️ `.single()` və digər oxuma davranışına TOXUNULMUR — o, test-fakedb.js-də
//  qəsdən realdır (izahı oradadır). Bu fayl yalnız YAZMA tərəfini tamamlayır.
//
//  Əlavə olaraq: Supabase Storage əvəzi (ops fotoları) — yaddaşda.
// ══════════════════════════════════════════════════════════════════════════

const now = () => new Date().toISOString();

// Cədvəl → sütun defoltları (sxemdəki DEFAULT-ların eynisi).
// Funksiya olan dəyərlər hər sətir üçün yenidən hesablanır.
const DEFAULTS = {
  tenants:   { plan: 'trial', status: 'active', max_employees: 0, max_branches: 0, brand: {}, locale: 'az',
               currency: 'AZN', timezone: 'Asia/Baku', notes: '', created_at: now, trial_ends_at: null,
               slug: null, custom_domain: null },
  auth_keys: { branch_id: null, label: '', revoked: false, created_at: now, last_used_at: null },
  settings:  { value: '' },
  branches:  { color: '#bfdbfe', sort_order: 0, active: true, wifi_ips: '', tg_chat_id: '', waste_limit: 3.0,
               mgr_name: '', mgr_msg: '', created_at: now },
  positions: { sort_order: 0, active: true },
  employees: { dept: '', position: '', secret: null, device_id: '', message: '', streak: 0, xp: 0,
               milestones_claimed: () => [], taxi_limit: null, is_test: false, created_at: now },
  attendance: { id: 'serial', overtime: '', shift_type: '', device_id: null },
  nahar:     {},
  scan_devices: { branch: '', status: 'pending', label: '', created_at: now, last_ip: null, last_seen: null },
  cedvel:    { shift_type: '' },
  izin:      { type: 'İzin', note: '', status: 'pending', created_at: now },
  late_perms: { status: 'pending', created_at: now, approved_at: null },
  mgr_schedule: { shift_type: '' },
  checklist_items: { sort_order: 0, active: true },
  checklist_logs:  { checked: false, checked_at: '', mgr_note: '', admin_note: '' },
  mgr_acks:  { global_acked: false, global_acked_at: '', branch_acked: false, branch_acked_at: '' },
  products:  { unit: 'ədəd', active: true, created_at: now },
  product_logs: { incoming: 0, wasted: 0, saved_at: now },
  avans:     { dept: '', note: '', status: 'pending', decided_ymd: null, created_at: now },
  fines:     { amount: 30, late_num: null, late_mins: null, reason: '', status: 'unpaid', acked: false,
               acked_at: null, kind: 'fine', expires_ymd: null, lifted_at: null, lifted_by: null, created_at: now },
  mgr_fines: { dept: '', reason: '', status: 'pending', created_by: '', created_at: now, acked_at: null,
               kind: 'fine', expires_ymd: null, lifted_at: null, lifted_by: null },
  salary_periods: { closed_at: now, closed_by: 'admin', config: null, rows: null, totals: null,
                    reopened_at: null, reopened_by: null },
  announcements: { type: 'info', pinned: false, date: now },
  profiles:  { avatar_type: 'preset', avatar_value: 'mug-hot', accent_color: '#5b5ef4', bio: '', photo_data: '',
               photo_thumb: '', card_theme: 'glass', frame_style: 'none', banner_style: 'none',
               glow_effect: 'none', updated_at: now },
  reactions: { created_at: now },
  push_subscriptions: { id: 'serial', created_at: now },
  audit_log: { ts: now, actor_role: '', actor_name: '', action: '', target: '', detail: '', before: null, ok: true },
  xp_audit_log: { id: 'serial', created_at: now },
  trainer_exams: { trainer_name: '', dept: '', emp_id: '', emp_name: '', score: 0, max_score: 100,
                   answers: () => [], note: '', date_str: '', created_at: now },
  trainer_logs: { trainer_name: '', dept: '', emp_id: '', emp_name: '', date_str: '', items: () => [],
                  general_note: '', created_at: now },
  trainer_checklist_items: { text: '', category: '', active: true, sort_order: 0 },
  trainer_materials: { title: '', body: '', category: '', active: true, sort_order: 0, created_at: now },
  exam_questions: { text: '', type: 'open', options: () => [], correct: '', category: '', role: 'umumi',
                    active: true, sort_order: 0, created_at: now },
  ops_visits:  { ops_name: '', overall_score: 0, summary: '', status: 'done', created_at: now },
  ops_ratings: { score: 0, note: '', photo_url: '' },
  ops_emp_notes: { dept: '', emp_name: '', sentiment: 'neutral', note: '', photo_url: '' },
  ops_issues:  { emp_id: '', emp_name: '', detail: '', severity: 'orta', status: 'open', assigned_to: '',
                 due_date: '', source_visit_id: '', photo_url: '', created_at: now, resolved_at: null },
};

function extend(fake) {
  const serial = new Map();   // cədvəl → son id (BIGSERIAL əvəzi)

  function withDefaults(table, row) {
    const d = DEFAULTS[table];
    if (!d) return row;
    const out = { ...row };
    for (const [col, def] of Object.entries(d)) {
      if (out[col] !== undefined) continue;
      if (def === 'serial') {
        const n = (serial.get(table) || 0) + 1;
        serial.set(table, n);
        out[col] = n;
      } else {
        out[col] = typeof def === 'function' ? def() : def;
      }
    }
    return out;
  }

  // Upsert-də defolt YALNIZ yeni sətrə tətbiq olunur. Postgres-in
  // `ON CONFLICT DO UPDATE` yalnız göndərilən sütunları yeniləyir; defoltu
  // mövcud sətrə yazsaq (məs. profilin yarımçıq yenilənməsində) qalan
  // sahələr sıfırlanardı.
  function existsByConflict(table, row, onConflict) {
    const keys = String(onConflict || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!keys.length) return false;
    return (fake.store[table] || []).some(r => keys.every(k => String(r[k]) === String(row[k])));
  }

  const origFrom = fake.sb.from;
  fake.sb.from = (table) => {
    const q = origFrom(table);
    return {
      ...q,
      insert: (rows, o) => q.insert(Array.isArray(rows) ? rows.map(r => withDefaults(table, r)) : withDefaults(table, rows), o),
      upsert: (rows, o) => {
        const fix = (r) => existsByConflict(table, r, o && o.onConflict) ? r : withDefaults(table, r);
        return q.upsert(Array.isArray(rows) ? rows.map(fix) : fix(rows), o);
      },
    };
  };

  // ── Storage əvəzi (yalnız `uploadOpsPhoto` işlədir) ──────────────────
  //  Fayl yaddaşda saxlanılır, `demo.js` onu `/demo-photos/...` altında verir.
  //  Beləliklə ops panelində foto əlavə etmək demoda da tam işləyir.
  const photos = new Map();
  fake.photos = photos;
  fake.sb.storage = {
    from: (bucket) => ({
      upload: async (fpath, buf, opts) => {
        if (photos.size >= 200) return { data: null, error: { message: 'Demo foto limiti doldu (200).' } };
        const key = `${bucket}/${fpath}`;
        if (photos.has(key) && !(opts && opts.upsert)) return { data: null, error: { message: 'Fayl artıq var.' } };
        photos.set(key, { buf: Buffer.from(buf), contentType: (opts && opts.contentType) || 'image/jpeg' });
        return { data: { path: fpath }, error: null };
      },
      getPublicUrl: (fpath) => ({ data: { publicUrl: `/demo-photos/${bucket}/${fpath}` } }),
    }),
  };

  return fake;
}

module.exports = { extend, DEFAULTS };
