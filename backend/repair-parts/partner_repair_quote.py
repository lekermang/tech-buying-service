"""Partner repair advisory policy, not wired to live repair-parts handler."""
from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

MARKUP = Decimal("2000.00")
COMMISSION = Decimal("500.00")
DIAGNOSTIC = Decimal("500.00")


@dataclass(frozen=True)
class MobaPart:
    sku: str
    source: str
    supplier_price: Decimal
    observed_at: datetime
    compatibility_confirmed: bool
    availability_confirmed: bool
    raw_supplier_price_verified: bool


def _amount(value):
    try:
        if isinstance(value, bool):
            return None
        n = Decimal(str(value))
        if not n.is_finite() or n <= 0:
            return None
        return n.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError, TypeError):
        return None


def price_advice(part, *, now, max_age):
    """Only an explicitly verified, single-part quote can be automated."""
    fallback = dict(repair_price=None, diagnostic_fee=DIAGNOSTIC,
                    diagnostic_waived_if_repaired=True,
                    potential_commission=COMMISSION,
                    status="diagnostic_or_manual")
    if not isinstance(part, MobaPart) or part.source != "MOBA_KALUGA":
        return fallback
    if not (part.sku and part.compatibility_confirmed is True
            and part.availability_confirmed is True
            and part.raw_supplier_price_verified is True):
        return fallback
    if not (isinstance(now, datetime) and now.utcoffset() is not None
            and isinstance(part.observed_at, datetime)
            and part.observed_at.utcoffset() is not None
            and isinstance(max_age, timedelta) and timedelta(0) < max_age
            and timedelta(0) <= now - part.observed_at <= max_age):
        return fallback
    amount = _amount(part.supplier_price)
    if amount is None or amount <= 0:
        return fallback
    return dict(fallback, status="preliminary", repair_price=amount+MARKUP,
                supplier_sku=part.sku, observed_at=part.observed_at.isoformat())


def settlement(*, repair_completed, fully_paid, diagnostic_performed,
               diagnostic_already_paid=0, warranty_return=False, actual_repair_price=None):
    """Pure advisory amounts; caller verifies lifecycle and idempotent event binding."""
    credited = _amount(diagnostic_already_paid) or Decimal("0.00")
    if credited > DIAGNOSTIC:
        raise ValueError("diagnostic credit exceeds fee")
    if warranty_return:
        return dict(diagnostic_fee=Decimal("0.00"), diagnostic_credit=Decimal("0.00"),
                    commission=Decimal("0.00"), status="warranty_review")
    if repair_completed is True:
        price = _amount(actual_repair_price)
        if price is None or credited > price:
            raise ValueError("invalid completed repair total")
        return dict(diagnostic_fee=Decimal("0.00"), diagnostic_credit=credited,
                    due_after_diagnostic_credit=price-credited,
                    commission=COMMISSION if fully_paid is True else Decimal("0.00"),
                    status="paid_repair" if fully_paid is True else "awaiting_payment")
    return dict(diagnostic_fee=DIAGNOSTIC if diagnostic_performed is True else Decimal("0.00"),
                diagnostic_credit=Decimal("0.00"), commission=Decimal("0.00"),
                status="diagnostic_only" if diagnostic_performed is True else "no_work")
