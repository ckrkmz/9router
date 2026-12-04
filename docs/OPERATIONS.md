# Enterprise Operations

This is a concise deployment and maintenance guide. For detailed recovery and
enterprise feature notes, see [enterprise operations](enterprise-operations.md)
and [log privacy](architecture/log-privacy.md).

## Install and Run

- Install the enterprise build and configure a `9router.service` systemd unit
  with its environment file, service account, `DATA_DIR`, and `PORT`.
- Use port `20128` unless the deployment configures another port. Limit direct
  network access and put a trusted reverse proxy in front of the service.
- Set `JWT_SECRET` and, for remote setup, a unique `INITIAL_PASSWORD` before first launch.
  With no password configured, read `DATA_DIR/initial-password` on the host and
  sign in locally to change it. The CLI's **Reset Password** action generates
  a new file and revokes existing sessions. Set deployment-specific `API_KEY_SECRET` and
  `MACHINE_ID_SALT` as well. Store secrets in a restricted environment file,
  not in source control or logs. Preserve them for recovery.
- Start and inspect the service using `systemctl start 9router.service` and
  `systemctl status 9router.service`. Check its journal if startup fails.
- Set `DATA_DIR` explicitly. SQLite lives at `DATA_DIR/db/data.sqlite`, with
  WAL/SHM sidecars; migration backups live under `DATA_DIR/db/backups/`.
  Encryption keys, machine identity, and catalog files also live in `DATA_DIR`.
  Legacy recovery files have their plaintext gateway keys removed after migration.
  If you restore one of those files, rotate or reissue the affected keys.
- Use Node 22.5+ with the signed enterprise CLI for built-in SQLite.
  `ALLOW_SQLJS=1` opts into the bundled in-memory fallback, which can lose
  writes on a crash. The enterprise CLI does not download SQLite or Unix tray
  packages at startup. Use the signed updater for new versions.
- The signed archive includes the browser automation package and the HTTP
  client’s native bindings for the release build platform. Provision any
  browser executable required by a provider separately.

## Reverse Proxy

- Set `TRUSTED_PROXIES` to the actual proxy IPs or CIDRs; only loopback peers
  are trusted by default. Do not trust arbitrary client networks.
- The proxy must append the actual peer to `X-Forwarded-For` or replace the
  header. If using only `X-Real-IP`, overwrite incoming values with the
  observed client address. `TRUST_PROXY` is not used.
- Preserve the public `Host`, or overwrite `X-Forwarded-Host` and
  `X-Forwarded-Proto` with the public host and scheme. Dashboard API writes
  using a session cookie must come from that origin or `NEXT_PUBLIC_BASE_URL`.
- Audit IPs are the verified TCP peer, not `X-Forwarded-For`; behind a proxy
  they can identify the proxy rather than the original client.
- Configure TLS and appropriate external access controls at the proxy. Set
  secure cookie behavior appropriately for the deployment.
- Turning off tunnel dashboard access blocks dashboard pages and APIs on
  forwarded traffic, including traffic from reverse proxies. Use the direct
  server connection to administer the dashboard. The health probe and the
  separately keyed inference API remain available through the proxy.
- SAML sign-in requires HTTPS outside localhost development. Route the SAML
  start and assertion endpoints to the same server process; request IDs expire
  after ten minutes and are lost on restart.

## Private Providers

Provider model discovery, provider node validation and registration, and HTTP
relay tests block private destinations by default. The probes connect directly
so they can verify the destination address. Set
`ALLOW_PRIVATE_PROVIDER_URLS=true` and restart to use intentionally private
providers such as local Ollama or LM Studio. Use this only when dashboard
administrators are trusted to reach services on the instance's private networks.
The opt-in still blocks link-local and unspecified addresses. Standard forward
proxy pools may use a private proxy without this setting; their test connects to
a fixed public HTTPS destination and never follows redirects.

## Signed Updates

- A release maintainer runs `scripts/enterprise/pack-release.sh <version> [<commit>]`
  outside CI, then uploads the tarball and checksum it produced to the matching
  draft release. From the same machine, run `scripts/enterprise/sign-release.sh <version>`.
  It checks the draft commit and archive against the local manifest, signs the
  checksum, and publishes the release. Protect the private key separately from CI.
- On the host, root runs `scripts/enterprise/install-updater.sh` once. It
  installs the updater, trusted public signers and systemd path/service units.
  Check availability with `update --check`.
- A dashboard update writes `DATA_DIR/update-request`; the path unit launches
  the privileged updater, which ignores the file contents and selects the latest
  release. Its default watch path is `/opt/9router_data/update-request`: if
  `DATA_DIR` differs, configure the path unit and updater environment to match.
- The updater verifies the SSH signature and SHA-256 checksum and tests the
  archive with an empty npm cache before stopping the service. It installs
  offline with lifecycle scripts disabled. It backs up by default, restarts
  the service, and rolls back if the health check fails and the previous
  package can also install offline. Keep a recovery copy when upgrading from
  a release that did not bundle its dependencies. Automatic latest updates
  refuse downgrades; explicit version selection is a separate operator action.
- Update backups use `--no-secrets`: do not treat them as complete recovery
  backups. Check update status and service health after an update.

## Backup and Recovery

- Schedule protected, off-host full `DATA_DIR` backups, including the matching
  encryption key and environment/identity files. Use a SQLite-consistent
  backup procedure, or stop the service before copying the complete directory;
  never mix a restored database with stale WAL/SHM files.
- A `--no-secrets` backup omits secret files and removes provider credentials
  from the database copy. After restoring it, reconnect providers and
  reconfigure authenticated proxies and provider header overrides. Keep a
  full backup for recovery.
- Keep the service unit, drop-ins, proxy configuration, and matching release
  artifact separately. Test restores in an isolated environment before relying
  on them. Reapply key revocations made since the backup before reopening traffic.
- Pre-migration backups are lightweight, omit `requestDetails`, and require
  manual restoration. Older snapshots can contain plaintext secrets. Protect
  them and apply a deliberate retention policy.

## Logs and Privacy

- Request details store metadata by default. `ENABLE_REQUEST_LOGS` controls
  metadata logging only; privileged, time-limited debug capture stores redacted
  bodies temporarily. Existing historical files and external backups are not
  automatically erased by disabling capture.
- `auditRetentionDays` defaults to 90 days, capped by
  `LOG_RETENTION_MAX_DAYS` (default ceiling 90; accepted range 1-3650).
  Retention covers usage history, daily aggregates, request details and audit
  entries. Treat SQLite, logs, and backups as sensitive.
- Monitor free disk space and review the linked privacy guide for capture expiry,
  cleanup behavior, and audit limitations.

## Health and Hardening

- Probe `GET /api/health` locally and through the proxy. Also verify the
  authenticated `/v1/models` endpoint with a valid key and confirm an invalid
  key is rejected; never print credentials in shell history or logs.
- Review `scripts/enterprise/harden-service.sh` in its default dry-run mode;
  root can use `--apply` to run the service as a dedicated account with a systemd
  hardening drop-in. The script supports `--revert` and records permissions.
  Revert reports hard links and special files it skipped and still attempts to
  restart the service. Review the listed paths before retrying.
- Protect the data directory and environment file with restrictive ownership
  and permissions. Review firewall rules, proxy trust, service status, and
  disk capacity regularly.
- From a development checkout, `scripts/enterprise/check.sh` runs the focused
  enterprise regression suite with isolated temporary home and data directories.
