# Agent Skills

These local skills describe the enterprise gateway API. Start with [9Router setup](9router/SKILL.md), then choose a capability:

- [Chat](9router-chat/SKILL.md)
- [Embeddings](9router-embeddings/SKILL.md)
- [Image](9router-image/SKILL.md)
- [Speech transcription](9router-stt/SKILL.md)
- [Text to speech](9router-tts/SKILL.md)
- [Video](9router-video/SKILL.md)
- [Web search](9router-web-search/SKILL.md)
- [Web fetch](9router-web-fetch/SKILL.md)

Configure a provider connection in the dashboard. API-key enforcement, provider support, and model availability depend on the installation; do not share gateway keys with untrusted services.

## Setup

The gateway defaults to port `20128` when started by the launcher. Set the URL and a key from your own installation:

```bash
export NINEROUTER_URL="http://localhost:20128"
export NINEROUTER_KEY="<gateway-key>"
curl "$NINEROUTER_URL/api/health"
```

Use the `Authorization: Bearer` header when API-key enforcement is enabled. The skills include endpoint, request, and provider-specific guidance; discover models from the gateway instead of assuming an example model is configured. Web and media requests can be subject to outbound URL restrictions.

## More information

- [Project overview](../README.md) and [installation](../docs/INSTALL.md).
- [Configuration](../docs/CONFIGURATION.md), [operations](../docs/OPERATIONS.md), and [enterprise administration](../docs/enterprise-operations.md).
- [CLI launcher](../cli/README.md).

## Using the skills

1. Start the gateway and connect an appropriate upstream provider in the dashboard.
2. Read the [entry skill](9router/SKILL.md) for discovery commands and authorization.
3. Open the capability skill matching the request and inspect the model list for the installation.
4. Replace illustrative model IDs with an available ID and use the correct request format.
5. Handle provider errors and limitations instead of assuming every option is supported everywhere.

The gateway routes chat and media requests to configured accounts; the examples do not supply provider credentials. Gateway keys, budgets, model restrictions and expiration can independently prevent access. Keep credentials out of prompts, logs, and shared configuration files.
