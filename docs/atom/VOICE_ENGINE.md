# ATOM voice engine — V11

GitHub-only. Live Poehali was not published or overwritten. Voice id stays `Deep_Voice_Man`. Client TTS body stays `{ text }`.

Checked 2026-12-28 against current GitHub code, the earlier live ATOM contract, MiniMax official docs, and Polza official docs. No MiniMax or Polza API keys were present in this environment, so no paid diagnostic calls were made.

## What the current ATOM stack actually exposes

| Path | Current contract | Streaming available here? |
| --- | --- | --- |
| STT | `POST /api/atom/stt`, WAV in, JSON `{ text }` out | No. Phrase is posted after VAD. |
| Ask / LLM | `POST /api/atom/ask`, JSON `{ history, ctx }` → `{ text }` | No SSE on the ATOM endpoint. |
| TTS | `POST /api/atom/tts`, JSON `{ text }` → full audio file | No. Earlier live check: `stream: true` ignored, whole file returned. Not re-POSTed in this turn. |

ATOM server handlers are not in this GitHub repo. The browser cannot open MiniMax or Polza directly: keys stay on the server.

## What the providers support, but ATOM does not use yet

MiniMax official docs:

- HTTP T2A `POST https://api.minimax.io/v1/t2a_v2` with optional `stream: true` (hex chunks).
- WebSocket `wss://api.minimax.io/ws/v1/t2a_v2` sentence streaming.
- Bidirectional WebSocket `wss://api.minimax.io/ws/v1/t2a_v2_bidi` with `task_cancel` / `task_flush`.

Polza official docs:

- `POST https://polza.ai/api/v1/chat/completions` with `stream: true` returns SSE.

These are server-side options. This commit does not invent client streaming on top of the current ATOM JSON/full-file endpoints.

## Alternatives that keep Deep_Voice_Man

1. Keep the current same-origin ATOM TTS and `{ text }` body. Do not send a voice field from the client.
2. On the Poehali server only, switch MiniMax T2A to HTTP stream or WebSocket, still requesting the same `Deep_Voice_Man` / `deep` voice. Then the client can play chunks.
3. On the Poehali server only, enable Polza SSE for `/api/atom/ask`, then feed completed phrases into TTS.
4. Until that server work exists, keep phrase prefetch, barge-in cancel, and STT abort.

## What this commit changed

- One `VoiceTurn` controller: a new STT aborts the previous in-flight STT; barge-in aborts STT and TTS/playback.
- `browserAudio` uses that controller. TTS still posts `{ text }`.
- Standard non-personal phrases may be cached in memory after the first decode. Personal answers are not cached.
- Ask still uses `AbortSignal`, so barge-in cancels the in-flight `/api/atom/ask`.
- Latency marks now split VAD commit, STT done, LLM start, TTS start, playback start. Because ask is not streamed, `firstToken` and `firstPhrase` are the same instant as the full JSON reply.
- No fake audio-reactive animation was added.

Already present and left in place: VAD `speechGate`, echo check, phrase split, next-phrase TTS prefetch, mic `echoCancellation`, continuous listen after playback, `AudioContext` resume on unlock.

## Latency stages

| Stage | Meaning | This turn |
| --- | --- | --- |
| VAD | End of speech / silence tail | Code present. Not measured live. |
| STT | WAV upload + recognition | BLOCKED. No mic, no STT POST. |
| LLM | `/api/atom/ask` | BLOCKED. No ask POST. |
| TTS | `/api/atom/tts` full file | BLOCKED. No TTS POST. |
| Playback | First sound after decode | BLOCKED. No browser playback session. |
| Network | Client ↔ `skypka24.com` | BLOCKED. Not sampled. |

P50 / P95 / P99 were not measured. Poehali’s 7.4 s figures were not remeasured.

## Published prices, not ATOM invoices

MiniMax official pricing page, 2026-12-28:

- Synchronous TTS `speech-2.8-hd`: $100 / M characters
- Synchronous TTS `speech-2.8-turbo`: $60 / M characters
- ASR `asr-1.0`: $0.38 / hour

Live ATOM MiniMax model id (`speech-2.8-hd` vs turbo vs older) was not re-read. Per-reply MiniMax cost is therefore not computed.

Polza catalog page for `openai/gpt-4o`, fetched 2026-12-28: 308.46 ₽ / 1M input tokens, 1 233.82 ₽ / 1M output tokens. ATOM’s live ask model is server-side and was not identified. ATOM LLM cost is not computed from the GPT-4o catalog price.

## Cost control

See `/workspace/docs/atom/COST_CONTROL.md`. Client request ids stay local. Measured ATOM bill stays unknown. Scenario estimates for 1/10/30/60 minutes use the published MiniMax and Polza catalog prices and are not an invoice.

## Remaining limits

- Live Poehali STT still does not abort the previous request.
- Live and GitHub ATOM TTS still wait for a full file.
- Live and GitHub ATOM ask still wait for full JSON.
- GitHub `main.tsx` on `skypka24.com` still does not bind this audio client unless `VITE_ATOM_AUDIO=same-origin`.
- Cross-device or server phrase cache is not implemented.
