export function bankReconcileStatus(settings = {}) {
  return {
    ok: true,
    enabled: false,
    provider: "official_bank_api",
    ready: false,
    reason: "Автосверка подготовлена только для официального согласованного банковского API и выключена до проверки владельцем.",
    configured: Boolean(settings.bankApiAgreed),
  };
}

export function reconcileIncomingPayment() {
  return {
    ok: false,
    code: "bank_api_disabled",
    activated: false,
    message: "Автоматическая сверка выключена. Подписку активирует владелец после фактического поступления.",
  };
}
