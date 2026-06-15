#!/usr/bin/env node
/**
 * GramNetwork Auto-Pilot — Multi Account
 * Jalankan auto-claim + task completion + daily untuk SEMUA akun
 *
 * Usage: node run-all.js
 * Output: realtime per akun + summary table
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ACCOUNTS_DIR = path.join(__dirname, 'accounts');
const SCRIPT = path.join(__dirname, 'auto-claim.js');
const LOG_DIR = path.join(__dirname, 'logs');
const STATE_FILE = path.join(__dirname, 'data', 'last_state.json');

// ── Ensure dirs ──
[LOG_DIR, path.dirname(STATE_FILE)].forEach(d => {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
});

// ── Load previous state for delta ──
function loadPrevState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
  } catch { return {}; }
}
function saveState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

// ── Get accounts ──
function getAccounts() {
  if (!fs.existsSync(ACCOUNTS_DIR)) return [];
  return fs.readdirSync(ACCOUNTS_DIR)
    .filter(name => {
      const dir = path.join(ACCOUNTS_DIR, name);
      return fs.statSync(dir).isDirectory() &&
             fs.existsSync(path.join(dir, 'initdata.txt'));
    })
    .sort();
}

// ── Parse balance from auto-claim.js output ──
function parseOutput(output, name) {
  const result = { name, claimed: false, delta: 0, finalBalance: '?', status: '✅', miningStatus: '?' };

  // Balance: 💰 24.15 → 25.10 GRM
  const balMatch = output.match(/💰\s*([\d.]+)\s*→\s*([\d.]+)\s*GRM/);
  if (balMatch) {
    result.initBalance = parseFloat(balMatch[1]);
    result.finalBalance = parseFloat(balMatch[2]);
    result.delta = result.finalBalance - (result.initBalance || 0);
  }

  // Claim status
  if (output.includes('CLAIMED!')) {
    const m = output.match(/CLAIMED!\s*\+?([\d.]+)?/);
    result.claimed = true;
    result.claimedAmount = m && m[1] ? parseFloat(m[1]) : null;
  }

  // Mining status — flexible match: ⏳ ... time
  const miningMatch = output.match(/⏳[^\n]*([\d:]{8})/);
  const newMiningMatch = output.match(/Mining baru|mining dimulai|Mining baru \(4 jam\)/i);
  if (miningMatch) result.miningStatus = miningMatch[1];
  else if (newMiningMatch) result.miningStatus = 'BARU';
  else result.miningStatus = '?';

  // Tasks
  const tasksMatch = output.match(/➡️\s*(\d+)\s*berhasil/);
  result.tasksDone = tasksMatch ? parseInt(tasksMatch[1]) : 0;

  // Daily
  result.dailyClaimed = output.includes('✅') && output.match(/Day\s*(\d+)/)?.[1] || null;

  // Error
  if (output.includes('❌ initdata') || output.includes('expired')) {
    result.status = '❌ EXPIRED';
    result.error = 'initData expired';
  } else if (output.includes('Parse error') || output.includes('Timeout')) {
    result.status = '⚠️ RETRY';
  }

  return result;
}

// ── Main ──
const accounts = getAccounts();
const prevState = loadPrevState();

if (accounts.length === 0) {
  console.log('');
  console.log('  ╔═══════════════════════════════════════════════╗');
  console.log('  ║  ❌ Belum ada akun!                           ║');
  console.log('  ╚═══════════════════════════════════════════════╝');
  console.log('');
  console.log('  Cara tambah akun:');
  console.log('    mkdir -p accounts/akun1');
  console.log('    node get-initdata.js   # atau paste manual ke initdata.txt');
  console.log('');
  process.exit(1);
}

const t = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
const now = new Date().toLocaleString('id-ID', {
  timeZone: 'Asia/Jakarta',
  day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit'
}).replace(/\//g, '/');

console.log('');
console.log('  ╔════════════════════════════════════════════════════════╗');
console.log(`  ║  🚀 GRAMNETWORK AUTO-PILOT            ${now}  ║`);
console.log(`  ║  📋 ${String(accounts.length).padStart(2)} akun registered                          ║`);
console.log('  ╚════════════════════════════════════════════════════════╝');
console.log('');

// Progress bar chars
const bar = '█';
const empty = '░';

const results = [];
const startTime = Date.now();

// Per-account state tracking
const state = { ...prevState, lastRun: new Date().toISOString() };

for (let i = 0; i < accounts.length; i++) {
  const name = accounts[i];
  const accountDir = path.join(ACCOUNTS_DIR, name);
  const logFile = path.join(LOG_DIR, `${name.replace(/[^a-zA-Z0-9_-]/g, '_')}.log`);
  const timestamp = new Date().toISOString().replace(/T/, ' ').substring(0, 19);

  // Header per akun
  const progress = bar.repeat(i + 1) + empty.repeat(accounts.length - i - 1);
  console.log(`  ┌─[${i + 1}/${accounts.length}] ${progress} ${name}`);
  console.log(`  │`);

  try {
    const output = execSync(`node "${SCRIPT}" "${accountDir}" 2>&1`, {
      timeout: 180000,
      cwd: __dirname,
    }).toString();

    // Save log
    fs.appendFileSync(logFile, `\n=== ${timestamp} ===\n${output}\n`);

    const r = parseOutput(output, name);
    results.push(r);

    // ── Status line ──
    const initB = r.initBalance !== undefined ? r.initBalance.toFixed(2) : '?';
    const finalB = r.finalBalance !== undefined ? r.finalBalance.toFixed(2) : '?';

    let statusLine = `  │  💰 ${initB} → ${finalB} GRM`;
    if (r.delta !== 0) {
      const sign = r.delta > 0 ? '+' : '';
      statusLine += `  (${sign}${r.delta.toFixed(2)})`;
    }
    console.log(statusLine);

    if (r.claimed) {
      const amt = r.claimedAmount ? ` +${r.claimedAmount} GRM` : '';
      console.log(`  │  ⛏️  CLAIMED${amt}`);
    }

    if (r.tasksDone > 0) {
      console.log(`  │  📋 Tasks completed: ${r.tasksDone}`);
    }

    if (r.miningStatus) {
      console.log(`  │  ⏳ Mining: ${r.miningStatus}`);
    }

    if (r.dailyClaimed) {
      console.log(`  │  🎁 Daily: Day ${r.dailyClaimed}`);
    }

    // Save per-account state
    state[name] = { balance: r.finalBalance, lastClaim: r.claimed ? new Date().toISOString() : (prevState[name]?.lastClaim || null) };
    console.log(`  │`);
    console.log(`  └─ ✅ Done`);

  } catch (e) {
    const err = e.stderr ? e.stderr.toString() : e.message;
    results.push({ name, status: '❌', error: err.substring(0, 80) });
    console.log(`  │  ❌ ERROR: ${err.substring(0, 60)}`);
    console.log(`  └─ ❌ Failed`);
  }

  // Gap antar akun
  if (i < accounts.length - 1) {
    const gap = 2000 + Math.floor(Math.random() * 4000);
    console.log('');
    console.log(`  ⏳ Next in ${(gap / 1000).toFixed(1)}s...`);
    console.log('');
    require('child_process').execSync(`sleep ${gap / 1000}`);
  }
}

// ── SUMMARY TABLE ──
const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
const totalDelta = results.reduce((s, r) => s + (r.delta || 0), 0);
const totalBalance = results.reduce((s, r) => s + (r.finalBalance || 0), 0);
const claimedCount = results.filter(r => r.claimed).length;

console.log('');
console.log('  ╔═══════════════════════════════════════════════════════════════════╗');
console.log('  ║  📊 SUMMARY                                           ║');
console.log('  ╠═══════════════════════════════════════════════════════════════════╣');

results.forEach(r => {
  const deltaStr = r.delta !== undefined && r.delta !== 0
    ? (r.delta > 0 ? `🟢 +${r.delta.toFixed(2)}` : `🔴 ${r.delta.toFixed(2)}`)
    : (r.initBalance !== undefined ? '  ─  ' : '     ');
  const bal = r.finalBalance !== undefined ? r.finalBalance.toFixed(2) : '  ?  ';
  console.log(`  ║  ${r.status} ${String(r.name).padEnd(10)} 💰 ${String(bal).padStart(7)} GRM  ${deltaStr}   ║`);
});

console.log('  ╠═══════════════════════════════════════════════════════════════════╣');
const deltaSign = totalDelta >= 0 ? '+' : '';
console.log(`  ║  ⏱️  ${elapsed.padEnd(6)}s   💰 Total: ${totalBalance.toFixed(2).padStart(7)} GRM  (${deltaSign}${totalDelta.toFixed(2)})     ║`);
if (claimedCount > 0) console.log(`  ║  ⛏️  ${String(claimedCount).padEnd(6)} accounts claimed                               ║`);
console.log('  ╚═══════════════════════════════════════════════════════════════════╝');
console.log('');
console.log(`  📁 Logs: ${LOG_DIR}/`);

// Save state
saveState(state);