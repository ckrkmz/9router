---
name: 9router
description: Entry point for 9Router — local/remote AI gateway with OpenAI-compatible REST for chat, image, TTS, embeddings, web search, web fetch. Use when the user mentions 9Router, NINEROUTER_URL, or wants AI without writing provider boilerplate. This skill covers setup + indexes capability skills; read the relevant capability SKILL.md from the links below when needed.
---

# 9Router

Local/remote AI gateway exposing OpenAI-compatible REST. One key, many providers, auto-fallback.

## Setup

```bash
export NINEROUTER_URL="http://localhost:20128"      # or VPS / tunnel URL
export NINEROUTER_KEY="<gateway-key>"                      # from Dashboard → Keys (only if requireApiKey=true)
```

All requests: `${NINEROUTER_URL}/v1/...` with header `Authorization: Bearer ${NINEROUTER_KEY}` (omit if auth disabled).

Verify: `curl $NINEROUTER_URL/api/health` → `{"ok":true}`

## Discover models

```bash
curl $NINEROUTER_URL/v1/models                  -H "Authorization: Bearer $NINEROUTER_KEY" # chat/LLM (default)
curl $NINEROUTER_URL/v1/models/image            -H "Authorization: Bearer $NINEROUTER_KEY" # image-gen
curl $NINEROUTER_URL/v1/models/tts              -H "Authorization: Bearer $NINEROUTER_KEY" # text-to-speech
curl $NINEROUTER_URL/v1/models/embedding        -H "Authorization: Bearer $NINEROUTER_KEY" # embeddings
curl $NINEROUTER_URL/v1/models/web              -H "Authorization: Bearer $NINEROUTER_KEY" # web search + fetch (entries have `kind` field)
curl $NINEROUTER_URL/v1/models/stt              -H "Authorization: Bearer $NINEROUTER_KEY" # speech-to-text
curl $NINEROUTER_URL/v1/models/image-to-text    -H "Authorization: Bearer $NINEROUTER_KEY" # vision
```

For chat and media, use a compatible `data[].id` as the `model` field. Search and fetch accept a provider ID or a configured combo as `provider` or `model`; their model listings expose virtual IDs such as `tavily/search`. Combos appear with `owned_by:"combo"`.

Response shape:
```json
{ "object": "list", "data": [
  { "id": "openai/gpt-5", "object": "model", "owned_by": "openai", "created": 1735000000 },
  { "id": "tavily/search", "object": "model", "kind": "webSearch", "owned_by": "tavily", "created": 1735000000 }
]}
```

## Capability skills

- [Chat](../9router-chat/SKILL.md)
- [Embeddings](../9router-embeddings/SKILL.md)
- [Image generation](../9router-image/SKILL.md)
- [Speech transcription](../9router-stt/SKILL.md)
- [Text to speech](../9router-tts/SKILL.md)
- [Video generation](../9router-video/SKILL.md)
- [Web search](../9router-web-search/SKILL.md)
- [Web fetch](../9router-web-fetch/SKILL.md)


## Errors

- 401 → set/refresh `NINEROUTER_KEY` (Dashboard → Keys)
- 400 `Invalid model format` → check `model` exists in `/v1/models/<kind>`
- 503 `All accounts unavailable` → wait `retry-after` or add another provider account

Models, provider connectivity, key scopes and limits depend on the installation. Configure credentials in the dashboard and do not share gateway keys with untrusted services. See [enterprise administration](../../docs/enterprise-operations.md) for access policies.
