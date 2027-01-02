const uiVersion = document.currentScript?.src ? new URL(document.currentScript.src).searchParams.get("v") : "";
const blankFilters = () => ({ q: "", city: "", category: "", intent: "", urgent: "", inStock: "", minPrice: "", maxPrice: "" });

const state = {
  session: localStorage.getItem("mp_session") || "",
  me: null,
  view: "home",
  drafts: [],
  quick:false, afterLogin:"", ref:"",
  notice: "",
  filters: blankFilters(),
  sort: "recent",
  newSort: "high",
  filterOpen: false,
  lotOrigin: "buy",
  lotScroll: 0,
  requireMaxAuth: true,
  favorites: new Set(),
  returnToLot: false,
  section: "",
  chatId: "",
  listingId: "",
  entry: "",
  maxTicket: "",
  maxName: "",
  shopSlug: "",
  community: "",
  home: { listings: 0, shops: 0, communities: 23, newest: [], examples: [], shelves: [] },
  draftPhotos: [],
  draftText: "",
  draftCondition: "",
  draftDefects: "",
  draftKit: "",
  draftPrice: "", motor: null, afterQuestion:false,
  formError: "",
  regName: null,
  regCity: null,
  regCities: "",
  regRole: "buyer_shop",
  regCategories: [],
  priceGuide: null,
  photoNote: "",
  photoBusy: false,
  theme: localStorage.getItem("mp_theme") || (window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ? "dark" : "light"),
  retail: { ...retailDefaults(), itemId: "", compare: JSON.parse(localStorage.getItem("mp_retail_compare") || "[]") },
  retailHome: null,
  retailCatalog: null,
  retailItem: null,
};

const CATS = [
  ["apple", "iPhone", "/assets/cat-apple-vivid.jpg"],
  ["android", "Android", "/assets/cat-android-vivid.jpg"],
  ["pc", "Компьютеры", "/assets/cat-pc-vivid.jpg"],
  ["consoles", "Приставки", "/assets/cat-consoles-vivid.jpg"],
  ["electronics", "Техника", "/assets/cat-electronics-vivid.jpg"],
  ["jewelry", "Украшения", "/assets/cat-jewelry-vivid.jpg"],
  ["auto", "Авто и запчасти", "/assets/motors.jpg"],
  ["other", "Другое", "/assets/cat-other-vivid.jpg"],
];
const paths = {
  stopwatch:"M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0M9 2h6m-3 0v4m0 8 3-4m3-2 2-2",
  phone:"M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2M10 19h4M10 5h4",
  trend:"m3 6 6 6 4-4 8 9m-6 0h6v-6",
  car:"M3 16v4h3v-3h12v3h3v-7l-2-3-2-5H7l-2 5-2 3zM5 10h14m-13 4h2m8 0h2M3 9h1m16 0h1",
  gem:"M2 9l4-5h12l4 5-10 12zM2 9h20M12 4 8 9l4 12 4-12z",
  parts:"M21 5a6 6 0 0 1-8 8l-7 8-3-3 8-7a6 6 0 0 1 8-8l-4 4 2 2z",
  wheel:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 10v4m-2-2h4",
  moto:"M8 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0m14 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0M5 16l5-7h6l3 7M12 16l4-7-2-4h3M5 16h7L8 9H5",
  list: "M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h6",
  refresh: "M20 5v5h-5M4 19v-5h5M19 9a8 8 0 0 0-14-2M5 15a8 8 0 0 0 14 2",
  home: "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z",
  buy: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  add: "M5 12h14M12 5v14",
  chats: "M21 11.5a8.6 8.6 0 0 1-9 8.5 10 10 0 0 1-4.1-.9L3 21l1.5-4.8A8 8 0 0 1 3 11.5a9 8.5 0 0 1 18 0z M8 10h8M8 14h5",
  profile: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21v-1a8 6 0 0 1 16 0v1",
  bell: "M18 10a6 6 0 0 0-12 0c0 5-2.5 5-2.5 7h17C20.5 15 18 15 18 10zM10 20a2.5 2.5 0 0 0 4 0M12 2v2",
  moon: "M21 13A9 9 0 1 1 11 3a7.5 7.5 0 0 0 10 10z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0zM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0zM15 15l6 6",
  filter: "M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
  qr: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h2v3h5m-7 4h3m4 0h.01M21 14h.01",
  next: "m9 6 6 6-6 6",
  back: "m10 5-7 7 7 7M3 12h18",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  store: "M4 11v9h16v-9M5 3h14l3 6a3.3 3.3 0 0 1-6.6 0 3.4 3.4 0 0 1-6.8 0A3.3 3.3 0 0 1 2 9zM10 20v-5h4v5",
  tag: "M3 3h9l9 9-9 9-9-9zM8 8h.1",
  heart: "M12 21S2 15 2 8.5a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3C22 15 12 21 12 21z",
  share: "M12 3v12M7 8l5-5 5 5M4 13v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6",
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0zM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  camera: "M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  close: "M6 6l12 12M6 18 18 6",
  check: "m4 12 5 5L20 6",
  shield: "M12 2 4 5v6c0 5 4 9 8 11 4-2 8-6 8-11V5zM8.5 12l2.5 2.5 5-5",
  sort: "M7 20V4m-4 4 4-4 4 4m6-4v16m-4-4 4 4 4-4",
};
const icon = (id) => `<svg class="icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`;

const DEAL_STATUS = {
  offered: "Предложение отправлено",
  reserved: "Забронировано",
  agreed: "Цена согласована",
  paid_direct: "Ожидает передачи",
  shipped: "Ожидает передачи",
  waiting_peer: "Ожидает подтверждения второй стороны",
  completed: "Сделка завершена",
  cancelled: "Сделка отменена",
  dispute: "Спор",
};

const ROLE_TITLE = {
  buyer_shop: "Скупщик",
  reseller: "Перекупщик",
  commission: "Комиссионный магазин",
  retail: "Розничный магазин",
  wholesale: "Оптовый поставщик",
  service: "Сервисный центр",
};

const esc = (value) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const money = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return `${esc(value)}&nbsp;₽`;
  return `${esc(number.toLocaleString("ru-RU"))}&nbsp;₽`;
};
const showCondition = (value) => {
  const text = String(value || "").trim();
  if (text === "хорош") return "хорошее";
  return text;
};
const readFormPrice = (value,vehicle=false) => {
  const raw = String(value ?? "").trim().replace(/\s+/g, "").replace(/(?:₽|руб\.?)$/i, "");
  const grouped = /^\d{1,3}([.,]\d{3})+$/.test(raw);
  if (!grouped && !/^\d+$/.test(raw)) return null;
  const price = Number(grouped ? raw.replace(/[.,]/g, "") : raw);
  return price >= 100 && price <= (vehicle?999999999:2000000) ? price : null;
};
const photoSrc = (src) => {
  const value = String(src || "");
  if (value.startsWith("/assets/")) return value;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(value)) return value;
  if (/^https:\/\/(cdn\.poehali\.dev|skypka24\.com)\//i.test(value)) return value;
  if (value.startsWith("/retail-photo/")) return value;
  return "/assets/cat-other-vivid.jpg";
};
const gallery = (photos) => {
  const list = (photos || []).slice(0, 5);
  if (!list.length) return `<div class="no-photo">${icon("camera")}Фото пока нет</div>`;
  return `<div class="gallery" aria-label="Фотографии товара" tabindex="0">${list.map((src,i) => `<img src="${esc(photoSrc(src))}" alt="Фото ${i+1} из ${list.length}"/>`).join("")}</div>
    ${list.length > 1 ? `<div class="photo-pages">${list.map((src,i) => `<button data-photo="${i}" aria-label="Показать фото ${i+1}" aria-pressed="${i===0}"><img src="${esc(photoSrc(src))}" alt=""/></button>`).join("")}</div>` : ""}`;
};

const api = async (path, options = {}) => {
  const headers = { "content-type": "application/json", ...(options.headers || {}) };
  if (state.session) {
    headers["x-market-token"] = state.session;
  }
  const res = await fetch(path, { ...options, headers });
  const result = await res.json();
  if (res.status >= 500 || res.status === 429) throw new Error(result.message || "Сервис недоступен");
  return result;
};

function mount(html, scroll = 0) {
  document.getElementById("app").innerHTML = html;
  if(state.view==="auto")MarketMotors.mount(document.getElementById("motorRoot"),true);
  window.scrollTo(0, scroll);
  document.querySelectorAll(".stock-row img,.new-detail img").forEach(img => {
    img.onerror = () => { img.onerror = null; img.src = "/assets/cat-other-vivid.jpg"; };
  });
  const gallery = document.querySelector(".gallery");
  gallery?.addEventListener("scroll", () => {
    const index = Math.round(gallery.scrollLeft / gallery.clientWidth);
    document.querySelectorAll("[data-photo]").forEach((el,i) => el.setAttribute("aria-pressed", i === index));
  }, { passive: true });
  const log = document.getElementById("chatLog");
  if (log) log.scrollTop = log.scrollHeight;
}

function applyTheme() {
  const dark = state.theme === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const toggle = document.getElementById("themeBtn");
  toggle.innerHTML = icon(dark ? "sun" : "moon") + "<span>Тема</span>";
  toggle.setAttribute("aria-label", dark ? "Светлая тема" : "Тёмная тема");
}

let toastTimer;
function dismissToast() {
  clearTimeout(toastTimer);
  document.getElementById("toast").hidden = true;
}

function toast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3400);
}

function nav() {
  const items = [["home", "Главная"], ["buy", "Биржа"], ["add", "Продать"], ["chats", "Чаты"], ["profile", "Профиль"]];
  const view = state.view==="ask"?"chats":state.entry === "seller" ? "add" : state.entry ? "profile" : state.view;
  const active = ["home", "add", "chats"].includes(view) ? view
    : ["buy", "lot", "auto", "hot", "auctions", "shelf", "shelves", "trade"].includes(view) || view.startsWith("retail") ? "buy" : "profile";
  document.getElementById("nav").innerHTML = items.map(([id, title]) =>
    `<button ${id === active ? 'aria-current="page"' : ""} data-view="${id}"><span>${icon(id)}</span>${title}</button>`
  ).join("");
}

function favoriteButton(id) {
  const saved = state.favorites.has(id);
  return `<button class="icon-btn favorite" data-fav="${esc(id)}" aria-pressed="${saved}" aria-label="${saved ? "Убрать из избранного" : "В избранное"}">${icon("heart")}</button>`;
}

function lotCards(items, emptyText = "") {
  if (!items?.length) return emptyText ? `<p class="muted">${esc(emptyText)}</p>` : "";
  return `<div class="lot-grid">${items.map(lot => {
    const tag = lot.example ? "Пример" : lot.status === "reserved" ? "Бронь" : lot.status === "sold" ? "Продано" : lot.urgent ? "Срочно" : lot.featured ? "Закреплено" : "";
    const title = lot.example ? lot.title.replace(/^Пример карточки: /, "") : lot.title;
    return `<article class="listing">
      <button class="lot-tile" data-open="${esc(lot.id)}">
        <span class="lot-photo">${lot.photos?.[0] ? `<img loading="lazy" decoding="async" src="${esc(photoSrc(lot.photos[0]))}" alt=""/>` : icon("camera")}
        ${tag ? `<em>${tag}</em>` : ""}</span>
        <strong>${money(lot.price)}</strong>
        <b>${esc(title)}</b>
        <span class="lot-meta">${esc([lot.city, showCondition(lot.condition)].filter(Boolean).join(" · "))}</span>
      </button>
      ${!lot.example && state.me && !lot.own ? favoriteButton(lot.id) : ""}
    </article>`;
  }).join("")}</div>`;
}

function searchBar(home = false) {
  return `<form class="search" role="search" id="${home ? "homeForm" : "exchangeForm"}">
    <div class="search-input">
      <input type="search" enterkeyhint="search" aria-label="Поиск на бирже" id="${home ? "homeQ" : "q"}" placeholder="Товар или город" value="${esc(home ? "" : state.filters.q)}"/>
      <button type="submit" class="icon-btn" id="${home ? "homeSearch" : "searchBtn"}" aria-label="Найти">${icon("search")}</button>
    </div>
    <button type="button" class="icon-btn filter-btn" id="openFilters" aria-label="Фильтры" aria-expanded="${!home && state.filterOpen}">${icon("filter")}</button>
  </form>`;
}

function notice(text) {
  state.notice = text || "";
}

function clearSession() {
  localStorage.removeItem("mp_session");
  Object.assign(state, {
    quick:false, afterLogin:"", retailItem:null,
    session: "", me: null, maxTicket: "", maxName: "", favorites: new Set(), favoriteUser: "", drafts: [], chatId: "", community: "",
    motor: null, afterQuestion:false, regName: null, regCity: null, regCities: "", regCategories: [], draftText: "", draftPrice: "", draftPhotos: [],
    draftKit: "", draftCondition: "", draftDefects: "", priceGuide: null, photoNote: "", photoBusy: false, returnToLot: false,
  });
}

async function refreshMe() {
  if (!state.session) return;
  const session = state.session;
  const me = await api("/api/me");
  if (session !== state.session) return;
  if (!me.ok) { if (me.code==="auth") return clearSession(); throw Error("Сеанс не обновлён"); }
  state.me = me;
  if (state.favoriteUser !== me.user.id) {
    const data = await api("/api/favorites");
    if (session !== state.session) return;
    state.favorites = new Set((data.items || []).map(item => item.id));
    state.favoriteUser = me.user.id;
  }
}

function maxGate() {
  const pro = state.entry === "pro";
  const payload = state.ref ? "ref_"+state.ref : state.afterLogin==="retailItem" ? "item_"+state.retail.itemId :
    state.afterLogin || (state.quick?"quick":state.afterQuestion?"ask":state.motor?"autosell":pro?"pro":state.joinProfile?"profile":"sellers");
  return `<section class="card empty">${icon("shield")}<h2>Продолжите в MAX</h2>
    <p class="muted">Для создания профиля нужен подтверждённый вход через MAX. Просматривать объявления можно и здесь.</p>
    <div class="choice"><a class="btn" href="${esc(window.MarketMax.marketLink(payload))}">Открыть в MAX</a>
    <button class="btn ghost" id="backEntry">Назад</button></div></section>`;
}

function homeView() {
  const maxName = state.maxName && state.maxName !== "." ? esc(state.maxName) : "";
  if (!state.me) {
    if (state.entry && state.requireMaxAuth && !state.maxTicket) return maxGate();
    if (state.entry === "seller") {
      return `
        <section class="hero photo entry-hero"><img src="/assets/sell-vivid.jpg" alt=""/><div class="hero-copy"><h1>${state.returnToLot || state.joinProfile ? "Ваш профиль" : "Продать вещь"}</h1><p>${state.returnToLot ? "Укажите имя и город. После входа вы вернётесь к товару." : state.joinProfile?"Сохраняйте товары, следите за сделками и публикуйте объявления бесплатно.":"Дальше вы добавите фото, модель и свою цену. Публикация бесплатная."}</p></div></section>
        <div class="card">
          ${state.formError ? `<p class="notice">${esc(state.formError)}</p>` : ""}
          <label class="field">Как к вам обращаться<input id="name" placeholder="Имя" value="${state.regName === null ? maxName : esc(state.regName)}"/></label>
          <label class="field">Город<input id="city" placeholder="Калуга" value="${esc(state.regCity === null ? "Калуга" : state.regCity)}"/></label>
          ${state.maxTicket ? "" : `<p class="muted">Этот профиль останется в текущем браузере.</p>`}
          <div class="choice">
            <button class="btn" id="regSeller">Продолжить</button>
            <button class="btn ghost" id="backEntry">Назад</button>
          </div>
        </div>`;
    }
    if (state.entry === "pro") {
      return `
        <section class="hero photo entry-hero"><img src="/assets/shelf-vivid.jpg" alt=""/><div class="hero-copy"><h1>Я скупаю технику</h1><p>${esc(MarketSubscription.plansText(state.plans))}</p></div></section>
        <div class="card">
          ${state.formError ? `<p class="notice">${esc(state.formError)}</p>` : ""}
          <label class="field">Имя или название магазина<input id="name" placeholder="Скупка Центр" value="${state.regName === null ? maxName : esc(state.regName)}"/></label>
          <label class="field">Город<input id="city" placeholder="Калуга" value="${esc(state.regCity === null ? "Калуга" : state.regCity)}"/></label>
          <label class="field">Где ещё работаете<input id="cities" placeholder="Калуга, Тула" value="${esc(state.regCities)}"/></label>
          <div class="field">Что покупаете
            <div class="chips">
              ${[["apple", "iPhone"], ["android", "Android"], ["pc", "Компьютеры"], ["consoles", "Приставки"], ["electronics", "Техника"], ["jewelry", "Украшения"], ["auto","Авто и запчасти"]].map(([id, title]) => `<label><input type="checkbox" data-cat value="${id}" ${state.regCategories.includes(id) ? "checked" : ""}/> ${title}</label>`).join("")}
            </div>
          </div>
          <label class="field">Кто вы
            <select id="role">
              ${[["buyer_shop", "Скупщик"], ["reseller", "Перекупщик"], ["commission", "Комиссионный магазин"], ["retail", "Розничный магазин"], ["wholesale", "Оптовый поставщик"], ["service", "Сервисный центр"]].map(([id, title]) => `<option value="${id}" ${state.regRole === id ? "selected" : ""}>${title}</option>`).join("")}
            </select>
          </label>
          ${state.maxTicket ? "" : `<p class="muted">Этот профиль останется в текущем браузере.</p>`}
          <div class="choice">
            <button class="btn" id="regPro">Создать профиль</button>
            <button class="btn ghost" id="backEntry">Назад</button>
          </div>
        </div>`;
    }
  }
  return marketHome();
}

function marketHome(home = state.home) {
  const newest = home.newest || [];
  const privateAccount = state.me?.user?.accountType === "seller";
  return `
    ${newHero()}
    <section class="home-board" aria-label="Продать технику или найти свою">
      <div class="section-head"><h2>Биржа</h2><button class="text-btn" id="guestBuy">Все лоты ${icon("next")}</button></div>
      ${searchBar(true)}
      <div class="home-sell">
        <button id="entrySeller">${icon("add")}Продать технику</button>
        <button ${privateAccount ? 'data-view="shelves"' : 'id="entryPro"'}>${icon("store")}${state.me ? privateAccount ? "Витрины" : "Моя витрина" : "Для бизнеса"}</button>
      </div>
    </section>
    ${Club.doors(home)}
    <div class="club-contacts">
      <a target="_blank" rel="noopener noreferrer" href="${esc(MarketMotors.invite)}">${icon("chats")}Общий чат</a>
      <button data-view="ask">${icon("profile")}Владельцу</button>
    </div>
    ${channelStrip()}
    <section>
      <div class="section-head"><h2>Категории на бирже</h2><button class="text-btn" id="allCats" aria-expanded="false" aria-controls="categories">Все ${icon("next")}</button></div>
      <div class="categories" id="categories">${CATS.map(([id, title, img]) => `<button data-catgo="${id}"><img loading="lazy" src="${esc(img)}" alt=""/><span>${title}</span></button>`).join("")}</div>
    </section>
    <section>
      <div class="section-head"><h2>${newest.length ? "Свежие объявления" : "Примеры карточек"}</h2><button class="text-btn" data-view="buy">На биржу ${icon("next")}</button></div>
      ${newest.length ? lotCards(newest.slice(0,4)) : `<p class="muted hint">На бирже пока нет товаров. Ниже показаны образцы оформления.</p>${lotCards(home.examples?.slice(0,2))}`}
    </section>
    <section class="card menu">
      <button data-view="shelves">${icon("profile")}<span><b>Витрины продавцов</b><small>Товары магазинов и скупщиков</small></span>${icon("next")}</button>
      <button data-view="trade">${icon("tag")}<span><b>Опт, выкуп и аукционы</b><small>Партии, обмен и торг</small></span>${icon("next")}</button>
      <button id="scanQr">${icon("qr")}<span><b>Сканировать QR-код</b><small>Открыть ссылку в MAX</small></span>${icon("next")}</button>
      <button data-view="chats">${icon("chats")}<span><b>Чаты и сообщества</b><small>Обсуждения по товарам и городам</small></span>${icon("next")}</button>
    </section>
    <details class="card"><summary>Как проходит сделка</summary><ol class="deal-steps">
      <li>Продавец добавляет фото, описание и цену.</li>
      <li>Покупатель предлагает цену. Продавец решает, кому открыть телефон.</li>
      <li>Стороны рассчитываются напрямую и подтверждают передачу товара.</li>
    </ol></details>
    <footer><button class="text-btn" id="shareMarket">${icon("share")} Поделиться в MAX</button>
    <a href="/legal">Правила и персональные данные</a>
    ${uiVersion ? `<small class="muted">MARKET PRO · версия ${esc(uiVersion)}</small>` : ""}</footer>`;
}

function retailPrice(item) {
  if (!item) return "Цена уточняется";
  if (item.stale) return "Цена на проверке";
  if (item.askPrice || !item.retailPrice) return "Цену уточняйте";
  return `${Number(item.retailPrice).toLocaleString("ru-RU")} ₽`;
}

function optionList(values, current, emptyLabel) {
  return `<option value="">${emptyLabel}</option>${(values || []).map((value) => `<option value="${esc(value)}" ${current === value ? "selected" : ""}>${esc(value)}</option>`).join("")}`;
}

function retailOrderView() {
  const item = state.retailItem?.item;
  const saved = JSON.parse(localStorage.getItem("mp_retail_customer") || "{}");
  if (!item) return `<div class="card"><p>Товар не найден.</p></div>`;
  return `
    <div class="card">
      <button class="text-btn" data-view="retailItem">${icon("back")}К товару</button><h2>Заказ</h2>
      <p>${esc(item.title)} · ${esc(retailPrice(item))}</p>
      <label class="field">Имя<input id="ordName" autocomplete="name" value="${esc(saved.name || state.me?.name || "")}"/></label>
      <label class="field">Телефон<input id="ordPhone" type="tel" autocomplete="tel" value="${esc(saved.phone || "")}"/></label>
      <button class="btn ghost" id="maxPhoneOrder" type="button">Взять телефон из MAX</button>
      <label class="field">Город<input id="ordCity" value="${esc(saved.city || "Калуга")}"/></label>
      <label class="field">Получение
        <select id="ordGet"><option value="pickup">Получение в Калуге после подтверждения</option><option value="ask">Уточнить способ</option></select>
      </label>
      <label class="field">Комментарий<textarea id="ordComment"></textarea></label>
      <label class="check"><input id="ordConsent" type="checkbox"/> Согласен на обработку персональных данных</label>
      ${item.stale || item.askPrice ? `<label class="check"><input id="ordRecheck" type="checkbox"/> Понимаю, что цену и наличие проверят перед подтверждением</label>` : ""}
      <button class="btn" id="ordSend">Отправить заказ</button>
      <p class="muted">Предоплата за неподтверждённый товар не принимается.</p>
    </div>`;
}

async function retailOrdersView() {
  if(state.session){
    const result=await api("/api/yapay/orders");
    if(result.ok && result.orders.length){
      const guestIds=JSON.parse(localStorage.getItem("mp_retail_orders")||"[]").filter(x=>!result.orders.some(y=>y.id===x));
      return '<div class="card"><h2>Мои заказы</h2>'+result.orders.map(MarketSubscription.retailRow).join("")+
        guestIds.map(id=>'<p>Заявка на устройстве · '+esc(id)+'</p>').join("")+
        '<button class="btn" data-view="retail">К каталогу</button></div>';
    }
  }
  const ids = JSON.parse(localStorage.getItem("mp_retail_orders") || "[]");
  return `<div class="card"><h2>Мои заказы</h2>${ids.map((id) => `<p data-myorder="${esc(id)}">${esc(id)}</p>`).join("") || "<p class='muted'>Заказов пока нет.</p>"}<button class="btn" data-view="retail">К каталогу</button></div>`;
}

async function retailCompareView() {
  const ids = state.retail.compare || [];
  const variants = await Promise.all(ids.map(id => api(`/api/retail/item?id=${encodeURIComponent(id)}`)));
  const items = variants.map(v=>v.item).filter(Boolean);
  return `<div class="detail-tools"><button class="text-btn" data-view="retail">${icon("back")}К каталогу</button>
    ${ids.length?'<button class="text-btn" id="clearCompare">Очистить</button>':""}</div>
    <h2>Сравнение · ${items.length} из 4</h2>
    ${items.map(item => `<article class="card">
      <h3>${esc(MarketPrices.title(item))}</h3>
      <strong>${esc(retailPrice(item))}</strong>
      <p class="muted">${esc([item.storage,item.color,item.sim,item.stale?"Наличие уточняется":item.stockLabel].filter(Boolean).join(" · "))}</p>
      <div class="row"><button class="btn" data-retail="${esc(item.id)}">Открыть</button><button class="btn ghost" data-removecompare="${esc(item.id)}">Убрать</button></div>
    </article>`).join("") || "<p class='muted'>Нажмите «Сравнить» в карточках товаров, которые хотите сопоставить.</p>"}`;
}

function chipRow(items, current, attr) {
  return `<div class="chips">${items.map((item) => `<button type="button" class="btn ghost ${current === item ? "ok" : ""}" ${attr}="${esc(item)}">${esc(item)}</button>`).join("")}</div>`;
}

function priceGuideCard() {
  const guide = state.priceGuide;
  if (!guide) return "";
  if (!guide.count) return `<div class="card guide-card"><h3>Цены на бирже</h3><p class="muted">${esc(guide.message)}</p></div>`;
  const priceLine = guide.count === 1
    ? money(guide.minPrice)
    : guide.minPrice === guide.maxPrice
      ? money(guide.minPrice)
      : `${money(guide.minPrice)} – ${money(guide.maxPrice)}`;
  const caption = guide.count === 1
    ? "Похожее объявление сейчас"
    : guide.minPrice === guide.maxPrice
      ? "Похожие объявления сейчас"
      : `Обычная цена ${money(guide.medianPrice)}`;
  const more = guide.count > guide.samples.length ? `<p class="muted">Показаны ${guide.samples.length} из ${guide.count}.</p>` : "";
  return `<div class="card guide-card">
    <h3>Похожие объявления сейчас</h3>
    <p class="guide-price">${priceLine}</p>
    <p class="muted">${caption}. Цену ставите вы, площадка её не назначает.</p>
    ${guide.samples.map((item) => `<div class="guide-sample"><span><b>${esc(item.title)}</b><i>${esc(item.city || "город не указан")}</i></span><strong>${money(item.price)}</strong></div>`).join("")}
    ${more}
  </div>`;
}

function draftPreview() {
  const price = readFormPrice(state.draftPrice,!!state.motor);
  const title = (state.motor?[state.motor.make,state.motor.model,state.motor.year,state.draftText.trim(),state.motor.article].filter(Boolean).join(" "):state.draftText.trim()) || "Модель появится здесь";
  const photo = state.draftPhotos[0] || (state.motor?"/assets/motors.jpg":"/assets/sell-vivid.jpg");
  return `<div class="card draft-preview" id="draftPreview">
    <p class="eyebrow">Так увидят покупатели</p>
    <div class="draft-preview-row">
      <img src="${esc(photoSrc(photo))}" alt=""/>
      <div>
        <strong>${price ? money(price) : "Цена не указана"}</strong>
        <b>${esc(title)}</b>
        <span>${esc(state.draftCondition || "состояние не указано")} · ${esc(state.draftKit || "комплект не указан")}</span>
      </div>
    </div>
  </div>`;
}

function guestGateView() {
  return `
    <div class="card">
      <p class="eyebrow">Профиль</p>
      <h3>Сохраните профиль в MAX</h3>
      <p>Товары и цены открыты всем. В личном профиле доступны избранное, объявления и сделки. Для магазина или скупки есть бизнес-профиль.</p>
      <p class="muted">${esc(MarketSubscription.plansText(state.plans))}</p>
      <div class="choice">
        <button class="btn" id="guestBuy">Смотреть биржу</button>
        <button class="btn ghost" id="entrySeller" data-personal="1">Личный профиль</button>
        <button class="btn ghost" id="entryPro">Открыть профиль PRO</button>
      </div>
    </div>
    <div class="card steps-card">
      <h3>Что можно сделать сейчас</h3>
      <p class="muted">Биржу можно смотреть без анкеты. Чтобы выложить вещь, достаточно имени и города.</p>
    </div>`;
}

let draftRevision = 0;
function invalidateDraft() {
  draftRevision++;
  if (state.drafts.length) {
    notice("");
    document.getElementById("draftMessage")?.remove();
  }
  state.drafts = [];
  state.priceGuide = null;
  const checked = document.getElementById("checkedDraft");
  if (checked) {
    checked.hidden = true;
    checked.replaceChildren();
  }
}

function refreshDraftPreview() {
  const box = document.getElementById("draftPreview");
  if (!box) return;
  rememberDraftForm();
  invalidateDraft();
  box.outerHTML = draftPreview();
}

function draftThumbs() {
  return state.draftPhotos.map((src, i) => `<div class="thumb"><img src="${esc(src)}" alt=""/><button type="button" aria-label="Удалить фото ${i+1}" data-rmphoto="${i}">×</button></div>`).join("");
}

function updatePhotos() {
  const input = document.getElementById("lotPhoto");
  if (!input) return;
  input.disabled = state.photoBusy;
  document.getElementById("photoStatus").textContent = state.photoNote;
  document.getElementById("draftThumbs").innerHTML = draftThumbs();
  document.getElementById("draftPreview").outerHTML = draftPreview();
}

function motorForm() {
  const m=state.motor;
  if (!m)return '<button type="button" class="text-btn" data-motorsell="1">Продаю авто или запчасть</button>';
  const fields=[
    ["city","Город","Калуга",50],["make","Марка","Kia",42],["model","Модель","Rio",52],
    ["year","Год выпуска","2018",4],["km","Пробег, км","85000",7],
    ["article","Номер детали / OEM","Укажите артикул",35],["spec","Модификация, сторона или размер","1.6 AT, левая / R16",72],
    ["prefix","Первые 8 знаков VIN, по желанию","Только 8 знаков",8]
  ];
  return `<button type="button" class="text-btn" id="motorSwitch">Обычное объявление</button>
    <p class="muted">Для автомобиля укажите марку, модель и год. Для деталей добавьте артикул и применимость. Скройте номера, VIN и документы на фото.</p>
    <div class="motor-fields">
    <label class="field mf-wide">Раздел<select data-motor="kind">${MarketMotors.options(MarketMotors.types,m.kind)}</select></label>
    ${fields.map(([k,label,ph,n])=>`<label class="field ${["prefix","spec"].includes(k)?"mf-wide":""}">${label}<input data-motor="${k}" placeholder="${ph}" autocomplete="off" ${["year","km"].includes(k)?'inputmode="numeric"':""} maxlength="${n}" value="${esc(m[k])}"></label>`).join("")}</div>`;
}
function motorStart(){
  state.motor ||= {kind:MarketMotors.category(),city:state.me?.user?.city||"Калуга"};
  invalidateDraft();
  state.joinProfile=false;
  state.afterQuestion=false;
  return navigate("add");
}
async function questionView(){
  const title=state.me?.manage?"Вопросы клиентов":"Вопрос владельцу";
  const header=`<div class="detail-tools"><button class="text-btn" data-view="chats">${icon("back")}Чаты</button><button class="text-btn" data-view="ask">Обновить</button></div><h1>${title}</h1>`;
  if(!state.me)return header+`<div class="card"><p>Здесь можно задать личный вопрос об украшении, технике или автомобиле. Сообщение не попадёт на биржу или в группу.</p>
  ${state.maxTicket?'<button class="btn" id="askRegister">Создать профиль в MAX</button>':`<a class="btn" href="${MarketMotors.bot}ask">Войти через MAX</a>`}</div>`;
  const r=await api("/api/questions");
  if(!r.ok)return header+`<div class="card">${esc(r.message||"Откройте приложение из MAX.")}</div>`;
  const intro=r.owner?"":`<section class="card"><label class="field">Тема<select id="askTopic"><option value="jewelry">Ювелирные изделия</option><option value="electronics">Техника</option><option value="vehicle">Авто и запчасти</option><option value="other">Другой вопрос</option></select></label>
  <label class="field">Ваш вопрос<textarea id="askText" rows="4" maxlength="450" placeholder="Например, как проходит оценка кольца, если проба плохо видна?"></textarea></label>
  <p class="muted">Ответ появится здесь. Не указывайте контакты, адреса, реквизиты или данные документов.</p>
  <label class="check"><input type="checkbox" id="askConsent">Передать вопрос владельцу MARKET PRO для ответа в личном кабинете</label>
  <button class="btn" data-question="new">Отправить владельцу</button></section>`;
  return header+intro+`<section><h2>${r.owner?"Обращения":"Мои обращения"}</h2>${r.items.map(item=>`<article class="card"><b>${esc(item.topic)}</b> · ${new Date(item.at).toLocaleDateString("ru-RU")}<p class="mw-question">${esc(item.text)}</p>${item.reply?`<b>Ответ владельца</b><p class="mw-question">${esc(item.reply)}</p>`:r.owner?`<label class="field">Личный ответ<textarea id="respond_${esc(item.id)}" maxlength="450"></textarea></label><button class="btn" data-question="${esc(item.id)}">Ответить</button>`:'<small>Ожидает ответа</small>'}</article>`).join("")||'<p class="muted">Пока нет обращений.</p>'}</section>`;
}
async function sendQuestion(id){
  const field=k=>document.getElementById(k);
  const input=id==="new"?{topic:field("askTopic").value,text:field("askText").value,consent:field("askConsent").checked}:{id,text:field("respond_"+id).value};
  if(!input.text.trim())return toast("Напишите сообщение");
  if(id==="new"&&!input.consent)return toast("Подтвердите отправку владельцу");
  const result=await api("/api/questions",{method:"POST",body:JSON.stringify(input)});
  if(!result.ok)return toast(result.message||"Вопрос не отправлен");
  if (state.view==="ask")await render();
  toast(id==="new"?"Вопрос передан владельцу":"Ответ отправлен");
}

function addView() {
  const drafts = state.drafts
    .map((d) => `<div class="card draft-card"><p class="eyebrow">Проверьте карточку</p><b>${esc(d.title || d.raw || "Черновик")}</b><div class="price">${d.price ? money(d.price) : "Цена не указана"}</div><div class="draft-facts"><span>${esc(d.condition || "состояние не указано")}</span><span>${esc(d.defects || "дефекты не указаны")}</span><span>${esc(d.kit || "комплект не указан")}</span><span>фото: ${(d.photos || state.draftPhotos).length}</span></div><p class="${d.missing?.length ? "muted" : "draft-ready"}">${d.missing?.length ? "Уточнить: " + esc(d.missing.join(", ")) : "Можно публиковать"}</p></div>`)
    .join("");
  const photoCount = state.draftPhotos.length;
  return `
    ${state.notice ? `<p class="notice" id="draftMessage">${esc(state.notice)}</p>` : ""}
    <div class="card">
      <h1>${state.quick?"Быстрые торги":state.motor?"Авто и запчасти":"Новое объявление"}</h1>
      ${motorForm()}
      ${Club.saleFields()}
      <p class="muted">Публикация бесплатная. Телефон скрыт.</p>
      ${draftPreview()}
      <div class="field photo-pick"><b>Шаг 1. Фото</b>
        <p class="muted">${state.motor?"От 1 до 5 фото. Покажите общий вид, маркировку детали и дефекты.":"От 1 до 5 фото: экран, корпус и дефект, если он есть."}</p>
        <label class="btn ghost file-btn">${icon("camera")} Выбрать фото<input id="lotPhoto" ${state.photoBusy ? "disabled" : ""} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/*" multiple/></label>
        <p class="muted" role="status" id="photoStatus">${esc(state.photoBusy ? "Загружаю фото…" : state.photoNote || (photoCount ? `Фото добавлено: ${photoCount} из 5.` : "Фото ещё не выбраны."))}</p>
        <div class="thumbs" id="draftThumbs">${draftThumbs()}</div>
      </div>
      <label class="field"><b>Шаг 2. Модель и описание</b><textarea id="lotText" rows="3" maxlength="${state.motor?500:1600}" placeholder="${state.motor?"Что продаёте, состояние и особенности":"iPhone 15 Pro Max 256 ГБ, Калуга"}">${esc(state.draftText)}</textarea></label>
      <label class="field"><b>Шаг 3. ${state.quick?'Стартовая':'Ваша'} цена, ₽</b><input id="lotPrice" inputmode="numeric" placeholder="35000" value="${esc(state.draftPrice)}"/></label>
      <div class="field"><b>Шаг 4. Состояние</b>
        ${chipRow(["новое", "как новое", "хорошее", "есть следы", "на запчасти"], state.draftCondition, "data-condition")}
      </div>
      <div class="field"><b>Дефекты</b>
        ${chipRow(state.motor?["дефектов нет","царапины","требует ремонта","после ДТП"]:["дефектов нет", "царапины", "трещина экрана", "не включается"], state.draftDefects, "data-defect")}
      </div>
      <div class="field"><b>Комплект</b>
        ${chipRow(state.motor?["одна деталь","комплект","с крепежом","без крепежа"]:["только устройство", "коробка и зарядка", "полный комплект"], state.draftKit, "data-kit")}
      </div>
      <details class="more-actions">
        <summary>Уточнить своими словами</summary>
        <label class="field">Состояние<input id="lotCondition" placeholder="или напишите своё состояние" value="${esc(state.draftCondition)}"/></label>
        <label class="field">Дефекты<input id="lotDefects" placeholder="дефектов нет" value="${esc(state.draftDefects)}"/></label>
        <label class="field">Комплект<input id="lotKit" placeholder="что отдаёте вместе с техникой" value="${esc(state.draftKit)}"/></label>
      </details>
      <div class="row">
        <button class="btn" id="draftBtn">Проверить объявление</button>
        <button class="btn ghost" id="voiceBtn">Сказать голосом</button>
        ${state.motor||state.quick?"":'<button class="btn ghost" id="bulkBtn">Список или CSV</button>'}
      </div>
    </div>
    <div id="checkedDraft" ${drafts ? "" : "hidden"}>${drafts}
    ${priceGuideCard()}
    ${state.drafts.length ? `<button class="btn" id="pubBtn">${state.quick?"Начать торги на 5 минут":"Опубликовать на бирже"}</button><p class="muted">После публикации покупатели смогут предложить цену. Телефон останется скрытым.</p>` : ""}</div>`;
}

function buyView(exchange) {
  const f = state.filters;
  const category = CATS.find(([id]) => id === f.category)?.[1];
  const selected = [f.city, category, f.minPrice && `от ${Number(f.minPrice).toLocaleString("ru-RU")} ₽`, f.maxPrice && `до ${Number(f.maxPrice).toLocaleString("ru-RU")} ₽`,
    f.inStock && "В наличии", f.urgent && "Срочные"].filter(Boolean);
  const filtered = Boolean(f.q || selected.length);
  const items = exchange.slice();
  const sort = state.section === "new" ? state.newSort : state.sort;
  if (sort !== "recent") {
    const sign = sort === "low" ? 1 : -1;
    items.sort((a,b) => {
      if (state.section === "new") {
        const pricedA = Number(a.price) > 0, pricedB = Number(b.price) > 0;
        if (!pricedA || !pricedB) return Number(pricedB) - Number(pricedA);
      }
      return (a.price - b.price) * sign;
    });
  }
  return `
    ${state.notice ? `<p class="notice">${esc(state.notice)}</p>` : ""}
    ${marketDoors("buy")}
    ${MarketMotors.portal()}
    <div class="section-head"><h1>Биржа <small>${items.length}</small></h1>
      <label class="sort">${icon("sort")}<select id="sort" aria-label="Сортировка">${[["recent","Сначала новые"],["low","Сначала дешевле"],["high","Сначала дороже"]].map(([key,title]) => `<option value="${key}" ${key === sort ? "selected" : ""}>${title}</option>`).join("")}</select></label>
    </div>
    ${searchBar()}
    <div class="sections exchange-sections" role="group" aria-label="Разделы биржи">
      ${[["","Все"],["used","Б/у"],["new","Новые"],["wholesale","Опт"],["urgentBuy","Срочные"]].map(([key,title]) => `<button aria-pressed="${key===state.section}" data-section="${key}">${title}</button>`).join("")}
      <button data-view="auctions">Аукционы</button>
    </div>
    <div class="card" id="filters" ${state.filterOpen ? "" : "hidden"}>
      <div class="filter-grid">
        <label class="field">Город<input id="fCity" form="exchangeForm" placeholder="Все города" value="${esc(f.city)}"/></label>
        <label class="field">Категория<select id="fCat" form="exchangeForm"><option value="">Все</option>${CATS.map(([id,title]) => `<option value="${id}" ${f.category === id ? "selected" : ""}>${title}</option>`).join("")}</select></label>
        <label class="field">Цена от, ₽<input id="fMin" form="exchangeForm" inputmode="numeric" placeholder="0" value="${esc(f.minPrice)}"/></label>
        <label class="field">Цена до, ₽<input id="fMax" form="exchangeForm" inputmode="numeric" placeholder="Любая" value="${esc(f.maxPrice)}"/></label>
      </div>
      <div class="chips">
        <label><input id="fStock" type="checkbox" ${f.inStock ? "checked" : ""}/>В наличии</label>
        <label><input id="fUrgent" type="checkbox" ${f.urgent ? "checked" : ""}/>Срочные</label>
      </div>
      <p class="error" id="filterError" role="alert" hidden></p>
      <div class="row"><button class="btn" type="submit" form="exchangeForm">Применить</button><button class="btn ghost" data-reset>Сбросить</button></div>
    </div>
    ${filtered ? `<div class="summary"><span>${selected.length ? selected.map(esc).join(" · ") : "Поиск по запросу"}</span><button class="text-btn" data-reset>Сбросить ${icon("close")}</button></div>` : ""}
    ${items.length ? lotCards(items) : emptyLotsCard(filtered)}`;
}

function emptyLotsCard(filtered) {
  const section = state.section;
  if (!filtered && (section === "used" || section === "new")) {
    return `<section class="card empty">${icon("tag")}<h2>${section === "used" ? "Объявлений б/у пока нет" : "Новых товаров на бирже пока нет"}</h2>
      <p class="muted">${section === "used" ? "Разместите свою технику бесплатно или посмотрите все предложения." : "Посмотрите отдельный каталог новой техники."}</p>
      <div class="choice">${section === "used" ? '<button class="btn" id="entrySeller">Продать технику</button>' : '<button class="btn" data-view="retail">Открыть каталог</button>'}
      <button class="btn ghost" data-reset>Все объявления</button></div></section>`;
  }
  if (filtered || section) {
    const title = filtered ? "Ничего не найдено" : section === "wholesale" ? "Оптовых партий пока нет" : "Срочных объявлений пока нет";
    return `<section class="card empty">${icon("search")}<h2>${title}</h2>
      <p class="muted">${filtered ? "Измените запрос или уберите фильтры." : "Посмотрите другие предложения на бирже."}</p>
      <button class="btn" data-reset>Все объявления</button></section>`;
  }
  return `<section class="card empty">${icon("tag")}<h2>Биржа только открывается</h2><p class="muted">Добавьте фото, укажите состояние и цену. Публикация бесплатная.</p>
    <div class="choice"><button class="btn" id="entrySeller">Выложить первую вещь</button><button class="btn ghost" data-view="retail">Новая техника в Калуге</button></div></section>`;
}

function startSearch(category = "", open = false) {
  state.filters = { ...blankFilters(), q: document.getElementById("homeQ")?.value.trim() || "", category };
  state.filterOpen = open;
  state.section = "";
  state.entry = "";
  state.notice = "";
  state.view = "buy";
  return render();
}

function applyFilters(section = state.section) {
  const input = id => document.getElementById(id);
  const amount = id => input(id).value.replace(/\s+/g, "");
  const minPrice = amount("fMin"), maxPrice = amount("fMax");
  if (![minPrice, maxPrice].every(value => /^\d{0,12}$/.test(value)) || (maxPrice && +minPrice > +maxPrice)) {
    const error = input("filterError");
    error.textContent = "Укажите цены целыми числами. Цена «от» не должна превышать цену «до».";
    error.hidden = false;
    input("filters").hidden = false;
    state.filterOpen = true;
    input("openFilters").setAttribute("aria-expanded", "true");
    input("fMin").focus();
    return;
  }
  state.filters = {
    ...state.filters, q: input("q").value.trim(), city: input("fCity").value.trim(), category: input("fCat").value,
    minPrice, maxPrice, inStock: input("fStock").checked ? "1" : "", urgent: input("fUrgent").checked ? "1" : "",
  };
  state.section = section;
  state.filterOpen = false;
  return render();
}

async function lotView() {
  const data = await api(`/api/listing/${encodeURIComponent(state.listingId)}`);
  if (!data.ok) return `<div class="card empty"><h2>Объявление недоступно</h2><button class="btn" id="backLot">Вернуться</button></div>`;
  const lot = data.listing;
  if (state.view==="lot" && String(state.listingId)===String(lot.number)) state.listingId=lot.id;
  const id = esc(lot.id);
  const buyer = !lot.example && !lot.own;
  const locked = buyer && lot.professionalLocked;
  const pro = state.me && state.me.user.accountType !== "seller" && (state.me.tariff?.trial || ["PRO","BUSINESS","PREMIUM"].includes(state.me.tariff?.code));
  const available = lot.status === "exchange";
  const [auctions, mine] = await Promise.all([
    lot.example ? {} : api("/api/auctions"),
    buyer && state.me && !locked ? api("/api/mine") : {},
  ]);
  const auction = auctions.items?.find(item => item.listingId === lot.id && item.status === "open");
  const myLots = (mine.listings || []).filter(item => item.id !== lot.id && item.status === "exchange");
  const facts = [["Состояние",showCondition(lot.condition)],["Дефекты",lot.defects],["Комплект",lot.kit],
    ["Память",lot.storageGb && `${lot.storageGb} ГБ`],["Аккумулятор",lot.battery],["Доставка",lot.delivery]];
  const offers = (lot.offers || []).slice().sort((a,b)=>b.price-a.price).map(offer => `<div class="offer"><b>${money(offer.price)}</b>
    ${lot.own ? `<div class="row">${available ? `<details class="club-pick"><summary>Выбрать покупателя</summary><p>Бронь на 30 минут. Торги завершатся. Расчёт напрямую.</p><button class="btn" data-accept="${esc(offer.id)}">Бронь за ${money(offer.price)}</button></details>` : ""}
      <button class="btn ghost" data-share="${esc(offer.userId)}">Открыть телефон</button></div>` : ""}</div>`).join("");
  const matches = (data.matches || []).map(b => `<label class="check"><input type="checkbox" data-buyer="${esc(b.id)}"/>${esc(b.name)} · ${esc(b.city || "")}</label>`).join("");
  return `
    <div class="detail-tools">
      <button class="text-btn" id="backLot">${icon("back")}Назад</button>
      ${state.me && buyer ? favoriteButton(lot.id) : ""}
      ${!lot.example && ["reserved","exchange"].includes(lot.status) ? `<button class="icon-btn" data-sharelot="${id}" aria-label="Поделиться объявлением">${icon("share")}</button>` : ""}
    </div>
    ${state.notice ? `<p class="notice">${esc(state.notice)}</p>` : ""}
    <article class="card lot">
      ${gallery(lot.photos)}
      <div class="section-head">
        <div class="price">${money(lot.price)}</div>
        ${lot.example || !available || lot.urgent ? `<span class="pill">${lot.example ? "Пример" : available ? "Срочно" : lot.status === "reserved" ? "Бронь" : lot.status === "sold" ? "Продано" : "Снято"}</span>` : ""}
      </div>
      <h1>${esc(lot.title)}</h1>
      ${lot.motor?`<p data-vehicle-card>${MarketMotors.detail(lot.motor)}</p><p class="mw-question">${esc(lot.description)}</p>`:""}
      ${auction?Club.bid(auction):""}
      <p class="location">${icon("pin")}${esc(lot.city || "Город не указан")} · ${esc(showCondition(lot.condition) || "Состояние не указано")}</p>
      ${lot.example ? `<p class="notice">Это образец объявления. Товар не продаётся.</p><button class="btn full" id="entrySeller">Создать своё объявление</button>` :
        lot.own ? `<p class="notice">Ваше объявление. Телефон можно открыть выбранному покупателю в списке предложений.</p>` :
        !state.me ? `<button class="btn full" id="joinLot" data-kind="${esc(lot.sellerKind)}">${locked && lot.sellerKind === "pro" ? "Открыть профиль PRO" : "Войти для связи с продавцом"}</button>` :
        locked ? `<p class="notice">Чат, предложения и бронь на этой витрине доступны с PRO.</p><button class="btn" data-view="pro">Условия PRO</button>` :
        `<div class="row lot-actions">
          <button class="btn" data-chat="${id}">${icon("chats")}Написать</button>
          ${available && !auction && pro ? `<button class="btn ghost" id="toggleOffer" aria-expanded="false">Своя цена</button>` : ""}
        </div>
        ${available && !auction && pro ? `<form id="offerForm" class="inline-form" hidden>
          <label class="field">Ваша цена, ₽<input inputmode="numeric" id="offerPrice" required placeholder="${esc(lot.price)}"/></label>
          <button class="btn" type="submit">Предложить</button></form>` : ""}
        ${available && !auction ? `<details class="more-actions"><summary>Забронировать</summary><p class="muted">Бронь действует 30 минут. Расчёт с продавцом напрямую.</p><button class="btn" data-reserve="${id}">Подтвердить бронь</button></details>` : ""}`}
      ${buyer ? `<p class="privacy">${icon("shield")}${lot.phoneHidden ? "Телефон скрыт до согласия продавца" : esc(lot.phone || "Телефон не указан")}</p>` : ""}
      <dl>${facts.filter(([,value],i) => i < 3 || value).map(([label,value]) => `<div><dt>${label}</dt><dd>${esc(value || "Не указано")}</dd></div>`).join("")}</dl>
      ${lot.shopSlug && !lot.own && lot.sellerKind === "pro" ? `<button class="text-btn" data-shelf="${esc(lot.shopSlug)}">${icon("store")}${esc(lot.sellerName)} ${icon("next")}</button>` : ""}
      ${!lot.example ? `<details class="more-actions">
        <summary>Ещё действия</summary>
        <div class="row">
          ${buyer && state.me ? `<button class="btn ghost" data-watch="${id}">Следить за ценой</button><button class="btn ghost" data-complain="${id}">Жалоба</button>` : ""}
          <button class="btn ghost" data-desc="${id}">Описание</button>
          <button class="btn ghost" data-similar="${id}">Похожие</button>
          ${lot.own && available ? Club.lotTools(lot,auction) : ""}
        </div>
      </details>` : ""}
    </article>
    ${myLots.length && available && !auction ? `<div class="card"><h3>Предложить обмен</h3>
      <label class="field">Ваш товар<select id="exMine">${myLots.map(item => `<option value="${esc(item.id)}">${esc(item.title)} · ${money(item.price)}</option>`).join("")}</select></label>
      <button class="btn" data-exoffer="${id}">Предложить обмен</button>
    </div>` : ""}
    ${lot.own || offers ? `<div class="card"><h3>${lot.own ? "Предложения" : "Мои предложения"}</h3>${offers || "<p class='muted'>Пока нет предложений</p>"}</div>` : ""}
    ${matches && available ? `<div class="card"><h3>Отправить заявку скупщикам</h3>${matches}<button class="btn" id="sendReq">Отправить с моего согласия</button></div>` : ""}`;
}

async function shelvesView() {
  const params = new URLSearchParams();
  if (state.filters.city) params.set("city", state.filters.city);
  const data = await api(`/api/shops?${params}`);
  const cards = (data.shops || []).map((shop) => `
    <article class="card shelf">
      <div class="shelf-top">
        <div>
          <h3>${esc(shop.title)}</h3>
          <p class="muted">${esc(ROLE_TITLE[shop.role] || "Перекуп")} · ${esc(shop.city || "город не указан")} · ${shop.listingCount} на полке</p>
        </div>
        <button class="btn" data-shelf="${esc(shop.slug)}">Открыть полку</button>
      </div>
      <div class="shelf-lots">${(shop.preview || []).map((lot) => `<button class="shelf-lot" data-open="${esc(lot.id)}"><b>${esc(lot.title)}</b><span>${esc(lot.price)} ₽</span></button>`).join("") || "<p class='muted'>На полке пока пусто</p>"}</div>
    </article>`).join("");
  return `
    <section class="hero photo">
      <img src="/assets/shelf-vivid.jpg" alt=""/>
      <div class="hero-copy">
        <p class="eyebrow">Витрины</p>
        <h1>Полки перекупов</h1>
        <p>У каждого скупщика и магазина своя витрина. Здесь можно выбрать полку и открыть товар.</p>
      </div>
    </section>
    <div class="card">
      <label class="field">Город<input id="shelfCity" placeholder="Калуга" value="${esc(state.filters.city)}"/></label>
      <button class="btn" id="shelfSearch">Найти полки</button>
    </div>
    <div class="grid">${cards || `<div class="card empty"><h3>Полок пока нет</h3><p class="muted">Полка появится, когда перекуп создаст профиль.</p><button class="btn" id="entryPro">Открыть свою полку</button></div>`}</div>`;
}

async function publicShopView() {
  const shop = await api(`/api/shop/${encodeURIComponent(state.shopSlug)}`);
  if (!shop.ok) return `<p class="notice">${esc(shop.message || "Полка не найдена")}</p>`;
  const lots = lotCards(shop.listings);
  return `
    <div class="card">
      <h3>${esc(shop.shop?.title || "Полка")}</h3>
      <p class="muted">${esc(ROLE_TITLE[shop.shop?.role] || "Перекуп")} · ${esc(shop.shop?.city || "")} · рейтинг ${esc(shop.shop?.rating || 0)} · сделки ${esc(shop.shop?.confirmedDeals || 0)}</p>
      <p class="muted">${esc(shop.shop?.delivery || "Условия доставки продавец не указал.")}</p>
      ${shop.shop?.stockWarning ? `<p class="notice">${esc(shop.shop.stockWarning)}</p>` : ""}
      <div class="row">
        <button class="btn ghost" data-view="shelves">Все полки</button>
        ${state.me && !shop.shop?.own ? `<button class="btn" data-follow="${esc(shop.shop?.slug)}">${shop.shop?.following ? "Отписаться" : "Подписаться"}</button>` : ""}
        <button class="btn ghost" data-copy="${esc(`https://max.ru/id402810962699_bot?startapp=shop_${shop.shop?.slug || ""}`)}">Поделиться витриной</button>
      </div>
    </div>
    ${lots || "<div class='card'><p class='muted'>На этой полке пока нет товаров.</p></div>"}`;
}

async function shopView() {
  if (!state.me) return homeView();
  const shop = await api(`/api/shop/${state.me.shop.slug}`);
  const mine = await api("/api/mine");
  const lots = (shop.listings || []).map((lot) => `<div class="card"><b>${esc(lot.title)}</b><div class="price">${esc(lot.price)} ₽</div><button class="btn ghost" data-open="${lot.id}">Открыть</button></div>`).join("");
  const myLots = (mine.listings || []).map((l) => `<p>${esc(l.title)} · ${esc(l.price)} ₽ · ${esc(l.status)} <button class="btn ghost" data-open="${l.id}">Предложения</button> <button class="btn ghost" data-sold="${l.id}">Продано</button> ${l.status === "sold" || l.status === "hidden" ? `<button class="btn ghost" data-restore="${l.id}">Вернуть на витрину</button>` : ""} <button class="btn ghost" data-refresh="${l.id}">Актуально</button></p>`).join("");
  return `
    <section class="hero premium">
      <div class="hero-copy"><p class="eyebrow">Моя витрина</p><h1>${esc(shop.shop?.title || "Моя полка")}</h1><p>${esc(shop.shop?.city || "")}. Это ваша витрина для покупателей и других перекупов.</p></div>
    </section>
    <div class="grid">${lots || "<div class='card'><p class='muted'>Опубликуйте первый товар на полку.</p></div>"}</div>
    <div class="card"><h3>Мои товары и история</h3>
      <button class="btn" data-view="add">Выложить товар с 1–5 фото</button>
      ${myLots || "<p class='muted'>Пусто</p>"}</div>
    <div class="card">
      <h3>Импорт остатков</h3>
      <p class="muted">CSV или Excel. Сначала предпросмотр, публикация только после подтверждения. Закупочные цены в витрину не попадают.</p>
      <label class="field">Таблица<textarea id="importText" rows="4" placeholder="title,price,city,condition"></textarea></label>
      <button class="btn" id="importPreview">Предпросмотр</button>
      <div id="importBox" class="muted"></div>
    </div>
    <div class="card">
      <h3>LIVE SYNC</h3>
      <p class="muted">CRM продолжает быть основной системой. Витрина обновляет цену, фото, остаток и снимает проданное. IMEI и закупочные цены не публикуются.</p>
      <p><a href="/live-sync">Документация подключения</a></p>
    </div>`;
}

function chatTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString("ru-RU", { hour:"2-digit", minute:"2-digit" });
}

function conversation(title, messages, community = null) {
  const canSend = state.me && (community?.kind !== "info" || state.me.user.platformRole === "SUPER_OWNER");
  return `
    <div class="detail-tools"><button class="text-btn" data-view="chats">${icon("back")}Все чаты</button>
      <button class="text-btn" id="reloadChat">Обновить</button></div>
    <section class="card thread">
      <h2>${esc(title)}</h2>
      <p class="muted hint">${esc(community?.welcome || "Обсуждайте товар и цену. Не отправляйте телефон, адрес или ссылки.")}</p>
      <div id="chatLog" role="log" aria-label="Сообщения">
        ${messages.map(m => `<div class="bubble ${state.me && m.userId === state.me.user.id ? "out" : ""}">
          ${community ? `<b>${esc(m.name)}</b>` : ""}<span>${esc(m.text)}</span><time>${chatTime(m.createdAt)}</time>
        </div>`).join("") || `<p class="muted">Сообщений пока нет</p>`}
      </div>
      ${canSend ? `<form id="chatForm" class="inline-form">
        <label class="field"><input id="${community ? "commText" : "chatText"}" aria-label="Текст сообщения" required
          maxlength="${community ? 800 : 1000}" autocomplete="off" placeholder="Сообщение" enterkeyhint="send"/></label>
        <button class="btn" type="submit" id="${community ? "commSend" : "chatSend"}" aria-label="Отправить">${icon("arrow")}</button>
      </form>` : `<p class="muted">${state.me ? "Раздел только для чтения" : "Создайте профиль, чтобы участвовать в обсуждении."}</p>`}
    </section>`;
}

async function chatsView() {
  const roomId = state.community;
  const chatId = state.chatId;
  const mine = state.me && !roomId ? await api("/api/chats") : { chats: [] };
  const chats = mine.chats || [];
  const current = chats.find(c => c.id === chatId);
  if (current) return conversation(current.title, current.messages || []);
  const meta = await api("/api/communities");
  const communities = meta.communities || [];
  const room = communities.find(c => c.id === roomId);
  if (room) {
    const feed = await api(`/api/community-feed/${encodeURIComponent(roomId)}`);
    return conversation(room.title, (feed.messages || []).slice().reverse(), room);
  }
  const groups = [["talk","Общение"],["trade","Торговые разделы"],["info","Правила и новости"],["pro","PRO-клуб"]];
  const rooms = groups.map(([kind, title]) => {
    const items = communities.filter(c => c.kind === kind);
    if (!items.length) return "";
    return `<details class="card"><summary>${title} <small>· ${items.length}</small></summary><div class="rooms">
      ${items.map(c => `<button class="room" data-community="${esc(c.id)}">${esc(c.title)}</button>`).join("")}
    </div></details>`;
  }).join("");
  return `
    <div class="section-head"><h1>Чаты</h1><button class="text-btn" id="reloadChat">Обновить</button></div>
    ${MarketMotors.portal()}
    <p class="muted">Общий чат — для обсуждения. Без рекламы, ссылок, контактов и VIN. Личные вопросы отправляйте владельцу.</p>
    ${chats.length ? `<section class="card menu">${chats.map(c => {
      const last = c.messages?.at(-1);
      return `<button data-openchat="${esc(c.id)}">${icon("chats")}<span><b>${esc(c.title)}</b>
        <small>${esc(last?.text?.slice(0,70) || "Напишите первое сообщение")}</small></span><time>${chatTime(last?.createdAt)}</time></button>`;
    }).join("")}</section>` : `<section class="card empty">${icon("chats")}
      <h2>${state.me ? "Начните разговор о товаре" : "Чаты по товарам"}</h2>
      <p class="muted">${state.me ? "Откройте объявление и нажмите «Написать»." : "Объявления можно смотреть сразу. Чтобы написать продавцу, войдите в профиль."}</p>
      <div class="choice"><button class="btn" data-view="buy">Смотреть биржу</button>
      ${state.me ? "" : `<button class="btn ghost" data-view="profile">Перейти в профиль</button>`}</div>
    </section>`}
    <h2>Сообщества</h2>${rooms}`;
}

function tradeView() {
  return `
    <section class="hero photo">
      <img src="/assets/trade-vivid.jpg" alt=""/>
      <div class="hero-copy">
        <p class="eyebrow">Торговля</p>
        <h1>Все способы купить и продать</h1>
        <p>Продавец выкладывает вещь. Перекуп держит полку и закупает. Деньги за товар площадка не берёт и не хранит.</p>
      </div>
    </section>
    <div class="card">
      <div class="more-list">
        <button class="more-item" data-view="buy" data-section=""><b>Биржа заявок</b><span>Лоты продавцов по городам</span></button>
        <button class="more-item" data-view="shelves"><b>Полки перекупов</b><span>Витрины скупщиков и магазинов</span></button>
        <button class="more-item" data-view="buy" data-section="wholesale"><b>Оптовые партии</b><span>Несколько единиц одним лотом</span></button>
        <button class="more-item" data-view="buy" data-section="urgentBuy"><b>Срочный выкуп</b><span>Нужно продать быстро</span></button>
        <button class="more-item" data-openroom="exchange"><b>Обмен</b><span>Свой товар на чужой</span></button>
        <button class="more-item" data-view="auctions"><b>Аукционы</b><span>Ставка выше текущей цены</span></button>
        <button class="more-item" data-openroom="repair"><b>Ремонт и запчасти</b><span>Сервис, детали, инструменты</span></button>
        <button class="more-item" data-openroom="want"><b>Ищу товар</b><span>Заявка покупателя в разделе</span></button>
      </div>
    </div>
    <div class="card">
      <h3>Кто здесь работает</h3>
      <p class="muted">Частный продавец — бесплатно. Скупщик, перекуп, комиссионка, розница, опт и сервис открывают полку. ${esc(MarketSubscription.plansText(state.me?.membership||state.plans))}</p>
      ${state.me ? `<button class="btn" data-view="pro">Тариф PRO</button>` : `<button class="btn" id="entryPro">Открыть полку</button>`}
    </div>`;
}

function moreView() {
  if (!state.me) return tradeView();
  const seller = state.me.user.accountType === "seller";
  return `
    <div class="card">
      <h3>Ещё</h3>
      <div class="more-list">
        <button class="more-item" data-view="add"><b>Продать товар</b><span>Карточка и 1–5 фото</span></button>
        <button class="more-item" data-view="trade"><b>Торговля</b><span>Опт, выкуп, обмен, аукционы</span></button>
        <button class="more-item" data-view="shelves"><b>Полки перекупов</b><span>Чужие витрины</span></button>
        <button class="more-item" data-view="buy"><b>Биржа</b><span>Все объявления</span></button>
        ${seller ? "" : `<button class="more-item" data-view="pro"><b>PRO</b><span>Тариф, оплата и история</span></button>`}
        <button class="more-item" data-view="invite"><b>Приглашения</b><span>Постоянные ссылки</span></button>
        <button class="more-item" data-view="notices"><b>Уведомления</b><span>Сделки, подписка, чаты и заказы</span></button>
        <button class="more-item" data-view="profile"><b>Профиль и сделки</b><span>Город, избранное, поддержка</span></button>
      </div>
    </div>`;
}

async function noticesView() {
  if (!state.me) return `<div class="card"><h3>События</h3><p>Предложения цены, чаты и сделки появятся после входа. Откройте MARKET PRO из MAX, и профиль сохранится сам.</p><div class="choice"><button class="btn" data-view="buy">Смотреть биржу</button><button class="btn ghost" id="entrySeller">Продать технику</button></div></div>`;
  const notes = await api("/api/notifications");
  return `<div class="card"><h2>Уведомления</h2><p class="muted">Сделки, подписка, чаты и заказы. В MAX приходят те же события, если вход был через MAX.</p>${(notes.items || []).map((n) => `<p class="note-item"><b>${esc(n.type || "событие")}</b><br>${esc(n.text)}<br><span class="muted">${esc(n.createdAt || "")}</span></p>`).join("") || "<p class='muted'>Пока тихо</p>"}</div>`;
}

async function proView() {
  const sub = await api("/api/subscription");
  if (!sub.ok) throw Error("Подписка недоступна");
  return MarketSubscription.personal(state.me, sub, ROLE_TITLE);
}

async function inviteView() {
  if (!state.me) return homeView();
  const invite = await api("/api/invite");
  const stats = await api("/api/referral-stats");
  const pub = await api("/api/public-invites");
  return `
    <div class="card">
      <h3>${state.me.user.accountType === "seller" ? "Поделиться витриной" : "Пригласить профессионала"}</h3>
      ${Club.referrals(stats)}
      <p class="muted">${esc(invite.start || "")}</p>
      <div>${invite.qr || ""}</div>
      <p>${esc(invite.text || "").replaceAll("\n", "<br>")}</p>
      <button class="btn" data-copy="${esc(invite.text || invite.start || "")}">Скопировать приглашение</button>
      ${state.me.user.accountType === "seller" ? "<p>Продавцу не нужно платить или приглашать других.</p>" : `<p>Переходы: ${stats.clicks || 0} · регистрации: ${stats.registrations || 0} · оплаты: ${stats.paid || 0} · скидки: ${stats.discounts || 0} ₽</p>`}
    </div>
    <div class="card"><h3>Постоянные ссылки</h3>${(pub.invites || []).map((item) => `<p><b>${esc(item.title)}</b><br>${esc(item.startapp)}<br><button class="btn ghost" data-copy="${esc(item.startapp)}">Скопировать</button></p>`).join("")}</div>`;
}

async function profileView() {
  if (!state.me) return homeView();
  const [mine, analytics, favorites, partners, exchanges] = await Promise.all([
    api("/api/mine"), api("/api/analytics"), api("/api/favorites"), api("/api/partners"), api("/api/exchanges"),
  ]);
  const user = state.me.user;
  const privateUser = user.accountType === "seller";
  return `
    ${state.notice ? `<p class="notice">${esc(state.notice)}</p>` : ""}
    ${MarketSubscription.summary(state.me)}
    ${state.me.manage ? Danel.panel() : ""}
    ${Club.profile(mine.listings || [])}
    <div class="card">
      <div class="profile-head"><span>${icon("profile")}</span><div><h2>${esc(user.name)}</h2>
      <small>${esc([user.city,privateUser ? "Личный профиль" : ROLE_TITLE[user.role]].filter(Boolean).join(" · "))}</small></div></div>
      <div class="more-list">
        <button class="more-item" data-view="shelves"><b>Полки</b><span>Витрины и подписки</span></button>
        <button class="more-item" data-view="shop"><b>Моя витрина</b><span>Ваши товары и остатки</span></button>
        <button class="more-item" data-view="retailOrders"><b>Мои заказы</b><span>Заявки на новую технику</span></button>
        <button class="more-item" data-view="invite"><b>Приглашения</b><span>Ссылка, QR и бонус после оплаты</span></button>
        <button class="more-item" data-view="notices"><b>Уведомления</b><span>Сделки, подписка, чаты и заказы</span></button>
        <button class="more-item" id="homePrices"><b>Прайс</b><span>Отправить карточку или PDF</span></button>
      </div>
    </div>
    <div class="card"><h3>Избранное</h3>${lotCards(favorites.items, "Нажмите на сердце в карточке товара, чтобы сохранить его здесь.")}</div>
    <details class="card"><summary>Мои данные</summary>
      <label class="field">Город<input id="setCity" value="${esc(user.city)}"/></label>
      <label class="field">Контакты<input id="setContacts" value="${esc(state.me.shop?.contacts || user.contacts || "")}"/></label>
      <div class="row"><button class="btn ghost" id="maxPhoneBtn">Взять телефон из MAX</button>
      <button class="btn" id="saveProfile">Сохранить</button>
      <button class="btn ghost" id="logoutBtn">Выйти</button></div>
      <p class="muted">Телефон не показывается другим, пока вы сами не откроете его в карточке.</p>
    </details>
    <div class="card"><h3>Сделки</h3>${(mine.deals || []).map((d) => `<p>${d.number} · ${esc(DEAL_STATUS[d.status] || d.status)}
      <button class="btn ghost" data-deal="${d.id}" data-act="agree">Согласовать</button>
      <button class="btn ghost" data-deal="${d.id}" data-act="complete">Завершить</button>
      ${d.status === "completed" ? `<button class="btn ghost" data-review="${d.id}">Отзыв</button>` : ""}</p>`).join("") || "<p class='muted'>Пока нет</p>"}</div>
    <div class="card"><h3>Статистика</h3><p>Активные: ${analytics.active || 0} · продано: ${analytics.sold || 0} · бонусы: ${analytics.bonusRub || 0} ₽</p></div>
    <details class="card"><summary>Мои покупатели и поставщики</summary>
      ${(partners.buyers || []).map(p => `<p>Покупатель · ${esc(p.name)} · ${esc(p.status)}</p>`).join("")}
      ${(partners.suppliers || []).map(p => `<p>Поставщик · ${esc(p.name)} · ${esc(p.status)}</p>`).join("")}
      ${!partners.buyers?.length && !partners.suppliers?.length ? "<p class='muted'>Пока нет сделок</p>" : ""}
    </details>
    <details class="card"><summary>Обмены</summary>${(exchanges.items || []).map(x => `<p>${esc(x.status)} <button class="btn ghost" data-ex="${esc(x.id)}" data-ok="1">Принять</button></p>`).join("") || "<p class='muted'>Нет предложений обмена</p>"}</details>
    <details class="card"><summary>Поддержка и апелляция</summary>
      <label class="field"><input id="supportText" placeholder="Как оплатить PRO?"/></label>
      <button class="btn ghost" id="supportBtn">Спросить</button>
      <p id="supportAnswer" class="muted"></p>
      <label class="field"><input id="appealText" placeholder="Текст апелляции"/></label>
      <button class="btn ghost" id="appealBtn">Отправить апелляцию</button>
    </details>`;
}

async function auctionsView() { return Club.auctions(); }

async function loadExchange() {
  const section = state.section;
  const f = state.filters;
  const path = section === "wholesale" ? "/api/wholesale" : section === "urgentBuy" ? "/api/urgent" : "/api/exchange";
  const params = new URLSearchParams();
  if (path === "/api/exchange") {
    if (section === "new" || section === "used") params.set("condition", section);
    for (const key of ["category", "minPrice", "maxPrice", "urgent", "inStock", "intent"]) if (f[key]) params.set(key, f[key]);
  }
  const data = await api(params.size ? `${path}?${params}` : path);
  if (!data.ok) throw new Error("Биржа недоступна");
  const normalize = value => String(value || "").trim().toLowerCase().replaceAll("ё", "е");
  const terms = normalize(f.q).split(/\s+/).filter(Boolean);
  return (data.listings || data.items || []).filter(item => {
    const text = normalize(`${item.title || ""} ${item.model || ""} ${item.city || ""} ${item.motor?.article||""} ${item.motor?.spec||""}`);
    const flat = s=>normalize(s).replace(/[^а-яa-z0-9]/g,"");
    return terms.every(term => text.includes(term) || (flat(term).length>=3 && flat(item.motor?.article).includes(flat(term))))
      && (!f.city || normalize(item.city) === normalize(f.city))
      && (!f.category || item.category === f.category)
      && (!f.intent || item.intent === f.intent)
      && (!f.minPrice || item.price >= Number(f.minPrice))
      && (!f.maxPrice || item.price <= Number(f.maxPrice))
      && (!f.urgent || item.urgent)
      && (!f.inStock || (item.inStock !== false && item.status !== "reserved"));
  });
}

function markDraftChip(attr, value) {
  document.querySelectorAll(`[${attr}]`).forEach((btn) => {
    btn.classList.toggle("ok", btn.getAttribute(attr) === value);
  });
}

function rememberRegForm() {
  const name = document.getElementById("name");
  const city = document.getElementById("city");
  const cities = document.getElementById("cities");
  const role = document.getElementById("role");
  if (name) state.regName = name.value;
  if (city) state.regCity = city.value;
  if (cities) state.regCities = cities.value;
  if (role) state.regRole = role.value;
  if (document.querySelector("[data-cat]")) {
    state.regCategories = [...document.querySelectorAll("[data-cat]:checked")].map((item) => item.value);
  }
}

function rememberDraftForm() {
  if (state.motor) document.querySelectorAll("[data-motor]").forEach(el=>{state.motor[el.dataset.motor]=el.value.trim()});
  const text = document.getElementById("lotText");
  const condition = document.getElementById("lotCondition");
  const defects = document.getElementById("lotDefects");
  const kit = document.getElementById("lotKit");
  const price = document.getElementById("lotPrice");
  if (text) state.draftText = text.value;
  if (condition) state.draftCondition = condition.value;
  if (defects) state.draftDefects = defects.value;
  if (kit) state.draftKit = kit.value;
  if (price) state.draftPrice = price.value;
}

function navigate(view) {
  dismissToast();
  if(state.view==="add")rememberDraftForm();
  if(view!=="ask")state.afterQuestion=false;
  rememberRegForm();
  state.entry = "";
  state.returnToLot = false;
  state.formError = "";
  state.notice = "";
  if (view === "chats") {
    state.chatId = "";
    state.community = "";
  }
  const backToStore = view === "retail" && state.view === "retailItem";
  state.view = view;
  return render(backToStore ? state.catalogScroll || 0 : 0);
}

function goBack() {
  if (state.returnToLot) return navigate("lot");
  if (state.view === "lot") {
    state.listingId = "";
    state.notice = "";
    state.view = state.lotOrigin;
    return render(state.lotScroll);
  }
  if (state.view === "chats" && (state.chatId || state.community)) return navigate("chats");
  if (["desk","pro","payments","owner"].includes(state.view)) return navigate("profile");
  if (state.view === "shelf") return navigate("shelves");
  if (state.view === "retailOrder") return navigate("retailItem");
  if (state.view.startsWith("retail") && state.view !== "retail") return navigate("retail");
  return navigate("home");
}

function syncMaxChrome() {
  const bridge = window.MarketMax;
  if (!bridge) return;
  bridge.syncBackButton(state.view !== "home" || Boolean(state.entry), goBack);
  bridge.setClosingGuard(state.draftPhotos.length > 0 || Boolean(state.draftText) || state.view === "add");
}

let renderVersion = 0;
async function render(scroll = 0) {
  const version = ++renderVersion;
  const before = document.getElementById("retailQ")?.value;
  const app = document.getElementById("app");
  app.setAttribute("aria-busy", "true");
  try {
    await refreshMe();
    if (version !== renderVersion) return;
    if (state.me && state.entry) {
      state.view = state.entry === "seller" ? "add" : "shop";
      state.entry = "";
    }
    if(state.view==="add"&&state.motor&&!state.motor.city)state.motor.city=state.me?.user?.city||"Калуга";
    if (!state.me && state.view === "add") {
      state.entry = "seller";
      state.view = "home";
    }
    nav();
    syncMaxChrome();
    const html = await pageContent();
    if (version === renderVersion) {
      // A category request can finish after the next keystroke. Preserve the unfinished search.
      const current = document.getElementById("retailQ");
      const draft = current?.value;
      const focused = current && current === document.activeElement;
      const caret = current?.selectionStart;
      mount(html, scroll);
      const next = document.getElementById("retailQ");
      if (next && current && draft !== before) {
        next.value = draft;
        if (focused) { next.focus({preventScroll:true}); next.setSelectionRange(caret,caret); }
      }
    }
  } catch {
    if (version === renderVersion) mount(`<section class="card empty"><h2>Не удалось загрузить раздел</h2><p class="muted">Проверьте соединение и попробуйте ещё раз.</p><button class="btn" id="retry">Повторить</button></section>`);
  } finally {
    if (version === renderVersion) app.removeAttribute("aria-busy");
  }
}

async function pageContent() {
  if(state.view==="auto")return MarketMotors.view(true);
  if(state.view==="ask")return questionView();
  if (!state.me && (["profile","shop","pro","invite","trade"].includes(state.view) || state.entry==="pro")) {
    state.plans=await api("/api/plans");
  }
  if (state.view === "home") {
    if (!state.entry) {
      const home = await api("/api/home");
      if (!home.ok) throw new Error("Витрина недоступна");
      return marketHome(home);
    }
    return homeView();
  }
  if (state.view === "retail") {
    const query = retailQuery().toString();
    let data = await api("/api/retail/catalog?" + query);
    if (state.view !== "retail" || query !== retailQuery().toString()) return "";
    if (!data.ok) throw new Error("Каталог недоступен");
    if (state.retail.offset && data.total <= state.retail.offset) {
      state.retail.offset = 0;
      data = await api("/api/retail/catalog?" + retailQuery());
    }
    state.retailCatalog = data;
    return retailView();
  }
  if (["retailItem", "retailOrder"].includes(state.view)) {
    const order = state.view === "retailOrder";
    state.retailItem = await api(`/api/retail/item?id=${encodeURIComponent(state.retail.itemId)}`);
    return order ? retailOrderView() : retailItemView();
  }
  if (!state.me && ["profile", "shop", "pro", "invite"].includes(state.view)) return guestGateView();
  if (state.view === "buy") {
    const items = await loadExchange();
    return buyView(items);
  }
  const views = {
    hot:Club.hot, desk:Club.desk, gold:Club.gold, watches:Club.watches,
    retailOrders: retailOrdersView, retailCompare: retailCompareView, notices: noticesView, lot: lotView, auctions: auctionsView,
    add: addView, shelves: shelvesView, shelf: publicShopView, shop: shopView, chats: chatsView, trade: tradeView,
    more: state.me ? moreView : tradeView, pro: proView, invite: inviteView, profile: profileView,
    owner: ownerAppView, payments: ownerAppView, moderation: ownerAppView,
  };
  return (views[state.view] || guestGateView)();
}

async function ownerAppView() {
  if (!state.me?.manage) return state.me ? profileView() : guestGateView();
  const data = await api("/api/payments");
  if (!data.ok) throw Error("Войдите через MAX.");
  return `<button class="btn ghost" data-view="ask">Вопросы клиентов</button><div class="sub-line"><button class="sub-link" data-view="profile">← Профиль</button><a href="/owner">Управление</a></div>
    <button class="btn ghost" data-view="desk">Сводка и заявки</button>
    ${MarketSubscription.desk(data)}
    <button class="btn" id="ownerShareList">Прайс для клиентов</button>`;
}

document.getElementById("nav").onclick = e => {
  const view = e.target.closest("button")?.dataset.view;
  if (view) navigate(view);
};
document.getElementById("brandHome").onclick = () => navigate("home");
document.getElementById("noticeBtn").innerHTML = icon("bell") + "<span>События</span>";

async function fileToDataUrl(file) {
  if (!file) return "";
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsDataURL(file);
  });
}

async function compressPhoto(file) {
  if (!file) return "";
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const max = 1280;
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let quality = 0.8;
    let data = canvas.toDataURL("image/jpeg", quality);
    while (data.length > 480000 && quality > 0.42) {
      quality -= 0.08;
      data = canvas.toDataURL("image/jpeg", quality);
    }
    return data;
  } catch {
    const raw = await fileToDataUrl(file);
    return /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(raw) ? raw : "";
  } finally {
    bitmap?.close?.();
  }
}

document.getElementById("app").addEventListener("submit", async e => {
  e.preventDefault();
  const form = e.target;
  if (form.id === "retailForm") return runRetailSearch();
  if (form.id === "homeForm") return startSearch();
  if (form.id === "exchangeForm") return applyFilters();
  if (form.id === "chatForm") {
    const button = form.querySelector("button");
    const input = form.querySelector("input");
    const text = input.value.trim();
    if (!text || button.disabled) return;
    button.disabled = true;
    input.readOnly = true;
    const community = button.id === "commSend";
    try {
      const result = await api(community ? "/api/community-message" : "/api/chat", {
        method: "POST",
        body: JSON.stringify(community ? { communityId: state.community, text } : { chatId: state.chatId, text }),
      });
      if (!result.ok) return toast(result.message);
      if (form.isConnected) await render();
    } catch {
      toast("Нет связи. Проверьте чат перед повторной отправкой.");
    } finally {
      button.disabled = false;
      input.readOnly = false;
    }
    return;
  }
  if (form.id !== "offerForm") return;
  const price = readFormPrice(document.getElementById("offerPrice").value,!!document.querySelector("[data-vehicle-card]"));
  if (!price) return toast("Проверьте сумму предложения");
  const button = form.querySelector("button");
  button.disabled = true;
  try {
    const result = await api("/api/offer", { method:"POST", body:JSON.stringify({ listingId:state.listingId, price }) });
    if (!result.ok) return toast(result.message);
    toast("Предложение отправлено");
    if (form.isConnected) await render();
  } catch {
    toast("Нет связи. Проверьте предложения перед повторной отправкой.");
  } finally { button.disabled = false; }
});

document.getElementById("app").addEventListener("input", (e) => {
  if(e.target.dataset.motor){refreshDraftPreview();return;}
  const chip = { lotCondition: "data-condition", lotDefects: "data-defect", lotKit: "data-kit" }[e.target.id];
  if (chip) markDraftChip(chip, e.target.value);
  if (chip || ["lotText", "lotPrice"].includes(e.target.id)) refreshDraftPreview();
});

document.getElementById("app").onchange = async (e) => {
  if(e.target.dataset.motor){refreshDraftPreview();return;}
  if (e.target.id==="quickSale")return Club.changeSale();
  if (e.target.id === "retailCategory") {
    const category = e.target.value;
    Object.assign(state.retail, retailDefaults(), {category, sort:state.retail.sort, q:document.getElementById("retailQ").value.trim()});
    return render();
  }
  if (e.target.id === "retailSort") return runRetailSearch();
  if (e.target.id === "sort") {
    if (state.section === "new") state.newSort = e.target.value;
    else state.sort = e.target.value;
    return applyFilters();
  }
  if (e.target.id !== "lotPhoto") return;
  if (state.photoBusy) return;
  rememberDraftForm();
  const files = [...(e.target.files || [])];
  e.target.value = "";
  if (!files.length) return;
  dismissToast();
  const room = 5 - state.draftPhotos.length;
  if (room <= 0) {
    state.photoNote = "Уже 5 фото. Удалите лишнее, если нужно заменить.";
    return updatePhotos();
  }
  invalidateDraft();
  const session = state.session;
  const picked = files.slice(0, room);
  state.photoBusy = true;
  state.photoNote = `Загружаю фото: ${picked.length} шт.`;
  updatePhotos();
  let added = 0;
  let failed = 0;
  for (const file of picked) {
    const photo = await compressPhoto(file);
    if (session !== state.session) return;
    if (!photo) {
      failed += 1;
      continue;
    }
    if (photo.length > 550000) {
      failed += 1;
      continue;
    }
    if (state.draftPhotos.length >= 5) break;
    state.draftPhotos.push(photo);
    added += 1;
  }
  state.photoBusy = false;
  if (added && !failed) state.photoNote = `Фото добавлено: ${state.draftPhotos.length} из 5. Описание сохранено, можно проверять объявление.`;
  else if (added) state.photoNote = `Добавлено ${added}. Не прочитано: ${failed}. Нужен JPEG, PNG, WEBP или фото, которое MAX открывает. Сейчас ${state.draftPhotos.length} из 5.`;
  else state.photoNote = "Фото не добавилось. Выберите JPEG, PNG или WEBP и повторите.";
  if (files.length > room) state.photoNote += " Лишние файлы сверх 5 не взяты.";
  window.MarketMax?.haptic(added ? "medium" : "light");
  updatePhotos();
};

async function share(text, link) {
  const result = await window.MarketMax.shareMarket(text, link);
  if (result === "copied") toast("Ссылка скопирована");
  if (result === "failed") toast("Не удалось поделиться. Попробуйте ещё раз.");
}

async function onAction(t) {
  dismissToast();
  if (t.dataset.danel && state.me?.manage) return Danel.handle(t,api);
  if (t.dataset.question) return sendQuestion(t.dataset.question);
  if (t.id==="askRegister"){state.afterQuestion=true;state.joinProfile=true;state.entry="seller";state.view="home";state.returnToLot=false;return render()}
  if (t.dataset.motorsell) return motorStart();
  if (t.id==="motorSwitch"){rememberDraftForm();state.motor=null;invalidateDraft();return render()}
  if (t.dataset.catgo==="auto")return navigate("auto");
  if (t.dataset.club) return Club.action(t);
  if (t.dataset.sub) return MarketSubscription.handle(t,{api,refresh:()=>render(),notify:toast});
  if (t.id==="ownerShareList" && state.me?.manage) return pricePreview(true);
  if (["newFilters","homePrices","retailPrices","applyRetail","refreshRetail","clearRetail","retailReset","resetNew"].includes(t.id)
     || t.dataset.page || t.hasAttribute("data-retailstock") || t.dataset.shareproduct) return onRetailAction(t);
  if (t.id === "retry") return render();
  if (t.id === "backEntry" && state.afterQuestion) return navigate("ask");
  if (t.id === "backLot" || t.id === "backEntry") return goBack();
  if (t.id === "allCats") {
    const expanded = document.getElementById("categories").classList.toggle("expanded");
    t.setAttribute("aria-expanded", expanded);
    t.innerHTML = (expanded ? "Свернуть" : "Все") + icon("next");
    return;
  }
  if (t.id === "openFilters") {
    const panel = document.getElementById("filters");
    if (!panel) return startSearch("", true);
    panel.hidden = !panel.hidden;
    state.filterOpen = !panel.hidden;
    t.setAttribute("aria-expanded", state.filterOpen);
    return;
  }
  if (t.hasAttribute("data-reset")) {
    state.sort = "recent";
    state.newSort = "high";
    return startSearch();
  }
  if (t.id === "guestBuy") return startSearch();
  if (t.id==="entryPro" && state.me?.user?.accountType==="seller") return navigate("pro");
  if (t.id==="entrySeller"&&!t.dataset.personal&&state.quick){state.quick=false;invalidateDraft();}
  if (t.id === "entrySeller" || t.id === "entryPro" || t.id === "joinLot") {
    state.formError = "";
    state.notice = "";
    state.afterLogin="";
    state.returnToLot = t.id === "joinLot";
    state.joinProfile = !!t.dataset.personal;
    state.joinForPlan = state.view==="pro"||state.view==="profile";
    state.afterQuestion=false;
    state.entry = t.id === "entryPro" || t.dataset.kind === "pro" ? "pro" : "seller";
    state.view = "home";
    return render();
  }
  if (t.dataset.photo !== undefined) {
    const gallery = document.querySelector(".gallery");
    gallery.scrollTo({ left: Number(t.dataset.photo)*gallery.clientWidth, behavior: "auto" });
    return;
  }
  if (t.id === "toggleOffer") {
    const form = document.getElementById("offerForm");
    form.hidden = !form.hidden;
    t.setAttribute("aria-expanded", !form.hidden);
    if (!form.hidden) document.getElementById("offerPrice").focus();
    return;
  }
  if (t.dataset.copy) {
    try { await navigator.clipboard.writeText(t.dataset.copy); t.textContent = "Скопировано"; } catch { alert(t.dataset.copy); }
    return;
  }
  if (t.id === "shareMarket") return share("Скупка24 MARKET PRO · Биржа техники", window.MarketMax.marketLink("market"));
  if (t.id === "scanQr") {
    const scanned = await window.MarketMax?.scanMaxCode();
    if (!scanned?.ok) return alert(scanned?.message || "Сканер QR доступен внутри MAX.");
    const payload = window.MarketMax.startParamFromScan(scanned.value);
    if (!payload) return alert("Этот QR не ведёт на MARKET PRO.");
    applyLaunch(payload);
    return render();
  }
  if (t.id === "maxPhoneBtn" || t.id === "maxPhoneOrder") {
    const phone = await window.MarketMax?.requestMaxPhone();
    if (!phone?.ok) return alert(phone?.message || "Не удалось получить телефон.");
    if (t.id === "maxPhoneOrder") {
      const input = document.getElementById("ordPhone");
      if (input) input.value = phone.phone;
      notice("Телефон из MAX подставлен в заказ.");
      return;
    }
    const saved = await api("/api/max-contact", { method: "POST", body: JSON.stringify(phone) });
    if (!saved.ok) return alert(saved.message || "MAX не подтвердил номер.");
    const input = document.getElementById("setContacts");
    if (input) input.value = saved.phone;
    notice(saved.message);
    return render();
  }
  if (t.dataset.openroom || t.dataset.community) {
    state.chatId = "";
    state.community = t.dataset.openroom || t.dataset.community;
    state.view = "chats";
    return render();
  }
  if (t.dataset.section !== undefined) {
    if (state.view === "buy") return applyFilters(t.dataset.section);
    state.section = t.dataset.section;
    state.filters = blankFilters();
    return navigate("buy");
  }
  if (t.dataset.catgo) return startSearch(t.dataset.catgo);
  if (t.dataset.view) return navigate(t.dataset.view);
  if (t.dataset.retailcat) { state.retail.category = t.dataset.retailcat; state.view = "retail"; return render(); }
  if (t.dataset.retail) { if (state.view === "retail") state.catalogScroll = window.scrollY; state.retail.itemId = t.dataset.retail; state.view = "retailItem"; return render(); }
  if (t.dataset.retailorder) { state.retail.itemId = t.dataset.retailorder; state.view = "retailOrder"; return render(); }
  if (t.dataset.compare || t.dataset.removecompare || t.id === "clearCompare") {
    const ids = state.retail.compare;
    if (t.dataset.compare && !ids.includes(t.dataset.compare) && ids.length >= 4) {
      toast("Уберите один товар из сравнения. Можно выбрать до четырёх.");
      return navigate("retailCompare");
    }
    state.retail.compare = t.id === "clearCompare" ? [] : t.dataset.removecompare
      ? ids.filter(id=>id!==t.dataset.removecompare)
      : [...new Set([...ids, t.dataset.compare])];
    localStorage.setItem("mp_retail_compare", JSON.stringify(state.retail.compare));
    return navigate("retailCompare");
  }
  if (t.id === "ordSend") {
    const payload = {
      productId: state.retail.itemId,
      expectedPrice: state.retailItem.item.retailPrice,
      name: document.getElementById("ordName").value,
      phone: document.getElementById("ordPhone").value,
      city: document.getElementById("ordCity").value || "Калуга",
      fulfillment: document.getElementById("ordGet").value,
      comment: document.getElementById("ordComment").value,
      consent: document.getElementById("ordConsent").checked,
      acceptPriceCheck: Boolean(document.getElementById("ordRecheck")?.checked),
    };
    const result = await api("/api/retail/order", { method: "POST", body: JSON.stringify(payload) });
    if (!result.ok) {
      if (result.code === "price_changed") await navigate("retailItem");
      return toast(result.message || "Не удалось оформить заказ.");
    }
    localStorage.setItem("mp_retail_customer", JSON.stringify({ name: payload.name, phone: payload.phone, city: payload.city }));
    const ids = JSON.parse(localStorage.getItem("mp_retail_orders") || "[]");
    localStorage.setItem("mp_retail_orders", JSON.stringify([result.order.id, ...ids].slice(0, 20)));
    alert(`Заказ ${result.order.number} принят. Цена будет подтверждена перед выдачей.`);
    state.view = "retailOrders";
    return render();
  }
  if (t.dataset.shelf) { state.shopSlug = t.dataset.shelf; state.view = "shelf"; return render(); }
  if (t.dataset.follow) {
    const result = await api("/api/shop-follow", { method: "POST", body: JSON.stringify({ slug: t.dataset.follow }) });
    alert(result.ok ? (result.following ? "Вы подписались на витрину." : "Подписка снята.") : result.message);
    return render();
  }
  if (t.id === "importPreview") {
    const result = await api("/api/import/preview", { method: "POST", body: JSON.stringify({ text: document.getElementById("importText")?.value || "" }) });
    const box = document.getElementById("importBox");
    if (box) box.textContent = result.ok ? `Строк: ${result.total}. Дублей в предпросмотре: ${result.duplicates}. ${result.note}` : (result.message || "Нужна регистрация.");
    return;
  }
  if (t.id === "shelfSearch") { state.filters.city = document.getElementById("shelfCity")?.value || ""; return render(); }
  if (t.id === "regSeller" || t.id === "regPro") {
    const ref = state.ref;
    rememberRegForm();
    state.regName = String(state.regName || "").trim();
    state.regCity = String(state.regCity || "").trim();
    if (!state.regName || !state.regCity) {
      state.formError = "Укажите имя и город.";
      return render();
    }
    state.formError = "";
    const payload = t.id === "regSeller"
      ? { accountType: "seller", role: "private", name: state.regName, city: state.regCity, referralCode: ref, maxTicket: state.maxTicket }
      : {
          accountType: "pro",
          name: state.regName,
          city: state.regCity,
          role: state.regRole,
          cities: state.regCities.split(",").map((s) => s.trim()).filter(Boolean),
          categories: state.regCategories,
          referralCode: ref,
          maxTicket: state.maxTicket,
        };
    const result = await api("/api/register", { method: "POST", body: JSON.stringify(payload) });
    if (!result.ok) {
      state.formError = result.message || "Не удалось создать профиль.";
      return render();
    }
    state.session = result.sessionId;
    localStorage.setItem("mp_session", state.session);
    state.entry = "";
    state.maxTicket = "";
    if(state.afterQuestion){state.afterQuestion=false;state.joinProfile=false;return navigate("ask")}
    if (state.returnToLot) return navigate("lot");
    if(state.afterLogin){const next=state.afterLogin;state.afterLogin="";state.joinProfile=false;return navigate(next);}
    notice("Профиль создан.");
    state.view = t.id === "regSeller" ? (state.joinProfile?"profile":"add") : (state.joinForPlan?"pro":"shop");
    state.joinForPlan=false;
    state.joinProfile=false;
    return render();
  }
  if (t.id === "voiceBtn") {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Rec) return alert("Голосовой ввод в этом браузере недоступен. Используйте текст или фото.");
    const rec = new Rec();
    rec.lang = "ru-RU";
    rec.onresult = (ev) => {
      const input = document.getElementById("lotText");
      if (!input) return;
      input.value = ev.results[0][0].transcript;
      refreshDraftPreview();
    };
    rec.start();
    return;
  }
  if (t.dataset.rmphoto !== undefined) {
    rememberDraftForm();
    invalidateDraft();
    state.draftPhotos.splice(Number(t.dataset.rmphoto), 1);
    state.photoNote = state.draftPhotos.length ? `Осталось фото: ${state.draftPhotos.length} из 5.` : "Фото удалены. Добавьте хотя бы одно.";
    return updatePhotos();
  }
  if (t.dataset.condition) {
    rememberDraftForm();
    state.draftCondition = t.dataset.condition;
    const input = document.getElementById("lotCondition");
    if (input) input.value = state.draftCondition;
    markDraftChip("data-condition", state.draftCondition);
    refreshDraftPreview();
    return;
  }
  if (t.dataset.defect) {
    rememberDraftForm();
    state.draftDefects = t.dataset.defect;
    const input = document.getElementById("lotDefects");
    if (input) input.value = state.draftDefects;
    markDraftChip("data-defect", state.draftDefects);
    refreshDraftPreview();
    return;
  }
  if (t.dataset.kit) {
    rememberDraftForm();
    state.draftKit = t.dataset.kit;
    const input = document.getElementById("lotKit");
    if (input) input.value = state.draftKit;
    markDraftChip("data-kit", state.draftKit);
    refreshDraftPreview();
    return;
  }
  if (t.id === "draftBtn" || t.id === "bulkBtn") {
    rememberDraftForm();
    if (state.photoBusy) return toast("Дождитесь загрузки фото.");
    const priceValue = readFormPrice(state.draftPrice,!!state.motor);
    if (t.id === "draftBtn") {
      const error = !state.draftPhotos.length ? [".photo-pick","Сначала добавьте хотя бы одно фото."]
        : !state.draftText.trim() ? ["#lotText","Напишите модель и описание."]
        : state.quick && priceValue>49999999 ? ["#lotPrice","Для торгов укажите цену до 49 999 999 ₽."]
        : !priceValue ? ["#lotPrice",state.motor?"Укажите цену от 100 до 999 999 999 ₽.":"Укажите цену от 100 до 2 000 000 ₽."]
        : !state.draftCondition.trim() ? ["[data-condition]","Отметьте состояние техники."] : null;
      if (error) {
        const target = document.querySelector(error[0]);
        target.focus({preventScroll:true});
        target.scrollIntoView({ block:"center" });
        return toast(error[1]);
      }
    }
    const revision = draftRevision;
    const result = await api(t.id === "bulkBtn" ? "/api/bulk" : "/api/draft", {
      method: "POST",
      body: JSON.stringify({
        text: document.getElementById("lotText").value,
        source: t.id === "bulkBtn" ? "csv" : "text",
        condition: state.draftCondition,
        defects: state.draftDefects,
        kit: state.draftKit,
        price: priceValue || undefined,
        single: t.id === "draftBtn",
        ...(state.motor?{motor:state.motor,city:state.motor.city}:{}),
        photos: state.draftPhotos.slice(0, 5),
      }),
    });
    if (revision !== draftRevision || !t.isConnected) return;
    if (!result.ok) {
      notice(result.message || "Не удалось собрать карточку.");
      return render();
    }
    const drafts = result.drafts || [];
    const guide = !state.motor && drafts.length === 1 ? await api(`/api/price-guide?q=${encodeURIComponent(state.draftText)}`).catch(() => null) : null;
    if (revision !== draftRevision || !t.isConnected) return;
    state.drafts = drafts;
    state.priceGuide = guide;
    notice(result.hint || "Карточка собрана. Проверьте цену и состояние, затем опубликуйте.");
    window.MarketMax?.haptic("medium");
    await render();
    document.getElementById("pubBtn")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  if (t.id === "pubBtn") {
    if (!state.drafts.length || state.photoBusy) return toast("Сначала проверьте объявление.");
    const result = await api("/api/publish", { method: "POST", body: JSON.stringify({ draftIds: state.drafts.map((d) => d.id), priorityBuyout: false, quick:state.quick }) });
    if (!result.ok) {
      notice(result.message || "Не удалось опубликовать объявление.");
      return render();
    }
    const listedMotor=!!state.motor;
    state.motor=null;
    state.drafts = [];
    state.draftPhotos = [];
    state.quick=false;
    state.draftText = "";
    state.draftCondition = "";
    state.draftDefects = "";
    state.draftKit = "";
    state.draftPrice = "";
    state.priceGuide = null;
    state.photoNote = "";
    notice("Объявление опубликовано. Покупатели увидят фото, состояние и вашу цену. Телефон скрыт.");
    if (result.listings?.[0]?.id) {
      state.lotOrigin = listedMotor?"auto":"buy";
      state.lotScroll = 0;
      state.listingId = result.listings[0].id;
      state.view = "lot";
    } else {
      state.view = "buy";
    }
    return render();
  }
  if (t.dataset.open) {
    state.notice = "";
    state.lotOrigin = state.view;
    state.lotScroll = window.scrollY;
    state.listingId = t.dataset.open;
    state.view = "lot";
    return render();
  }
  if (t.dataset.chat) {
    const opened = await api("/api/chat-open", { method: "POST", body: JSON.stringify({ listingId: t.dataset.chat }) });
    if (!opened.ok) return alert(opened.message);
    state.community = "";
    state.chatId = opened.chat.id;
    state.view = "chats";
    return render();
  }
  if (t.dataset.openchat) { state.community = ""; state.chatId = t.dataset.openchat; return render(); }
  if (t.id === "reloadChat") {
    const input = document.querySelector("#chatForm input");
    const text = input?.value;
    await render();
    const refreshed = document.querySelector("#chatForm input");
    if (text && refreshed) refreshed.value = text;
    return;
  }
  if (t.dataset.buy || t.dataset.reserve) {
    const result = await api("/api/reserve", { method: "POST", body: JSON.stringify({ listingId: t.dataset.buy || t.dataset.reserve }) });
    alert(result.ok ? "Товар забронирован. Расчёт напрямую между сторонами." : result.message);
    return render();
  }
  if (t.dataset.accept) {
    const result = await api("/api/offer-accept", { method: "POST", body: JSON.stringify({ listingId: state.listingId, offerId: t.dataset.accept }) });
    if(!result.ok)return toast(result.message||"Не удалось подтвердить бронь.");
    if(result.chatId){state.chatId=result.chatId;state.community="";state.view="chats";}
    toast("Бронь оформлена. Расчёт напрямую.");
    return render();
  }
  if (t.dataset.share) {
    if (!confirm("Открыть ваш телефон этому покупателю? Он увидит номер в карточке товара.")) return;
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
  if (t.dataset.fav) {
    const result = await api("/api/favorite", { method: "POST", body: JSON.stringify({ listingId: t.dataset.fav }) });
    if (!result.ok) return toast(result.message);
    if (result.favorite) state.favorites.add(t.dataset.fav);
    else state.favorites.delete(t.dataset.fav);
    toast(result.favorite ? "Добавлено в избранное" : "Убрано из избранного");
    if (state.view === "profile") return render(window.scrollY);
    t.setAttribute("aria-pressed", result.favorite);
    t.setAttribute("aria-label", result.favorite ? "Убрать из избранного" : "В избранное");
    return;
  }
  if (t.dataset.watch) {
    const result = await api("/api/watch-price", { method: "POST", body: JSON.stringify({ listingId: t.dataset.watch }) });
    alert(result.ok ? "Сообщим, если цена снизится." : result.message);
  }
  if (t.dataset.desc) {
    const result = await api(`/api/describe?listingId=${encodeURIComponent(t.dataset.desc)}`);
    alert(result.ok ? result.text : result.message);
  }
  if (t.dataset.similar) {
    const result = await api(`/api/similar?listingId=${encodeURIComponent(t.dataset.similar)}`);
    alert(result.ok ? (result.items.map((i) => `${i.title} · ${i.price} ₽`).join("\n") || "Похожих лотов нет") : result.message);
  }
  if (t.dataset.promote) {
    const result = await api("/api/promote", { method: "POST", body: JSON.stringify({ listingId: t.dataset.promote, kind: "bump" }) });
    alert(result.ok ? result.note : result.message);
  }
  if (t.id === "wholeBtn") {
    state.section = "wholesale";
    state.view = "buy";
    return render();
  }
  if (t.id === "urgentBuyBtn") {
    state.section = "urgentBuy";
    state.view = "buy";
    return render();
  }
  if (t.id === "aucListBtn") {
    state.view = "auctions";
    return render();
  }
  if (t.dataset.exoffer) {
    const offerListingId = document.getElementById("exMine")?.value;
    const result = await api("/api/exchange-offer", { method: "POST", body: JSON.stringify({ listingId: t.dataset.exoffer, offerListingId }) });
    alert(result.ok ? "Предложение обмена отправлено. Решение за сторонами." : result.message);
    return render();
  }
  if (t.dataset.react) {
    const result = await api("/api/react", { method: "POST", body: JSON.stringify({ messageId: t.dataset.react }) });
    if (!result.ok) alert(result.message);
    return render();
  }
  if (t.dataset.ex) {
    await api("/api/exchange-offer", { method: "POST", body: JSON.stringify({ exchangeId: t.dataset.ex, accept: true }) });
    return render();
  }
  if (t.dataset.complain) {
    const reason = prompt("Причина жалобы");
    if (!reason) return;
    const result = await api("/api/complaint", { method: "POST", body: JSON.stringify({ listingId: t.dataset.complain, reason }) });
    alert(result.ok ? "Жалоба принята. Автоматической блокировки нет." : result.message);
  }
  if (t.dataset.sold) {
    await api("/api/sold", { method: "POST", body: JSON.stringify({ listingId: t.dataset.sold }) });
    return render();
  }
  if (t.dataset.restore) {
    await api("/api/restore", { method: "POST", body: JSON.stringify({ listingId: t.dataset.restore }) });
    return render();
  }
  if (t.dataset.refresh) {
    await api("/api/refresh", { method: "POST", body: JSON.stringify({ listingId: t.dataset.refresh }) });
    return render();
  }
  if (t.dataset.deal) {
    const result = await api("/api/deal", { method: "POST", body: JSON.stringify({ dealId: t.dataset.deal, action: t.dataset.act || "complete" }) });
    alert(result.ok ? `Статус: ${DEAL_STATUS[result.deal.status] || result.deal.status}` : result.message);
    return render();
  }
  if (t.dataset.review) {
    const text = prompt("Короткий отзыв после сделки");
    if (!text) return;
    const result = await api("/api/review", { method: "POST", body: JSON.stringify({ dealId: t.dataset.review, rating: 5, text }) });
    alert(result.ok ? "Отзыв сохранён." : result.message);
    return render();
  }
  if (t.id === "logoutBtn") {
    await api("/api/logout", { method: "POST", body: "{}" });
    clearSession();
    return navigate("buy");
  }
  if (t.id === "saveProfile") {
    const result = await api("/api/profile", { method: "POST", body: JSON.stringify({ city: document.getElementById("setCity").value, contacts: document.getElementById("setContacts").value }) });
    if (!result.ok) return toast(result.message || "Не удалось сохранить данные.");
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
}

async function handleClick(e) {
  const button = e.target.closest("button");
  if (!button || button.type === "submit" && button.form || button.disabled) return;
  button.disabled = true;
  try {
    await onAction(button);
  } catch {
    toast("Не удалось выполнить действие. Проверьте соединение и обновите раздел.");
  } finally { button.disabled = false; }
}

document.getElementById("app").onclick = handleClick;
document.addEventListener("visibilitychange",()=>{
  if(!document.hidden && document.querySelector('[data-sub="ypcheck"]') && ["pro","retailOrders"].includes(state.view))render();
});

function applyLaunch(payload) {
  if(payload==="orders"){state.entry="";state.view="retailOrders";return;}
  if(payload==="auto"||payload==="ask"){state.entry=""; state.view=payload; return;}
  if(payload==="autosell"){state.entry="seller";state.motor={kind:"parts"};state.view="home";return;}
  if(/^lot_lst_[0-9a-f]{12}$/.test(payload)){state.entry="";state.listingId=payload.slice(4);state.lotOrigin="auto";state.view="lot";return;}
  const join = String(payload || "").toLowerCase().split(/[^a-z]/)[0];
  if (join === "sellers" || join === "customers") state.entry = "seller";
  if (join === "buyers" || join === "suppliers" || join === "pro") state.entry = "pro";
  if (join === "profile" || join === "subscribe") { state.entry=""; state.view=join==="profile" ? "profile" : "pro"; }
  if (["auto","watches","hot","gold","auctions","desk"].includes(join)) {state.view=join;state.entry="";}
  if (join==="quick") {state.view="add";state.quick=true;}
  if (/^shelf_[a-z0-9_-]+$/i.test(payload)) {state.view="shelf";state.shopSlug=payload.slice(6);}
  if (/^lot_(?:\d+|[a-z]+_[a-f0-9]+)$/i.test(payload)) {state.view="lot";state.listingId=payload.slice(4);}
  if (/^ref_MP[a-z0-9]{6}$/i.test(payload)) {state.ref=payload.slice(4).toUpperCase();state.entry="pro";state.view="home";}
  if (join === "prices") { state.view = "retail"; state.openPrices = true; }
  if (join === "market") {
    state.entry = "";
    state.section = payload === "market_used" ? "used" : payload === "market_new" ? "new" : "";
    state.view = "buy";
  }
  if (join === "sellers" || join === "customers" || join === "buyers" || join === "suppliers" || join === "pro") {
    state.view = "home";
    state.formError = "";
  }
  if (String(payload || "").startsWith("shop")) {
    state.view = "retail";
    state.retail.category = String(payload).split("_")[1] || "";
  }
  if (String(payload || "").startsWith("item_")) {
    state.view = "retailItem";
    state.retail.itemId = String(payload).slice(5);
  }
}

document.addEventListener("click",ev=>{
  const a=ev.target.closest("a");
  if(a && a.href===MarketMotors.invite && window.WebApp?.openMaxLink){
    try{window.WebApp.openMaxLink(a.href);ev.preventDefault()}catch{}
  }
});
function launchFromLocation() {
  const query = new URLSearchParams(location.search);
  if(["/auto","/ask"].includes(location.pathname))applyLaunch(location.pathname.slice(1));
  applyLaunch(window.WebApp?.initDataUnsafe?.start_param || "");
  applyLaunch(query.get("WebAppStartParam") || query.get("startapp") || "");
  applyLaunch((location.hash.match(/join\/([a-z]+)/) || [])[1] || "");
}

applyTheme();
document.getElementById("themeBtn")?.addEventListener("click", () => {
  state.theme = state.theme === "dark" ? "light" : "dark";
  localStorage.setItem("mp_theme", state.theme);
  applyTheme();
});
document.getElementById("noticeBtn").onclick = () => navigate("notices");
window.addEventListener("hashchange", () => {
  launchFromLocation();
  const ref=new URLSearchParams(location.hash.split("?")[1]||"").get("ref");
  if(!state.ref&&ref)applyLaunch("ref_"+ref);
  render();
});

async function start() {
  launchFromLocation();
  const ref=new URLSearchParams(location.hash.split("?")[1]||"").get("ref");
  if(!state.ref&&ref)applyLaunch("ref_"+ref);
  try {
    if (window.WebApp?.initData) {
      const result = await api("/api/max-auth", { method: "POST", body: JSON.stringify({ initData: window.WebApp.initData }) });
      if (result.ok && result.startParam) applyLaunch(result.startParam);
      if (result.ok && result.sessionId) {
        state.session = result.sessionId;
        localStorage.setItem("mp_session", state.session);
      } else {
        clearSession();
        if (result.ok && result.needsProfile) {
          state.maxTicket = result.ticket;
          state.maxName = result.name || "";
        } else toast("MAX не подтвердил вход. Доступен просмотр.");
      }
    } else {
      const meta = await api("/api/meta");
      state.requireMaxAuth = meta.requireMaxAuth !== false;
    }
  } catch {
    if (window.WebApp?.initData) clearSession();
    toast("Не удалось проверить вход. Откройте приложение ещё раз.");
  }
  if (state.ref) await api("/api/ref-hit",{method:"POST",body:JSON.stringify({code:state.ref})}).catch(()=>{});
  await render();
  if (state.openPrices && state.view === "retail") {
    state.openPrices = false;
    await pricePreview(true).catch(() => toast("Прайс пока недоступен."));
  }
}
start();
