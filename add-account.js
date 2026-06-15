#!/usr/bin/env node
/**
 * Add GramNetwork Account — tambah akun baru dengan guided flow
 *
 * Usage:
 *   node add-account.js
 */

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const ACCOUNTS_DIR = path.join(__dirname, 'accounts');

if (!fs.existsSync(ACCOUNTS_DIR)) fs.mkdirSync(ACOUNTS_DIR, { recursive: true });

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

// ── UI helpers ───────────────────────────────────────────
const print = (msg = '') => process.stdout.write(msg + '\n');
const printBox = (lines) => {
  const w = 50;
  lines.forEach((l, i) => {
    if (i === 0) print(`  ╔${'═'.repeat(w)}╗`);
    print(`  ║  ${l.padEnd(w)}║`);
    if (i === lines.length - 1) print(`  ╚${'═'.repeat(w)}╝`);
  });
  print('');
};

// ── Parse user from initData ─────────────────────────────
function parseUser(initData) {
  try {
    const params = new URLSearchParams(initData);
    const userStr = params.get('user');
    if (userStr) return JSON.parse(decodeURIComponent(userStr));
  } catch (e) {}
  return null;
}

// ── Main ─────────────────────────────────────────────────
print('');
printBox([
  '➕ Tambah Akun GramNetwork',
  `📁 Folder: ${ACCOUNTS_DIR}/`,
]);

// List existing accounts
const existing = fs.readdirSync(ACCOUNTS_DIR)
  .filter(name => {
    const dir = path.join(ACCOUNTS_DIR, name);
    return fs.statSync(dir).isDirectory() && fs.existsSync(path.join(dir, 'initdata.txt'));
  })
  .sort();

if (existing.length > 0) {
  print(`  📋 Akun terdaftar (${existing.length}):`);
  existing.forEach((name, i) => {
    const initData = fs.readFileSync(path.join(ACCOUNTS_DIR, name, 'initdata.txt'), 'utf-8').trim();
    let info = '?';
    try {
      const user = parseUser(initData);
      if (user) info = `@${user.username || user.first_name || user.id}`;
    } catch (e) {}
    print(`     ${i + 1}. ${name.padEnd(15)} ${info}`);
  });
  print('');
}

const ask = q => new Promise(res => rl.question(`  ➡️  ${q}: `, res));

(async () => {
  // Step 1: nama akun
  let name = await ask('Nama akun (contoh: akun1, bos1)');
  name = name.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!name) {
    print('');
    print('  ❌ Nama tidak valid! Huruf, angka, underscore, hyphen only.');
    print('');
    rl.close();
    return;
  }

  const accountDir = path.join(ACCOUNTS_DIR, name);
  const initPath = path.join(accountDir, 'initdata.txt');

  if (fs.existsSync(initPath)) {
    print('');
    print(`  ⚠️  Akun "${name}" sudah ada.`);
    print(`     Edit langsung: nano ${initPath}`);
    print('');
    rl.close();
    return;
  }

  if (!fs.existsSync(accountDir)) fs.mkdirSync(accountDir, { recursive: true });

  // Step 2: instructions
  print('');
  printBox([
  '🔑 Cara dapat initData:',
  '',
  '1. Buka Telegram Desktop',
  '2. Buka GramNetwork mini app',
  '3. Klik kanan → Inspect (F12)',
  '4. Tab Console → ketik:',
  '',
  '   copy(window.Telegram.WebApp.initData)',
  '',
  '5. Paste hasilnya di bawah',
]);

  // Step 3: get initData
  let initData = await ask('Paste initData');
  initData = initData.trim();

  if (!initData || !initData.includes('hash=')) {
    print('');
    print('  ❌ Format tidak valid! initData harus mengandung "hash="');
    print('     Pastikan kamu paste dari Console Telegram (F12)');
    print('');
    rl.close();
    return;
  }

  // Validate & preview
  const user = parseUser(initData);
  if (user) {
    print('');
    print(`  ✅ User: @${user.username || user.first_name || '?'}  (ID: ${user.id})`);
  } else {
    print('');
    print('  ⚠️  Tidak bisa parse user dari initData — tetap disimpan');
  }

  // Save
  fs.writeFileSync(initPath, initData, 'utf-8');

  print('');
  printBox([
  '💾 Berhasil disimpan!',
  `   Path: accounts/${name}/initdata.txt`,
]);

  // Confirm
  print('  🚀 Jalankan:');
  print(`     node run-all.js        → proses semua akun`);
  print(`     node auto-claim.js accounts/${name}  → proses 1 akun`);
  print('');
  print('  ⏰ Auto-claim tiap 4 jam via cron (sudah configured)');
  print('');

  rl.close();
})();