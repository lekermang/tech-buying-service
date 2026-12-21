"""Direct referral continuation bonus for Partner PRO. Pure policy, no live payments.

The company funds 3% of the invitee's own approved commission on a subsequent
real trade. No share is deducted from the invitee. Never calculate from cash
turnover, referral bonuses, registration, payouts, or second-level referrals.
All money amounts are integer kopecks, rounded half-up per source ledger entry.
The trusted CRM adapter supplies canonical records and persists unique decisions.
"""
from dataclasses import dataclass
from typing import Iterable, Literal
from partner_policy import Evidence, Referral, Tariff, commission, referral_bonus

RATE_BPS = 300  # 3.00%
POLICY_VERSION = "direct-referral-v7"


def _id(value):
    return isinstance(value, str) and 0 < len(value) <= 200 and bool(value.strip())


def _sequence(value):
    return type(value) is int and value > 0


@dataclass(frozen=True)
class SettledPurchase:
    evidence: Evidence
    settlement_sequence: int  # trusted order of finalized paid CRM operations, never client input


@dataclass(frozen=True)
class Activation:
    campaign_id: str
    inviter_id: str
    invitee_id: str
    third_settlement_sequence: int
    qualification_keys: tuple[str, str, str]
    version: str = POLICY_VERSION
    active: bool = True


def qualify(referral: Referral, purchases: Iterable[SettledPurchase]) -> Activation | None:
    """Propose an initial activation from the first 3 distinct current paid buybacks.

    Persist only once when approved by the existing program on the server.
    If already persisted, revalidate its original three qualification purchases;
    suspend and reconcile on a reversal. Never replace its threshold silently.
    """
    qualifying = []
    for purchase in purchases:
        if referral_bonus(referral, [purchase.evidence]).confirmed == 1:
            if not _sequence(purchase.settlement_sequence):
                return None
            qualifying.append(purchase)
    qualifying.sort(key=lambda p: p.settlement_sequence)
    operations, devices, sequences = {}, set(), {}
    selected = []
    for p in qualifying:
        e, seq = p.evidence, p.settlement_sequence
        # Identical canonical duplicates are harmless; conflicting order is not.
        if e.operation_id in operations:
            if operations[e.operation_id] != (seq, e.canonical_device_id):
                return None
            continue
        if seq in sequences and sequences[seq] != e.operation_id:
            return None
        operations[e.operation_id] = (seq, e.canonical_device_id)
        sequences[seq] = e.operation_id
        if e.canonical_device_id in devices:
            continue
        devices.add(e.canonical_device_id)
        selected.append(p)
    if len(selected) < 3:
        return None
    first = selected[:3]
    return Activation(referral.campaign_id, referral.inviter_partner_id,
                      referral.invitee_partner_id, first[-1].settlement_sequence,
                      tuple(p.evidence.operation_id for p in first))


@dataclass(frozen=True)
class SourceCommission:
    ledger_id: str
    beneficiary_id: str
    category: str  # exactly own_trade_commission; never referral or payout
    amount_kopecks: int
    settlement_sequence: int
    approved: bool
    reversed: bool = False


@dataclass(frozen=True)
class ContinuationDecision:
    status: Literal["eligible", "pending", "not_eligible", "review"]
    amount_kopecks: int
    reason: str
    payee_id: str | None = None
    # Global uniqueness should include bonus type separately in the ledger.
    # This key does not include the policy version so a policy change cannot duplicate the award.
    reward_key: tuple[str, str, str, str] | None = None


def continuation_bonus(referral: Referral, activation: Activation | None,
                       evidence: Evidence, tariff: Tariff,
                       source: SourceCommission) -> ContinuationDecision:
    if referral.verified_at_registration is not True or referral.campaign_approved is not True:
        return ContinuationDecision("not_eligible", 0, "unverified_or_disabled_invitation")
    if (not all(_id(x) for x in (referral.campaign_id, referral.inviter_partner_id,
                                referral.invitee_partner_id))
            or referral.inviter_partner_id == referral.invitee_partner_id):
        return ContinuationDecision("not_eligible", 0, "invalid_referral")
    if source.category != "own_trade_commission":
        return ContinuationDecision("not_eligible", 0, "not_own_trade_commission")
    if (source.beneficiary_id != referral.invitee_partner_id
            or evidence.partner_id != referral.invitee_partner_id):
        return ContinuationDecision("not_eligible", 0, "not_direct_invitee")
    if not _id(source.ledger_id) or not _sequence(source.settlement_sequence):
        return ContinuationDecision("review", 0, "missing_canonical_ledger_order")
    if evidence.direction not in ("apple", "other", "repair", "gold") or not _id(evidence.operation_id):
        return ContinuationDecision("review", 0, "missing_canonical_operation")
    domain = "buyback" if evidence.direction in ("apple", "other") else evidence.direction
    key = (referral.campaign_id, referral.invitee_partner_id, domain, evidence.operation_id)
    if source.reversed is not False or evidence.reversed is not False:
        return ContinuationDecision("review", 0, "reversal_requires_reconciliation",
                                    referral.inviter_partner_id, key)
    if activation is None:
        return ContinuationDecision("pending", 0, "not_yet_qualified")
    if (activation.version != POLICY_VERSION
        or activation.campaign_id != referral.campaign_id
        or activation.inviter_id != referral.inviter_partner_id
        or activation.invitee_id != referral.invitee_partner_id
        or not _sequence(activation.third_settlement_sequence)
        or len(activation.qualification_keys) != 3
        or len(set(activation.qualification_keys)) != 3
        or not all(_id(x) for x in activation.qualification_keys)):
        return ContinuationDecision("review", 0, "invalid_activation")
    if activation.active is not True:
        return ContinuationDecision("review", 0, "activation_suspended")
    if (source.settlement_sequence <= activation.third_settlement_sequence
            or (evidence.direction in ("apple", "other")
                and evidence.operation_id in activation.qualification_keys)):
        return ContinuationDecision("not_eligible", 0, "not_subsequent_trade")
    result = commission(evidence, tariff)
    if result.status != "eligible":
        return ContinuationDecision(result.status, 0, result.reason)
    if source.approved is not True:
        return ContinuationDecision("pending", 0, "source_commission_not_approved")
    if type(source.amount_kopecks) is not int or source.amount_kopecks != result.amount_kopecks:
        return ContinuationDecision("review", 0, "source_commission_mismatch")
    amount = (source.amount_kopecks * RATE_BPS + 5_000) // 10_000
    if amount <= 0:
        return ContinuationDecision("not_eligible", 0, "below_kopeck")
    return ContinuationDecision("eligible", amount, "direct_referral_3_percent",
                                referral.inviter_partner_id, key)
