import { audit } from "./store.mjs";
import { makeId, nowIso } from "./ids.mjs";
import { publicListing, searchListings, tariffOf } from "./market.mjs";
import { hasProAccess, isProfessional, recordQuality, visibleListing } from "./exchange.mjs";
import { notify } from "./ops.mjs";
import { hasPaidAccess } from "./access.mjs";

function fail(code, message) {
  return { ok: false, code, message };
}

function bag(state, key, fallback) {
  state[key] = state[key] || fallback;
  return state[key];
}

export function toggleFavorite(state, user, listingId) {
  if (!user) return fail("auth", "Нужна регистрация.");
  if (isProfessional(user) && !hasProAccess(state, user)) return fail("pro_expired", "Избранное для профессионалов доступно на PRO. Витрина и сделки сохранены.");
  const listing = state.listings[listingId];
  if (!listing) return fail("not_found", "Лот не найден.");
  const favorites = bag(state, "favorites", {});
  favorites[user.id] = favorites[user.id] || [];
  const has = favorites[user.id].includes(listingId);
  favorites[user.id] = has ? favorites[user.id].filter((id) => id !== listingId) : [...favorites[user.id], listingId];
  if (!has) {
    const watches = bag(state, "priceWatches", {});
    watches[user.id] = watches[user.id] || {};
    watches[user.id][listingId] = listing.price;
  }
  audit(state, user.id, "favorite", { listingId, on: !has });
  return { ok: true, favorite: !has, items: listFavorites(state, user).items };
}

export function listFavorites(state, user) {
  const ids = (state.favorites || {})[user.id] || [];
  const items = ids.map((id) => state.listings[id]).filter(Boolean).map((listing) => visibleListing(state, listing, user));
  return { ok: true, items };
}

export function watchPriceDrop(state, user, listingId) {
  if (!user) return fail("auth", "Нужна регистрация.");
  const listing = state.listings[listingId];
  if (!listing) return fail("not_found", "Лот не найден.");
  const watches = bag(state, "priceWatches", {});
  watches[user.id] = watches[user.id] || {};
  watches[user.id][listingId] = listing.price;
  return { ok: true, listingId, price: listing.price };
}

export function tickPriceDrops(state) {
  const watches = state.priceWatches || {};
  for (const [userId, map] of Object.entries(watches)) {
    for (const [listingId, oldPrice] of Object.entries(map)) {
      const listing = state.listings[listingId];
      if (!listing || listing.price >= oldPrice) continue;
      notify(state, userId, "price_drop", `${listing.title}: цена снизилась с ${oldPrice} до ${listing.price} ₽`, { listingId });
      map[listingId] = listing.price;
    }
  }
}

export function suggestDescription(listing) {
  if (!listing) return fail("not_found", "Лот не найден.");
  const parts = [listing.title];
  if (listing.condition) parts.push(`состояние: ${listing.condition}`);
  if (listing.storageGb) parts.push(`${listing.storageGb} ГБ`);
  if (listing.battery != null) parts.push(`АКБ ${listing.battery}%`);
  if (listing.kit) parts.push(`комплект: ${listing.kit}`);
  if (listing.city) parts.push(listing.city);
  return {
    ok: true,
    text: parts.join(", ") + ".",
    invented: false,
    note: "В описание попали только поля, которые указал продавец.",
  };
}

export function similarListings(state, listingId, viewer) {
  const listing = state.listings[listingId];
  if (!listing) return fail("not_found", "Лот не найден.");
  const items = searchListings(state, { q: listing.model || listing.title, category: listing.category }, viewer)
    .filter((item) => item.id !== listing.id)
    .slice(0, 8)
    .map((item) => publicListing(state, item));
  return { ok: true, items, invented: false };
}

// A bid is an offer to the seller. Only their explicit selection creates a deal.
function auctionView(state, auction, viewer) {
  const own = viewer?.id === auction.sellerId;
  const mine = viewer && auction.bids.filter(b=>b.userId===viewer.id).at(-1);
  return { id:auction.id, listingId:auction.listingId, startPrice:auction.startPrice,
    currentPrice:auction.currentPrice, bidCount:auction.bids.length, status:auction.status,
    endsAt:auction.endsAt, createdAt:auction.createdAt, own, mine:mine?.price || null,
    leading:!!mine && mine===auction.bids.at(-1), chosen:!!viewer && viewer.id===auction.winnerId,
    canBid:!own && viewer?.status==="active" && hasPaidAccess(state,viewer) && auction.status==="open" };
}

export function tickAuctions(state,now=Date.now()) {
  for(const a of Object.values(state.auctions || {})) {
    if(a.status!=="open")continue;
    const lot=state.listings[a.listingId];
    if(!lot || lot.status!=="exchange" || lot.inStock===false || lot.auctionId!==a.id) a.status="cancelled";
    else if(!(Date.parse(a.endsAt)>now)) {
      a.status="ended";
      notify(state,a.sellerId,"auction_end",a.bids.length
        ? `Торги по лоту №${lot.number} завершены. Лучшее предложение — ${a.currentPrice} ₽. Выберите покупателя в карточке.`
        : `Торги по лоту №${lot.number} завершены без ставок. Объявление осталось на бирже.`,{listingId:lot.id});
    }
  }
}

export function createAuction(state, user, { listingId, startPrice, hours = 24, quick=false },now=Date.now()) {
  if (user?.status!=="active") return fail("auth", "Войдите в активный профиль.");
  if (isProfessional(user) && !hasPaidAccess(state,user,now)) return fail("pro_expired", "Новые аукционы доступны на PRO.");
  const lot=state.listings[listingId];
  if (!lot || lot.ownerId!==user.id || lot.status!=="exchange" || lot.inStock===false) return fail("not_found","Выберите своё доступное объявление.");
  const price=Number(startPrice ?? lot.price);
  if (!Number.isSafeInteger(price) || price<100 || price>49999999) return fail("price","Проверьте стартовую цену.");
  if (!quick && (!Number.isInteger(hours)||hours<1||hours>72))return fail("hours","Торги от 1 до 72 часов.");
  tickAuctions(state,now);
  const auctions=bag(state,"auctions",{});
  const old=auctions[lot.auctionId];
  if (old?.status==="open") return fail("exists","Торги уже идут. Откройте карточку.");
  if(Object.values(auctions).filter(a=>a.listingId===lot.id&&now-Date.parse(a.createdAt)<86400000).length>=3)
    return fail("limit","Можно провести до трёх торгов в день на один товар.");
  const a={id:makeId("auc"),listingId,sellerId:user.id,startPrice:price,currentPrice:price,
    bids:[],status:"open",endsAt:nowIso(now+(quick===true ? 300000 : hours*3600000)),createdAt:nowIso(now)};
  auctions[a.id]=a;
  lot.auctionId=a.id;
  for(const person of Object.values(state.users)) {
    const rule=person.buyoutAlerts;
    if(!rule || person.status!=="active" || person.id===user.id || !hasPaidAccess(state,person,now))continue;
    if(rule.city && rule.city.toLowerCase()!==String(lot.city).toLowerCase())continue;
    if(rule.category && rule.category!==lot.category)continue;
    if(rule.max && rule.max<price)continue;
    if(now-(rule.lastAt||0)<60000)continue;
    rule.lastAt=now;
    notify(state,person.id,"auction_start",`Выкуп · ${lot.title} от ${price} ₽, ${lot.city}. Торги до ${new Date(a.endsAt).toLocaleTimeString("ru-RU",{timeZone:"Europe/Moscow",hour:"2-digit",minute:"2-digit"})} мск.`,{listingId});
  }
  audit(state,user.id,"auction_create",{auctionId:a.id});
  return {ok:true,auction:auctionView(state,a,user)};
}

export function bidAuction(state,user,auctionId,price,now=Date.now()) {
  if(user?.status!=="active")return fail("auth","Войдите в активный профиль.");
  tickAuctions(state,now);
  const a=state.auctions?.[auctionId];
  if(!a || a.status!=="open")return fail("ended","Торги завершены.");
  if(user.id===a.sellerId)return fail("own","Нельзя делать ставку на свой лот.");
  if(!hasPaidAccess(state,user,now))return fail("pro_required","Для ставки нужен пробный или оплаченный PRO.");
  const amount=Number(price);
  if(!Number.isSafeInteger(amount) || amount<=a.currentPrice || amount>50000000)
    return fail("price",`Предложите больше ${a.currentPrice} ₽. Только целые рубли.`);
  const last=a.bids.at(-1);
  if(last?.userId===user.id)return fail("leading","Ваша ставка уже самая высокая.");
  if(a.bids.length>=250)return fail("limit","Достигнут лимит ставок.");
  const lot=state.listings[a.listingId];
  const offer={id:makeId("off"),userId:user.id,price:amount,createdAt:nowIso(now),auctionId:a.id};
  // Keep the most recent bid from each buyer for comparison.
  lot.offers=(lot.offers||[]).filter(o=>o.auctionId!==a.id||o.userId!==user.id);
  lot.offers.push(offer);
  a.bids.push({userId:user.id,price:amount,at:nowIso(now)});
  a.currentPrice=amount;
  const extra={listingId:a.listingId,auctionId:a.id};
  notify(state,a.sellerId,"auction_bid",`За лот №${lot.number} предложили ${amount} ₽.`,extra);
  if(last)notify(state,last.userId,"auction_bid",`Ваша ставка по лоту №${lot.number} перебита. Сейчас ${amount} ₽.`,extra);
  audit(state,user.id,"auction_bid",{auctionId:a.id,price:amount});
  return {ok:true,auction:auctionView(state,a,user)};
}

export function closeAuction(state,user,auctionId) {
  const a=state.auctions?.[auctionId];
  if(!a || user?.status!=="active" || a.sellerId!==user.id || a.status!=="open")return fail("not_found","Торги недоступны.");
  a.status="ended";a.endsAt=nowIso();
  audit(state,user.id,"auction_close",{auctionId});
  return {ok:true,auction:auctionView(state,a,user),note:"Ставки закрыты. Выберите покупателя в карточке."};
}

export function listAuctions(state,viewer=null) {
  tickAuctions(state);
  const items=Object.values(state.auctions||{}).filter(a=>a.status!=="cancelled" &&
    (a.status==="open" || a.sellerId===viewer?.id || a.bids.some(b=>b.userId===viewer?.id)))
    .sort((a,b)=>Number(b.status==="open")-Number(a.status==="open") || Date.parse(b.createdAt)-Date.parse(a.createdAt))
    .slice(0,100).map(a=>{
      const l=state.listings[a.listingId];
      const listing=l && ["exchange","reserved"].includes(l.status) ? publicListing(state,l,viewer) : null;
      if(listing) listing.photos=listing.photos?.[0]?.startsWith("/") ? listing.photos.slice(0,1) : [];
      return {...auctionView(state,a,viewer),listing};
    });
  const alerts=viewer?.buyoutAlerts;
  return {ok:true,items,alerts:alerts?{category:alerts.category,city:alerts.city,max:alerts.max}:null};
}

export function offerExchange(state, user, { listingId, offerListingId }) {
  if (!user) return fail("auth", "Нужна регистрация.");
  const target = state.listings[listingId];
  const mine = state.listings[offerListingId];
  if (!target || !mine || mine.ownerId !== user.id) return fail("not_found", "Для обмена нужен ваш опубликованный товар.");
  if (target.ownerId === user.id) return fail("own", "Нельзя обменять товар на свой же.");
  const exchanges = bag(state, "exchanges", {});
  const item = { id: makeId("ex"), listingId, offerListingId, fromId: user.id, toId: target.ownerId, status: "offered", createdAt: nowIso() };
  exchanges[item.id] = item;
  notify(state, target.ownerId, "exchange", `Предложен обмен: ${mine.title} на ${target.title}`, { exchangeId: item.id });
  audit(state, user.id, "exchange_offer", { exchangeId: item.id });
  return { ok: true, exchange: item };
}

export function answerExchange(state, user, exchangeId, accept) {
  const item = (state.exchanges || {})[exchangeId];
  if (!item || item.toId !== user.id) return fail("not_found", "Предложение обмена не найдено.");
  item.status = accept ? "accepted" : "declined";
  audit(state, user.id, "exchange_answer", { exchangeId, accept: Boolean(accept) });
  return { ok: true, exchange: item, note: "Обмен проходит напрямую между участниками. Площадка вещи не забирает." };
}

export function listExchanges(state, user) {
  const items = Object.values(state.exchanges || {}).filter((item) => item.fromId === user.id || item.toId === user.id);
  return { ok: true, items };
}

export function tradePartners(state, user) {
  const deals = Object.values(state.deals).filter((deal) => deal.buyerId === user.id || deal.sellerId === user.id);
  const buyers = [];
  const suppliers = [];
  for (const deal of deals) {
    if (deal.sellerId === user.id) buyers.push({ dealId: deal.id, userId: deal.buyerId, name: state.users[deal.buyerId]?.name || "Покупатель", status: deal.status });
    if (deal.buyerId === user.id) suppliers.push({ dealId: deal.id, userId: deal.sellerId, name: state.users[deal.sellerId]?.shopTitle || state.users[deal.sellerId]?.name || "Поставщик", status: deal.status });
  }
  return { ok: true, buyers, suppliers };
}

export function promoteListing(state, user, listingId, kind) {
  if (!user) return fail("auth", "Нужна регистрация.");
  if (!hasProAccess(state, user) && isProfessional(user)) return fail("pro_expired", "Продвижение доступно на PRO.");
  const listing = state.listings[listingId];
  if (!listing || listing.ownerId !== user.id) return fail("not_found", "Лот не найден.");
  if (!["bump", "pin", "urgent"].includes(kind)) return fail("kind", "Можно поднять, закрепить или отметить срочным.");
  if (kind==="pin") {
    if (tariffOf(state,user).code!=="PREMIUM" && !tariffOf(state,user).owner) return fail("premium","Выделение — функция PREMIUM.");
    if (listing.status!=="exchange") return fail("closed","Выберите активное объявление.");
    for(const l of Object.values(state.listings))if(l.ownerId===user.id&&l.promo?.kind==="pin")delete l.promo;
  }
  listing.promo = { kind, until: new Date(Date.now() + 86400000).toISOString() };
  if (kind === "urgent") listing.urgent = true;
  listing.updatedAt = nowIso();
  audit(state, user.id, "promote", { listingId, kind });
  return { ok: true, listing, note: "Продвижение на первом этапе не списывает деньги автоматически." };
}

export function addExpense(state, amountRub, note) {
  const amount = Number(amountRub);
  if (!amount) return fail("amount", "Укажите расход.");
  state.expenses = state.expenses || [];
  const item = { id: makeId("exp"), amountRub: amount, note: String(note || "").slice(0, 200), createdAt: nowIso() };
  state.expenses.unshift(item);
  state.expensesRub = (state.expensesRub || 0) + amount;
  audit(state, "owner", "expense", item);
  return { ok: true, item, expensesRub: state.expensesRub };
}

export function dailyReport(state, now = Date.now()) {
  const paid = Object.values(state.invoices).filter((item) => item.status === "paid");
  return {
    ok: true,
    at: nowIso(now),
    users: Object.keys(state.users).length,
    listings: Object.keys(state.listings).length,
    deals: Object.keys(state.deals).length,
    revenueSubscriptions: paid.reduce((sum, item) => sum + item.amountRub, 0),
    expensesRub: state.expensesRub || 0,
    pendingPayments: Object.values(state.invoices).filter((item) => item.status === "receipt_uploaded").length,
    disputes: Object.values(state.deals).filter((item) => item.status === "dispute").length,
  };
}

export function saveKnowledge(state, items) {
  if (!Array.isArray(items) || !items.length) return fail("empty", "База знаний пуста.");
  state.knowledge = items.map((item) => ({ id: item.id || makeId("kb"), q: String(item.q || "").slice(0, 200), a: String(item.a || "").slice(0, 1000) }));
  audit(state, "owner", "knowledge", { count: state.knowledge.length });
  return { ok: true, knowledge: state.knowledge };
}

export function addMarketingLead(state, input) {
  const leads = bag(state, "marketingLeads", {});
  const lead = {
    id: makeId("lead"),
    name: String(input.name || "").trim(),
    city: String(input.city || "").trim(),
    kind: String(input.kind || "скупка").trim(),
    source: String(input.source || "открытый каталог").trim(),
    status: "found",
    consent: false,
    createdAt: nowIso(),
  };
  if (!lead.name) return fail("name", "Укажите название партнёра.");
  leads[lead.id] = lead;
  audit(state, "owner", "lead_add", { leadId: lead.id });
  return { ok: true, lead };
}

export function updateMarketingLead(state, leadId, patch) {
  const lead = (state.marketingLeads || {})[leadId];
  if (!lead) return fail("not_found", "Карточка не найдена.");
  if (patch.status) lead.status = String(patch.status);
  if (patch.consent != null) lead.consent = Boolean(patch.consent);
  if (lead.status === "invited" && !lead.consent) return fail("consent", "Приглашение можно отметить только после согласия на коммуникацию.");
  audit(state, "owner", "lead_update", { leadId, status: lead.status });
  return { ok: true, lead, note: "Рассылка не отправляется автоматически." };
}

export function reactCommunity(state, user, messageId) {
  if (!user) return fail("auth", "Нужна регистрация.");
  const message = (state.communityMessages || []).find((item) => item.id === messageId);
  if (!message) return fail("not_found", "Сообщение не найдено.");
  message.reactions = message.reactions || [];
  if (!message.reactions.includes(user.id)) message.reactions.push(user.id);
  return { ok: true, count: message.reactions.length };
}

export function wholesaleListings(state, viewer) {
  const items = searchListings(state, {}, viewer).filter((item) => (item.qty || 1) > 1 || /опт|парти/i.test(`${item.title || ""} ${item.raw || ""}`));
  return { ok: true, items: items.map((item) => visibleListing(state, item, viewer)) };
}

export function urgentBuyouts(state, viewer) {
  const items = searchListings(state, {}, viewer).filter((item) => item.urgent || item.status === "priority");
  return { ok: true, items: items.map((item) => visibleListing(state, item, viewer)) };
}

export function backupState(state) {
  return { ok: true, at: nowIso(), bytes: JSON.stringify(state).length, note: "Резервная копия тестовой базы формируется локально, без публикации." };
}

export function noteQualityError(state, code, detail) {
  recordQuality(state, code, detail);
  return { ok: true };
}
