# GramNetwork Auto-Pilot

Auto-claim bot untuk [GramNetwork](https://app.gramnetwork.online) — otomatis claim mining rewards, complete tasks, dan daily reward untuk multiple akun.

![Node.js](https://img.shields.io/badge/Node.js-18+-green) ![License](https://img.shields.io/badge/License-MIT-yellow)

---

## Features

- ⛏️ **Auto Mining Claim** — claim rewards setiap 4 jam otomatis
- 📋 **Auto Task Completion** — complete semua task yang bisa di-automate
- 🎁 **Daily Reward** — auto claim bonus harian
- 👥 **Multi-Account** — support unlimited akun sekaligus
- ⏰ **Cron Automation** — jalan otomatis tiap 4 jam dengan random delay
- 🛡️ **Anti-Bot** — rotating User-Agent, random delay, error handling

---

## Quick Start

### 1. Install Dependencies

```bash
cd /root/gram-miner
npm install
```

### 2. Tambah Akun

```bash
node add-account.js
```

Ikuti instruksi di screen:
- Masukkan nama akun (contoh: `akun1`)
- Buka GramNetwork di **Telegram Desktop**
- F12 → Console → ketik `copy(window.Telegram.WebApp.initData)`
- Paste hasilnya

### 3. Jalankan

```bash
# Proses semua akun
node run-all.js

# Proses 1 akun saja
node auto-claim.js accounts/akun1
```

---

## Struktur

```
gram-miner/
├── accounts/           # initData tiap akun
│   ├── akun1/
│   │   └── initdata.txt
│   └── akun2/
│       └── initdata.txt
├── auto-claim.js       # Proses 1 akun
├── run-all.js          # Proses semua akun + summary
├── add-account.js      # Tambah akun baru (interactive)
├── cron-wrapper.sh     # Cron wrapper + jitter
├── data/
│   └── last_state.json # Track balance tiap akun
└── logs/               # Log per akun + cron
```

---

## Automation (Cron)

Sudah configured untuk jalan otomatis tiap **4 jam**:

```cron
0 */4 * * * /root/gram-miner/cron-wrapper.sh
```

`cron-wrapper.sh` menambah random delay 0–30 menit sebelum jalan, jadi tidak ada pattern yang bisa dideteksi.

### Cek Status Cron

```bash
crontab -l | grep gram
```

### Manual Test Cron

```bash
/root/gram-miner/cron-wrapper.sh
```

---

## Output Example

```
  ╔════════════════════════════════════════════════════════╗
  ║  🚀 GRAMNETWORK AUTO-PILOT          15/06/2026, 19.40  ║
  ║  📋  3 akun registered                          ║
  ╚════════════════════════════════════════════════════════╝

  ┌─[1/3] █░░ akun1
  │  👤 stayclaw
  │  💰 25.10 → 25.10 GRM  🟢 +0.00
  │  ⏳ Mining: 16:19:41
  └─ ✅ Done

  ┌─[2/3] ██░ akun2
  │  👤 user2
  │  💰 20.95 → 22.10 GRM  🟢 +1.15
  │  ⛏️  CLAIMED! +1.15 GRM
  └─ ✅ Done

  📊 SUMMARY
  ✅ akun1      💰   25.10 GRM  🟢 +0.00
  ✅ akun2      💰   22.10 GRM  🟢 +1.15
  ✅ akun3      💰   21.75 GRM  🟢 +1.10
  ⏱️  112.5s    💰 Total: 68.95 GRM  (+2.25)
```

---

## Troubleshooting

### `initData expired`

initData GramNetwork expire dalam beberapa jam. Kalau error ini muncul:
1. Buka GramNetwork di Telegram Desktop
2. F12 → Console → `copy(window.Telegram.WebApp.initData)`
3. Paste ke `accounts/<nama_akun>/initdata.txt`

### `Parse error` / `Empty response`

Server GramNetwork lagi down atau rate-limited. Tunggu 5–10 menit, lalu coba lagi.

### Cron tidak jalan

```bash
# Cek cron status
service cron status

# Start cron
service cron start

# Atau manual test
/root/gram-miner/cron-wrapper.sh
```

### Balance tidak naik

- Mining rewards cuma bisa di-claim setiap **4 jam**
- Daily reward cuma bisa di-claim **1x per 24 jam**
- Tasks yang require join channel / like / subscribe tidak bisa di-automate (butuh aksi manual)

---

## Disclaimer

Script ini experimental dan untuk educational purpose. Uso a seu próprio risco. Tidak ada guarantee bahwa akun tidak akan di-ban. GramNetwork bisa berubah kapan saja tanpa notice.

---

## License

MIT — bebas dipake, dimodif, dijual 🍻