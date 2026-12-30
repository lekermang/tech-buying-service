# Изменения V11

Ветка продолжает PR №9 и включает его исходные наработки. Прежние снимки остаются в истории Git. [Исходные версии](V11_BASELINES.md).

- [ba6d351e](https://github.com/lekermang/tech-buying-service/commit/ba6d351e4ef661c82508ec1064444dace4a9225f) 01 · Сверить исходники GitHub, Скупки24 и АТОМа до переноса
- [91336ac0](https://github.com/lekermang/tech-buying-service/commit/91336ac03c903068420ff422726c3b5103750f23) 02 · Изолировать память проектов, хранить первый вопрос при сжатии и очищать гостевой контекст
- [964c9ab2](https://github.com/lekermang/tech-buying-service/commit/964c9ab2158244ce8d929acdc774e79d144927d4) 03 · Измерять VAD, STT, генерацию, синтез и проигрывание по отдельности, очищать отменённые ходы
- [4925d8d8](https://github.com/lekermang/tech-buying-service/commit/4925d8d81901368a09015ae6d3f94ea824541cd6) 04 · Запретить автоматический повтор платных POST и учитывать одновременные запросы до получения ответа
- [38bc8ed4](https://github.com/lekermang/tech-buying-service/commit/38bc8ed4b8967b9c3dba7100f5bbe67bbca2df76) 05 · Связать живую сферу и 47 образов с текущей голосовой сессией, добавить адаптер ATOQ
- [c0519cdf](https://github.com/lekermang/tech-buying-service/commit/c0519cdfba8912c004bc186182417e1127c6ad2c) 06 · Собрать изолированную дизайн-систему, восстановить React и воспроизводимую сборку
- [ab44ad59](https://github.com/lekermang/tech-buying-service/commit/ab44ad593b30f69de4dde239ee351c56dd3d108d) 07 · Проверить декодирование 113 оригиналов, добавить суммы и пять PWA-значков
- [a2348c45](https://github.com/lekermang/tech-buying-service/commit/a2348c456e03e14e8a503a04696187773a60529f) 08 · Подключить 12 направлений, галерею, единый первый экран и выбор реакций из наработок V12
- [30298d09](https://github.com/lekermang/tech-buying-service/commit/30298d09c37adcb86693eca8697a5b01778c9dca) 09 · Подключить оба маршрута студии, профили, PWA и захват кадра с явным разрешением
- [abf7f751](https://github.com/lekermang/tech-buying-service/commit/abf7f751aee83713166446e3969188572cc4ce6b) 10 · Рассчитать экономику голоса и подписки, подготовить сценарии пилота и продвижения
- [53b1ce31](https://github.com/lekermang/tech-buying-service/commit/53b1ce31a3ee183227a9dac2ca7fe5ac0a7edbc0) 11 · Развести публичную и служебную память, добавить проверку серверных ограничений и хронологии
- [cdd70cd6](https://github.com/lekermang/tech-buying-service/commit/cdd70cd6c5257595febe274ec5c278c4f261196e) 12 · Проверки, снимки экранов, документация и правила продолжения.
- [fc53faa0](https://github.com/lekermang/tech-buying-service/commit/fc53faa0c302068b68e72e1ead52c7c2c48d0817) 13 · Исправления по результатам проверки. Голосовая команда остановки, прекращение разговора при смене аккаунта, видимость сферы на узком экране, реакция по завершении ответа и воспроизводимый тест в Chromium.

Архив исходников V11 находится в самой ветке. Перед переносом нужного компонента проверять его приложение и базовую версию.
- 14 · Приложены проверенные изменения ATOQ и отдельные тесты связи клиента и сервера, сметы, загрузки и выдачи изображения. Добавлены результаты стенда PostgreSQL.
