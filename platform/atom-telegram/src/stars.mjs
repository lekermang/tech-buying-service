import { PAYMENTS_ENABLED, STARS_CURRENCY } from "./config.mjs";

export function starsStatus() {
  return {
    ok: true,
    enabled: PAYMENTS_ENABLED,
    currency: STARS_CURRENCY,
    invoices: false,
    refunds: false,
    partnerPayouts: false,
    note: "Цифровые услуги внутри Telegram оплачиваются только Stars (XTR). На первом этапе платежи выключены. Ссылки в обход Stars не используются.",
    official: {
      sendInvoice: "currency=XTR, provider_token пустой для цифровых услуг",
      preCheckout: "answerPreCheckoutQuery в течение 10 секунд",
      delivery: "только после successful_payment",
      refund: "refundStarPayment по telegram_payment_charge_id",
      support: "/paysupport и /terms обязательны перед запуском оплаты",
    },
  };
}

export function rejectPaymentUpdate(update) {
  if (update?.pre_checkout_query || update?.message?.successful_payment) {
    return {
      ok: false,
      code: "payments_disabled",
      paymentsEnabled: false,
      note: "Оплата Stars не активирована. Списание не выполнено.",
    };
  }
  return { ok: true };
}
