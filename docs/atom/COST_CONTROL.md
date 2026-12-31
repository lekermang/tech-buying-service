# ATOM cost control — V11

GitHub-only. Live Poehali was not published. `Deep_Voice_Man` is unchanged. No paid API calls were made.

## Client controls

STT, ask, and TTS go through `RequestGuard`.

- Request id is kept client-side and written to the local ledger. It is not sent as `X-Atom-Request-Id`.
- TTS body stays `{ text }`.
- An identical in-flight request is not sent twice.
- Each call has a timeout and respects abort/cancel.
- After 4 consecutive failures the circuit opens for 20 seconds.
- Rate limits per rolling minute: STT 20, ask 20, TTS 40.
- Retry cap is 1. Default retries are 0.
- `CostLedger` stores request counts in `localStorage` key `atom.cost.v11`.

## Request-id header safety

ATOM calls are same-origin `POST /api/atom/*`. Same-origin fetch does not use CORS preflight.

The earlier live audit recorded `OPTIONS /api/atom/ask` 204, POST allowed, and `Access-Control-Allow-Origin: *`. It did **not** record `Access-Control-Allow-Headers`. GitHub shop backends commonly allow only `Content-Type` plus known token headers. ATOM server sources are not in this repo.

Because Allow-Headers was never recorded, a custom `X-Atom-Request-Id` is not proven safe. The header is not sent. The id stays on the client. Production was not POSTed.

## Measured ATOM bill

Unknown. Live STT provider, ask model id, and MiniMax TTS model id are unknown. The ledger records counts and marks cost `unknown`. This is not an invoice.

## Scenario estimates for 1 / 10 / 30 / 60 minutes

These are scenario estimates from published prices, not a measured ATOM bill and not an invoice.

Assumptions:

- 3 voice turns per minute of continuous dialogue.
- 140 spoken TTS characters per assistant reply.
- 8 seconds of user speech per turn for ASR duration.
- Each TTS character is counted as 1 billable MiniMax character. The published rule names Chinese as 2 and Latin/digits/punctuation/spaces as 1. Cyrillic is not named.
- One STT, one ask, and one TTS synthesis per turn. Phrase prefetch pipelines the same reply and is not counted twice.
- Polza GPT-4o catalog scenario only: 800 input tokens and 120 output tokens per ask. This is not ATOM's identified model.
- MiniMax `speech-2.8-hd`: $100 / M characters.
- MiniMax `speech-2.8-turbo`: $60 / M characters.
- MiniMax ASR `asr-1.0`: $0.38 / hour.
- Polza `openai/gpt-4o` catalog: 308.46 ₽ / 1M input tokens, 1 233.82 ₽ / 1M output tokens.

| Minutes | Turns | TTS chars | STT audio | HD TTS USD | Turbo TTS USD | ASR USD | GPT-4o catalog RUB |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 420 | 24 s | 0.042 | 0.0252 | 0.002533 | 1.184479 |
| 10 | 30 | 4 200 | 240 s | 0.42 | 0.252 | 0.025333 | 11.844792 |
| 30 | 90 | 12 600 | 720 s | 1.26 | 0.756 | 0.076 | 35.534376 |
| 60 | 180 | 25 200 | 1 440 s | 2.52 | 1.512 | 0.152 | 71.068752 |

HD/Turbo/ASR lines assume those published MiniMax products. The GPT-4o line is a catalog scenario only. None of these lines is the live ATOM bill.

## Remaining limits

- Live Poehali does not have this guard.
- Server-side idempotency is not available: ATOM server sources are not in this repo.
- A cancelled request may still be billed by the provider if the server already accepted it.
