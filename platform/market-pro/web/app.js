const state = {
  session: localStorage.getItem("mp_session") || "",
  me: null,
  view: "buy",
  exchange: [],
  drafts: [],
  notice: "",
  filters: { q: "", city: "", category: "", intent: "", urgent: "", inStock: "" },
  chatId: "",
  listingId: "",
  entry: "",
};

const api = async (path, options = {}) => {
  const headers = { "content-type": "application/json", ...(options.headers || {}) };
  if (state.session) headers.authorization = `Bearer ${state.session}`;
  const res = await fetch(path, { ...options, headers });
  return res.json();
};

const $ = (html) => {
  document.getElementById("app").innerHTML = html;
};

function nav() {
  const items = [
    ["buy", "Биржа"],
    ["add", "Подать заявку"],
    ["shop", "Моя витрина"],
    ["chats", "Сообщения"],
    ["pro", "PRO"],
    ["invite", "Пригласить"],
    ["profile", "Профиль"],
  ];
  document.getElementById("nav").innerHTML = items
    .map(([id, title]) => `<button class="${state.view === id ? "active" : ""}" data-view="${id}">${title}</button>`)
    .join("");
}

function notice(text) {
  state.notice = text || "";
}

async function refreshMe() {
  if (!state.session) return;
  const me = await api("/api/me");
  if (me.ok) state.me = me;
  else {
    state.session = "";
    localStorage.removeItem("mp_session");
  }
}

function homeView() {
  if (!state.me) {
    if (state.entry === "seller") {
      return `
        <section class="hero"><img src="/assets/invite-buyer.jpg" alt=""/><div class="hero-copy"><h1>Хочу продать вещь</h1><p>Бесплатно. Нужны город, товар, состояние, фото и желаемая цена.</p></div></section>
        <div class="card">
          <label class="field">Город<input id="city" placeholder="Калуга"/></label>
          <label class="field">Как к вам обращаться<input id="name" placeholder="Имя"/></label>
          <button class="btn" id="regSeller">Продолжить</button>
          <button class="btn ghost" id="backEntry">Назад</button>
        </div>`;
    }
    if (state.entry === "pro") {
      return `
        <section class="hero"><img src="/assets/banner-buyers.jpg" alt=""/><div class="hero-copy"><h1>Я скупщик / перекупщик</h1><p>Профиль, витрина, города работы и категории. Пробный PRO — 7 дней один раз.</p></div></section>
        <div class="card">
          <label class="field">Имя или магазин<input id="name" placeholder="Скупка Центр"/></label>
          <label class="field">Город<input id="city" placeholder="Калуга"/></label>
          <label class="field">Города работы<input id="cities" placeholder="Калуга, Тула"/></label>
          <label class="field">Категории<input id="categories" placeholder="apple, android, jewelry"/></label>
          <label class="field">Роль
            <select id="role">
              <option value="buyer_shop">Скупщик</option>
              <option value="reseller">Перекупщик</option>
              <option value="commission">Комиссионный магазин</option>
              <option value="service">Сервисный центр</option>
            </select>
          </label>
          <button class="btn" id="regPro">Создать профиль и витрину</button>
          <button class="btn ghost" id="backEntry">Назад</button>
        </div>`;
    }
    return `
      <section class="hero">
        <img src="/assets/cover.jpg" alt=""/>
        <div class="hero-copy">
          <h1>Биржа скупок по всей России</h1>
          <p>Продавец размещает вещь бесплатно. Профессионал видит заявки и платит 500 ₽ за 30 дней. Автосписаний нет.</p>
        </div>
      </section>
      <div class="grid">
        <button class="card menu-card tone-0" id="entrySeller"><span class="ico">📦</span><b>Хочу продать вещь</b><div class="muted">Бесплатное объявление и предложения скупщиков</div></button>
        <button class="card menu-card tone-1" id="entryPro"><span class="ico">💼</span><b>Я скупщик / перекупщик</b><div class="muted">Витрина, заявки, торг и сообщество</div></button>
      </div>`;
  }
  return buyView();
}

function addView() {
  const drafts = state.drafts
    .map((d) => `<div class="card"><b>${d.title || d.raw || "Черновик"}</b><div class="price">${d.price || "цена?"} ₽</div><div class="muted">${d.condition || "состояние не указано"} · ${d.missing?.length ? "Уточнить: " + d.missing.join(", ") : "Можно публиковать"}</div></div>`)
    .join("");
  return `
    <div class="card">
      <h3>Подать заявку</h3>
      <p class="muted">Текст, голос или фото. Неуказанные характеристики система не додумывает.</p>
      <label class="field"><textarea id="lotText" rows="4" placeholder="Продам 15 про макс 256, хорошее, 49000"></textarea></label>
      <label class="field">Состояние<input id="lotCondition" placeholder="хорошее"/></label>
      <label class="field">Фото<input id="lotPhoto" type="file" accept="image/*"/></label>
      <div class="row">
        <button class="btn" id="draftBtn">Разобрать</button>
        <button class="btn ghost" id="voiceBtn">Голос</button>
        <button class="btn ghost" id="bulkBtn">Массово CSV/список</button>
      </div>
    </div>
    ${drafts}
    ${state.drafts.length ? `<button class="btn" id="pubBtn">Подтвердить публикацию</button>` : ""}`;
}

function buyView() {
  const lots = state.exchange
    .map(
      (lot) => `<article class="card lot">
        <img class="ph" src="${lot.photos?.[0] || "/assets/cat-phones.jpg"}" alt=""/>
        <h3>${lot.title}</h3>
        <div class="price">${lot.price} ₽</div>
        <div class="muted">${lot.city || "город не указан"} · ${lot.condition || "состояние не указано"} · ${lot.sellerName}</div>
        <div class="row">
          <button class="btn" data-open="${lot.id}">Карточка</button>
          <button class="btn ghost" data-offer="${lot.id}">Своя цена</button>
          <button class="btn ghost" data-chat="${lot.id}">Чат</button>
          <button class="btn ghost" data-eval="${lot.id}">Оценка</button>
          <button class="btn ghost" data-complain="${lot.id}">Жалоба</button>
        </div>
      </article>`,
    )
    .join("");
  return `
    ${state.notice ? `<p class="notice">${state.notice}</p>` : ""}
    <div class="card">
      <label class="field">Поиск<input id="q" value="${state.filters.q}" placeholder="iPhone 15 Pro Max"/></label>
      <div class="row">
        <input id="fCity" placeholder="Город" value="${state.filters.city}"/>
        <select id="fCat"><option value="">Все категории</option><option value="apple">iPhone</option><option value="android">Android</option><option value="pc">Компьютеры</option><option value="consoles">Приставки</option><option value="electronics">Техника</option><option value="jewelry">Украшения</option><option value="other">Другое</option></select>
        <select id="fIntent"><option value="">Куплю / Продам</option><option value="sell">Продам</option><option value="buy">Куплю</option></select>
      </div>
      <div class="row">
        <button class="btn" id="searchBtn">Найти</button>
        <button class="btn ghost" id="urgentBtn">Срочно</button>
        <button class="btn ghost" id="stockBtn">В наличии</button>
      </div>
    </div>
    <div class="grid">${lots || "<p class='muted'>На бирже пока нет лотов.</p>"}</div>`;
}

async function lotView() {
  const data = await api(`/api/listing/${state.listingId}`);
  if (!data.ok) return `<p class="notice">${data.message || "Лот не найден"}</p>`;
  const lot = data.listing;
  const offers = (lot.offers || []).map((offer) => `<p>${offer.price} ₽ <button class="btn" data-accept="${offer.id}">Выбрать</button> <button class="btn ghost" data-share="${offer.userId}">Открыть телефон</button></p>`).join("");
  const matches = (data.matches || []).map((b) => `<label><input type="checkbox" data-buyer="${b.id}"/> ${b.name} · ${b.city || ""}</label>`).join("<br>");
  return `
    <article class="card lot">
      <img class="ph" src="${lot.photos?.[0] || "/assets/cat-phones.jpg"}" alt=""/>
      <h3>${lot.title}</h3>
      <div class="price">${lot.price} ₽</div>
      <p class="muted">${lot.city || ""} · ${lot.condition || "состояние не указано"} · комплект: ${lot.kit || "не указан"}</p>
      <p>${lot.phoneHidden ? "Телефон продавца скрыт до его согласия." : `Контакт: ${lot.phone || "не указан"}`}</p>
      <div class="row">
        <button class="btn" data-offer="${lot.id}">Предложить цену</button>
        <button class="btn ghost" data-chat="${lot.id}">Чат по товару</button>
        <button class="btn ghost" data-sharelot="${lot.id}">Поделиться</button>
      </div>
    </article>
    <div class="card"><h3>Предложения</h3>${offers || "<p class='muted'>Пока нет предложений</p>"}</div>
    ${matches ? `<div class="card"><h3>Отправить заявку скупщикам</h3>${matches}<button class="btn" id="sendReq">Отправить с моего согласия</button></div>` : ""}`;
}

async function shopView() {
  if (!state.me) return homeView();
  const shop = await api(`/api/shop/${state.me.shop.slug}`);
  const mine = await api("/api/mine");
  const lots = (shop.listings || []).map((lot) => `<div class="card"><b>${lot.title}</b><div class="price">${lot.price} ₽</div><button class="btn ghost" data-open="${lot.id}">Открыть</button></div>`).join("");
  const myLots = (mine.listings || []).map((l) => `<p>${l.title} · ${l.price} ₽ · ${l.status} <button class="btn ghost" data-open="${l.id}">Предложения</button> <button class="btn ghost" data-sold="${l.id}">Продан</button> <button class="btn ghost" data-refresh="${l.id}">Актуально</button></p>`).join("");
  return `
    <div class="card"><h3>${shop.shop?.title || "Витрина"}</h3><p class="muted">${shop.shop?.city || ""}</p></div>
    <div class="grid">${lots || "<p class='muted'>Опубликуйте первый товар.</p>"}</div>
    <div class="card"><h3>Мои товары и история</h3>${myLots || "<p class='muted'>Пусто</p>"}</div>`;
}

async function chatsView() {
  const mine = await api("/api/chats");
  const meta = await api("/api/communities");
  const buttons = (meta.communities || []).map((c) => `<button class="btn ghost" data-community="${c.id}">${c.title}</button>`).join("");
  const feed = state.community ? await api(`/api/community-feed/${state.community}`) : { messages: [] };
  const chats = (mine.chats || []).map((c) => `<button class="btn ghost" data-openchat="${c.id}">${c.title}</button>`).join("");
  const current = (mine.chats || []).find((c) => c.id === state.chatId);
  return `
    <div class="card"><h3>Чаты по товарам</h3><div class="row">${chats || "<p class='muted'>Чатов пока нет</p>"}</div>
      ${current ? `<div>${(current.messages || []).map((m) => `<p>${m.text}</p>`).join("")}<label class="field"><input id="chatText" placeholder="Сообщение"/></label><button class="btn" id="chatSend">Отправить</button></div>` : ""}
    </div>
    <div class="card"><h3>Сообщество</h3><p class="muted">Веток в MAX API нет, обсуждения идут здесь. Объявления — только карточками.</p><div class="row">${buttons}</div>
      ${(feed.messages || []).map((m) => `<p><b>${m.name}</b>: ${m.text}</p>`).join("")}
      ${state.community ? `<label class="field"><input id="commText" placeholder="Сообщение в раздел"/></label><button class="btn" id="commSend">Отправить</button>` : ""}
    </div>`;
}

async function proView() {
  if (!state.me) return homeView();
  const notes = await api("/api/notifications");
  return `
    <div class="card">
      <h3>MARKET PRO — 500 ₽ / 30 дней</h3>
      <p>Сейчас: ${state.me.tariff.trial ? "пробный период" : state.me.tariff.title}. Автосписаний нет.</p>
      <p class="muted">Витрина, массовая загрузка, заявки, торг, поиск, избранное, уведомления, статистика и сообщество.</p>
      ${state.me.user.accountType === "seller" ? "<p>Обычному продавцу платить не нужно.</p>" : `<button class="btn" id="payBtn">Выставить счёт</button><div id="invoiceBox"></div>`}
    </div>
    <div class="card"><h3>Напоминания</h3>${(notes.items || []).map((n) => `<p>${n.text}</p>`).join("") || "<p class='muted'>Пока тихо</p>"}</div>`;
}

async function inviteView() {
  if (!state.me) return homeView();
  const invite = await api("/api/invite");
  const stats = await api("/api/referral-stats");
  return `
    <div class="card">
      <h3>${state.me.user.accountType === "seller" ? "Поделиться витриной" : "Пригласить профессионала"}</h3>
      <p class="muted">${invite.start || ""}</p>
      <div>${invite.qr || ""}</div>
      <p>${(invite.text || "").replaceAll("\n", "<br>")}</p>
      ${state.me.user.accountType === "seller" ? "<p>Продавцу не нужно платить или приглашать других.</p>" : `<p>Переходы: ${stats.clicks || 0} · регистрации: ${stats.registrations || 0} · оплаты: ${stats.paid || 0} · скидки: ${stats.discounts || 0} ₽</p>`}
    </div>`;
}

async function profileView() {
  if (!state.me) return homeView();
  const mine = await api("/api/mine");
  const analytics = await api("/api/analytics");
  return `
    <div class="card">
      <h3>Профиль</h3>
      <label class="field">Город<input id="setCity" value="${state.me.user.city || ""}"/></label>
      <label class="field">Контакты<input id="setContacts" value="${state.me.shop?.contacts || ""}"/></label>
      <button class="btn" id="saveProfile">Сохранить</button>
      <button class="btn ghost" id="logoutBtn">Выйти</button>
      <p class="muted">Телефон не показывается другим, пока вы сами не откроете его в карточке.</p>
    </div>
    <div class="card"><h3>Сделки</h3>${(mine.deals || []).map((d) => `<p>${d.number} · ${d.status}
      <button class="btn ghost" data-deal="${d.id}" data-act="agree">Согласовать</button>
      <button class="btn ghost" data-deal="${d.id}" data-act="complete">Завершить</button></p>`).join("") || "<p class='muted'>Пока нет</p>"}</div>
    <div class="card"><h3>Статистика</h3><p>Активные: ${analytics.active || 0} · продано: ${analytics.sold || 0} · бонусы: ${analytics.bonusRub || 0} ₽</p></div>
    <div class="card"><h3>Поддержка и апелляция</h3>
      <label class="field"><input id="supportText" placeholder="Как оплатить PRO?"/></label>
      <button class="btn ghost" id="supportBtn">Спросить</button>
      <p id="supportAnswer" class="muted"></p>
      <label class="field"><input id="appealText" placeholder="Текст апелляции"/></label>
      <button class="btn ghost" id="appealBtn">Отправить апелляцию</button>
    </div>`;
}

async function loadExchange() {
  const params = new URLSearchParams();
  if (state.filters.q) params.set("q", state.filters.q);
  if (state.filters.city) params.set("city", state.filters.city);
  if (state.filters.category) params.set("category", state.filters.category);
  if (state.filters.intent) params.set("intent", state.filters.intent);
  if (state.filters.urgent) params.set("urgent", "1");
  if (state.filters.inStock) params.set("inStock", "1");
  const data = await api(`/api/exchange?${params}`);
  state.exchange = data.listings || [];
}

async function render() {
  nav();
  await refreshMe();
  if (!state.me && (state.view === "add" || state.view === "shop" || state.view === "pro" || state.view === "invite" || state.view === "profile" || state.view === "chats")) {
    $(homeView());
    return;
  }
  if (state.view === "home" || (!state.me && state.view === "buy" && !state.exchange.length && !state.filters.q)) {
    if (!state.me) {
      $(homeView());
      return;
    }
  }
  if (state.view === "buy") {
    await loadExchange();
    $(buyView());
  }
  if (state.view === "lot") $(await lotView());
  if (state.view === "add") $(state.me ? addView() : homeView());
  if (state.view === "shop") $(await shopView());
  if (state.view === "chats") $(await chatsView());
  if (state.view === "pro") $(await proView());
  if (state.view === "invite") $(await inviteView());
  if (state.view === "profile") $(await profileView());
}

document.getElementById("themeBtn").onclick = () => {
  const html = document.documentElement;
  html.dataset.theme = html.dataset.theme === "dark" ? "light" : "dark";
};

document.getElementById("nav").onclick = (e) => {
  const view = (e.target.closest("button") || e.target).dataset.view;
  if (!view) return;
  state.view = view;
  render();
};

async function fileToDataUrl(file) {
  if (!file) return "";
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsDataURL(file);
  });
}

document.getElementById("app").onclick = async (e) => {
  const t = e.target.closest("button, [data-menu], [data-reserve], [data-sold], [data-refresh], [data-community], [data-open], [data-chat], [data-offer], [data-eval], [data-complain], [data-accept], [data-share], [data-deal], [data-openchat], [data-sharelot]") || e.target;
  if (t.id === "entrySeller") { state.entry = "seller"; return render(); }
  if (t.id === "entryPro") { state.entry = "pro"; return render(); }
  if (t.id === "backEntry") { state.entry = ""; return render(); }
  if (t.id === "regSeller" || t.id === "regPro") {
    const ref = new URLSearchParams(location.hash.split("?")[1] || "").get("ref") || "";
    if (ref) await api("/api/ref-hit", { method: "POST", body: JSON.stringify({ code: ref }) });
    const payload = t.id === "regSeller"
      ? { accountType: "seller", role: "private", name: document.getElementById("name").value, city: document.getElementById("city").value, referralCode: ref }
      : {
          accountType: "pro",
          name: document.getElementById("name").value,
          city: document.getElementById("city").value,
          role: document.getElementById("role").value,
          cities: document.getElementById("cities").value.split(",").map((s) => s.trim()).filter(Boolean),
          categories: document.getElementById("categories").value.split(",").map((s) => s.trim()).filter(Boolean),
          referralCode: ref,
        };
    const result = await api("/api/register", { method: "POST", body: JSON.stringify(payload) });
    if (!result.ok) return alert(result.message || "Ошибка регистрации");
    state.session = result.sessionId;
    localStorage.setItem("mp_session", state.session);
    notice(t.id === "regSeller" ? "Можно бесплатно подать объявление." : "Профиль создан. Пробный PRO на 7 дней включается один раз.");
    state.view = t.id === "regSeller" ? "add" : "buy";
    return render();
  }
  if (t.id === "voiceBtn") {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Rec) return alert("Голосовой ввод в этом браузере недоступен. Используйте текст или фото.");
    const rec = new Rec();
    rec.lang = "ru-RU";
    rec.onresult = (ev) => { document.getElementById("lotText").value = ev.results[0][0].transcript; };
    rec.start();
    return;
  }
  if (t.id === "draftBtn" || t.id === "bulkBtn") {
    const photo = await fileToDataUrl(document.getElementById("lotPhoto")?.files?.[0]);
    const result = await api(t.id === "bulkBtn" ? "/api/bulk" : "/api/draft", {
      method: "POST",
      body: JSON.stringify({
        text: document.getElementById("lotText").value,
        source: t.id === "bulkBtn" ? "csv" : "text",
        condition: document.getElementById("lotCondition").value,
        photos: photo ? [photo] : [],
      }),
    });
    if (!result.ok) return alert(result.message);
    if (result.drafts?.[0]?.id && photo) await api("/api/photo", { method: "POST", body: JSON.stringify({ draftId: result.drafts[0].id, dataUrl: photo }) });
    state.drafts = result.drafts || [];
    if (result.hint) notice(result.hint);
    return render();
  }
  if (t.id === "pubBtn") {
    const result = await api("/api/publish", { method: "POST", body: JSON.stringify({ draftIds: state.drafts.map((d) => d.id), priorityBuyout: false }) });
    if (!result.ok) return alert(result.message);
    state.drafts = [];
    notice("Объявление опубликовано на бирже. Предложения появятся в карточке.");
    state.view = "shop";
    return render();
  }
  if (t.id === "searchBtn" || t.id === "urgentBtn" || t.id === "stockBtn") {
    state.filters.q = document.getElementById("q")?.value || "";
    state.filters.city = document.getElementById("fCity")?.value || "";
    state.filters.category = document.getElementById("fCat")?.value || "";
    state.filters.intent = document.getElementById("fIntent")?.value || "";
    if (t.id === "urgentBtn") state.filters.urgent = state.filters.urgent ? "" : "1";
    if (t.id === "stockBtn") state.filters.inStock = state.filters.inStock ? "" : "1";
    state.view = "buy";
    return render();
  }
  if (t.dataset.open) { state.listingId = t.dataset.open; state.view = "lot"; return render(); }
  if (t.dataset.chat) {
    const opened = await api("/api/chat-open", { method: "POST", body: JSON.stringify({ listingId: t.dataset.chat }) });
    if (!opened.ok) return alert(opened.message);
    state.chatId = opened.chat.id;
    state.view = "chats";
    return render();
  }
  if (t.dataset.openchat) { state.chatId = t.dataset.openchat; return render(); }
  if (t.id === "chatSend") {
    const result = await api("/api/chat", { method: "POST", body: JSON.stringify({ chatId: state.chatId, text: document.getElementById("chatText").value }) });
    if (!result.ok) return alert(result.message);
    return render();
  }
  if (t.id === "commSend") {
    const result = await api("/api/community-message", { method: "POST", body: JSON.stringify({ communityId: state.community, text: document.getElementById("commText").value }) });
    if (!result.ok) return alert(result.message);
    return render();
  }
  if (t.dataset.offer) {
    const price = prompt("Ваша цена, ₽");
    if (!price) return;
    const result = await api("/api/offer", { method: "POST", body: JSON.stringify({ listingId: t.dataset.offer, price }) });
    alert(result.ok ? "Предложение записано в карточке." : result.message);
    return render();
  }
  if (t.dataset.accept) {
    const result = await api("/api/offer-accept", { method: "POST", body: JSON.stringify({ listingId: state.listingId, offerId: t.dataset.accept }) });
    alert(result.ok ? "Предложение выбрано. Расчёт напрямую между сторонами." : result.message);
    return render();
  }
  if (t.dataset.share) {
    const result = await api("/api/share-phone", { method: "POST", body: JSON.stringify({ listingId: state.listingId, buyerId: t.dataset.share }) });
    alert(result.ok ? "Телефон открыт выбранному участнику." : result.message);
    return render();
  }
  if (t.id === "sendReq") {
    const buyerIds = [...document.querySelectorAll("[data-buyer]:checked")].map((el) => el.dataset.buyer);
    const result = await api("/api/request-buyers", { method: "POST", body: JSON.stringify({ listingId: state.listingId, buyerIds, consent: true }) });
    alert(result.ok ? `Заявка отправлена: ${result.sent.length}` : result.message);
  }
  if (t.dataset.sharelot) {
    const result = await api(`/api/share-listing?listingId=${encodeURIComponent(t.dataset.sharelot)}`);
    alert(result.ok ? result.text : result.message);
  }
  if (t.dataset.eval) {
    const result = await api(`/api/eval?listingId=${encodeURIComponent(t.dataset.eval)}`);
    alert(result.ok ? `По похожим лотам: ${result.marketPrice || "мало данных"} · ${result.liquidity}. ${result.notes.join(" ")}` : result.message);
  }
  if (t.dataset.complain) {
    const reason = prompt("Причина жалобы");
    if (!reason) return;
    const result = await api("/api/complaint", { method: "POST", body: JSON.stringify({ listingId: t.dataset.complain, reason }) });
    alert(result.ok ? "Жалоба принята. Автоматической блокировки нет." : result.message);
  }
  if (t.id === "payBtn") {
    const result = await api("/api/invoice", { method: "POST", body: JSON.stringify({ tariff: "PRO" }) });
    if (!result.ok) return alert(result.message);
    document.getElementById("invoiceBox").innerHTML = `
      <p>Счёт ${result.invoice.number}: <b>${result.invoice.amountRub} ₽</b></p>
      <p>Назначение: ${result.invoice.purpose}</p>
      <p>${result.bank.recipient}<br>р/с ${result.bank.account}<br>БИК ${result.bank.bik}</p>
      <p class="notice">${result.warning}</p>
      <label class="field">Текст чека или номер операции<textarea id="receiptText"></textarea></label>
      <button class="btn" id="receiptBtn">Отправить на проверку</button>`;
    document.getElementById("receiptBtn").onclick = async () => {
      const rec = await api("/api/receipt", { method: "POST", body: JSON.stringify({ invoiceId: result.invoice.id, receiptText: document.getElementById("receiptText").value }) });
      alert(rec.ok ? "Чек принят в очередь. Подписка ещё не активна." : rec.message);
    };
  }
  if (t.dataset.sold) {
    await api("/api/sold", { method: "POST", body: JSON.stringify({ listingId: t.dataset.sold }) });
    return render();
  }
  if (t.dataset.refresh) {
    await api("/api/refresh", { method: "POST", body: JSON.stringify({ listingId: t.dataset.refresh }) });
    return render();
  }
  if (t.dataset.deal) {
    const result = await api("/api/deal", { method: "POST", body: JSON.stringify({ dealId: t.dataset.deal, action: t.dataset.act || "complete" }) });
    alert(result.ok ? `Статус: ${result.deal.status}` : result.message);
    return render();
  }
  if (t.dataset.community) {
    state.community = t.dataset.community;
    return render();
  }
  if (t.id === "logoutBtn") {
    state.session = "";
    state.me = null;
    localStorage.removeItem("mp_session");
    state.view = "buy";
    return render();
  }
  if (t.id === "saveProfile") {
    await api("/api/profile", { method: "POST", body: JSON.stringify({ city: document.getElementById("setCity").value, contacts: document.getElementById("setContacts").value }) });
    notice("Настройки сохранены.");
    return render();
  }
  if (t.id === "supportBtn") {
    const result = await api("/api/support", { method: "POST", body: JSON.stringify({ text: document.getElementById("supportText").value }) });
    document.getElementById("supportAnswer").textContent = result.answer || "";
  }
  if (t.id === "appealBtn") {
    const result = await api("/api/appeal", { method: "POST", body: JSON.stringify({ text: document.getElementById("appealText").value }) });
    alert(result.ok ? "Апелляция принята." : result.message);
  }
};

if (window.WebApp?.initData) {
  api("/api/max-auth", { method: "POST", body: JSON.stringify({ initData: window.WebApp.initData, role: "reseller" }) }).then((result) => {
    if (result.ok) {
      state.session = result.sessionId;
      localStorage.setItem("mp_session", state.session);
    }
    render();
  });
} else {
  render();
}
