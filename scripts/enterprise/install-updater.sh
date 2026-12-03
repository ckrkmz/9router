#!/usr/bin/env bash
# One-time host setup for scripts/enterprise/update.sh. Run as root from a checkout
# (or a copy of scripts/enterprise/) on the 9router host:
#   sudo scripts/enterprise/install-updater.sh
# Replaces /usr/bin/update (the guard that blocks the Community Scripts updater)
# with the enterprise updater and enables dashboard-triggered updates.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
[[ "$(id -u)" == 0 ]] || { echo "run as root" >&2; exit 1; }

if [[ -f /usr/bin/update ]] && ! grep -q '9router enterprise updater' /usr/bin/update; then
  cp -p /usr/bin/update "/usr/bin/update.before-enterprise-updater"
fi
install -m 755 "$here/update.sh" /usr/bin/update
install -d -m 755 /usr/local/lib/9router-update
install -m 644 "$here/backup.py" /usr/local/lib/9router-update/backup.py
# Public key that signs releases. Installed only from here (by root, by hand), never
# fetched from GitHub, so a compromised GitHub account cannot replace it.
install -d -m 755 /etc/9router-update
install -m 644 "$here/release-signers" /etc/9router-update/allowed_signers
install -m 644 "$here/systemd/update.service" /etc/systemd/system/9router-update.service
install -m 644 "$here/systemd/update.path" /etc/systemd/system/9router-update.path
systemctl daemon-reload
systemctl enable --now 9router-update.path
echo "Installed. Check with: update --check"
if [[ -f "$here/harden-service.sh" ]]; then
  echo "Optionally run harden-service.sh --apply to run the service as a dedicated user"
fi
