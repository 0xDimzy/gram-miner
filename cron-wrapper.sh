#!/bin/bash
# Wrapper untuk cron — nambah jitter random 0-30 menit sebelum jalan
# Biar ga selalu pas di jam yang sama (anti bot detection)

# Random delay 0-1800 detik (0-30 menit)
JITTER=$(( RANDOM % 1800 ))
echo "[$(date)] Jitter sleep ${JITTER}s..."
sleep $JITTER

# Jalanin
cd /root/gram-miner
node run-all.js >> /root/gram-miner/logs/cron-$(date +%Y%m%d).log 2>&1