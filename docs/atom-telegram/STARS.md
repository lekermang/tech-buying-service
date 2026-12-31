# Telegram Stars: что изучено и почему выключено

Источник: https://core.telegram.org/bots/payments-stars

- Цифровые услуги внутри Telegram оплачиваются только валютой `XTR`.
- `sendInvoice` для цифровых услуг: `currency=XTR`, `provider_token` пустой.
- После кнопки оплаты приходит `pre_checkout_query`. Ответ нужен за 10 секунд.
- Выдавать услугу можно только после `successful_payment`.
- `telegram_payment_charge_id` хранить для возможного `refundStarPayment`.
- Нужны `/terms`, `/support` и `/paysupport`.
- Обход Stars ссылками на внешнюю кассу для цифровых услуг внутри Telegram запрещён правилами Telegram, Apple и Google.

На этом этапе:

- `PAYMENTS_ENABLED = false`
- входящие платёжные update отклоняются кодом `payments_disabled`
- партнёрские выплаты не создаются
- баланс платформы не пополняется из Telegram
