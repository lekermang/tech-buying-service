"""Partner PRO V6: deterministic gold offer calculation.

No network, database, secret, or payment access. Not wired to the live handler.
Feed it only a verified canonical gold-price snapshot, never a browser quote.
CBR accounting marks and last-close/delayed quotes remain reference only unless
owner approval is implemented separately by the calling service.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP


class QuoteUnavailable(ValueError):
    """No automatic customer price may be offered."""


def _decimal(value):
    if isinstance(value, bool):
        raise QuoteUnavailable("invalid number")
    try:
        result = Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError) as exc:
        raise QuoteUnavailable("invalid number") from exc
    if not result.is_finite():
        raise QuoteUnavailable("invalid number")
    return result


def _utc_aware(value):
    return isinstance(value, datetime) and value.utcoffset() is not None


@dataclass(frozen=True)
class GoldQuote:
    # Price of fine gold (RUB/gram), not of a 585-purity item.
    source: str
    price_rub_per_fine_gram: Decimal
    observed_at: datetime
    received_at: datetime
    market_state: str
    publication_mode: str
    quote_id: str


def advisory_offer(quote, *, now, max_age, purity, net_alloy_weight_g,
                   discount_percent, deduction_rub_per_gram,
                   allow_delayed=False):
    """Return a provisional offer using the current Staff retail formula.

    Reject unverified, stale, future, close/reference-only, or malformed data.
    Delayed exchange data is allowed only by an explicit owner setting and
    remains labelled delayed. The caller must enforce source permissions,
    provider metadata and owner settings server-side and persist the snapshot.
    Net alloy weight excludes stones and non-gold attachments.
    """
    if not isinstance(quote, GoldQuote) or quote.source != "MOEX_GLDRUB_TOM":
        raise QuoteUnavailable("exchange quote unavailable")
    if not quote.quote_id or not all(_utc_aware(x) for x in
                                   (quote.observed_at, quote.received_at, now)):
        raise QuoteUnavailable("missing timestamp or quote identifier")
    if not isinstance(max_age, timedelta) or not timedelta(0) < max_age <= timedelta(hours=24):
        raise QuoteUnavailable("invalid freshness policy")
    if not quote.observed_at <= quote.received_at <= now:
        raise QuoteUnavailable("invalid timestamp order")
    if now - quote.observed_at > max_age:
        raise QuoteUnavailable("stale exchange quote")
    if quote.market_state != "open":
        raise QuoteUnavailable("market closed or unknown")
    if quote.publication_mode not in ("live", "delayed"):
        raise QuoteUnavailable("unknown publication mode")
    if quote.publication_mode == "delayed" and allow_delayed is not True:
        raise QuoteUnavailable("delayed data not approved")

    price = _decimal(quote.price_rub_per_fine_gram)
    p = _decimal(purity)
    w = _decimal(net_alloy_weight_g)
    discount = _decimal(discount_percent)
    deduction = _decimal(deduction_rub_per_gram)
    if not (price > 0 and p == p.to_integral_value() and 0 < p <= 999 and w > 0
            and 0 <= discount <= 100 and deduction >= 0):
        raise QuoteUnavailable("invalid quote or policy")
    # Same per-gram rounding convention as Staff useGoldRates.ts.
    per_gram = (price * p / Decimal(1000) * (1 - discount / Decimal(100))
                - deduction).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    if per_gram <= 0:
        raise QuoteUnavailable("no positive customer offer")
    amount = (per_gram * w).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if amount <= 0:
        raise QuoteUnavailable("offer below minor unit")
    return {
        "quote_id": quote.quote_id,
        "source": quote.source,
        "observed_at": quote.observed_at.isoformat(),
        "publication_mode": quote.publication_mode,
        "purity": int(p),
        "net_alloy_weight_g": str(w),
        "offer_rub_per_gram": str(per_gram),
        "estimated_total_rub": str(amount),
        "provisional": True,
    }
