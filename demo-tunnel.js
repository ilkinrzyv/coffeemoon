'use strict';
// ══════════════════════════════════════════════════════════════════════════
//  DEMO + CLOUDFLARE QUICK TUNNEL  —  `npm run demo:tunnel`
// ══════════════════════════════════════════════════════════════════════════
//  2-ci mərhələ (DEMO-PLAN.md): müştəri öz telefonunda sınayır. Kamera, QR
//  oxuma, PWA quraşdırması brauzerdə yalnız HTTPS-də işləyir; `localhost`
//  telefon üçün HTTPS deyil. Quick Tunnel müvəqqəti `https://….trycloudflare.com`
//  ünvanı verir — nə hesab, nə domen lazımdır.
//
//  Bu skript iki əmri (`npm run demo` + `cloudflared tunnel --url …`) birləşdirir
//  və tunel ünvanını tapıb telefon üçün HAZIR linki (`…/demo`) çap edir.
//  Əl ilə də eyni şeyi etmək olar — təlimat DEMO-PLAN.md-dədir.
//
//  Ctrl-C → həm tunel, həm demo bağlanır, ünvan yox olur, data silinir.
// ══════════════════════════════════════════════════════════════════════════

const { spawn } = require('child_process');
const demo = require('./demo');          // yaddaş bazası və .env söndürülməsi ORADA qurulur

const BIN = process.env.CLOUDFLARED || 'cloudflared';

(async () => {
  const d = await demo.start();          // linkləri (localhost ilə) çap edir

  console.log('🌐  Tunel açılır (cloudflared)…');
  const cf = spawn(BIN, ['tunnel', '--no-autoupdate', '--url', `http://localhost:${d.port}`],
                   { stdio: ['ignore', 'pipe', 'pipe'] });

  cf.on('error', (e) => {
    if (e.code === 'ENOENT') {
      console.error('\n❌  `cloudflared` tapılmadı. Quraşdırın və yenidən cəhd edin:');
      console.error('    macOS:   brew install cloudflared');
      console.error('    Windows: winget install --id Cloudflare.cloudflared');
      console.error('    Linux:   https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/');
      console.error('    Demo özü işləyir — noutbukda yuxarıdakı localhost linkləri ilə davam edə bilərsiniz.\n');
    } else {
      console.error('❌  cloudflared başlamadı:', e.message);
    }
  });

  // cloudflared ünvanı stderr-ə (bəzən stdout-a) çərçivə içində yazır.
  let shown = false, tail = '';
  const watch = (chunk) => {
    tail = (tail + chunk.toString()).slice(-4000);
    const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(tail);
    if (m && !shown) {
      shown = true;
      console.log('\n══════════════════════════════════════════════════════════════');
      console.log('  📱  TELEFONDA AÇIN:');
      console.log(`      ${m[0]}/demo`);
      console.log('  Bütün panellər həmin səhifədədir. Ctrl-C → tunel və demo bağlanır.');
      console.log('  ⚠️  Ünvanı bilən hər kəs demonu aça bilər — yalnız görüş müddətində açıq saxlayın.');
      console.log('══════════════════════════════════════════════════════════════\n');
    }
  };
  cf.stdout.on('data', watch);
  cf.stderr.on('data', watch);
  cf.on('exit', (code) => {
    if (!shown) console.error(`❌  Tunel bağlandı (kod ${code}). Son çıxış:\n${tail.slice(-1200)}`);
    else console.log('🔌  Tunel bağlandı.');
    d.server.close();
    process.exit(code || 0);
  });

  const stop = () => { cf.kill('SIGTERM'); setTimeout(() => process.exit(0), 1500).unref(); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
})().catch((e) => {
  console.error('❌  Demo başlamadı:', e.stack || e.message);
  process.exit(1);
});
