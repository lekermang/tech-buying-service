import {yandexPay} from "./yapay.mjs";
import fs from "node:fs/promises";
import http from "node:http";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { publicUser, validateMaxInitData, verifyMaxContact } from "./auth.mjs";
import { setWatch, listWatches, priceTimeline, setBuyoutAlerts, estimates, estimate, clock, overview, postIdeas, highlights, shelfExport } from "./club.mjs";
import { billView, membership, ownerPayments, changeTransfer, plans, cancelBill } from "./subscriptions.mjs";
import { motorFeed, privateDesk } from "./motors.mjs";
import { readListingPrice } from "./parser.mjs";
import { clientIp, createRateLimiter, normalizePhotos, safeEqual, securityHeaders } from "./security.mjs";
import { handleMarketUpdate } from "./bot.mjs";
import { createHash } from "node:crypto";
import { makeId } from "./ids.mjs";
import {
  ROLES,
  advanceDeal,
  applyReprice,
  attachReceipt,
  becomeProfessional,
  confirmDrafts,
  createDraftFromText,
  createDraftsFromTable,
  createInvoice,
  expirePriority,
  invitePack,
  bindSuperOwner,
  bindVerifiedSuperOwner,
  noteVerifiedMax,
  publicInvites,
  promoKit,
  dropSession,
  loginMaxUser,
  markSold,
  restoreListing,
  menuFor,
  moderateUser,
  ownerBuyoutAction,
  ownerDashboard,
  publicListing,
  registerUser,
  rememberMaxTicket,
  takeMaxTicket,
  reserveListing,
  reviewTransfer,
  isSuperOwner,
  searchListings, settleReferrals,
  sessionUser,
  shopPublic,
  listPublicShops,
  tariffOf,
  updateSettings,
} from "./market.mjs";
import {
  COMMUNITIES,
  addReview,
  answerKnowledge,
  attachPhoto,
  bulkStatus,
  communityFeed,
  evaluateListing,
  priceGuide,
  fileComplaint,
  listNotifications,
  matchWantsForListing,
  offerPrice,
  refreshListing,
  updateProfile,
  userAnalytics,
} from "./ops.mjs";
import { qrSvg } from "./qr.mjs";
import { bankReconcileStatus, reconcileIncomingPayment } from "./bank.mjs";
import {
  CATEGORIES,
  acceptOffer,
  assistDraft,
  communityMessages,
  fileAppeal,
  listMyChats,
  matchingBuyers,
  openListingChat,
  postChatMessage,
  postCommunityMessage,
  referralStats,
  requestBuyers,
  searchExchange,
  shareListingPack,
  sharePhone,
  tickReminders,
  trackReferralClick,
  visibleListing,
} from "./exchange.mjs";
import {
  addExpense,
  addMarketingLead,
  answerExchange,
  backupState,
  bidAuction, tickAuctions,
  closeAuction,
  createAuction,
  dailyReport,
  listAuctions,
  listExchanges,
  listFavorites,
  offerExchange,
  promoteListing,
  reactCommunity,
  saveKnowledge,
  similarListings,
  suggestDescription,
  tickPriceDrops,
  toggleFavorite,
  tradePartners,
  updateMarketingLead,
  urgentBuyouts,
  watchPriceDrop,
  wholesaleListings,
} from "./trade.mjs";
import { loadState, saveState } from "./store.mjs";
import { exampleById, publicExamples } from "./examples.mjs";
import { developmentReport, homeBoard, importCenterStatus, previewImportRows } from "./board.mjs";
import { parseCsv } from "./parser.mjs";
import { parseXlsx } from "./xlsx.mjs";
import { createAssistant, createEmployee, createTask, staffBoard, staffCan, staffCreateTask, staffFromSession, staffLogin, staffUpdateOwnTask, teamOverview, updateTask } from "./staff.mjs";
import { parseGenericPayload } from "./connectors.mjs";
import { shopStockWarning, syncDashboard } from "./livesync.mjs";
import { applyWebhookItems, ensureOfficialShop, runDueIntegrations, syncSkupka24, upsertShopIntegration } from "./sync.mjs";
import { crmAdapters } from "./crm.mjs";
import {
  applyRetailImport,
  createRetailOrder,
  ensureRetailState,
  findRetailOrder,
  listRetailCatalog,
  notifyOwnerRetailOrder,
  publicRetailProduct,
  priceRows,
  repriceRetail,
  retailHome,
  retailOwnerDashboard,
  updateRetailOrder,
} from "./retail.mjs";
import { importPriceText, previewImport } from "./retail-import.mjs";
import { fallbackFor, photoMatchReport, resolveTelegramPhoto } from "./photo-match.mjs";
import { checkAllowedSources, supplierMonitorDue } from "./supplier-monitor.mjs";
import { acceptsDanel, manageDanel, pairDanel, syncDanel, webImport } from "./danel.mjs";
import { acceptFeed, fetchFeed } from "./retail-feed.mjs";
import { retailMarketingKit } from "./retail-marketing.mjs";
import { flushMaxOutbox, maxDeliveryReport, notifyOwner, queueOwnerNotice } from "./notify.mjs";

const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../web");

export function createMarketServer({
  paymentEnv = process.env, paymentTransport = globalThis.fetch,
  dataDir,
  botToken = process.env.MAX_BOT_TOKEN || "",
  ownerToken = process.env.MARKET_OWNER_TOKEN || "",
  publicBaseUrl = process.env.MARKET_PUBLIC_URL || "",
  webhookSecret = process.env.MARKET_WEBHOOK_SECRET || "",
  requireMaxAuth = process.env.MARKET_REQUIRE_MAX_AUTH === "1" || Boolean(process.env.MARKET_PUBLIC_URL),
  feedUrl = "",
  enableLiveSync = process.env.MARKET_LIVE_SYNC === "1" || Boolean(process.env.MARKET_PUBLIC_URL),
} = {}) {
  let queue = Promise.resolve();
  const limitGet = createRateLimiter({ windowMs: 60000, max: 180 });
  const limitPost = createRateLimiter({ windowMs: 60000, max: 80 });
  const limitAuth = createRateLimiter({ windowMs: 60000, max: 20 });
  // One snapshot for parallel catalogue/photo reads. Never hold the write queue during image downloads.
  let reading;
  const readRetail = async fn => {
    await queue;
    if (!reading) {
      const current = loadState(dataDir);
      reading = current;
      current.then(() => {
        const timer = setTimeout(() => { if (reading === current) reading = null; }, 1200);
        timer.unref?.();
      }, () => { if (reading === current) reading = null; });
    }
    return fn(await reading);
  };
  const withState = (fn) => {
    const run = queue.then(async () => {
      const state = await loadState(dataDir);
      if (process.env.MARKET_SUPER_OWNER_MAX_USER_ID) {
        bindSuperOwner(state, process.env.MARKET_SUPER_OWNER_MAX_USER_ID);
      }
      expirePriority(state);
      tickReminders(state);
      tickPriceDrops(state);
      settleReferrals(state);
      tickAuctions(state);
      const result = await fn(state);
      clock(state);
      expirePriority(state);
      tickReminders(state);
      tickPriceDrops(state);
      for (const listing of Object.values(state.listings)) {
        if (listing.status === "exchange" && !listing.wantMatched) {
          matchWantsForListing(state, listing);
          listing.wantMatched = true;
        }
      }
      // Persist before sending payment notifications. Claim this batch in the same commit.
      const batch = botToken ? (state.maxOutbox || []).filter(item=>item.status==="queued") : [];
      for (const item of batch) item.status="sending";
      await saveState(dataDir, state);
      reading = null;
      if (batch.length) {
        for (const item of batch) item.status="queued";
        await flushMaxOutbox({maxOutbox:batch},botToken,publicBaseUrl).catch(()=>{});
        const sent=new Map(batch.map(item=>[item.id,item]));
        for (let attempt=0;attempt<3;attempt++) {
          const latest=await loadState(dataDir);
          for (const row of latest.maxOutbox || []) {
            const item=sent.get(row.id);
            if (item && row.status==="sending") Object.assign(row,item,item.status==="queued"?{status:"error",error:"send_unknown"}:{});
          }
          try { await saveState(dataDir,latest); break; }
          catch (error) { if (error.message!=="state_conflict") throw error; }
        }
      }
      return result;
    });
    queue = run.catch(() => {});
    return run;
  };

  const yapay=yandexPay(withState,{requireMaxAuth,env:paymentEnv,transport:paymentTransport});

  // Fetch outside the state queue so a slow price source cannot block customer requests.
  let pendingFeed;
  function refreshPrices() {
    if (!feedUrl) return Promise.resolve({ ok: false, message: "Источник автоматических цен не подключён." });
    if (!pendingFeed) pendingFeed = fetchFeed(feedUrl)
      .then(pack => withState(state => acceptFeed(state, pack)))
      .finally(() => { pendingFeed = null; });
    return pendingFeed;
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://market.local");
      const ip = clientIp(req);
      if (url.pathname.startsWith("/api/")) res.setHeader("cache-control", "no-store");
      if (req.method === "OPTIONS") return send(res, 204, { ok: true });
      const isAsset = url.pathname.startsWith("/retail-photo/") || url.pathname.startsWith("/assets/");
      // Reopening the mini app fetches several scripts and styles at once.
      // Give those public files their own quota, keeping the API limit intact.
      const uiFile = /^\/[a-z][a-z-]*\.(?:css|js)$/.test(url.pathname);
      if (req.method === "GET" && !isAsset && limitGet(`${uiFile ? "ui" : "get"}:${ip}`)) return send(res, 429, { ok: false, code: "rate", message: "Слишком много запросов." });
      if (req.method === "POST" && limitPost(`post:${ip}`)) return send(res, 429, { ok: false, code: "rate", message: "Слишком много запросов." });
      const pages = {
        "/": "/index.html",
        "/auto": "/index.html",
        "/ask": "/index.html",
        "/owner": "/owner.html",
        "/staff": "/staff.html",
        "/promo": "/promo.html",
        "/legal": "/legal.html",
        "/for-sellers": "/for-sellers.html",
        "/for-buyers": "/for-buyers.html",
        "/for-shops": "/for-shops.html",
        "/for-wholesale": "/for-wholesale.html",
        "/for-service": "/for-service.html",
        "/kaluga": "/kaluga.html",
        "/live-sync": "/live-sync.html",
        "/sitemap.xml": "/sitemap.xml",
      };
      if (req.method === "GET" && url.pathname.startsWith("/retail-photo/")) {
        const productId = decodeURIComponent(url.pathname.slice("/retail-photo/".length));
        const packed = await readRetail(async (state) => {
          const item = state.retail?.products?.[productId];
          if (!item) return { fallback: fallbackFor({}) };
          const photo = await resolveTelegramPhoto(item.photoSource, path.join(dataDir, "../retail-photos"));
          return photo || { fallback: fallbackFor(item) };
        });
        if (packed.fallback) {
          res.writeHead(302, { location: packed.fallback, ...securityHeaders() });
          return res.end();
        }
        res.writeHead(200, { "content-type": packed.type, "cache-control": "public, max-age=3600", ...securityHeaders() });
        return res.end(packed.buf);
      }
      if ((req.method === "GET" || req.method === "HEAD") && (pages[url.pathname] || url.pathname.startsWith("/assets/") || url.pathname.endsWith(".css") || url.pathname.endsWith(".js") || url.pathname.endsWith(".html") || url.pathname.endsWith(".xml"))) {
        return serveWeb(res, pages[url.pathname] || url.pathname, req);
      }
      if (req.method === "GET" && url.pathname === "/health") {
        const sync = await withState((state) => {
          ensureOfficialShop(state);
          return {
            lastSync: state.sync?.["skupka24-catalog"] || state.integrations?.int_skupka24 || null,
            listings: Object.values(state.listings).filter((item) => item.status === "exchange" || item.status === "reserved").length,
            retail: Object.values(state.retail?.products || {}).filter((item) => item.stock !== "unavailable" && item.stock !== "sold").length,
            retailUpdatedAt: state.retail?.suppliers?.danel?.lastUpdate || null,
          };
        });
        return send(res, 200, { ok: true, published: Boolean(publicBaseUrl), product: "СКУПКА24 MARKET PRO", queue: 2, uiVersion:"0.9.40", maxAuth: Boolean(botToken), listings: sync.listings, retail: sync.retail, retailUpdatedAt: sync.retailUpdatedAt, lastSync: sync.lastSync?.at || sync.lastSync?.lastOkAt || null });
      }
      if (req.method === "GET" && url.pathname === "/api/meta") {
        return send(res, 200, { ok: true, roles: ROLES, categories: CATEGORIES, botLink: "https://max.ru/id402810962699_bot", miniAppConnected: Boolean(publicBaseUrl), requireMaxAuth });
      }
      if (req.method === "POST" && url.pathname === "/api/register") {
        if (limitAuth(`reg:${ip}`)) return send(res, 429, { ok: false, code: "rate", message: "Слишком много попыток регистрации." });
        const body = await readBody(req);
        const result = await withState((state) => {
          if (body.maxUserId || body.maxChatId) return { ok: false, code: "max_spoof", message: "Идентификатор MAX принимается только после проверки подписи." };
          if (requireMaxAuth || body.maxTicket) {
            const pending = takeMaxTicket(state, body.maxTicket);
            if (!pending) return { ok: false, code: "max_auth", message: "Сначала подтвердите вход через MAX." };
            const registered = registerUser(state, {
              ...body,
              maxUserId: pending.maxUserId,
              name: body.name || pending.name,
              referralCode: body.referralCode || pending.referralCode,
            });
            if (registered.ok) state.sessions[registered.sessionId].verifiedMaxId = Number(pending.maxUserId);
            return registered;
          }
          return registerUser(state, body);
        });
        return send(res, result.ok ? 200 : 400, result.ok ? { ...result, user: publicUser(result.user) } : result);
      }
      if (req.method === "POST" && url.pathname === "/api/max-auth") {
        if (limitAuth(`max:${ip}`)) return send(res, 429, { ok: false, code: "rate", message: "Слишком много попыток входа." });
        const body = await readBody(req);
        const checked = validateMaxInitData(body.initData, botToken);
        if (!checked.ok) return send(res, 401, checked);
        const result = await withState((state) => {
          noteVerifiedMax(state, {
            maxUserId: checked.user.id,
            name: checked.user.first_name || "",
            startParam: checked.startParam || "",
          });
          const existing = loginMaxUser(state, checked.user.id);
          if (existing) {
            state.sessions[existing.sessionId].verifiedMaxId = Number(checked.user.id);
            return { ...existing, startParam: checked.startParam || "" };
          }
          const ticket = rememberMaxTicket(state, {
            maxUserId: Number(checked.user.id),
            name: checked.user.first_name || "Партнёр MAX",
            referralCode: checked.startParam?.startsWith("ref_") ? checked.startParam.slice(4) : "",
          });
          return { ok: true, needsProfile: true, ticket, name: checked.user.first_name || "", startParam: checked.startParam || "" };
        });
        return send(res, result.ok ? 200 : 400, result.user ? { ...result, user: publicUser(result.user) } : result);
      }
      if (req.method === "POST" && url.pathname === "/api/max-contact") {
        if (limitAuth(`contact:${ip}`)) return send(res, 429, { ok: false, code: "rate", message: "Слишком много попыток." });
        const body = await readBody(req);
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          if (!user?.maxUserId) return { ok: false, code: "max_auth", message: "Сначала войдите через MAX." };
          if (body.userId && String(body.userId) !== String(user.maxUserId)) {
            return { ok: false, code: "phone_account", message: "Этот номер подтверждён для другого аккаунта MAX." };
          }
          const checked = verifyMaxContact({
            phone: body.phone,
            authDate: body.authDate,
            hash: body.hash,
            userId: user.maxUserId,
          }, botToken);
          if (!checked.ok) return { ok: false, code: checked.code, message: "MAX не подтвердил этот номер. Запросите телефон ещё раз." };
          const taken = Object.values(state.users).find((item) => item.id !== user.id && item.phoneVerified && item.contacts === checked.phone);
          if (taken) return { ok: false, code: "phone_taken", message: "Этот номер уже подтверждён в другом аккаунте." };
          user.contacts = checked.phone;
          user.phoneVerified = true;
          const shop = state.shops[user.shopId];
          if (shop) shop.contacts = checked.phone;
          return { ok: true, phone: checked.phone, message: "Телефон из MAX сохранён. Другим он не показывается, пока вы сами его не откроете." };
        });
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/api/logout") {
        const result = await withState((state) => dropSession(state, bearer(req)));
        return send(res, 200, result);
      }
      if (req.method === "GET" && url.pathname === "/api/me") {
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          if (!user) return { ok: false, code: "auth" };
          const tariff = tariffOf(state,user);
          const manage = canReview(state, bearer(req), user);
          return { ok:true, user:publicUser(user), menu:menuFor(state,user), tariff, shop:state.shops[user.shopId],
            membership:membership(state,user,tariff), manage,
            waiting:manage ? Object.values(state.invoices).filter(i=>i.status==="receipt_uploaded").length : undefined };
        });
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "POST" && url.pathname === "/api/draft") {
        const body = await readBody(req);
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          const draft = createDraftFromText(state, user, body.text, { source: body.source || "text", photos: body.photos || [], condition: body.condition, defects: body.defects, kit: body.kit, motor:body.motor, price: body.motor ? body.price : readListingPrice(body.price) || undefined, city: body.city, category: body.category, single: body.single === true });
          return draft.ok && !body.motor ? { ...draft, assist: assistDraft(body.text, body) } : draft;
        });
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/api/bulk") {
        const body = await readBody(req);
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          if (body.xlsxBase64) {
            const rows = parseXlsx(Buffer.from(body.xlsxBase64, "base64"));
            return createDraftsFromTable(state, user, "", "xlsx", rows);
          }
          const created = createDraftsFromTable(state, user, body.text, body.source || "csv");
          if (!created.ok || created.drafts?.length !== 1) return created;
          const draft = created.drafts[0];
          const price = draft.price || readListingPrice(body.price);
          if (price) {
            draft.price = price;
            draft.missing = (draft.missing || []).filter((field) => field !== "price");
          }
          if (!draft.condition && body.condition) draft.condition = body.condition;
          if (!draft.defects && body.defects) draft.defects = body.defects;
          if (!draft.kit && body.kit) draft.kit = body.kit;
          const photos = normalizePhotos(body.photos);
          if (!photos.ok) return photos;
          if (photos.photos.length) draft.photos = photos.photos;
          return created;
        });
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/api/publish") {
        const body = await readBody(req);
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          if (body.reprice) return applyReprice(state, user, body.brand, body.deltaRub);
          if(body.quick===true) {
            const ids=body.draftIds;
            const d=Array.isArray(ids) && ids.length===1 && state.drafts[ids[0]];
            if(!d || !user || d.ownerId!==user.id || !d.photos?.length || d.status!=="draft" || !Number.isSafeInteger(d.price) || d.price<100 || d.price>49999999)
              return {ok:false,message:"Проверьте одно объявление с фото и стартовой ценой."};
            if(user.accountType!=="seller" && tariffOf(state,user).code==="FREE")
              return {ok:false,message:"Для выкупа с витрины нужен PRO."};
            const published=confirmDrafts(state,user,ids,{priorityBuyout:false});
            if(!published.ok)return published;
            const opened=createAuction(state,user,{listingId:published.listings[0].id,quick:true});
            if(!opened.ok)throw Error("auction_not_created");
            return {...published,auction:opened.auction};
          }
          return confirmDrafts(state, user, body.draftIds || [], { priorityBuyout: body.priorityBuyout !== false });
        });
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method==="GET" && url.pathname==="/api/auto") {
        const items=await withState(state=>motorFeed(searchExchange(state,{category:"auto"},null)));
        return send(res,200,{ok:true,items});
      }
      if(req.method==="GET" && /^\/api\/auto-photo\/lst_[a-f0-9]{12}$/.test(url.pathname)){
        const key=url.pathname.split("/").pop();
        const src=await withState(state=>{
          const x=state.listings[key];
          return x?.category==="auto" && x.motor && x.status==="exchange" && x.inStock!==false && !x.example ? x.photos?.[0] : "";
        });
        const img=String(src||"").match(/^data:image\/(jpe?g|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
        if(!img)return send(res,404,{ok:false});
        res.writeHead(200,{"content-type":"image/"+img[1].replace("jpg","jpeg"),...securityHeaders()});
        return res.end(Buffer.from(img[2],"base64"));
      }
      if(["POST","GET"].includes(req.method) && url.pathname==="/api/questions"){
        const body=req.method==="POST"?await readBody(req):null;
        const result=await withState(state=>{
          const session=bearer(req),user=sessionUser(state,session);
          if(!user?.maxUserId || state.sessions[session]?.verifiedMaxId!==Number(user.maxUserId))return {ok:false,code:"auth",message:"Войдите через MAX, чтобы открыть личные обращения."};
          return privateDesk(state,user,canReview(state,session,user),body);
        });
        return send(res,result.ok?200:result.code==="auth"?401:400,result);
      }
      if (req.method === "GET" && url.pathname === "/api/exchange") {
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          const listings = searchExchange(state, Object.fromEntries(url.searchParams), user);
          return { ok: true, listings };
        });
        return send(res, 200, result);
      }
      if (req.method === "GET" && url.pathname === "/api/home") {
        const result = await withState((state) => ({...homeBoard(state, sessionUser(state, bearer(req))),liveAuctions:Object.values(state.auctions||{}).filter(a=>a.status==="open" && Date.parse(a.endsAt)>Date.now()).length}));
        return send(res, 200, result);
      }
      if (req.method === "POST" && url.pathname === "/api/channel-click") {
        const source = url.searchParams.get("from");
        if (!["home","retail","product","promo"].includes(source)) return send(res,400,{ok:false});
        await withState(state => {
          const retail = ensureRetailState(state);
          const stats = retail.channelStats ||= {};
          const today = new Date(Date.now()+10800000).toISOString().slice(0,10);
          const counts = stats[today] ||= {};
          counts[source] = (counts[source] || 0) + 1;
          const cutoff = new Date(Date.now()+10800000-29*86400000).toISOString().slice(0,10);
          for (const day of Object.keys(stats)) if (day < cutoff) delete stats[day];
        });
        return send(res,200,{ok:true});
      }
      if (url.pathname === "/api/danel/manage" && ["GET","POST"].includes(req.method)) {
        const token=bearer(req);
        const permitted=state=> Boolean(token && ((ownerToken && safeEqual(token,ownerToken))
          || canReview(state,token,sessionUser(state,token))));
        if (!await readRetail(permitted)) return send(res,403,{ok:false,code:"forbidden"});
        const action=req.method==="GET" ? "status" : (await readBody(req))?.action;
        const result=await (req.method==="GET"?readRetail:withState)(state=>
          permitted(state) ? manageDanel(state,action) : {ok:false,code:"forbidden"});
        return send(res,result.ok?200:result.code==="forbidden"?403:400,result);
      }
      if (req.method==="POST" && url.pathname.startsWith("/api/danel/web/")) {
        // This custom header is not allowed by CORS. An embedded page, cross-site
        // form or other origin cannot send a credentialed request.
        if (req.headers["x-market-browser"]!=="danel" || req.headers["sec-fetch-site"]!=="same-origin")
          return send(res,403,{ok:false,code:"origin"});
        const op=url.pathname.slice("/api/danel/web/".length);
        const cookie="__Host-mp-danel";
        const token=String(req.headers.cookie || "").split(/;\s*/).find(v=>v.startsWith(cookie+"="))?.slice(cookie.length+1);
        const authorized=state=>acceptsDanel(state,"sync",token) && state.retail.danelLink.client==="web";
        if (op==="pair") {
          const code=bearer(req);
          if (!await readRetail(s=>acceptsDanel(s,"pair",code))) {
            if(limitAuth("danel:"+ip))return send(res,429,{ok:false,code:"rate"});
            return send(res,401,{ok:false,code:"denied"});
          }
          const result=await withState(s=>pairDanel(s,code,Date.now(),"web"));
          if(!result.ok) return send(res,401,{ok:false,code:"denied"});
          res.setHeader("Set-Cookie",cookie+"="+result.device+"; Path=/; Max-Age=15552000; HttpOnly; Secure; SameSite=Strict");
          return send(res,200,{ok:true});
        }
        if(op==="status")return send(res,200,await readRetail(s=>authorized(s)?
          {ok:true,connected:true,publishedAt:s.retail.suppliers.danel.lastUpdate,checkedAt:s.retail.danelLink.checkedAt}:
          {ok:true,connected:false}));
        if(!["preview","apply"].includes(op))return send(res,404,{ok:false});
        if(!await readRetail(authorized))return send(res,401,{ok:false,code:"denied"});
        const payload=await readBody(req);
        if(!Array.isArray(payload?.groups)||!payload.groups.length||payload.groups.length>80 ||
          payload.groups.some(g=>!Array.isArray(g?.rows)||!g.rows.length||g.rows.length>300))
          return send(res,400,{ok:false,code:"format"});
        const result=await (op==="apply"?withState:readRetail)(s=>webImport(s,token,payload,op==="apply"));
        return send(res,result.ok?200:result.code==="recheck"?409:400,result);
      }
      if (req.method==="POST" && ["/api/danel/pair","/api/danel/sync"].includes(url.pathname)) {
        const action=url.pathname.split("/").pop();
        const value=bearer(req);
        if (!value || !await readRetail(state=>acceptsDanel(state,action,value))) {
          if (limitAuth("danel:"+ip)) return send(res,429,{ok:false,code:"rate"});
          return send(res,401,{ok:false,code:"denied"});
        }
        const payload=action==="sync" ? await readBody(req) : null;
        // Recheck the device inside the write transaction, including across instances.
        const result=await withState(state=>action==="pair" ? pairDanel(state,value) : syncDanel(state,value,payload));
        return send(res,result.ok?200:result.code==="denied"?401:400,result);
      }
      if (req.method === "GET" && url.pathname === "/api/retail/prices") {
        const rows = await readRetail(state => priceRows(state, Object.fromEntries(url.searchParams)));
        res.setHeader("cache-control", "no-store");
        return send(res, 200, rows);
      }
      if (req.method === "GET" && url.pathname === "/api/retail/home") {
        const result = await readRetail((state) => retailHome(state));
        return send(res, 200, result);
      }
      if (req.method === "GET" && url.pathname === "/api/retail/catalog") {
        const query = { sort: "high", ...Object.fromEntries(url.searchParams) };
        const result = await readRetail((state) => listRetailCatalog(state, query));
        return send(res, 200, result);
      }
      if (req.method === "GET" && url.pathname === "/api/retail/item") {
        const result = await readRetail((state) => {
          const retail = ensureRetailState(state);
          const item = retail.products[url.searchParams.get("id")];
          const pub = publicRetailProduct(retail, item);
          if (!pub) return { ok: false, code: "not_found", message: "Товар не найден." };
          const variants = Object.values(retail.products)
            .filter(other => other.id !== item.id && other.category === item.category)
            .filter((other) => other.model.replace(other.color || "", "").trim() === item.model.replace(item.color || "", "").trim() || other.model.split(" ").slice(0, 3).join(" ") === item.model.split(" ").slice(0, 3).join(" "))
            .map((other) => publicRetailProduct(retail, other))
            .filter(Boolean)
            .slice(0, 40);
          const me=sessionUser(state,bearer(req));
          return { ok:true, item:pub, variants, history:priceTimeline(retail,pub), watch:me?.catalogWatches?.[pub.id]||null };
        });
        return send(res, result.ok ? 200 : 404, result);
      }
      if (req.method === "POST" && url.pathname === "/api/retail/order") {
        const body = await readBody(req);
        const result = await withState(async (state) => {
          const created = createRetailOrder(state, body, Date.now(), sessionUser(state, bearer(req)));
          if (!created.ok) return created;
          const order = state.retail.orders[created.order.id];
          const notify = notifyOwnerRetailOrder(state, order);
          created.notify = { ok: Boolean(notify.ok), queued: true, error: notify.ok ? "" : notify.error || "notify_failed" };
          return created;
        });
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/api/retail/order") {
        const result = await withState((state) => findRetailOrder(state, url.searchParams.get("id")));
        return send(res, result.ok ? 200 : 404, result);
      }
      if (req.method === "GET" && url.pathname === "/api/retail/marketing") {
        const result = await withState((state) => retailMarketingKit(state, publicBaseUrl));
        return send(res, 200, result);
      }
      if (req.method === "GET" && url.pathname === "/api/examples") {
        return send(res, 200, { ok: true, examples: publicExamples() });
      }
      if (req.method === "GET" && url.pathname === "/api/integrations") {
        return send(res, 200, { ...importCenterStatus(), ...crmAdapters() });
      }
      if (req.method === "POST" && url.pathname === "/api/import/preview") {
        const body = await readBody(req);
        const user = await withState((state) => sessionUser(state, bearer(req)));
        if (!user) return send(res, 401, { ok: false, code: "auth" });
        const rows = body.rows || parseCsv(body.text || "");
        return send(res, 200, previewImportRows(rows));
      }
      if (req.method === "POST" && url.pathname === "/api/shop-follow") {
        const body = await readBody(req);
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          if (!user) return { ok: false, code: "auth", message: "Нужна регистрация." };
          const shop = Object.values(state.shops).find((item) => item.slug === body.slug);
          if (!shop) return { ok: false, code: "not_found", message: "Витрина не найдена." };
          state.shopFollows = state.shopFollows || {};
          const key = `${user.id}:${shop.id}`;
          if (state.shopFollows[key]) delete state.shopFollows[key];
          else state.shopFollows[key] = { userId: user.id, shopId: shop.id, createdAt: new Date().toISOString() };
          return { ok: true, following: Boolean(state.shopFollows[key]) };
        });
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/api/shops") {
        const result = await withState((state) => listPublicShops(state, { city: url.searchParams.get("city") || "", category: url.searchParams.get("category") || "" }));
        return send(res, 200, result);
      }
      if (req.method === "GET" && url.pathname.startsWith("/api/shop/")) {
        const slug = url.pathname.slice("/api/shop/".length);
        const result = await withState((state) => {
          const payload = shopPublic(state, slug, sessionUser(state, bearer(req)));
          if (payload.ok) {
            const shop = Object.values(state.shops).find((item) => item.slug === slug);
            payload.shop.stockWarning = shopStockWarning(state, shop);
          }
          return payload;
        });
        return send(res, result.ok ? 200 : 404, result);
      }
      if (req.method === "POST" && url.pathname === "/api/reserve") {
        const body = await readBody(req);
        const result = await withState(state=>{
          const user=sessionUser(state,bearer(req));
          const r=reserveListing(state,user,body.listingId);
          return r.ok?{...r,listing:visibleListing(state,r.listing,user)}:r;
        });
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/api/deal") {
        const body = await readBody(req);
        const result = await withState((state) => advanceDeal(state, sessionUser(state, bearer(req)), body.dealId, body.action));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method==="GET" && url.pathname==="/api/highlights")
        return send(res,200,await readRetail(state=>highlights(state)));
      if (["GET","POST"].includes(req.method) && url.pathname.startsWith("/api/club/")) {
        const route=url.pathname.slice("/api/club/".length);
        const post=req.method==="POST";
        const body=post ? await readBody(req) : null;
        const result=await withState(state=>{
          const token=bearer(req),user=sessionUser(state,token);
          if(!user || user.status!=="active")return {ok:false,code:"auth",message:"Войдите в активный профиль MAX."};
          const manage=canReview(state,token,user);
          if(route==="watches")return post ? setWatch(state,user,body) : listWatches(state,user);
          if(route==="alerts" && post)return setBuyoutAlerts(state,user,body);
          if(route==="estimates")return post ? estimate(state,user,body,manage) : estimates(state,user);
          if(route==="shelf" && !post)return shelfExport(state,user);
          if(!manage)return {ok:false,code:"forbidden",message:"Нужен подтверждённый профиль владельца."};
          if(route==="desk" && !post)return {ok:true,summary:overview(state),requests:estimates(state,user,true).items,posts:postIdeas(state),feed:!!feedUrl};
          if(route==="report" && post && typeof body.enabled==="boolean"){
            state.settings.ownerDigest=body.enabled;
            return {ok:true};
          }
          return {ok:false,code:"missing",message:"Раздел недоступен."};
        });
        return send(res,result.ok?200:result.code==="auth"?401:result.code==="forbidden"?403:400,result);
      }
      if (req.method === "GET" && url.pathname === "/api/plans") {
        return send(res,200,await readRetail(state=>({ok:true,trialDays:state.settings.trialDays,offers:plans(state.settings)})));
      }
      if (req.method==="GET" && url.pathname==="/api/yapay/orders") {
        const response=await yapay.orders(bearer(req));
        return send(res,response.ok?200:401,response);
      }
      if (req.method==="POST" && ["/api/yapay/start","/api/yapay/check"].includes(url.pathname)) {
        const body=await readBody(req);
        const response=url.pathname.endsWith("/check") ? await yapay.check(bearer(req),body?.id) : await yapay.start(bearer(req),body);
        return send(res,response.ok?200:400,response);
      }
      if (req.method === "GET" && url.pathname === "/api/subscription") {
        const result = await withState(state=>{
          const user = sessionUser(state,bearer(req));
          if (!user) return {ok:false,code:"auth"};
          return {ok:true,...membership(state,user,tariffOf(state,user),true),yapay:yapay.subscription(state,user)};
        });
        return send(res,result.ok?200:401,result);
      }
      if (req.method === "POST" && ["/api/invoice","/api/receipt","/api/subscription/cancel","/api/subscription/business"].includes(url.pathname)) {
        const body = await readBody(req);
        const result = await withState(state=>{
          const user = sessionUser(state,bearer(req));
          if (!user) return {ok:false,code:"auth",message:"Войдите через MAX."};
          if (url.pathname.endsWith("/business")) return becomeProfessional(state,user,body.role);
          if (url.pathname.endsWith("/cancel")) return cancelBill(state,user,body.invoiceId);
          const answer = url.pathname==="/api/invoice" ? createInvoice(state,user,body.tariff||"PRO")
            : attachReceipt(state,user,body.invoiceId,body.receiptText);
          return answer.ok ? {...answer,invoice:billView(answer.invoice)} : answer;
        });
        return send(res,result.ok?200:result.code==="auth"?401:400,result);
      }
      // Only the verified, bound MAX owner can review payments and switch between
      // preconfigured destinations. No permission to edit them or change the binding.
      if ((req.method==="GET" && url.pathname==="/api/payments") ||
          (req.method==="POST" && ["/api/payments/review","/api/payments/transfer"].includes(url.pathname))) {
        const body = req.method==="POST" ? await readBody(req) : null;
        const result = await withState(state=>{
          const user = sessionUser(state,bearer(req));
          if (!canReview(state,bearer(req),user)) return {ok:false,code:"forbidden"};
          if (url.pathname==="/api/payments/transfer") return changeTransfer(state,body||{},user.id);
          return body ? reviewTransfer(state,body,user.id) : ownerPayments(state);
        });
        return send(res,result.ok?200:result.code==="forbidden"?403:400,result);
      }
      if (req.method === "GET" && url.pathname === "/api/invite") {
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          if (!user) return { ok: false, code: "auth" };
          const pack = invitePack(state, user, publicBaseUrl);
          let qr = "";
          try {
            qr = qrSvg(pack.start);
          } catch {
            qr = qrSvg(user.referralCode);
          }
          return { ok: true, ...pack, qr };
        });
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "POST" && url.pathname === "/api/sold") {
        const body = await readBody(req);
        const result = await withState((state) => markSold(state, sessionUser(state, bearer(req)), body.listingId));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/api/restore") {
        const body = await readBody(req);
        const result = await withState((state) => restoreListing(state, sessionUser(state, bearer(req)), body.listingId));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/api/my-sync") {
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          if (!user?.shopId) return { ok: false, code: "auth" };
          const shop = state.shops[user.shopId];
          return {
            ok: true,
            settings: shop?.syncSettings || {},
            warning: shopStockWarning(state, shop),
            integrations: Object.values(state.integrations || {}).filter((item) => item.shopId === user.shopId).map((item) => ({
              id: item.id,
              kind: item.kind,
              title: item.title,
              status: item.status,
              lastOkAt: item.lastOkAt || null,
              lastCount: item.lastCount || 0,
              stale: Boolean(item.stale),
              hasSecret: Boolean(item.secret),
            })),
          };
        });
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "POST" && url.pathname === "/api/my-sync") {
        const body = await readBody(req);
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          if (!user?.shopId) return { ok: false, code: "auth", message: "Нужна витрина." };
          const shop = state.shops[user.shopId];
          const integration = upsertShopIntegration(state, shop, body);
          if (body.secret) integration.secret = String(body.secret);
          return { ok: true, integration: { id: integration.id, kind: integration.kind, hasSecret: Boolean(integration.secret) }, settings: shop.syncSettings };
        });
        return send(res, result.ok ? 200 : 400, result);
      }
      if ((req.method === "GET" || req.method === "POST") && url.pathname.startsWith("/api/sync/hook/")) {
        const slug = url.pathname.slice("/api/sync/hook/".length);
        const secret = String(req.headers["x-sync-secret"] || url.searchParams.get("secret") || "");
        const raw = req.method === "POST" ? await readRaw(req) : "";
        const result = await withState((state) => {
          const shop = Object.values(state.shops).find((item) => item.slug === slug);
          if (!shop || !shop.syncSecret || secret !== shop.syncSecret) return { ok: false, code: "sync_auth", message: "Неверный ключ синхронизации." };
          let payload = {};
          try {
            payload = raw ? JSON.parse(raw) : {};
          } catch {
            payload = { text: raw, format: raw.includes("<") ? "xml" : "json" };
          }
          const items = parseGenericPayload({ format: payload.format || "json", text: payload.text || raw, rows: payload.items || payload.rows || [] });
          const applied = applyWebhookItems(state, shop, items, payload.source || "webhook");
          const integration = Object.values(state.integrations || {}).find((item) => item.shopId === shop.id);
          if (integration) {
            integration.lastOkAt = new Date().toISOString();
            integration.status = "ok";
            integration.stale = false;
            integration.webhook = true;
            integration.lastCount = applied.total;
          }
          return applied;
        });
        return send(res, result.ok ? 200 : 401, result);
      }
      if ((req.method === "GET" || req.method === "POST") && url.pathname.startsWith("/api/sync/1c/")) {
        const slug = url.pathname.slice("/api/sync/1c/".length);
        const mode = url.searchParams.get("mode") || "";
        const raw = req.method === "POST" ? await readRaw(req) : "";
        const auth = String(req.headers.authorization || "");
        const plain = await withState((state) => {
          const shop = Object.values(state.shops).find((item) => item.slug === slug);
          const secret = shop?.syncSecret || "";
          const given = url.searchParams.get("secret") || (auth.startsWith("Basic ") ? Buffer.from(auth.slice(6), "base64").toString("utf8").split(":")[1] : "");
          if (!shop || !secret || given !== secret) return "failure\nauth";
          if (mode === "checkauth") return `success\nsync\n${secret}`;
          if (mode === "init") return "zip=no\nfile_limit=4000000";
          if (mode === "file") {
            state.syncFiles = state.syncFiles || {};
            state.syncFiles[`${shop.id}:${url.searchParams.get("filename") || "import.xml"}`] = raw;
            return "success";
          }
          if (mode === "import") {
            const xml = state.syncFiles?.[`${shop.id}:${url.searchParams.get("filename") || "import.xml"}`] || raw;
            const items = parseGenericPayload({ format: "commerceml", text: xml });
            applyWebhookItems(state, shop, items, "1c-commerceml");
            return "success";
          }
          return "failure\nmode";
        });
        res.writeHead(plain.startsWith("success") ? 200 : 401, { "content-type": "text/plain; charset=utf-8", ...securityHeaders() });
        return res.end(plain);
      }
      if (req.method === "POST" && url.pathname === "/api/profile") {
        const body = await readBody(req);
        const result = await withState((state) => updateProfile(state, sessionUser(state, bearer(req)), body));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/api/offer") {
        const body = await readBody(req);
        const result = await withState((state) => offerPrice(state, sessionUser(state, bearer(req)), body.listingId, body.price));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/api/review") {
        const body = await readBody(req);
        const result = await withState((state) => addReview(state, sessionUser(state, bearer(req)), body.dealId, body.rating, body.text));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/api/complaint") {
        const body = await readBody(req);
        const result = await withState((state) => fileComplaint(state, sessionUser(state, bearer(req)), body));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/api/photo") {
        const body = await readBody(req);
        const result = await withState((state) => attachPhoto(state, sessionUser(state, bearer(req)), body.draftId, body.dataUrl));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/api/bulk-status") {
        const body = await readBody(req);
        const result = await withState((state) => bulkStatus(state, sessionUser(state, bearer(req)), body.listingIds, body.status));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/api/refresh") {
        const body = await readBody(req);
        const result = await withState((state) => refreshListing(state, sessionUser(state, bearer(req)), body.listingId));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/api/price-guide") {
        const result = await withState((state) => priceGuide(state, url.searchParams.get("q") || ""));
        return send(res, 200, result);
      }
      if (req.method === "GET" && url.pathname === "/api/eval") {
        const result = await withState((state) => evaluateListing(state, state.listings[url.searchParams.get("listingId")]));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/api/analytics") {
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          return user ? userAnalytics(state, user) : { ok: false };
        });
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "GET" && url.pathname === "/api/communities") {
        return send(res, 200, { ok: true, communities: COMMUNITIES });
      }
      if (req.method === "GET" && url.pathname === "/api/public-invites") {
        return send(res, 200, { ok: true, invites: publicInvites(publicBaseUrl) });
      }
      if (req.method === "GET" && url.pathname === "/api/promo-kit") {
        const kit = promoKit(publicBaseUrl);
        const qr = {};
        for (const item of kit.invites) {
          try {
            qr[item.id] = qrSvg(item.startapp);
          } catch {
            qr[item.id] = "";
          }
        }
        return send(res, 200, { ...kit, qr });
      }
      if (req.method === "GET" && url.pathname.startsWith("/api/community/")) {
        const id = url.pathname.slice("/api/community/".length);
        const result = await withState((state) => communityFeed(state, id, sessionUser(state, bearer(req))));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/api/notifications") {
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          return user ? listNotifications(state, user) : { ok: false };
        });
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "POST" && url.pathname === "/api/support") {
        const body = await readBody(req);
        const result = await withState((state) => answerKnowledge(state, body.text));
        return send(res, 200, result);
      }
      if (req.method === "GET" && url.pathname.startsWith("/api/listing/")) {
        const listingId = url.pathname.slice("/api/listing/".length);
        const result = await withState((state) => {
          const example = exampleById(listingId);
          if (example) return { ok: true, listing: { ...example, phone: "", phoneHidden: true, contactsHidden: true, professionalLocked: true, example: true }, matches: [] };
          const listing = state.listings[listingId] || (/^\d{1,12}$/.test(listingId) && Object.values(state.listings).find(l=>String(l.number)===listingId));
          const user = sessionUser(state, bearer(req));
          if (!listing || !listing.id || (!["exchange","reserved"].includes(listing.status) && listing.ownerId!==user?.id && !canReview(state,bearer(req),user))) return { ok: false, code: "not_found" };
          if (listing.ownerId!==user?.id) listing.views=(Number(listing.views)||0)+1;
          return { ok: true, listing: visibleListing(state, listing, user), matches: user && listing.ownerId === user.id ? matchingBuyers(state, listing) : [] };
        });
        return send(res, result.ok ? 200 : 404, result);
      }
      if (req.method === "POST" && url.pathname === "/api/offer-accept") {
        const body = await readBody(req);
        const result = await withState((state) => acceptOffer(state, sessionUser(state, bearer(req)), body.listingId, body.offerId));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/api/share-phone") {
        const body = await readBody(req);
        const result = await withState((state) => sharePhone(state, sessionUser(state, bearer(req)), body.listingId, body.buyerId));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/api/chat-open") {
        const body = await readBody(req);
        const result = await withState((state) => openListingChat(state, sessionUser(state, bearer(req)), body.listingId));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/api/chats") {
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          return user ? listMyChats(state, user) : { ok: false };
        });
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "POST" && url.pathname === "/api/chat") {
        const body = await readBody(req);
        const result = await withState((state) => postChatMessage(state, sessionUser(state, bearer(req)), body.chatId, body.text));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/api/community-message") {
        const body = await readBody(req);
        const result = await withState((state) => postCommunityMessage(state, sessionUser(state, bearer(req)), body.communityId, body.text));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname.startsWith("/api/community-feed/")) {
        const id = url.pathname.slice("/api/community-feed/".length);
        const result = await withState((state) => ({ ok: true, messages: communityMessages(state, id) }));
        return send(res, 200, result);
      }
      if (req.method === "POST" && url.pathname === "/api/request-buyers") {
        const body = await readBody(req);
        const result = await withState((state) => requestBuyers(state, sessionUser(state, bearer(req)), body.listingId, body.buyerIds, body.consent));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/api/share-listing") {
        const result = await withState((state) => shareListingPack(state, sessionUser(state, bearer(req)), url.searchParams.get("listingId"), publicBaseUrl));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/api/ref-hit") {
        const body = await readBody(req);
        const result = await withState((state) => trackReferralClick(state, body.code));
        return send(res, result.ok ? 200 : 404, result);
      }
      if (req.method === "GET" && url.pathname === "/api/referral-stats") {
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          return user ? referralStats(state, user) : { ok: false };
        });
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "POST" && url.pathname === "/api/appeal") {
        const body = await readBody(req);
        const result = await withState((state) => fileAppeal(state, sessionUser(state, bearer(req)), body.text));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/api/favorite") {
        const body = await readBody(req);
        const result = await withState((state) => toggleFavorite(state, sessionUser(state, bearer(req)), body.listingId));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/api/favorites") {
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          return user ? listFavorites(state, user) : { ok: false };
        });
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "POST" && url.pathname === "/api/watch-price") {
        const body = await readBody(req);
        const result = await withState((state) => watchPriceDrop(state, sessionUser(state, bearer(req)), body.listingId));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/api/describe") {
        const result = await withState((state) => suggestDescription(state.listings[url.searchParams.get("listingId")]));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/api/similar") {
        const result = await withState((state) => similarListings(state, url.searchParams.get("listingId"), sessionUser(state, bearer(req))));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/api/auctions") {
        const result = await withState((state) => listAuctions(state,sessionUser(state,bearer(req))));
        return send(res, 200, result);
      }
      if (req.method === "POST" && url.pathname === "/api/auction") {
        const body = await readBody(req);
        const result = await withState((state) => (body.auctionId ? (body.close ? closeAuction(state, sessionUser(state, bearer(req)), body.auctionId) : bidAuction(state, sessionUser(state, bearer(req)), body.auctionId, body.price)) : createAuction(state, sessionUser(state, bearer(req)), body)));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/api/exchanges") {
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          return user ? listExchanges(state, user) : { ok: false };
        });
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "POST" && url.pathname === "/api/exchange-offer") {
        const body = await readBody(req);
        const result = await withState((state) => (body.exchangeId ? answerExchange(state, sessionUser(state, bearer(req)), body.exchangeId, body.accept) : offerExchange(state, sessionUser(state, bearer(req)), body)));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/api/partners") {
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          return user ? tradePartners(state, user) : { ok: false };
        });
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "POST" && url.pathname === "/api/promote") {
        const body = await readBody(req);
        const result = await withState((state) => promoteListing(state, sessionUser(state, bearer(req)), body.listingId, body.kind));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/api/wholesale") {
        const result = await withState((state) => wholesaleListings(state, sessionUser(state, bearer(req))));
        return send(res, 200, result);
      }
      if (req.method === "GET" && url.pathname === "/api/urgent") {
        const result = await withState((state) => urgentBuyouts(state, sessionUser(state, bearer(req))));
        return send(res, 200, result);
      }
      if (req.method === "POST" && url.pathname === "/api/react") {
        const body = await readBody(req);
        const result = await withState((state) => reactCommunity(state, sessionUser(state, bearer(req)), body.messageId));
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/api/mine") {
        const result = await withState((state) => {
          const user = sessionUser(state, bearer(req));
          if (!user) return { ok: false };
          return {
            ok: true,
            listings: Object.values(state.listings).filter((l) => l.ownerId === user.id),
            deals: Object.values(state.deals).filter((d) => d.buyerId === user.id || d.sellerId === user.id),
            invoices: Object.values(state.invoices).filter((i) => i.userId === user.id).map(billView),
          };
        });
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "POST" && url.pathname === "/api/staff/login") {
        if (limitAuth(`staff:${ip}`)) return send(res, 429, { ok: false, code: "rate", message: "Слишком много попыток входа." });
        const body = await readBody(req);
        const result = await withState((state) => staffLogin(state, body.code));
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "GET" && url.pathname === "/api/staff/board") {
        const result = await withState((state) => {
          const auth = staffFromSession(state, bearer(req));
          if (!auth.ok) return auth;
          return staffBoard(state, auth.kind, auth.person.id);
        });
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "POST" && url.pathname === "/api/staff/task") {
        const body = await readBody(req);
        const result = await withState((state) => {
          const auth = staffFromSession(state, bearer(req));
          if (!auth.ok) return auth;
          return staffUpdateOwnTask(state, auth, body.taskId, body.status);
        });
        return send(res, result.ok ? 200 : result.code === "staff_auth" ? 401 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/api/staff/desk") {
        const result = await withState((state) => {
          const auth = staffFromSession(state, bearer(req));
          if (!auth.ok) return auth;
          const role = auth.person.staffRole || "operator";
          return {
            ok: true,
            role,
            payments: staffCan(auth.person, "payments_view") || role === "admin" ? Object.values(state.invoices).filter((item) => item.status === "receipt_uploaded").map(({number,amountRub,status})=>({number,amountRub,status})) : [],
            complaints: staffCan(auth.person, "complaints") || role === "admin" ? (state.complaints || []).slice(0, 30) : [],
            appeals: staffCan(auth.person, "appeals") || role === "admin" ? (state.appeals || []).slice(0, 30) : [],
            quality: staffCan(auth.person, "quality") || role === "admin" ? (state.quality || []).slice(0, 30) : [],
          };
        });
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "POST" && url.pathname === "/api/staff/moderate") {
        const body = await readBody(req);
        const result = await withState((state) => {
          const auth = staffFromSession(state, bearer(req));
          if (!auth.ok) return auth;
          if (!staffCan(auth.person, "moderate")) return { ok: false, code: "forbidden", message: "Недостаточно прав." };
          if (body.action === "confirm_ban" && (auth.person.staffRole || "operator") !== "admin") {
            return { ok: false, code: "forbidden", message: "Постоянную блокировку подтверждает администратор или владелец." };
          }
          return moderateUser(state, body.userId, body.action, body.reason);
        });
        return send(res, result.ok ? 200 : result.code === "staff_auth" ? 401 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/api/staff/task-create") {
        const body = await readBody(req);
        const result = await withState((state) => {
          const auth = staffFromSession(state, bearer(req));
          if (!auth.ok) return auth;
          return staffCreateTask(state, auth, body);
        });
        return send(res, result.ok ? 200 : result.code === "staff_auth" ? 401 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/max/webhook") {
        if (!webhookSecret) return send(res, 403, { ok: false, code: "webhook_secret", message: "Webhook MARKET PRO закрыт, пока не задан секрет. Живой бот не переключается." });
        if (!safeEqual(req.headers["x-max-bot-api-secret"] || "", webhookSecret)) return send(res, 401, { ok: false, code: "webhook_auth" });
        const body = await readBody(req);
        const result = await withState(async (state) => {
          const stamp = webhookStamp(body);
          state.webhookSeen = state.webhookSeen || {};
          if (state.webhookSeen[stamp]) return { ok: true, duplicate: true };
          state.webhookSeen[stamp] = Date.now();
          const ids = Object.keys(state.webhookSeen);
          if (ids.length > 2000) ids.slice(0, ids.length - 1500).forEach((id) => delete state.webhookSeen[id]);
          return handleMarketUpdate(state, body, { token: botToken, publicBaseUrl });
        });
        return send(res, 200, { ok: true, ...result });
      }
      if (url.pathname.startsWith("/api/owner/")) {
        res.setHeader("cache-control", "private, no-store");
        if (!ownerToken || !safeEqual(bearer(req), ownerToken)) {
          if (limitAuth(`owner:${ip}`)) return send(res, 429, { ok: false, code: "rate", message: "Слишком много попыток входа." });
          return send(res, 401, { ok: false, code: "owner_auth" });
        }
        if (["POST","GET"].includes(req.method) && url.pathname==="/api/owner/questions"){
          const input=req.method==="POST"?await readBody(req):null;
          const result=await withState(state=>privateDesk(state,null,true,input));
          return send(res,result.ok?200:400,result);
        }
        if (req.method === "GET" && url.pathname === "/api/owner/retail/prices") {
          return send(res, 200, await readRetail(state => priceRows(state, Object.fromEntries(url.searchParams), true)));
        }
        if (req.method === "POST" && url.pathname === "/api/owner/retail/refresh") {
          const result = await refreshPrices();
          return send(res, result.ok ? 200 : 400, result);
        }
        if (req.method === "GET" && url.pathname === "/api/owner/dashboard") {
          const result = await withState((state) => ({ ok: true, ...ownerDashboard(state), payments:ownerPayments(state), daily: dailyReport(state) }));
          return send(res, 200, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/buyout") {
          const body = await readBody(req);
          const result = await withState((state) => ownerBuyoutAction(state, body.listingId, body.action, body));
          return send(res, result.ok ? 200 : 400, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/invoice") {
          const body = await readBody(req);
          const result = await withState(state => reviewTransfer(state,body,"owner"));
          return send(res, result.ok ? 200 : 400, result);
        }
        if (req.method==="POST" && url.pathname==="/api/owner/transfer") {
          const result = await readBody(req).then(body=>withState(state=>changeTransfer(state,body,"owner")));
          return send(res,result.ok?200:400,result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/settings") {
          const body = await readBody(req);
          const result = await withState((state) => updateSettings(state, body));
          return send(res, result.ok ? 200 : 400, result);
        }
        if (req.method === "GET" && url.pathname === "/api/owner/bank") {
          const result = await withState((state) => bankReconcileStatus(state.settings));
          return send(res, 200, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/bank-reconcile") {
          return send(res, 400, reconcileIncomingPayment());
        }
        if (req.method === "GET" && url.pathname === "/api/owner/team") {
          const result = await withState((state) => ({ ok: true, ...teamOverview(state) }));
          return send(res, 200, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/employee") {
          const body = await readBody(req);
          const result = await withState((state) => createEmployee(state, body));
          return send(res, result.ok ? 200 : 400, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/assistant") {
          const body = await readBody(req);
          const result = await withState((state) => createAssistant(state, body));
          return send(res, result.ok ? 200 : 400, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/task") {
          const body = await readBody(req);
          const result = await withState((state) => (body.taskId ? updateTask(state, body.taskId, body) : createTask(state, body)));
          return send(res, result.ok ? 200 : 400, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/moderate") {
          const body = await readBody(req);
          const result = await withState((state) => moderateUser(state, body.userId, body.action, body.reason));
          return send(res, result.ok ? 200 : 400, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/expense") {
          const body = await readBody(req);
          const result = await withState((state) => addExpense(state, body.amountRub, body.note));
          return send(res, result.ok ? 200 : 400, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/knowledge") {
          const body = await readBody(req);
          const result = await withState((state) => saveKnowledge(state, body.items));
          return send(res, result.ok ? 200 : 400, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/lead") {
          const body = await readBody(req);
          const result = await withState((state) => (body.leadId ? updateMarketingLead(state, body.leadId, body) : addMarketingLead(state, body)));
          return send(res, result.ok ? 200 : 400, result);
        }
        if (req.method === "GET" && url.pathname === "/api/owner/backup") {
          const result = await withState((state) => backupState(state));
          return send(res, 200, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/bind-super") {
          const body = await readBody(req);
          if (body.maxUserId && !body.initData) {
            const result = await withState((state) => bindVerifiedSuperOwner(state, body.maxUserId));
            return send(res, result.ok ? 200 : 400, result);
          }
          const checked = validateMaxInitData(body.initData, botToken);
          if (!checked.ok) return send(res, 401, checked);
          const result = await withState((state) => bindSuperOwner(state, checked.user.id));
          return send(res, result.ok ? 200 : 400, result);
        }
        if (req.method === "GET" && url.pathname === "/api/owner/invites") {
          return send(res, 200, { ok: true, invites: publicInvites(publicBaseUrl) });
        }
        if (req.method === "GET" && url.pathname === "/api/owner/promo-kit") {
          return send(res, 200, { ...promoKit(publicBaseUrl), channelQr: qrSvg("https://max.ru/id402810962699_biz") });
        }
        if (req.method === "GET" && url.pathname === "/api/owner/development") {
          const result = await withState((state) => developmentReport(state));
          return send(res, 200, result);
        }
        if (req.method === "GET" && url.pathname === "/api/owner/sync") {
          const result = await withState((state) => {
            ensureOfficialShop(state);
            return syncDashboard(state);
          });
          return send(res, 200, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/sync-now") {
          const result = await withState((state) => syncSkupka24(state));
          return send(res, result.ok ? 200 : 400, result);
        }
        if (req.method === "GET" && url.pathname === "/api/owner/max-notices") {
          const result = await withState((state) => ({ ok: true, ...maxDeliveryReport(state), ownerMaxUserId: state.settings.superOwnerMaxUserId || null }));
          return send(res, 200, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/max-test") {
          const result = await withState((state) => {
            const queued = queueOwnerNotice(state, "MARKET PRO: проверка личных уведомлений владельцу. Если это сообщение пришло в MAX, канал доставки работает.", { type: "owner_test" });
            return queued ? { ok: true, queued: true } : { ok: false, code: "owner_missing", message: "SUPER_OWNER ещё не закреплён." };
          });
          return send(res, result.ok ? 200 : 400, result);
        }
        if (req.method === "GET" && url.pathname === "/api/owner/retail") {
          const result = await withState((state) => ({ ...retailOwnerDashboard(state), feedEnabled: Boolean(feedUrl), photos: photoMatchReport(state.retail?.products || {}) }));
          return send(res, 200, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/retail/import") {
          const body = await readBody(req);
          const result = await withState((state) => {
            const parsed = body.items ? { items: body.items, latestAt: body.latestAt, recognized: body.items.length } : importPriceText(body.text || body.html || "", { source: "danel", updatedAt: body.latestAt });
            if (!body.items && !Number.isFinite(Date.parse(body.latestAt || ""))) {
              return { ok:false, message:"Для импорта укажите дату источника." };
            }
            if (parsed.duplicates) return { ok:false, message:"В прайсе повторяются модели. Проверьте цену и варианты каждой модели." };
            if (!Array.isArray(parsed.items) || parsed.items.some(row => !row || !row.model || (row.askPrice ? row.raw && !/уточняйте/i.test(row.raw) : !Number.isSafeInteger(row.supplierPrice) || row.supplierPrice<=0))) {
              return { ok: false, message: "Проверьте строки прайса. Цены не изменены." };
            }
            if (body.preview) return { ...previewImport(parsed), ok: parsed.items.length > 0,
              message: parsed.items.length ? "" : "Нет строк с ценой. Каталог сохранён." };
            const applied = applyRetailImport(state, parsed.items || [], { latestAt: parsed.latestAt || body.latestAt, source: "danel", full: body.full === true });
            return { ...applied, preview: previewImport({ ...parsed, found: parsed.found || parsed.recognized, duplicates: parsed.duplicates || 0, photos: parsed.photos || 0, askPrice: parsed.askPrice || 0, categories: parsed.categories || [] }) };
          });
          return send(res, result.ok ? 200 : 400, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/retail/settings") {
          const body = await readBody(req);
          const result = await withState((state) => {
            const retail = ensureRetailState(state);
            if ((body.markupRub != null && body.markupRub!==3000) || ["productMarkup","categoryMarkup","brandMarkup","fixedPrice","autoPricing"].some(k=>Object.hasOwn(body,k)))
              return {ok:false,message:"Общий прайс использует закупку плюс 3 000 ₽. Для разовой наценки откройте «Собрать прайс»."};
            retail.settings = { ...retail.settings, ...body, markupRub:3000 };
            repriceRetail(state);
            return { ok: true, settings: retail.settings };
          });
          return send(res, result.ok?200:400, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/retail/order") {
          const body = await readBody(req);
          const result = await withState((state) => {
            const updated = updateRetailOrder(state, body.orderId, body.status);
            if (updated.ok) notifyOwner(state, "retail_status", `Розничный заказ ${updated.order.number}: статус ${updated.order.status}.`);
            return updated;
          });
          return send(res, result.ok ? 200 : 400, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/retail/monitor") {
          const result = await withState((state) => checkAllowedSources(state));
          return send(res, 200, result);
        }
        if (req.method === "POST" && url.pathname === "/api/owner/sync-settings") {
          const body = await readBody(req);
          const result = await withState((state) => {
            const official = ensureOfficialShop(state);
            official.shop.syncSettings = { ...(official.shop.syncSettings || {}), ...body, intervalSec: Math.min(300, Math.max(60, Number(body.intervalSec || 120))) };
            return { ok: true, settings: official.shop.syncSettings };
          });
          return send(res, 200, result);
        }
      }
      return send(res, 404, { ok: false, code: "not_found" });
    } catch (error) {
      if (error.message==="state_conflict") return send(res,409,{ok:false,code:"conflict",message:"Данные изменились. Обновите страницу и проверьте статус."});
      return send(res, 400, { ok: false, code: "bad_request", message: String(error.message || error) });
    }
  });
  if (enableLiveSync) {
    const tick = () => withState((state) => runDueIntegrations(state)).catch(() => {});
    server.liveSyncTimer = setInterval(tick, 60 * 1000);
    setTimeout(tick, 3000);
    server.on("close", () => clearInterval(server.liveSyncTimer));
  }
  if (feedUrl) {
    const tickFeed = () => refreshPrices().catch(() => {});
    const feedTimer = setInterval(tickFeed, 15 * 60 * 1000);
    server.once("listening", tickFeed);
    server.once("close", () => clearInterval(feedTimer));
  }
  const retailTick = () => withState((state) => (supplierMonitorDue(state) ? checkAllowedSources(state) : { ok: true })).catch(() => {});
  server.retailTimer = setInterval(retailTick, 60 * 1000);
  server.on("close", () => clearInterval(server.retailTimer));
  if (yapay.enabled) {
    const timer=setInterval(()=>yapay.tick().catch(()=>console.warn("Яндекс Пэй. Требуется повторная сверка.")),10000);
    timer.unref();
    server.once("close",()=>clearInterval(timer));
  }
  return server;
}

async function serveWeb(res, relative, req) {
  const safe = relative.replaceAll("\\", "/");
  if (safe.includes("..")) return send(res, 400, { ok: false, code: "bad_path" });
  const file = path.join(webDir, safe);
  try {
    if (safe.endsWith(".mp3")) return await sendAudio(res, file, req);
    const body = await fs.readFile(file);
    const type = safe.endsWith(".css")
      ? "text/css"
      : safe.endsWith(".js")
        ? "text/javascript"
        : safe.endsWith(".svg")
          ? "image/svg+xml"
          : safe.endsWith(".jpg") || safe.endsWith(".jpeg")
            ? "image/jpeg"
            : safe.endsWith(".png")
              ? "image/png"
              : safe.endsWith(".xml")
                ? "application/xml"
                : "text/html";
    // MAX can reuse the WebView after a release. Always fetch the current HTML
    // with its versioned asset URLs, without disabling caching for media.
    if (type === "text/html") res.setHeader("cache-control", "no-store");
    const headers=securityHeaders(safe==="/danel-import.html"?{frameAncestors:"'none'"}:{});
    if (safe==="/danel-import.html") {
      headers["content-security-policy"]="default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
      headers["x-robots-tag"]="noindex, nofollow";
    }
    res.writeHead(200, { "content-type": `${type}; charset=utf-8`, ...headers });
    res.end(req?.method === "HEAD" ? undefined : body);
  } catch {
    if (!res.headersSent && !res.destroyed) send(res, 404, { ok: false, code: "ui_missing" });
  }
}

async function sendAudio(res, file, req) {
  const audio = await fs.open(file, "r");
  try {
    const { size } = await audio.stat();
    const headers = {
      "content-type": "audio/mpeg",
      "accept-ranges": "bytes",
      "cache-control": "public, max-age=86400",
      ...securityHeaders(),
    };
    let start = 0, end = size - 1;
    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
      const invalid = () => {
        res.writeHead(416, { ...headers, "content-range": "bytes */" + size, "content-length": 0 });
        res.end();
      };
      if (!match || (!match[1] && !match[2])) return invalid();
      if (match[1]) {
        start = Number(match[1]);
        if (match[2]) end = Math.min(end, Number(match[2]));
      } else {
        start = Math.max(0, size - Number(match[2]));
      }
      if (start >= size || start > end) return invalid();
      headers["content-range"] = "bytes " + start + "-" + end + "/" + size;
    }
    res.writeHead(range ? 206 : 200, { ...headers, "content-length": end - start + 1 });
    if (req.method === "HEAD") return res.end();
    await pipeline(audio.createReadStream({ start, end, autoClose: false }), res);
  } finally {
    await audio.close();
  }
}

function canReview(state, session, user) {
  return Boolean(user?.status==="active" && isSuperOwner(state,user)
    && state.sessions[session]?.verifiedMaxId === Number(user.maxUserId));
}

function bearer(req) {
  const custom = String(req.headers["x-market-token"] || "").trim();
  if (custom) return custom;
  const header = req.headers.authorization ?? "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

function webhookStamp(body) {
  const callbackId = body?.callback?.callback_id || body?.callback_id;
  if (callbackId) return `cb:${callbackId}`;
  const mid = body?.message?.body?.mid || body?.update_id;
  if (mid) return `id:${mid}`;
  if (body?.timestamp) return `ts:${body.update_type || ""}:${body.timestamp}:${body.user?.user_id || body.chat_id || body.message?.sender?.user_id || ""}`;
  return `raw:${createHash("sha256").update(JSON.stringify(body || {})).digest("hex")}`;
}

function send(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type, authorization, x-market-token",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    ...securityHeaders(),
    "cache-control":"private, no-store",
  });
  res.end(status === 204 ? "" : JSON.stringify(body));
}

function readRaw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 4_000_000) {
        reject(new Error("Слишком большой пакет синхронизации."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 4_000_000) {
        reject(new Error("Слишком большой запрос. Загрузите до 5 сжатых фото."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

export function ensureOwnerTokenFile() {
  return makeId("own");
}
