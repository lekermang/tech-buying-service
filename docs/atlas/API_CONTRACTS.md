# Контракты

## Polza AI

- Список моделей: `GET https://polza.ai/api/v1/models`
- Чат: `POST https://polza.ai/api/v1/chat/completions`
- Заголовок: `Authorization: Bearer <ключ сервера>`
- Ключ читается только сервером из `POLZA_API_KEY`.
- На 28.12.2026 каталог вернул 378 моделей.

Снимок ролей: `platform/atlas/data/catalog-summary.json`.
Обновление: `node platform/atlas/scripts/sync-models.mjs`.

## Шлюз инструментов

Вызов: `executeTool(ctx, name, args)`.

`ctx` задаёт сервер: кто вызывает, роль, проект, режим, корень рабочей копии, автор коммита, журнал.

Модель не передаёт корень, ключи и роль.

Ответ успеха: `{ ok: true, tool, data }`.
Ответ отказа: `{ ok: false, code }`.

Имена инструментов совпадают со спецификацией: `project.list`, `file.read`, `file.patch`, `git.branch`, `deployment.publish` и остальные из `platform/atlas/src/tools.mjs`.

Сейчас реально выполняются чтение, поиск, правка, создание файла, ветка, коммит, `node --test`, поиск секретов и локальная карточка `preview.create`. Публикация, push, Pull Request, сборка и браузер возвращают `runner_required` и ничего не выкладывают.

Задача студии: `openStudioTask({ actor, projectId, text, mode, ledgerFile, budget })`. Журнал — JSON-файл, который задаёт сервер. Это не база Скупка24.

Вход новой платформы: `createAccount` и `login` пишут отдельные JSON-файлы. Пароль в файл не попадает. `chatTurn` требует сессию. Ключ Polza передаёт только сервер. Ответ помечается `published: false`.

Локальный сервер `createAtlasServer` слушает только эту машину. Маршруты: `/health`, `/models`, `/kernel`, `/register`, `/login`, `/chat`, `/voice`, `/memory`, `/cabinet`, `/jobs`, `/devices`. Сессия передаётся заголовком `Authorization: Bearer`. Публикация и касса магазина не вызываются.

## Живой магазин

Контракты `/api/atom/ask`, `/api/atom/stt` и `/api/atom/tts` принадлежат сборке Poehali. Этот этап их не менял.
