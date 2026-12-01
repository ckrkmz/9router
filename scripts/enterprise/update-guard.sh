#!/usr/bin/env bash
# Guard installed 24 Nov 2026. The Community Scripts updater reinstalls the
# upstream npm "9router" package, which cannot open the encrypted database of
# this enterprise build (schema 11): every API key would stop working.
cat >&2 <<"MSG"
This container runs the 9router enterprise build (0.5.123-enterprise.1).
The Community Scripts update would replace it with the upstream package,
which cannot read the encrypted database. Update has been blocked.

Upgrade with an enterprise package instead; follow the internal production
upgrade runbook (kept outside the public repository). The original updater is kept at
/usr/bin/update.community-scripts; run it only after migrating back to upstream.
MSG
exit 1
