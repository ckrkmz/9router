# Live Routes

Live Routes keeps a process-local ring of request metadata in `src/lib/observability/liveRoutes.js`. `startInference` creates one record, `noteAttempt` adds provider/account/model fallback information, and `usageTrace` closes the record when existing usage persistence finishes. Requests retain no prompt, response body, or raw API key.

`GET /api/usage/live` is an admin-only Server-Sent Events endpoint. It sends an initial `snapshot`, then batched `start`, `update`, and `end` events, plus a 15-second ping. Disconnect cleanup removes the listener and timer. `Cache-Control: no-store` prevents account metadata from being cached.

The ring retains at most 5,000 records for 15 minutes. Running records older than 15 minutes become `aborted`. Each Node.js process owns its own ring; multi-worker deployments therefore show the worker that accepted the dashboard connection rather than a shared cluster-wide stream.

The dashboard uses `EventSource('/api/usage/live')`, pure aggregation functions in `src/shared/utils/liveRoutes.js`, and SVG route/timeline components. Account email masking happens in the browser so an administrator can reveal it without another server request.
