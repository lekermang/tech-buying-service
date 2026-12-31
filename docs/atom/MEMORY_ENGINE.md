# ATOM Memory 3.0

GitHub branch `feature/atom-ultimate-commercial-v11`. Live Poehali is unchanged.

`history.slice` is no longer the memory store. Voice ask and `/atom` text both use `ConversationMemory`.

## What is stored

- Chronological turns for the current account.
- The first user utterance is pinned and is not dropped when the turn list is compacted.
- Session context: account kind, account id fingerprint, turn count, first user text, start time, path.
- Relevant earlier turns are retrieved by token overlap and inserted into the packed model context in chronological order.

Packed ask history is capped at 40 messages for the existing `/api/atom/ask` window. The cap always keeps the first user turn, retrieved matches, and the current question. The full chronology stays in the memory module.

## First-question answer

«Что я спрашивал в начале?» is answered locally from the pinned first user turn:

`В начале вы сказали: «…».`

The model is not asked to guess this.

## Account isolation and clear

Storage key: `atom.memory.v3.` + account id.

- Logged-in client: `client:` + fingerprint of `client_token`
- Staff: `staff:` + fingerprint of `employee_token`
- Guest: `guest`

Raw tokens are not written into the memory blob. Switching account loads that account’s store. `/atom` «Очистить диалог» and «Удалить данные» call `atom.clearMemory()`.

## Persistence

Same browser, same account: `localStorage` restore after reload, when `memoryEnabled` and `privacy.storeConversation` are true.

Cross-device memory needs a server store. GitHub has no ATOM memory API, and live ATOM server sources are not in this repo. Cross-device persistence is **BLOCKED**.

## Paths

- Voice: `src/atom/site.ts` appends the utterance, answers chronology locally, then asks with `memory.askLines()`.
- `/atom` text: `src/atom/Workspace.tsx` does the same. It no longer sends `lines.slice(-15)`.
- `askSite` sends packed memory when the packed last turn matches the current question. It does not apply `history.slice(-40)`.

## Live site

Production Poehali still slices history and has no Memory 3.0 module. This commit does not publish or deploy.

## Tests

`node --experimental-strip-types --test tests/atom-memory.test.mjs tests/atom-v10.test.mjs tests/atom.test.mjs`
