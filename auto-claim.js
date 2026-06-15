#!/usr/bin/env node
/**
 * GramNetwork Auto-Pilot — Single Account
 * Auto-claim mining + task completion + daily reward
 *
 * Usage:
 *   node auto-claim.js <account_dir>
 *   node auto-claim.js accounts/akun1
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

// ── CONFIG ──────────────────────────────────────────────
const BASE = 'app.gramnetwork.online';
const TIMEOUT = 25000; // ms

// Rotating User-Agents (anti-bot)
const UAS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
];
let uaIdx = 0;
function nextUA() {
  uaIdx = (uaIdx + 1) % UAS.length;
  return UAS[uaIdx];
}

// ── HELPERS ─────────────────────────────────────────────
const delay = ms => new Promise(r => setTimeout(r, ms));
const rand = (min, max) => min + Math.floor(Math.random() * (max - min));

// ── INIT DATA ────────────────────────────────────────────
function loadInit(accountDir) {
  const p = path.join(accountDir, 'initdata.txt');
  if (!fs.existsSync(p)) {
    console.error(`   ❌ initdata.txt tidak ditemukan di ${accountDir}`);
    return null;
  }
  const d = fs.readFileSync(p, 'utf-8').trim();
  if (!d) { console.error('   ❌ initdata.txt kosong!'); return null; }
  return d;
}

// ── HTTP REQUEST ─────────────────────────────────────────
function req(method, ep, body) {
  return new Promise(resolve => {
    const url = new URL(ep, `https://${BASE}`);
    const opts = {
      hostname: url.hostname,
      path: url.pathname + url.search,
      method,
      headers: {
        'User-Agent': nextUA(),
        'Accept': 'application/json, text/plain, */*',
        'Accept-Language': 'en-US,en;q=0.9,id;q=0.8',
        'Origin': `https://${BASE}`,
        'Referer': `https://${BASE}/`,
      }
    };
    if (body) {
      opts.headers['Content-Type'] = 'application/x-www-form-urlencoded';
    }

    const r = https.request(opts, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        if (!d.trim()) return resolve({ success: false, message: 'Empty response', status: res.statusCode });
        try {
          resolve(JSON.parse(d));
        } catch (e) {
          resolve({ success: false, message: 'Parse error', raw: d.substring(0, 100), status: res.statusCode });
        }
      });
    });
    r.on('error', e => resolve({ success: false, message: e.message }));
    r.setTimeout(TIMEOUT, () => { r.destroy(); resolve({ success: false, message: 'Timeout' }); });
    if (body) r.write(body);
    r.end();
  });
}

// ── API CALLS ────────────────────────────────────────────
function api(method, ep, initData, extra) {
  const enc = encodeURIComponent;
  const params = new URLSearchParams();
  params.append('initData', initData);
  if (extra) for (const [k, v] of Object.entries(extra)) params.append(k, v);

  if (method === 'GET') {
    const base = `${ep}?initData=${enc(initData)}`;
    return req('GET', base);
  }
  return req('POST', ep, params.toString());
}

const get = (ep, i) => api('GET', ep, i);
const post = (ep, i, e) => api('POST', ep, i, e);

// Retry with delay
async function retryGet(ep, initData, tries = 3) {
  for (let i = 0; i < tries; i++) {
    if (i > 0) await delay(rand(1000, 2000));
    const r = await get(ep, initData);
    if (r.success) return r;
  }
  return get(ep, initData);
}

// ── PARSE USER FROM INITDATA ─────────────────────────────
function parseUser(initData) {
  try {
    const params = new URLSearchParams(initData);
    const userStr = params.get('user');
    if (userStr) return JSON.parse(decodeURIComponent(userStr));
  } catch (e) {}
  return null;
}

// ── PROCESS ONE ACCOUNT ──────────────────────────────────
async function processAccount(accountDir) {
  const name = path.basename(accountDir);
  let tasksOk = 0, tasksSkip = 0;

  // ── HEADER ─────────────────────────────────────────────
  console.log('');
  console.log(`  ╔══ ${'═'.repeat(42)}╗`);
  console.log(`  ║  👤 ${name.padEnd(39)}║`);
  console.log(`  ╚${'═'.repeat(44)}╝`);

  const init = loadInit(accountDir);
  if (!init) return { name, tasksOk: 0, tasksSkip: 0, claimed: false, delta: 0, balance: '?', error: 'no initData' };

  const tgUser = parseUser(init);
  const displayName = tgUser ? `@${tgUser.username || tgUser.first_name || '?'}` : name;

  // ── 1. CEK USER ────────────────────────────────────────
  console.log('');
  console.log('  📡 CEK USER...');
  await delay(rand(500, 1500));
  const u = await retryGet('/api/get_user_data.php', init);
  if (!u.success || !u.user) {
    console.log(`  ❌ ${u.message || 'Gagal'} — initData mungkin expired`);
    return { name, tasksOk: 0, tasksSkip: 0, claimed: false, delta: 0, balance: '?', error: 'expired' };
  }

  const ud = u.user || {};
  const initBalance = parseFloat(ud.total_balance) || 0;
  const username = ud.username || tgUser?.username || tgUser?.first_name || displayName;
  const miningStatus = (ud.mining_status || '?').toUpperCase();
  const claimIn = ud.claim_in || '?';

  console.log(`  👤 ${username}`);
  console.log(`  💰 Balance: ${initBalance.toFixed(2)} GRM`);
  console.log(`  ⛏️  Mining: ${miningStatus} | ⏳ ${claimIn}`);

  // ── 2. AUTO-COMPLETE TASKS ─────────────────────────────
  console.log('');
  console.log('  📋 AUTO-COMPLETE TASKS...');
  await delay(rand(800, 2000));
  const tasks = await retryGet('/api/get_tasks.php', init);

  if (tasks.success && Array.isArray(tasks.tasks)) {
    const todo = tasks.tasks.filter(x => !x.is_completed);
    if (todo.length === 0) {
      console.log('  ✅ Semua tasks selesai!');
    } else {
      console.log(`  📝 ${todo.length} task menunggu...`);
      for (const t of todo) {
        await delay(rand(600, 2000));
        const r = await post('/api/complete_task.php', init, { task_id: t.id });
        if (r.success) {
          const reward = t.reward || '?';
          console.log(`  ✅ [${t.id}] ${t.title}  +${reward} GRM`);
          tasksOk++;
        } else {
          const reason = (r.message || 'skip').substring(0, 35);
          console.log(`  ⏭️  [${t.id}] ${t.title}  (${reason})`);
          tasksSkip++;
        }
      }
      console.log(`  ➡️  ${tasksOk} berhasil, ${tasksSkip} skip`);
    }
  } else {
    console.log('  ⚠️  Gagal mengambil daftar task');
  }

  // ── 3. MINING CLAIM ────────────────────────────────────
  console.log('');
  console.log('  ⛏️  MINING CLAIM...');
  const status = (ud.mining_status || '').toLowerCase();
  const isReady = status.includes('ready') || claimIn === 'Ready' || claimIn === '00:00:00';
  const isActive = status.includes('mining') || status.includes('active');
  let claimed = false;
  let claimedAmount = null;

  if (isReady) {
    await delay(rand(800, 2000));
    const c = await post('/api/claim_mining.php', init);
    if (c.success) {
      claimedAmount = parseFloat(c.amount || c.reward) || null;
      console.log(`  ✅ CLAIMED!  +${claimedAmount !== null ? claimedAmount + ' GRM' : '?'}`);
      claimed = true;
    } else {
      console.log(`  ⏭️  ${c.message || 'skip'} — coba mulai session baru`);
    }
    // Start next session
    await delay(rand(1000, 3000));
    const s = await post('/api/start_mining.php', init);
    console.log(`  ${s.success ? '✅' : '⚠️'} Mining session baru: ${s.success ? 'dimulai (4 jam)' : (s.message || '?')}`);
  } else if (isActive) {
    console.log(`  ⏳ Masih active — sisa: ${claimIn}`);
  } else {
    console.log('  🆕 Mulai mining baru...');
    await delay(rand(800, 2000));
    const s = await post('/api/start_mining.php', init);
    console.log(`  ${s.success ? '✅' : '❌'} Mining dimulai: ${s.success ? '4 jam ke depan' : (s.message || '')}`);
  }

  // ── 4. DAILY CLAIM ────────────────────────────────────
  console.log('');
  console.log('  🎁 DAILY CLAIM...');
  await delay(rand(500, 1500));
  const d = await post('/api/claim_daily.php', init);
  if (d.success) {
    const amt = d.amount || d.reward || '?';
    const day = d.day || '?';
    console.log(`  ✅ +${amt} GRM  (Day ${day})`);
  } else {
    const msg = d.message || 'already';
    const m = msg.match(/(\d+)h\s*(\d+)m/);
    if (m) {
      console.log(`  ⏭️  Sudah claim — coba lagi ${m[1]}j ${m[2]}m`);
    } else {
      console.log(`  ⏭️  ${msg}`);
    }
  }

  // ── 5. FINAL BALANCE ───────────────────────────────────
  console.log('');
  console.log('  📊 FINAL...');
  await delay(rand(800, 2000));
  const f = await retryGet('/api/get_user_data.php', init);
  const finalBalance = (f.success && f.user) ? parseFloat(f.user.total_balance) || 0 : initBalance;
  const delta = finalBalance - initBalance;

  console.log(`  💰 ${initBalance.toFixed(2)} → ${finalBalance.toFixed(2)} GRM  ${delta >= 0 ? '🟢' : '🔴'} ${delta >= 0 ? '+' : ''}${delta.toFixed(2)}`);
  console.log('');

  return {
    name,
    username,
    tasksOk,
    tasksSkip,
    claimed,
    claimedAmount,
    initBalance,
    finalBalance,
    delta,
    miningStatus: isActive ? claimIn : miningStatus,
    error: null
  };
}

// ── CLI ENTRY ────────────────────────────────────────────
const accountDir = process.argv[2];

if (!accountDir) {
  console.error('');
  console.error('  ❌ Usage: node auto-claim.js <account_dir>');
  console.error('  ❌ Example: node auto-claim.js accounts/akun1');
  console.error('');
  process.exit(1);
}

const fullPath = path.resolve(accountDir);
if (!fs.existsSync(fullPath)) {
  console.error(`\n  ❌ Directory not found: ${fullPath}\n`);
  process.exit(1);
}

processAccount(fullPath)
  .then(result => {
    if (result.error === 'expired') {
      console.log('\n  ⚠️  initData expired — perlu fresh dari Telegram Desktop\n');
    }
    console.log('  ✅ Selesai!\n');
  })
  .catch(e => {
    console.error('\n  ❌ Fatal error:', e.message, '\n');
    process.exit(1);
  });