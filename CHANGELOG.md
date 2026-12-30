# Changelog

## 2026-12-28 — Commercial-quality visual assets

- Replaced the procedural blob set with original artwork from the built-in image generator.
- The 12 direction images now match LIFE, BUSINESS, IMAGE, VIDEO, MUSIC, DEV, AGENTS, RESEARCH, OFFICE, ACADEMY, VISION, and MEMORY.
- Added a dedicated hero image. Removed `direction-brand` and `direction-hero`.
- The set is 113 files: 12 direction, 1 hero, 24 capability, 30 demo, 12 banners, 8 mobile, 8 business, 8 backgrounds, 10 icons.
- Manifests: `public/atom-ai/assets-manifest.json` and `docs/atom/ASSETS_MANIFEST.md`.
- The built-in generator did not bill MiniMax, Polza, or other ATOM provider accounts. No paid image API was called.
- Commercial pages were not built. Live Poehali was not changed.

## 2026-12-28 — Original visual assets

- Created 112 original procedural ATOM images under `public/atom-ai/`.
- Formats are compressed AVIF, with WebP kept where it was smaller. Total image weight is under 1 MB.
- Manifests: `public/atom-ai/assets-manifest.json` and `docs/atom/ASSETS_MANIFEST.md`.
- No paid MiniMax, Polza, or other paid image APIs were called. Commercial pages were not built.
- Live Poehali was not changed.

## 2026-12-28 — Design system and brand guidelines

- Added ATOM color tokens, slogans, and reusable UI primitives for later pages.
- Shop gold/black identity stays separate from the ATOM AI identity.
- `/reliseii` stub, commercial pages, and the image set were not built in this commit.
- Live Poehali was not changed.

## 2026-12-28 — Living Sphere V11

- Shop homepage keeps the compact floating sphere at 62 px idle and 96 px while talking, and shows the shop tech hero image again.
- `/reliseii` mounts the large living ATOM as the brand character. One runtime and one voice controller remain.
- Sphere motion uses real `atom.meter()` RMS. Listening reads the input meter. Voice reaction is not a random animation.
- Color profiles stay independent of emotion: silver, light blue, bright blue, violet, copper-orange, turquoise, gold.
- Compact GPU budget is adaptive and lower than the brand budget. Canvas fallback remains. Reduced motion is respected.
- Local headless Chrome rendered 325 compact particles and 1200 brand particles in ECO. Thousands were not rendered in that session.
- Live Poehali was not changed.

## 2026-12-28 — Cost scenario estimates

- Measured ATOM bill stays unknown while live model ids are unknown.
- Added 1/10/30/60 minute scenario estimates from published MiniMax HD/Turbo/ASR prices and a labeled Polza GPT-4o catalog scenario.
- Stopped sending `X-Atom-Request-Id`. The id stays client-side because live Allow-Headers was never recorded.
- Live Poehali was not changed. No paid APIs were called.

## 2026-12-28 — Cost control

- Identical in-flight requests are not sent twice.
- Timeout, abort, circuit breaker, rate limit, and a retry cap of 1.
- Local ledger records counts. Cost stays unknown while live model ids are unknown.
- Live Poehali was not changed. No paid APIs were called.

## 2026-12-28 — Voice engine

- One voice controller aborts the previous in-flight STT and cancels TTS/playback on barge-in.
- Standard non-personal phrases can be cached after first decode. `Deep_Voice_Man` is unchanged.
- Latency marks split VAD, STT, LLM, TTS, and playback. No live P50/P95/P99 were measured.
- Streaming TTS/LLM were not invented: current ATOM endpoints still return full STT JSON, full ask JSON, and a full TTS file.
- Live Poehali was not changed.

## 2026-12-28 — Memory 3.0

- Added chronological ATOM memory with a pinned first user turn.
- Voice ask and `/atom` text now pack model context from memory, including retrieved earlier turns.
- «Что я спрашивал в начале?» is answered from the stored first utterance.
- Memory is isolated by client/staff/guest account and can be cleared.
- Same-browser reload restores memory from `localStorage`. Cross-device sync is blocked: no ATOM memory server is available in this repo.
- Live Poehali was not changed.

## 2026-12-28 — V11 audit

- Documented live vs GitHub ATOM state in `docs/atom/CURRENT_STATE.md` and `docs/atom/FEATURE_MATRIX.md`.
