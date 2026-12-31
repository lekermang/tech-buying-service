# ATOM feature matrix — audit 2026-12-28

Rules used here:

- **PASS** — verified in this audit (source read, live asset read, or local unit test).
- **FAIL** — a bug or a false claim was found.
- **BLOCKED** — could not be checked without mic, login, POST, payment, Poehali sources, or a browser session.
- **NOT IMPLEMENTED** — absent in the named tree.

Live = `https://skypka24.com` build `70d4a120…`, JS `index-B4mO6tjZ.js`.  
V10 = fork `feature/atom-emotional-core-v10` @ `e42618e06647f945688cd21b746cac21dce88a92`.  
GitHub `main` @ `4f520f1` has no ATOM.

Poehali latency numbers were not remeasured.

## Counts

| Status | Count |
| --- | --- |
| PASS | 68 |
| FAIL | 25 |
| BLOCKED | 27 |
| NOT IMPLEMENTED | 12 |
| **Total rows** | **132** |

Counts above include the Memory 3.0, voice-engine, cost-control, Living Sphere V11, design-system, and visual-asset rows added after the audit. Live production is still the audited Poehali build.

## Matrix

| ID | Feature | Tree | Status | Evidence |
| --- | --- | --- | --- | --- |
| R1 | ATOM product source is `tech-buying-service` + live Poehali | all | PASS | Live `/atom` `/reliseii` `/api/atom/*` in JS; GitHub branches/PRs 8–9 |
| R2 | `lekermang-hub/Skypka24` contains ATOM | Skypka24 | FAIL | Stub Vite app, last push May 2026, no ATOM modules |
| R3 | Fork `main` matches upstream `main` | git | PASS | After fetch, `origin/main` = `upstream/main` = `4f520f1` |
| R4 | Fork is behind upstream | git | FAIL | Shared SHAs match; fork is ahead by V10 branch only |
| R5 | Poehali live sources match GitHub | live vs git | FAIL | Live build id not in git; live has `/reliseii` `/ii` ScriptProcessor class; V10 has Three.js + memory GitHub-only |
| R6 | GitHub `main` can replace live site | main | FAIL | `main` has no ATOM; PR 8/9 docs forbid whole-branch deploy |
| D1 | MASTER PLAN in repo | docs | NOT IMPLEMENTED | Not in tree, GitHub code search, or Project store |
| D2 | MASTER DESIGN DIRECTIVE 2027 in repo | docs | NOT IMPLEMENTED | Same search |
| D3 | Emotional Core V10 doc | V10 | PASS | `/workspace/docs/atom/EMOTIONAL_CORE_V10.md` |
| D4 | docs/atom set | V10 | PASS | V10, POEHALI_INTEGRATION, VISUAL_ENGINE, VOICE_OPTIMIZATION, ATOM_POEHALI |
| C1 | Shop homepage restored previous tech image | live | PASS | Live JS hero `img` alt `iPhone, MacBook, Apple Watch, AirPods и золото — выкуп в Скупка24`; SSR HTML has that image |
| C2 | V10 keeps shop homepage tech image | V10 | FAIL | `HeroLeft.tsx` mounts `<AtomOrb size="hero" />` instead of that image |
| C3 | ATOM is a transparent movable sphere | live | PASS | Live CSS `.s24-orb` background none; canvas particle draw; floating drag handlers |
| C4 | Idle 62 px, talking 96 px | live | PASS | Live CSS `--atom-side:62px` and `[aria-pressed=true] 96px` |
| C5 | V10 uses 62 / 96 px | V10 | FAIL | `/workspace/src/atom/orb.css` uses 74 px / 106 px |
| C6 | Drag floating orb | live | BLOCKED | Live JS has pointer capture and clamp; pointer drag was not exercised in a browser |
| C7 | Remembered orb position | live | PASS | Live JS reads/writes `localStorage.atom_pos` |
| C8 | V10 remembers orb position | V10 | NOT IMPLEMENTED | `Orb.tsx` drag does not persist; no `atom_pos` |
| C9 | Cookie-banner adaptation | live | PASS | Live cookie node `data-atom-offset=cookie`; CSS raises `--atom-bottom` |
| C10 | V10 cookie-banner adaptation | V10 | PASS | `CookieBanner.tsx` sets `data-atom-offset="cookie"`; `orb.css` offset 196 px |
| C11 | Live sphere is V10 Three.js engine | live | FAIL | Live orb is 2D canvas particles; `AtomSphereEngine` / `aLayer` absent |
| C12 | V10 Three.js transparent sphere | V10 | PASS | Engine + shaders present; unit test “сфера частиц прозрачная” passed. Not rendered in a browser here |
| C13 | `/atom` workspace exists | live | PASS | `GET /atom` 200, title ATOM, bundle contains `atom-desk` |
| C14 | `/atom/lab` closed in production | live | PASS | Route string absent from live bundle |
| C15 | V10 `/atom/lab` gated | V10 | PASS | `VisualLab.tsx` allows localhost or DEV+query only |
| M1 | Live client keeps first question for “what did I ask at the start?” | live | FAIL | No chronology helper; voice ask uses `slice(-39)` then `slice(-40)`; `/atom` text uses `slice(-15)` |
| M2 | Live `history.slice(-16)` still in production JS | live | FAIL | Current bundle has `slice(-16)` count 0. VOICE_OPTIMIZATION.md claim is stale |
| M3 | V10 memory answers first question in unit test | V10 | PASS | `tests/atom-v10.test.mjs` chronology test passed locally |
| M4 | V10 `/atom` text path keeps first question | V10 | FAIL | `Workspace.tsx` sends `lines.slice(-15)` and does not call `chronologyAnswer` |
| M5 | V10 voice path can answer chronology locally | V10 | PASS | `site.ts` calls `atom.memory.chronologyAnswer` before ask. Not live-tested |
| M6 | Persistent server memory across reloads | live/V10 | NOT IMPLEMENTED | V10 memory is in-process; live client has no memory module |
| V1 | Current voice id `Deep_Voice_Man` | live | PASS | Live UI string `Вариант 1 · MiniMax Deep_Voice_Man`, note current ATOM voice. TTS header not re-fetched |
| V2 | ATOM TTS client does not change voice id | live | PASS | Live `speak` posts `{ text }` only |
| V3 | Do not change `Deep_Voice_Man` in V10 client | V10 | PASS | TTS body `{ text }`; no voice field in `browserAudio.ts` |
| V4 | STT provider identified | live | BLOCKED | Client posts WAV to `/api/atom/stt`; provider not in client; no POST |
| V5 | TTS provider MiniMax | live | PASS | Live voice picker names MiniMax for `Deep_Voice_Man`. Audio bytes not downloaded this audit |
| V6 | Streaming STT | live | NOT IMPLEMENTED | Phrase WAV POST after VAD, not a stream |
| V7 | Streaming TTS | live | NOT IMPLEMENTED | Client `fetch` then decode full buffer; docs say `stream: true` ignored. Not re-POSTed |
| V8 | Streaming ask / SSE | live | NOT IMPLEMENTED | Ask expects JSON `text`; no `text/event-stream` in bundle |
| V9 | Live VAD still fixed 0.7 s | live | FAIL | Live uses `nte()` 0.52/0.42/0.48; 0.7 only if fast flag off. Doc claim stale |
| V10 | Fast endpoint 420–520 ms present | live | PASS | `nte` returns `.52`, `.42`, `.48` |
| V11 | Duplicate / overlapping STT requests | live | FAIL | `onPhrase` starts STT without aborting the previous controller in `sttCtl` |
| V12 | Parallel TTS of next phrase | live | PASS | `speak` prefetches `fetchChunk` of phrase i+1. Cost risk, not a second full reply by itself |
| V13 | Parallel repeat STT+TTS observed in a live session | live | BLOCKED | Microphone not used |
| V14 | Live microphone path works | live | BLOCKED | User instruction: live mic not tested; this audit did not open the mic |
| V15 | Latency normal 10.4→7.4 s | live | BLOCKED | Not measured |
| V16 | Latency slow 14.4→10.9 s | live | BLOCKED | Not measured |
| V17 | LLM 5.2→1.4 s | live | BLOCKED | Not measured |
| V18 | TTS ~3–4 s | live | BLOCKED | Not measured this audit |
| V19 | Simple answers 5–6 s | live | BLOCKED | Not measured |
| V20 | V10 latency monitor exists | V10 | PASS | `VoiceLatencyMonitor` unit test passed. No live samples |
| A1 | `/api/atom/ask` POST endpoint exists | live | PASS | OPTIONS 204 Allow POST; client fetch present. GET returns SPA HTML |
| A2 | `/api/atom/stt` POST endpoint exists | live | PASS | Client posts WAV; GET returns SPA HTML |
| A3 | `/api/atom/tts` POST endpoint exists | live | PASS | Client posts JSON; GET returns SPA HTML |
| A4 | ATOM server source in GitHub | git | NOT IMPLEMENTED | No `backend` atom handlers; PR 9 notes `atomBrain.server.ts` absent |
| A5 | Polza AI used by shop backends | git | PASS | Multiple `backend/*/index.py` call `api.polza.ai` with `POLZA_AI_API_KEY` |
| A6 | ATOM ask uses Polza | live | BLOCKED | Server handler not in GitHub; no POST |
| A7 | MiniMax used for ATOM TTS | live | PASS | Named in live voice UI. Bytes/header not rechecked |
| P1 | Studio tariffs / token balance UI | live | PASS | `/reliseii` HTML: free Atom, token packs from 300 ₽, Sberbank transfer, “Я оплатил” |
| P2 | Studio payment via YooKassa | live | NOT IMPLEMENTED | `/reliseii` describes Sberbank phone transfer, not YooKassa checkout |
| P3 | YooKassa shop/safe-deal payments in GitHub | git | PASS | `backend/yookassa-payment`, `backend/safe-deals` create YooKassa payments |
| P4 | YooKassa webhook signature check | git | FAIL | `action_yookassa_webhook` trusts POST body; no signature verify in file |
| P5 | Live payment submission | live | BLOCKED | Not submitted, per instructions |
| P6 | Generations / models catalog | live | PASS | `/reliseii` lists GPT, Claude, Gemini, Flux, Kling, Whisper, ElevenLabs, etc. Actual generation not run |
| P7 | 379 models claim | live | BLOCKED | Marketing copy on `/reliseii`; catalog count not independently verified |
| K1 | CRM staff ATOM after PIN | V10 | PASS | `VerifiedStaff` re-fetches employee auth; commands limited. Live staff login not used |
| K2 | Live staff ATOM | live | BLOCKED | No staff credentials used |
| K3 | Client auth | git | PASS | `ClientAuthScreen` email/password, token in `localStorage` |
| K4 | Auth hardening complete | git | BLOCKED | Branch `security/auth-hardening-20261216` exists; not fully reviewed in this ATOM audit |
| S1 | ATOM API CORS restricted | live | FAIL | OPTIONS `/api/atom/ask` returns `Access-Control-Allow-Origin: *` |
| S2 | Guest ATOM APIs unauthenticated | live | BLOCKED | POST not sent; client uses `credentials: same-origin` on one ask helper only |
| S3 | Secrets absent from client ATOM TTS | live | PASS | TTS/STT/ask client calls send no API key |
| S4 | V10 deploy would keep live voice | V10 | FAIL | `main.tsx` on skypka24 host calls `connectSite({})` without audio |
| S5 | Mobile Safari/Chrome voice | live | BLOCKED | Not tested |
| S6 | Performance p50/p95 on 20/100 turns | live | BLOCKED | Not measured |
| S7 | Site unpublished / preview only | live | FAIL | Production host served ATOM pages HTTP 200 on 2026-12-28 ~11:20 MSK |
| S8 | Two ask clients in live bundle | live | FAIL | Two `/api/atom/ask` implementations; older one applies model `action.navigate` |
| E1 | Emotion engine | V10 | PASS | Unit tests passed. Live bundle has no V10 emotion module |
| E2 | Support / crisis guard | V10 | PASS | Unit test passed; crisis reply mentions 112. Live not exercised |
| E3 | Personal DNA | V10 | PASS | Unit test passed; live bundle has no `atom.dna.v10` |
| E4 | Camera consent | V10 | PASS | Unit test passed. Live `/atom` has no camera button string |
| M7 | V11 pins first user turn after 20/50/100/200/500 turns | V11 GitHub | PASS | `tests/atom-memory.test.mjs` |
| M8 | V11 `/atom` text uses memory, not `lines.slice(-15)` | V11 GitHub | PASS | `Workspace.tsx` packs `atom.memory.askLines` and answers chronology locally |
| M9 | V11 voice ask uses memory, not `slice(-39)` | V11 GitHub | PASS | `site.ts` voice path; memory test asks 25 turns then first-question |
| M10 | V11 deterministic «Что я спрашивал в начале?» | V11 GitHub | PASS | Local `chronologyAnswer` from pinned first user turn |
| M11 | V11 same-browser reload restores memory | V11 GitHub | PASS | `localStorage` key `atom.memory.v3.*`; reload test |
| M12 | V11 account isolation and clear | V11 GitHub | PASS | client/staff/guest keys; clear removes only current account |
| M13 | V11 cross-device memory | V11 GitHub | BLOCKED | No ATOM memory server in GitHub; live server sources absent |
| M14 | Live Poehali runs Memory 3.0 | live | FAIL | Live still slices history; this commit was not published |
| M15 | `history.slice` is the only live memory mechanism | live | FAIL | Unchanged production JS |
| V21 | V11 aborts previous in-flight STT | V11 GitHub | PASS | `VoiceTurn.beginStt` unit test; `browserAudio` uses it |
| V22 | V11 barge-in cancels ask and playback | V11 GitHub | PASS | siteServices barge-in test; `stopAudio` calls `VoiceTurn.bargeIn` |
| V23 | V11 caches only standard non-personal phrases | V11 GitHub | PASS | `PhraseCache` unit test |
| V24 | V11 TTS body still `{ text }` / Deep_Voice_Man | V11 GitHub | PASS | `browserAudio.synthesize` posts `{ text }` only |
| V25 | ATOM TTS streaming on current `/api/atom/tts` | live/V11 | NOT IMPLEMENTED | Endpoint returns a full file. MiniMax stream exists only at provider API |
| V26 | ATOM ask SSE / streaming LLM | live/V11 | NOT IMPLEMENTED | `/api/atom/ask` returns JSON. Polza SSE is not wired to ATOM |
| V27 | MiniMax WebSocket used by ATOM | live/V11 | NOT IMPLEMENTED | No ATOM WebSocket client or server in this repo |
| V28 | Live STT abort of previous request | live | FAIL | Live `onPhrase` still starts STT without aborting the previous controller |
| V29 | Live voice engine replaced by this commit | live | FAIL | Not published |
| V30 | VAD/STT/LLM/TTS/playback latency measured this turn | live | BLOCKED | No keys, no mic, no paid POST loop |
| V31 | P50/P95/P99 this turn | live | BLOCKED | Not measured |
| V32 | Poehali 7.4 s remeasured | live | BLOCKED | Not remeasured |
| V33 | ATOM MiniMax model id and per-reply cost | live | BLOCKED | Model id not re-read; published MiniMax rates recorded in VOICE_ENGINE.md |
| V34 | ATOM Polza model id and per-reply cost | live | BLOCKED | Ask model is server-side and unidentified |
| C1 | V11 request id on STT, ask, TTS | V11 GitHub | PASS | Id kept client-side; TTS body remains `{ text }` |
| C2 | V11 identical in-flight request not sent twice | V11 GitHub | PASS | `RequestGuard` coalesces; unit test fetch count 1 |
| C3 | V11 timeout, circuit breaker, rate limit, retry cap | V11 GitHub | PASS | Unit tests for circuit-open, rate-limit, retry cap 1 |
| C4 | V11 ledger counts with unknown cost | V11 GitHub | PASS | `CostLedger.snapshot().cost` is `unknown` |
| C5 | 1/10/30/60 minute scenario estimates from published prices | V11 GitHub | PASS | HD/Turbo/ASR USD and GPT-4o catalog RUB in `COST_CONTROL.md`. Not an invoice |
| C6 | Live Poehali has V11 cost guard | live | FAIL | Not published |
| C7 | Measured live ATOM bill | live | BLOCKED | Live STT provider, ask model id, and MiniMax TTS model id unknown |
| C8 | `X-Atom-Request-Id` proven safe on live ATOM CORS | live | BLOCKED | Audit recorded CORS `*` but not Allow-Headers. Header is not sent |
| L1 | V11 shop homepage keeps compact 62 / 96 sphere | V11 GitHub | PASS | `orb.css` floating 62 px and pressed 96 px; `HeroLeft.tsx` has no `AtomOrb` |
| L2 | V11 shop homepage keeps the tech hero image | V11 GitHub | PASS | `HeroLeft.tsx` restores alt `iPhone, MacBook, Apple Watch, AirPods и золото — выкуп в Скупка24` |
| L3 | V11 `/reliseii` large living ATOM | V11 GitHub | PASS | `App.tsx` route and `Reliseii.tsx` mount `AtomOrb size="brand"` |
| L4 | V11 one ATOM and one voice controller | V11 GitHub | PASS | `AtomHost` still mounts one controller; `/reliseii` hides the compact floating orb |
| L5 | V11 voice motion uses real meter RMS | V11 GitHub | PASS | `atom.meter()` returns input RMS while listening; sphere test compares quiet vs loud canvas ticks |
| L6 | V11 technical state independent of emotion | V11 GitHub | PASS | Existing visual-state test plus sphere color test |
| L7 | V11 color profiles | V11 GitHub | PASS | `colorFor` unit test for idle/listen/speak/think/support/success |
| L8 | V11 GPU path, adaptive quality, canvas fallback, reduced motion | V11 GitHub | PASS | Local headless Chrome rendered WebGL: compact 325 particles ECO, brand 1200 particles ECO |
| L9 | V11 compact thousands of GPU particles at usable fps | V11 GitHub | BLOCKED | This machine rendered compact 325 and brand 1200. Thousands were not rendered here |
| L10 | Live Poehali has Living Sphere V11 | live | FAIL | Not published |
| L11 | Live microphone drives the V11 sphere | live | BLOCKED | Microphone was not opened |
| D5 | ATOM design system doc | V11 GitHub | PASS | `docs/atom/DESIGN_SYSTEM.md` |
| D6 | ATOM brand guidelines doc | V11 GitHub | PASS | `docs/atom/BRAND_GUIDELINES.md` |
| T1 | Exact ATOM color tokens exist | V11 GitHub | PASS | `tests/atom-design.test.mjs` checks CSS, TS, and docs hex values |
| T2 | Shop identity stays separate from ATOM tokens | V11 GitHub | PASS | `src/index.css` still has `--yellow: #ffd700`; ATOM tokens are scoped to `.atom-brand` |
| T3 | Live Poehali uses the V11 design system | live | FAIL | Not published |
| A1 | Original ATOM images exist on GitHub | V11 GitHub | PASS | `public/atom-ai/` has 113 generated AVIF/WebP files; 12 directions match the brief, including VISION and MEMORY |
| A2 | Asset manifest matches files on disk | V11 GitHub | PASS | `tests/atom-assets.test.mjs` |
| A3 | ATOM asset set avoided paid image APIs | V11 GitHub | PASS | Built-in generator was used; no MiniMax, Polza, or other ATOM provider account was billed |
| A4 | Live Poehali serves the V11 asset set | live | FAIL | Not published |

## Poehali report vs this audit

| Claim | Result |
| --- | --- |
| Shop homepage restored previous tech image | PASS on live. V10 GitHub would undo it. |
| Transparent movable sphere, 62/96, drag, remembered position, cookie adapt | PASS on live JS/CSS. V10 GitHub differs on size and does not persist position. |
| Latency improvements | BLOCKED. Not remeasured. |
| Parallel repeat STT and TTS | STT overlap possible in live code (FAIL). TTS prefetch present (PASS as design). Live session BLOCKED. |
| Memory failed, first question not recalled | FAIL on live. GitHub V11 Memory 3.0 answers this locally; live was not updated. |
| Live microphone not tested | BLOCKED, same as the report. |
| Site not published; changes in preview | FAIL versus current production, which already serves ATOM. Unpublished Poehali preview, if any, was not accessible. |

## GitHub write access

- Push to `lekermang/tech-buying-service`: not available (`permissions.push: false`).
- Push to fork `lekermang-hub/tech-buying-service`: available.
- PR 9 already opens V10 from the fork into upstream `feature/atom-voice-workspace`. A new upstream PR is possible only if the upstream owner opens or accepts it; this account cannot push upstream branches.
