<div align="center">

# 9Router Enterprise

**A self-hosted AI gateway for teams. One OpenAI-compatible endpoint, many providers, and the controls a company needs: per-key budgets, roles, audit trail, live visibility.**

[Features](#features) · [Quick start](#quick-start) · [Documentation](#documentation) · [Türkçe](./README.tr.md)

<img src="./docs/images/readme/dashboard.png" alt="9Router Enterprise dashboard" width="900" />

</div>

---

## What this is

9Router Enterprise is a fork of [decolua/9router](https://github.com/decolua/9router) (MIT), maintained as its own product. The upstream project is a local routing gateway: point Claude Code, Codex, Cursor, Cline or any OpenAI-compatible client at one URL and it routes the traffic across 40+ providers with format translation, model combos and multi-account fallback.

This fork keeps that engine and adds the layer a team needs when several people and CI jobs share the same provider accounts:

- who is using what, right now and historically
- how much each person or key may spend
- who may change the gateway, and a record of what they changed
- what happens when an account breaks, runs out of quota or loses its token

Everything runs on your own server. Provider credentials never leave it.

## Features

### Live visibility

<img src="./docs/images/readme/live-routes.png" alt="Live Routes" width="900" />

- **Live Routes** draws every in-flight request as it happens: account → model → client → session. Lines are ordered so they do not cross, clients are told apart by name, version, OS and key, and long session ids are shortened.
- **Gateway health** gauge and a recent-requests feed on the dashboard.
- **Provider attention badge** in the sidebar counts connections with an expired token or a failing test, so a dead account does not stay hidden.
- **Request correlation**: every request carries an id that ties the dashboard row, the log line and the upstream attempt together.

### Usage, cost and analytics

<img src="./docs/images/readme/usage-details.png" alt="Usage details" width="900" />

- Request, token and cost charts with latency percentiles, plus CSV/JSON export.
- **Prices come from [models.dev](https://models.dev)** and every request is priced individually, including cached-token rates. Estimates are labelled as estimates, not billing.
- Quota tracker for subscription-based providers, with auto-ping to start the next window on schedule.

### Keys, budgets and limits

<img src="./docs/images/readme/endpoint-keys.png" alt="API keys" width="900" />

- **Per-person gateway keys** with an owner, an expiry date and request quotas per minute, hour, day and month.
- **Token and cost budgets** per key, enforced atomically before a request is sent, on chat, `/v1/messages` and `/v1/responses` alike. Optional tokens-per-minute and concurrent-request caps.
- **Pin a key to specific provider accounts**, or switch off whole providers for one key.
- **Encrypted at rest**: keys are stored encrypted and verified through HMAC verifiers; the raw value is shown once. Rotation is atomic and available from the dashboard and the CLI.

### Routing

<img src="./docs/images/readme/combos.png" alt="Combos" width="900" />

- **Combos**: one model name that falls through an ordered list (subscription → cheap → free).
- Account strategies: round-robin, weighted, least-connections, with fallback on rate limits and errors.
- Format translation between OpenAI, Claude, Gemini and provider-native protocols; direct routes for fragile pairs.
- **RTK token saver** compresses noisy tool output (git diff, grep, ls) before it reaches the model.

### Administration and security

- **Roles**: admin and viewer, with session revocation. Pages adapt to what the viewer may do.
- **SAML single sign-on** next to the password login.
- **Audit log** of administrative actions. Request bodies are **off by default**; see [log privacy](./docs/architecture/log-privacy.md).
- **Alerts** to the dashboard bell, webhooks and Telegram: key quota at 80% and 100%, keys about to expire, providers unavailable or needing re-login, high error rate, failed health check, low disk and failed backups. Webhook targets are checked against SSRF and DNS-pinned. See [notifications](./docs/architecture/notifications.md).
- Client IPs come from the TCP socket unless the peer is loopback or listed in `TRUSTED_PROXIES`; forwarding headers from other peers are not trusted.

### Dashboard

A dark console built for daily use: sidebar with attention badges, searchable key list, per-connection rows with weight and auto-ping, and a Turkish translation of the whole interface alongside English.

<img src="./docs/images/readme/quota.png" alt="Quota tracker" width="900" />

## Quick start

Requirements: Node.js 20.18.1 or newer (22 recommended).

```bash
git clone https://github.com/ckrkmz/9router.git
cd 9router
git checkout enterprise/development   # the default branch

cp .env.example .env                  # then set the secrets below
npm install
npm run build
PORT=20128 HOSTNAME=0.0.0.0 npm run start
```

Open `http://localhost:20128/dashboard`, add a provider, create a key, and point your client at `http://localhost:20128/v1`.

Set these in `.env` before exposing the server. The defaults are for local trials only:

| Variable | Purpose |
|---|---|
| `INITIAL_PASSWORD` | Optional first dashboard password. If unset, read the one-time password from `initial-password` in the data directory and change it after signing in locally. |
| `JWT_SECRET` | Signs the session cookie. |
| `API_KEY_SECRET` | Secret used for gateway API keys. Change the example value. |
| `MACHINE_ID_SALT` | Salt for machine-bound identifiers. |
| `DATA_DIR` | Where the SQLite database lives (default `~/.9router`). |
| `TRUSTED_PROXIES` | Optional comma-separated trusted proxy IPs or CIDRs; loopback is always trusted. |

### Behind a reverse proxy

Set `TRUSTED_PROXIES` to the IPs or CIDRs of trusted proxy hops, for example:

```bash
TRUSTED_PROXIES=198.51.100.10,2001:db8::/32
```

Configure the proxy to append the observed peer to `X-Forwarded-For` or replace the header. If it sends only `X-Real-IP`, it must overwrite any client-supplied value with the observed client IP. Without a trusted non-loopback proxy, all clients appear as the proxy; check that rate limits and login lockouts distinguish two real clients. See [enterprise operations](./docs/enterprise-operations.md) for proxy chains, verification and migration from `TRUST_PROXY`.

Build a package for installation on a server:

```bash
npm run cli:pack      # writes 9router-<version>.tgz
```

For a dedicated service user, use `scripts/enterprise/harden-service.sh --dry-run` or `--apply`; see [enterprise operations](./docs/enterprise-operations.md).

State is stored in SQLite (`better-sqlite3`, falling back to `node:sqlite` or a pure-JS driver), with migrations applied at start-up. Back up `DATA_DIR` before every upgrade.

## Documentation

- [Architecture](./docs/ARCHITECTURE.md) and [request flow notes](./docs/architecture/current-state.md)
- [Live Routes](./docs/architecture/live-routes.md) · [Routing](./docs/architecture/routing.md) · [Key rotation](./docs/architecture/key-rotation.md) · [RBAC](./docs/architecture/rbac.md) · [Notifications](./docs/architecture/notifications.md) · [Usage analytics](./docs/architecture/usage-analytics.md)
- [Operations: backup, restore, budgets (Turkish)](./docs/enterprise-operations.md)
- [Changelog](./CHANGELOG.md)
- Engine conventions for contributors: [open-sse/AGENTS.md](./open-sse/AGENTS.md)

## Branches and upstream

| Branch | Purpose |
|---|---|
| `enterprise/development` | Default. Where the Enterprise product is developed and released from. |
| `master` | A clean mirror of upstream `decolua/9router`, kept so upstream changes can be merged in. |

Releases are versioned `0.5.<upstream>-enterprise.<n>`. Upstream is merged in deliberately, not automatically.

## Security

Report vulnerabilities privately through the repository's security advisory page rather than a public issue. Do not post provider tokens, gateway keys or logs that contain them.

## License and credit

MIT, see [LICENSE](./LICENSE). Built on [9Router](https://github.com/decolua/9router) by decolua and contributors. The routing engine and provider catalogue are theirs; the team features described above are this fork's.
