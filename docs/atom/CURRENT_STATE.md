# ATOM current state — audit 2026-12-28

Audit only. No rewrite, publish, deploy, payment, or live microphone test.

Times below are Moscow time (UTC+3) unless a source timestamp already carries a zone.

## What was audited

| Item | Value |
| --- | --- |
| Product that contains ATOM | Live site `https://skypka24.com` plus GitHub `lekermang/tech-buying-service` and fork `lekermang-hub/tech-buying-service` |
| Code commit inspected in depth | Fork branch `feature/atom-emotional-core-v10` at `e42618e06647f945688cd21b746cac21dce88a92` |
| Upstream ATOM PR branch | `lekermang/tech-buying-service` `feature/atom-voice-workspace` at `37522a02d0caed3240465166ff1d4d93772d4cdc` (PR 8) |
| Shared `main` | `4f520f1a74a8877335eebdcdc68513f726c8e044` on both upstream and fork |
| Live build header | `x-build-id: 70d4a1206ae4ca0bb3a6ba2106afb848439d1d73/cc5e9` |
| Live JS inspected | `https://skypka24.com/assets/index-B4mO6tjZ.js` |
| Live CSS inspected | `https://skypka24.com/assets/index-BjLjpSKI.css`, `index-DENcNO9v.css` |

This workspace started on fork `main`. That checkout is the shop/CRM Vite app, not a Tauri stub. `src-tauri` exists beside the web app. ATOM is not on `main`.

## Which repository contains ATOM

**ATOM lives in `tech-buying-service`, served today by the Poehali build of `skypka24.com`.**

- Upstream: [lekermang/tech-buying-service](https://github.com/lekermang/tech-buying-service). Public. This run has pull access only (`push: false`).
- Fork: [lekermang-hub/tech-buying-service](https://github.com/lekermang-hub/tech-buying-service). Created 2026-12-28 10:19 MSK. Parent of the fork is upstream. This run can push here.
- [lekermang-hub/Skypka24](https://github.com/lekermang-hub/Skypka24) is related only by the shop name. Last push 2026-05-22 01:11 MSK. It is a small Vite stub (`src/App.tsx`, empty `src/.gitkeep`). README still says `pr-poehali-dev/tech-buying-service`. It does not contain ATOM, `/reliseii`, or `/api/atom/*`.
- `pr-poehali-dev/tech-buying-service` is named in the fork README and is not visible to this GitHub connection.

GitHub `main` has no `src/atom`, no `/atom`, no `/reliseii`, and no `/api/atom/*` handlers. PR 8 states the same: GitHub `4f520f1` is not the live Poehali tree.

## Branch and PR map

Upstream branches include `main`, `feature/atom-voice-workspace`, catalog/CRM/security/game branches. Upstream does **not** have `feature/atom-emotional-core-v10`.

Fork branches match upstream SHAs for every shared name, plus `feature/atom-emotional-core-v10` at `e42618e0`.

| PR | Repo | Head | Base | State | Head SHA |
| --- | --- | --- | --- | --- | --- |
| [#8](https://github.com/lekermang/tech-buying-service/pull/8) | upstream | `feature/atom-voice-workspace` | `main` | open draft | `37522a02` |
| [#9](https://github.com/lekermang/tech-buying-service/pull/9) | upstream, head on fork | `lekermang-hub:feature/atom-emotional-core-v10` | `feature/atom-voice-workspace` | open | `e42618e0` |

PR 8 adds the site-wide orb, `/atom`, CRM voice commands, and an optional same-origin audio client. PR 8 itself says not to deploy the branch over the live site.

PR 9 adds Emotional Core V10 on top of PR 8: memory, emotion, Personal DNA, support guard, consent camera, Three.js sphere, `/atom/lab`. PR 9 itself says the branch is not for direct live deploy.

## Sync: GitHub vs Poehali vs this checkout

**Poehali live sources are not in sync with GitHub. Do not overwrite the live system with GitHub `main`, PR 8, or PR 9.**

Evidence:

1. Fork `main` equals upstream `main` (`0` commits ahead/behind after fetch). The fork is not behind upstream on shared branches.
2. Live `x-build-id` `70d4a120…` is not a commit in this clone.
3. Live HTML uses TanStack/Poehali assets (`cdn.poehali.dev`, `/reliseii`, `/ii`). GitHub V10 `App.tsx` is React Router and has no `/reliseii` or `/ii` routes.
4. Live ATOM client is a Poehali integration of the PR 8 adapter plus live-only extras (`atom_pos`, 62/96 px orb, `ScriptProcessor` audio class `gte`). It is not V10.
5. Live bundle has **no** `ConversationMemory`, `chronology`, `atom.dna.v10`, `AtomSphereEngine`, `/atom/lab`, camera consent UI, or `history.slice(-16)`.
6. GitHub V10 homepage hero is `<AtomOrb size="hero" />` in `/workspace/src/components/skupka/hero/HeroLeft.tsx`. Live homepage hero still uses the tech image `alt="iPhone, MacBook, Apple Watch, AirPods и золото — выкуп в Скупка24"`.
7. GitHub V10 floating orb CSS is 74 px idle / 106 px talking. Live CSS is 62 px / 96 px.
8. GitHub V10 `src/main.tsx` on `skypka24.com` calls `connectSite({})` unless `VITE_ATOM_AUDIO=same-origin`. That would not attach the live audio class. Deploying V10 as-is would disable or replace the working voice path.
9. Server files for ATOM (`atomBrain.server.ts`, STT/TTS/ask handlers) are absent from GitHub. Live `POST` routes exist behind the SPA; this audit did not POST them.

`docs/atom/VOICE_OPTIMIZATION.md` claims a 28 Dec live check: `history.slice(-16)` and VAD `this.quiet >= 0.7`. The live bundle fetched in this audit uses `slice(-40)` / `slice(-39)` and `nte()` thresholds 0.42–0.52 s. Those doc claims do not match the current live JS.

Poehali last report said the site was not published and changes were in preview. On 2026-12-28 ~11:20 MSK, `https://skypka24.com/reliseii`, `/atom`, `/ii`, and `/` all returned HTTP 200 with ATOM assets. Production is published. Whether a separate unpublished Poehali preview also exists was not visible from here.

## Architecture actually present

### Live Poehali (production)

- Shop + CRM + AI Studio 360 on one host.
- ATOM pages: `/atom` title `ATOM — голос, чат и фото | Скупка24`. `/reliseii` is the studio landing. `/ii` is Crystal Glass studio.
- Client calls same-origin `POST /api/atom/ask`, `/api/atom/stt`, `/api/atom/tts`.
- Two ask helpers are in the live bundle: the PR 8-style helper and an older helper that can apply `action.navigate/scroll/highlight` from the model JSON.
- Live audio class uses `createScriptProcessor`, WAV 16 kHz, echo check, phrase prefetch TTS (`fetchChunk` of next phrase). `/atom-mic.js` is also served, but the live bundle has `AudioWorklet` count 0.
- Voice picker UI names `MiniMax Deep_Voice_Man` as current ATOM voice and `ElevenLabs Roger` as reserve. ATOM speak posts `{ text }` only. A separate studio preview posts `{ text, voice, only: true }`.
- Studio payment copy on `/reliseii`: Atom answers free; paid work uses tokens; top-up by Sberbank phone transfer after “Я оплатил”. YooKassa is a shop/safe-deal path in GitHub `backend/`, not the studio tariff UI on that page.
- Polza AI is used by shop backends (`POLZA_AI_API_KEY` → `https://api.polza.ai/v1/chat/completions`). GitHub has no ATOM→Polza wiring. Live ATOM model routing is server-side and was not in the downloaded client.

### GitHub V10 (`e42618e0`)

Client modules under `/workspace/src/atom/`. Optional `browserAudio.ts` + `/atom-mic.js`. Memory/emotion/DNA/vision/Three.js sphere. `/atom` and `/atom/lab` routes. Staff PIN re-check in `VerifiedStaff`. Studio adapter `studioWork` is unbound in this GitHub tree (`main.tsx` does not pass `studio`).

Local unit tests: `tests/atom-v10.test.mjs` 10/10 passed. `tests/atom.test.mjs` did not run here because `typescript` is not installed (`scripts/atom-portraits.mjs` import). That is an environment gap, not a live proof.

## Memory failure

Poehali reported: ATOM did not recall the first question.

**Cause on the live client (verified in current JS):** there is no chronology store and no first-question pin.

Live voice path builds the ask payload as:

```text
await ask([...(conversation ?? sessionHistory).slice(-39), currentQuestion])
```

then `ask` sends `history.slice(-40)`. After 40 messages the first user turn is gone. `/atom` text chat sends `messages: [...lines.slice(-15), question]`. The live bundle has no handler for “что я спрашивал в начале?”. A short conversation can still fail if the server prompt ignores early turns; that server prompt is not in GitHub and was not POSTed.

**GitHub V10 is not what live runs.** V10 `ConversationMemory` keeps the first user turn, answers chronology locally in the **voice** path, and unit test “память отвечает на первый вопрос” passed. V10 `/atom` **text** submit still uses `lines.slice(-15)` and never calls `chronologyAnswer`. So even V10 text chat can drop the first question. V10 memory is in-process only; reload clears it. `Workspace.clear()` does not call `atom.memory.clear()` except through DNA delete.

`docs/atom/VOICE_OPTIMIZATION.md` saying the live client still sends `history.slice(-16)` is stale relative to the bundle fetched today.

## Memory 3.0 on GitHub V11

Commit on `feature/atom-ultimate-commercial-v11` adds `ConversationMemory` as the store for both voice ask and `/atom` text.

- First user turn is pinned.
- Packed model context includes retrieved earlier turns plus recent turns, capped at 40, without using `history.slice` as the store.
- «Что я спрашивал в начале?» is answered locally from the pinned utterance.
- Accounts are isolated by fingerprinted `client_token` / `employee_token`, or `guest`.
- Same-browser reload restores `localStorage` key `atom.memory.v3.*`.
- Cross-device memory is BLOCKED: no ATOM memory server exists in this repo.

Live Poehali was not published or overwritten. Production still has the slice failure described above. See `/workspace/docs/atom/MEMORY_ENGINE.md`.

## Voice path

| Topic | Live Poehali | GitHub V10 |
| --- | --- | --- |
| Voice id | UI: MiniMax `Deep_Voice_Man` (`id: deep`). This audit did not POST TTS, so `X-Atom-Voice` was not re-read. | Client TTS body `{ text }`. Docs say do not change `Deep_Voice_Man`. |
| STT | `POST /api/atom/stt`, `Content-Type: audio/wav`. Provider not named in the client. | Same contract in `browserAudio.ts`. Live class is `ScriptProcessor`, not this worklet client. |
| TTS | `POST /api/atom/tts` `{ text }`. Client waits for a full buffer, then plays. Next phrase may be prefetched. | Same. Docs say live TTS is not streaming. |
| Ask | JSON `{ history, ctx }` → `{ text }`. No SSE in the bundle. | Same JSON. `streamingVoice` exists but is not the live path. |
| VAD | `quiet >= nte(...)` with 0.52 / 0.42 / 0.48 s, fallback 0.7 if fast off. Max phrase 14 s. | Same `endpointSeconds` in `site.ts` / `browserAudio.ts`. |
| Duplicate STT | `onPhrase` starts a new STT fetch and stores controllers in a Set. A new phrase does not abort the previous STT. Overlap is possible. | `browserAudio` aborts the previous utterance on new speech start. |
| Duplicate / parallel TTS | `speak` prefetches the next phrase while the current plays. Studio preview can issue a separate TTS. | Same prefetch in `browserAudio.speak`. |
| Mic | Live class calls `getUserMedia`. Not exercised in this audit. | GitHub production hostname path does not attach audio unless same-origin flag is set. |

Latency numbers in the Poehali report (10.4→7.4 s, 14.4→10.9 s, LLM 5.2→1.4 s, TTS ~3–4 s, simple answers 5–6 s) were **not remeasured**. Status: BLOCKED. Do not treat them as current metrics.

Cost risks: each overlapping STT is a paid recognition; each prefetched or repeated TTS is a paid MiniMax (or other) synthesis; `/api/atom/*` OPTIONS allows `Access-Control-Allow-Origin: *`, so a browser on another origin can POST if the server accepts it. Server rate limits were not visible.

## Live read-only look

Fetched without login, without mic, without payment:

- `GET /` 200, shop title, tech hero image in HTML.
- `GET /reliseii` 200, AI STUDIO 360 copy, tariffs, Sberbank token top-up text.
- `GET /atom` 200, ATOM workspace shell.
- `GET /ii` 200, Crystal Glass studio.
- `GET /reliseii/app` 200.
- `GET /api/atom/ask|stt|tts` 200 HTML SPA fallback (GET is not the API).
- `OPTIONS /api/atom/ask` 204, POST allowed, CORS `*`.
- `GET /atom-mic.js` 200 JavaScript.

No interactive drag, cookie, or voice session was run. Those live behaviours are judged from shipped JS/CSS only.

## Docs requested

Present on V10:

- `/workspace/docs/atom/EMOTIONAL_CORE_V10.md`
- `/workspace/docs/atom/POEHALI_INTEGRATION.md`
- `/workspace/docs/atom/VISUAL_ENGINE.md`
- `/workspace/docs/atom/VOICE_OPTIMIZATION.md`
- `/workspace/docs/ATOM_POEHALI.md`

**MASTER PLAN** and **MASTER DESIGN DIRECTIVE 2027** were not found in this repo, on upstream `main` code search, or in the Project store.

## Security blockers

1. Do not deploy GitHub `main` / PR 8 / PR 9 over live Poehali. Trees differ; V10 would change the shop hero and would not bind the live audio class on `skypka24.com`.
2. Live ATOM APIs advertise CORS `*`. Combined with unauthenticated guest ask/STT/TTS, this is an abuse and cost surface until server auth/rate limits are confirmed.
3. `backend/safe-deals` YooKassa webhook updates payment state from the POST body and does not verify a YooKassa signature in the inspected code.
4. `backend/yookassa-payment` uses CORS `*` and creates payments from client-supplied amount/name/phone.
5. Staff/client tokens sit in `localStorage` (`employee_token`, `client_token`).
6. GitHub V10 `/atom/lab` is closed off localhost/DEV. Live bundle has no `/atom/lab`.
7. Model-supplied navigation exists in the older live ask helper (`action.type === navigate`). PR 8 docs say UI actions must come only from the local parser.

## What this audit did not do

- No Poehali editor access, so unpublished preview trees were not compared file-by-file.
- No POST to ask/STT/TTS, no latency sample, no microphone.
- No payment, no staff login, no CRM mutation.
- No product code change.

## Voice engine on GitHub V11

See `/workspace/docs/atom/VOICE_ENGINE.md`.

- `Deep_Voice_Man` unchanged. TTS body remains `{ text }`.
- GitHub `browserAudio` now aborts the previous STT and cancels TTS/playback on barge-in.
- Current ATOM endpoints still do not stream STT, ask, or TTS. MiniMax and Polza streaming exist only at the provider APIs, which the browser does not call.
- No MiniMax/Polza keys in this environment. Latency stages are BLOCKED. Poehali 7.4 s numbers were not remeasured.
- Live Poehali voice path was not overwritten.

## Cost control on GitHub V11

See `/workspace/docs/atom/COST_CONTROL.md`.

- Request id stays client-side. `X-Atom-Request-Id` is not sent: live Allow-Headers was never recorded.
- TTS body remains `{ text }`.
- Identical in-flight requests are coalesced. Timeout, circuit breaker, rate limit, and retry cap are client-side.
- Ledger records counts. Measured ATOM bill is `unknown` because live model ids are unknown.
- 1/10/30/60 minute scenario estimates from published MiniMax and Polza catalog prices are in `COST_CONTROL.md`. They are not an invoice. No paid APIs were called.

## Living Sphere V11 on GitHub

See `/workspace/docs/atom/LIVING_SPHERE.md`.

- Shop `/` uses the compact floating sphere, 62 px idle and 96 px while talking. The V10 hero orb is gone. The shop tech image is back on the GitHub homepage.
- `/reliseii` mounts the large brand sphere. The compact floating sphere is hidden on that route.
- Voice motion reads real meter RMS. Technical state and emotion stay independent.
- Local headless Chrome rendered the compact sphere at 62 px with 325 ECO particles, and the `/reliseii` sphere at 520 px with 1200 ECO particles. Thousands of particles were not rendered in that session.
- Live Poehali sphere, homepage, and `/reliseii` were not overwritten.

## Design system on GitHub V11

See `/workspace/docs/atom/DESIGN_SYSTEM.md` and `/workspace/docs/atom/BRAND_GUIDELINES.md`.

- ATOM tokens and primitives live in `src/atom/design/`. Later pages should import `@/atom/design`.
- Shop `:root` gold/black tokens were not replaced.
- `/reliseii` remains the Living Sphere stub until the commercial-pages commit.
- Live Poehali was not overwritten.

## Visual assets on GitHub V11

See `/workspace/docs/atom/ASSETS_MANIFEST.md`.

- 113 original generated images are in `public/atom-ai/`.
- The 12 direction images are LIFE, BUSINESS, IMAGE, VIDEO, MUSIC, DEV, AGENTS, RESEARCH, OFFICE, ACADEMY, VISION, and MEMORY.
- A dedicated hero image is `/atom-ai/hero/hero-atom.avif`.
- Manifest lists path, role, dimensions, format, and origin for every file.
- The built-in generator was used and did not bill MiniMax, Polza, or other ATOM provider accounts. Commercial pages were not built.
- Live Poehali was not overwritten.

See `/workspace/docs/atom/FEATURE_MATRIX.md` for PASS / FAIL / BLOCKED / NOT IMPLEMENTED.
