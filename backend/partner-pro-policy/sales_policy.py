"""Partner PRO new product sales. Pure quote/reward decisions; no CRM mutation or payment.
Owner minimum = confirmed supplier base + 2000 RUB. Partner earns actual paid amount
above the approved minimum. 2000 RUB is gross spread, not guaranteed net profit.
Each quote / sale is a canonical single sellable SKU unit (pack counts as its SKU).
"""
from dataclasses import dataclass
from datetime import datetime
from typing import Literal

MARKUP_KOPECKS=200_000

def _amount(v):
    return type(v) is int and 0<v<=10_000_000_000

def _identifier(v):
    return isinstance(v,str) and bool(v.strip()) and len(v)<=200

def _aware(v):
    return isinstance(v,datetime) and v.utcoffset() is not None

@dataclass(frozen=True)
class Offer:
    catalog_id:str
    snapshot_id:str
    base_kopecks:int|None
    confirmed_new:bool
    approved_for_sale:bool
    availability:Literal["supplier_stock","on_order","store_stock_confirmed"]
    valid_until:datetime

@dataclass(frozen=True)
class SaleQuote:
    catalog_id:str
    snapshot_id:str
    store_minimum_kopecks:int
    customer_price_kopecks:int
    potential_partner_kopecks:int
    valid_until:datetime

def quote(offer:Offer, customer_price_kopecks:int, now:datetime)->SaleQuote|None:
    if (not _identifier(offer.catalog_id) or not _identifier(offer.snapshot_id)
        or not _amount(offer.base_kopecks) or not _amount(customer_price_kopecks)
        or offer.confirmed_new is not True or offer.approved_for_sale is not True
        or offer.availability not in ("supplier_stock","on_order","store_stock_confirmed")
        or not _aware(now) or not _aware(offer.valid_until) or now>=offer.valid_until):
        return None
    minimum=offer.base_kopecks+MARKUP_KOPECKS
    if customer_price_kopecks<minimum:return None
    return SaleQuote(offer.catalog_id,offer.snapshot_id,minimum,customer_price_kopecks,
                     customer_price_kopecks-minimum,offer.valid_until)

@dataclass(frozen=True)
class SaleEvidence:
    sale_line_id:str
    lead_id:str
    partner_id:str
    catalog_id:str
    snapshot_id:str
    actual_paid_kopecks:int
    verified_link:bool
    owner_price_confirmed:bool
    paid_in_full:bool
    handed_over:bool
    training:bool=False
    reversed:bool=False

@dataclass(frozen=True)
class SaleDecision:
    status:Literal["eligible","pending","review","not_eligible"]
    amount_kopecks:int
    reason:str
    key:tuple[str,str]|None=None

def sale_reward(approved_quote:SaleQuote,evidence:SaleEvidence)->SaleDecision:
    if not all(_identifier(x) for x in (evidence.sale_line_id,evidence.lead_id,evidence.partner_id,evidence.catalog_id,evidence.snapshot_id)):
        return SaleDecision("review",0,"invalid_canonical_identifiers")
    key=("sale",evidence.sale_line_id)
    if evidence.training is not False:return SaleDecision("not_eligible",0,"training",key)
    if evidence.reversed is not False:return SaleDecision("review",0,"reversal_requires_ledger_adjustment",key)
    if evidence.verified_link is not True or evidence.owner_price_confirmed is not True:
        return SaleDecision("review",0,"unverified_binding_or_price",key)
    if (evidence.catalog_id!=approved_quote.catalog_id or evidence.snapshot_id!=approved_quote.snapshot_id
        or not _amount(approved_quote.store_minimum_kopecks) or not _amount(approved_quote.customer_price_kopecks)
        or approved_quote.customer_price_kopecks<approved_quote.store_minimum_kopecks):
        return SaleDecision("review",0,"quote_mismatch",key)
    if evidence.paid_in_full is not True or evidence.handed_over is not True:
        return SaleDecision("pending",0,"awaiting_full_payment_and_pickup",key)
    if not _amount(evidence.actual_paid_kopecks):
        return SaleDecision("review",0,"invalid_actual_payment",key)
    # A discount/top-up must be re-agreed and stored via existing Staff approval;
    # never silently pay a reward on a different price.
    if evidence.actual_paid_kopecks!=approved_quote.customer_price_kopecks:
        return SaleDecision("review",0,"reapprove_actual_sale_price",key)
    amount=evidence.actual_paid_kopecks-approved_quote.store_minimum_kopecks
    if amount<0:return SaleDecision("review",0,"below_store_minimum",key)
    if amount==0:return SaleDecision("not_eligible",0,"no_partner_spread",key)
    return SaleDecision("eligible",amount,"confirmed_sale_spread",key)
