function fail(code, message) {
  return { ok: false, code, message };
}

function paidNow(user, now = Date.now()) {
  if (!user) return false;
  if ((["PRO","BUSINESS","PREMIUM"].includes(user.tariff)) && (!user.tariffUntil || Date.parse(user.tariffUntil) > now)) return true;
  return Boolean(user.trialUntil && Date.parse(user.trialUntil) > now);
}

export function isPrivateSeller(user) {
  return Boolean(user && (user.accountType === "seller" || user.role === "private" || user.role === "customer"));
}

export function listingOwner(state, listing) {
  return listing ? state.users[listing.ownerId] : null;
}

export function isProfessionalListing(state, listing) {
  return !isPrivateSeller(listingOwner(state, listing));
}

export function hasPaidAccess(state, user, now = Date.now()) {
  if (!user || ["banned","banned_temp","review_ban"].includes(user.status)) return false;
  if (user.maxUserId && Number(user.maxUserId)===Number(state.settings.superOwnerMaxUserId)) return true;
  if (isPrivateSeller(user)) return false;
  return paidNow(user, now);
}

export function canSeeProfessionalTools(state, user, listing, now = Date.now()) {
  if (!user || !listing) return false;
  if (user.id === listing.ownerId) return true;
  if (!isProfessionalListing(state, listing)) return true;
  return hasPaidAccess(state, user, now);
}

export function guardProfessionalAction(state, user, listing, now = Date.now()) {
  if (!user) return fail("auth", "Нужна регистрация.");
  if (!listing) return fail("not_found", "Лот не найден.");
  if (user.id === listing.ownerId) return { ok: true };
  if (!isProfessionalListing(state, listing)) return { ok: true };
  if (canSeeProfessionalTools(state, user, listing, now)) return { ok: true };
  return fail("pro_required", "Профессиональные предложения, чат и бронь открываются на PRO. Просмотр карточки остаётся бесплатным.");
}

export function publicSafeListing(state, listing, viewer = null) {
  const owner = listingOwner(state, listing);
  const shop = listing ? state.shops[listing.shopId] : null;
  if (!listing) return null;
  const official = Boolean(listing.official || owner?.official || shop?.official);
  const paid = hasPaidAccess(state, viewer);
  const own = viewer && viewer.id === listing.ownerId;
  const revealSeller = Boolean(own || paid || isPrivateSeller(owner) || official);
  return {
    id: listing.id,
    number: listing.number,
    title: listing.title,
    model: listing.model || "",
    featured: Boolean(listing.status==="exchange" && listing.promo?.kind==="pin" && Date.parse(listing.promo.until)>Date.now() &&
      (owner?.tariff==="PREMIUM" || owner?.maxUserId && Number(owner.maxUserId)===Number(state.settings.superOwnerMaxUserId)) && hasPaidAccess(state,owner)),
    category: listing.category || "",
    ...(listing.category==="auto" && listing.motor ? {motor:listing.motor,description:listing.raw||""} : {}),
    storageGb: listing.storageGb || null,
    battery: listing.battery || "",
    price: listing.price,
    city: listing.city || "",
    condition: listing.condition || "",
    defects: listing.defects || "",
    kit: listing.kit || "",
    photos: listing.photos || [],
    qty: listing.qty || 1,
    intent: listing.intent || "sell",
    urgent: Boolean(listing.urgent),
    wholesale: Boolean(listing.wholesale),
    inStock: listing.inStock !== false,
    region: listing.region || "",
    delivery: listing.delivery || "",
    pickup: listing.pickup !== false,
    status: listing.status,
    createdAt: listing.createdAt,
    updatedAt: listing.updatedAt,
    views: listing.views || 0,
    sellerName: revealSeller ? shop?.title || owner?.name || "Продавец" : "Профессиональный продавец",
    sellerRating: shop?.rating || 0,
    sellerKind: isPrivateSeller(owner) ? "private" : "pro",
    shopSlug: revealSeller ? shop?.slug || "" : "",
    official,
    example: Boolean(listing.example),
  };
}
