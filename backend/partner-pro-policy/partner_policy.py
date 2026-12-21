"""Pure Partner PRO financial decisions. No DB, API, payment or auth access.

Only a trusted adapter can construct evidence using canonical CRM records.
Decisions are proposals; persist atomically with the normal CRM settlement.
All amounts are integer kopecks, never floats. A decision alone never transfers money.
"""
from dataclasses import dataclass
from typing import Literal, Iterable

Kind = Literal["apple", "other", "repair", "gold"]
MAX_KOPECKS = 100_000_000  # reject accidental or malformed reward inputs


def _positive_id(value):
    return isinstance(value, str) and 0 < len(value) <= 200 and bool(value.strip())


def _money(value):
    return type(value) is int and 0 < value <= MAX_KOPECKS


@dataclass(frozen=True)
class Tariff:
    version: str
    kind: Kind
    amount_kopecks: int | None
    approved: bool


@dataclass(frozen=True)
class Evidence:
    direction: Kind
    operation_id: str
    lead_id: str
    partner_id: str
    canonical_device_id: str | None
    verified_link: bool
    confirmed: bool
    completed: bool
    fully_paid: bool
    training: bool = False
    reversed: bool = False
    diagnostic_only: bool = False
    warranty_return: bool = False


@dataclass(frozen=True)
class Decision:
    status: Literal["eligible", "pending", "not_eligible", "review"]
    amount_kopecks: int
    reason: str
    operation_key: tuple[str, str] | None = None
    tariff_version: str | None = None


def _tariff_valid(tariff: Tariff, kind: Kind):
    if (tariff.kind != kind or tariff.approved is not True
            or not _positive_id(tariff.version) or not _money(tariff.amount_kopecks)):
        return False
    amount = tariff.amount_kopecks
    if kind == "apple":
        return 100_000 <= amount <= 150_000
    if kind == "other":
        return 30_000 <= amount <= 50_000
    if kind == "repair":
        return amount == 50_000
    return kind == "gold"


def commission(evidence: Evidence, tariff: Tariff) -> Decision:
    if evidence.direction not in ("apple", "other", "repair", "gold"):
        return Decision("not_eligible", 0, "unknown_direction")
    if not all(_positive_id(x) for x in (evidence.operation_id, evidence.lead_id, evidence.partner_id)):
        return Decision("review", 0, "missing_canonical_identifiers")
    # Apple and other share the purchase domain; reclassification must not create another reward.
    domain = "buyback" if evidence.direction in ("apple", "other") else evidence.direction
    key = (domain, evidence.operation_id)
    if evidence.training is not False:
        return Decision("not_eligible", 0, "training", key)
    if evidence.reversed is not False:
        return Decision("review", 0, "reversal_requires_ledger_adjustment", key)
    if evidence.diagnostic_only is not False or evidence.warranty_return is not False:
        return Decision("not_eligible", 0, "diagnostic_or_warranty", key)
    if evidence.verified_link is not True:
        return Decision("review", 0, "unverified_partner_link", key)
    if not all(flag is True for flag in (evidence.confirmed, evidence.completed, evidence.fully_paid)):
        return Decision("pending", 0, "awaiting_confirmed_paid_deal", key)
    if domain == "buyback" and not _positive_id(evidence.canonical_device_id):
        return Decision("review", 0, "missing_verified_device", key)
    if not _tariff_valid(tariff, evidence.direction):
        return Decision("review", 0, "unapproved_or_invalid_tariff", key)
    return Decision("eligible", tariff.amount_kopecks, "confirmed_paid_deal", key, tariff.version)


@dataclass(frozen=True)
class Referral:
    invitee_partner_id: str
    inviter_partner_id: str
    campaign_id: str
    verified_at_registration: bool
    campaign_approved: bool


@dataclass(frozen=True)
class ReferralResult:
    confirmed: int
    required: int
    eligible: bool
    bonus_kopecks: int
    reason: str
    bonus_key: tuple[str, str] | None


def referral_bonus(referral: Referral, canonical_purchases: Iterable[Evidence]) -> ReferralResult:
    """Count qualifying distinct real purchases and devices for one verified invitation.

    Caller supplies canonical current evidence (no historical duplicates/returns).
    A stable bonus key must be unique in the real ledger. Reversal after payment
    requires explicit reconciliation, not an automatic transfer or a second award.
    """
    required = 3
    if (not all(_positive_id(x) for x in (referral.invitee_partner_id, referral.inviter_partner_id,
                                        referral.campaign_id))
            or referral.invitee_partner_id == referral.inviter_partner_id
            or referral.verified_at_registration is not True or referral.campaign_approved is not True):
        return ReferralResult(0, required, False, 0, "unverified_invitation", None)
    bonus_key = (referral.campaign_id, referral.invitee_partner_id)
    operations, devices = set(), set()
    for evidence in canonical_purchases:
        if evidence.partner_id != referral.invitee_partner_id or evidence.direction not in ("apple", "other"):
            continue
        # Progress is based on actual confirmed purchases, not on approval of their commission tariff.
        if (not all(_positive_id(x) for x in (evidence.operation_id, evidence.lead_id, evidence.canonical_device_id))
                or not all(flag is True for flag in (evidence.verified_link, evidence.confirmed, evidence.completed, evidence.fully_paid))
                or not all(flag is False for flag in (evidence.training, evidence.reversed, evidence.diagnostic_only, evidence.warranty_return))):
            continue
        op_key = ("buyback", evidence.operation_id)
        if op_key in operations or evidence.canonical_device_id in devices:
            continue
        operations.add(op_key)
        devices.add(evidence.canonical_device_id)
    done = min(required, len(operations))
    eligible = done == required
    return ReferralResult(done, required, eligible, 100_000 if eligible else 0,
                          "eligible" if eligible else "awaiting_distinct_buybacks", bonus_key)
