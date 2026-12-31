# Как проверить текущий каркас

Из корня репозитория:

```bash
node --test platform/atlas/test/*.test.mjs
node platform/atlas/src/cli.mjs models
node platform/atlas/src/cli.mjs projects
node platform/atlas/src/cli.mjs plan develop atom "Атлас, добавь на главную страницу новый информационный блок"
node platform/atlas/scripts/sync-models.mjs
```

Ожидание:

- тесты проходят;
- план выбирает `anthropic/claude-opus-5.6`;
- публикация в плане не выполняется;
- синхронизация обновляет `platform/atlas/data/catalog-summary.json`.

Платный вызов модели этот каркас сам не делает. Для него нужен серверный ключ и отдельное решение владельца потратить средства Polza.

Живые адреса для сверки, их не менять:

- https://skypka24.com
- https://skypka24.com/staff
- https://skypka24.com/ii
- https://skypka24.com/reliseii
- http://atoq.ru
- http://atzi.ru
