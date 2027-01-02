// Mobile navigation and catalogue for new equipment. Loaded before app.js.
function catalogSearch(key, text, label, open) {
  return `<form id="${key}Form" class="search" role="search">
    <div class="search-input"><input type="search" id="${key}Q" autocomplete="off" placeholder="${label}" aria-label="${label}" value="${esc(text)}" enterkeyhint="search">
    <button class="icon-btn" id="${key}Search" aria-label="Найти" type="submit">${icon("search")}</button></div>
    <button class="filter-btn icon-btn" id="newFilters" type="button" aria-label="Фильтры каталога" aria-expanded="${open}">${icon("filter")}</button>
  </form>`;
}
function marketDoors(active) {
  return `<div class="market-doors"><button data-view="retail" aria-pressed="${active==="retail"}">${icon("store")}Новая техника</button>
    <button data-view="buy" aria-pressed="${active==="buy"}">${icon("buy")}Биржа</button></div>`;
}
document.addEventListener("click", event => {
  if (event.target.closest(".channel-cta")) {
    const source = state.view === "retailItem" ? "product" : state.view === "retail" ? "retail" : "home";
    fetch("/api/channel-click?from="+source,{method:"POST",keepalive:true}).catch(()=>{});
  }
});

function channelStrip() {
  return `<a class="channel-cta" href="${MarketPrices.channel}" target="_blank" rel="noopener">${icon("bell")}<span><b>Канал MARKET PRO</b><small>Прайсы, поступления и подборки</small></span><strong>В MAX</strong></a>`;
}
function newHero() {
  return `<section class="new-hero" aria-label="Новая техника">
    <span>${icon("pin")} Калуга</span>
    <h1>Новая<br>техника</h1>
    <div><button data-view="retail">Каталог ${icon("arrow")}</button>
    <button id="homePrices">${icon("list")}Прайс</button></div>
  </section>`;
}
function retailCards(items) {
  if (!items?.length) return `<div class="card empty"><h2>Нет товаров по этим условиям</h2><p class="muted">Попробуйте другую модель или сбросьте фильтры.</p><button class="btn" id="clearRetail">Все товары</button></div>`;
  return `<div class="stock-list">${items.map(item => `<button class="stock-row" data-retail="${esc(item.id)}">
    <img loading="lazy" decoding="async" alt="" src="${esc(photoSrc(item.photos?.[0]))}"/>
    <span><b>${esc(MarketPrices.title(item))}</b>
      <small class="${item.stale ? "old-stock" : esc(item.stock)}">${esc(item.stale ? "Наличие уточняется" : item.stockLabel)}</small>
      <strong>${esc(retailPrice(item))}</strong></span>${icon("next")}</button>`).join("")}</div>`;
}
const retailDefaults = () => ({category:"", q:"", stock:"", brand:"", storage:"", color:"", sim:"", minPrice:"", maxPrice:"", sort:"high", priced:"", offset:0});
function retailQuery(withPage=true) {
  const values = retailDefaults();
  const params = new URLSearchParams();
  for (const key of Object.keys(values)) {
    if (key !== "offset" && state.retail[key]) params.set(key,state.retail[key]);
  }
  if (withPage) {
    params.set("limit","24");
    params.set("offset",String(state.retail.offset||0));
  }
  return params;
}
function readRetailFilters(target=state.retail) {
  const pick = id => document.getElementById("retail"+id);
  if (!pick("Q")) return true;
  const min=pick("Min").value.replace(/\s+/g,""), max=pick("Max").value.replace(/\s+/g,"");
  if (![min,max].every(x=>/^\d{0,10}$/.test(x)) || max && +min>+max) {
    document.getElementById("retailFilters").hidden = false;
    document.getElementById("newFilters").setAttribute("aria-expanded","true");
    pick("Min").focus();
    toast("Проверьте диапазон цен в рублях.");
    return false;
  }
  Object.assign(target,{q:pick("Q").value.trim(),category:pick("Category").value,brand:pick("Brand").value,storage:pick("Storage").value,
    color:pick("Color").value,sim:pick("Sim").value,minPrice:min,maxPrice:max,priced:pick("Priced").checked?"1":"",sort:pick("Sort").value,offset:0});
  return true;
}
function runRetailSearch() {
  if (readRetailFilters()) return render();
}
function shopUpdateLabel(value) {
  if(!Number.isFinite(Date.parse(value))) return "Ожидаем прайс";
  const date=new Date(value);
  const local={timeZone:"Europe/Moscow"};
  return "Прайс от "+date.toLocaleDateString("ru-RU",{...local,day:"numeric",month:"short"})+" · "+
    date.toLocaleTimeString("ru-RU",{...local,hour:"2-digit",minute:"2-digit"})+" мск";
}
function shopStockChips(counts,selected) {
  const chips=[["","Все"],["kaluga","В Калуге"],["supplier","У поставщика"],["preorder","Под заказ"],["ask","Уточнить"]];
  return chips.filter(([id])=>!id || id===selected || counts?.[id]!==0).map(([id,title])=>{
    const n=counts?.[id||"all"];
    const label=Number.isInteger(n)?n.toLocaleString("ru-RU"):"";
    return `<button data-retailstock="${id}" aria-pressed="${selected===id}">${title}${label?` <span>${label}</span>`:""}</button>`;
  }).join("");
}
function retailView() {
  const cat=state.retailCatalog;
  const r=state.retail;
  const pages=Math.ceil(cat.total/24);
  const category=cat.categories.find(c=>c.id===r.category);
  const hiddenFilters=[r.brand,r.storage,r.sim,r.color,r.minPrice&&"от "+r.minPrice+" ₽",r.maxPrice&&"до "+r.maxPrice+" ₽",r.priced&&"Только с ценой"].filter(Boolean);
  return `${marketDoors("retail")}
    <div class="section-head stock-head"><div><h1>Новая техника</h1><small>Калуга · ${cat.total} поз.</small></div>
      <button class="btn price-trigger" id="retailPrices">${icon("list")}Прайс</button></div>
    ${catalogSearch("retail",r.q,"Модель, память или цвет",false)}
    <div class="retail-options">
      <select id="retailCategory" aria-label="Категория"><option value="">Все категории</option>${cat.categories.map(c=>`<option value="${esc(c.id)}" ${r.category===c.id?"selected":""}>${esc(c.title)} · ${c.count}</option>`).join("")}</select>
      <select id="retailSort" aria-label="Сортировать">${[["high","Дороже"],["low","Дешевле"],["stock","По наличию"],["series","По сериям"]].map(([key,name])=>`<option value="${key}" ${key===r.sort?"selected":""}>${name}</option>`).join("")}</select>
    </div>
    <div class="card" id="retailFilters" hidden>
      <div class="filter-grid">
        ${[["Brand","Бренд","brands"],["Storage","Память","storages"],["Color","Цвет","colors"],["Sim","SIM","sims"]].map(([id,label,field])=>`<label class="field">${label}<select id="retail${id}">${optionList(cat.facets?.[field],r[id.toLowerCase()],"Все")}</select></label>`).join("")}
        <label class="field">Цена от, ₽<input id="retailMin" form="retailForm" inputmode="numeric" value="${esc(r.minPrice)}"></label>
        <label class="field">Цена до, ₽<input id="retailMax" form="retailForm" inputmode="numeric" value="${esc(r.maxPrice)}"></label>
      </div>
      <label class="check"><input id="retailPriced" type="checkbox" ${r.priced?"checked":""}>Только с ценой</label>
      <div class="row"><button id="applyRetail" class="btn">Применить</button><button class="btn ghost" id="retailReset">Сбросить</button></div>
    </div>
    <div class="stock-chips" role="group" aria-label="Наличие">${shopStockChips(cat.stockCounts,r.stock)}</div>
    ${hiddenFilters.length||r.stock||r.q||r.category?`<div class="summary"><span>${esc([category?.title,...hiddenFilters].filter(Boolean).join(" · ") || "Фильтры")}</span><button class="text-btn" id="resetNew">Сбросить ${icon("close")}</button></div>`:""}
    <div class="price-state dn-fresh"><span><b>${esc(shopUpdateLabel(cat.latestAt))}</b><small>${(cat.priced??0).toLocaleString("ru-RU")} с ценой${cat.total>cat.priced ? " · "+(cat.total-cat.priced)+" уточнить":""}</small></span>
      <button id="refreshRetail" class="icon-btn" aria-label="Обновить каталог">${icon("refresh")}</button></div>
    ${retailCards(cat.items)}
    ${pages>1 ? `<div class="page-steps"><button data-page="-1" ${r.offset?"":"disabled"}>${icon("back")} Назад</button><b>${Math.floor(r.offset/24)+1} / ${pages}</b><button data-page="1" ${r.offset+24>=cat.total?"disabled":""}>Ещё ${icon("arrow")}</button></div>`:""}
    <div class="row"><button class="btn ghost" data-view="retailCompare">Сравнение · ${r.compare.length}</button><button class="btn ghost" data-view="retailOrders">Мои заказы</button></div>
    ${channelStrip()}`;
}
function retailItemView() {
  const {item,variants=[]}=state.retailItem||{};
  if (!item) return `<div class="card empty"><p>Товар сейчас недоступен.</p><button class="btn" data-view="retail">К каталогу</button></div>`;
  const name=MarketPrices.title(item);
  return `<div class="detail-tools"><button class="text-btn" data-view="retail">${icon("back")}Новая техника</button>
    <button class="icon-btn" data-shareproduct="${esc(item.id)}" aria-label="Поделиться товаром">${icon("share")}</button></div>
    <article class="card lot new-detail">
      ${gallery(item.photos)}
      <small class="muted">${item.photoNote?.includes("заглушка")?"Иллюстрация категории":"Изображение модели"}</small>
      <h1>${esc(name)}</h1><div class="price">${esc(retailPrice(item))}</div>
      <p class="location">${icon("pin")}${esc(item.stale ? "Наличие проверяется" : item.stockLabel)}</p>
      <div class="row"><button class="btn" data-retailorder="${esc(item.id)}">${item.askPrice?"Уточнить цену":"Заказать"}</button><button class="btn ghost" data-compare="${esc(item.id)}">${state.retail.compare.includes(item.id)?"В сравнении":"Сравнить"}</button></div>
      ${Club.tracker(item,state.retailItem)}
      <dl>${[["Память",item.storage],["SIM",item.sim],["Цвет",item.color],["Регион",item.region],["Цена обновлена",MarketPrices.date(item.updatedAt)]].filter(([,v])=>v).map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      <p class="muted">${esc(item.fulfillment)} Стоимость и срок подтвердит магазин.</p>
    </article>
    ${variants.some(p=>p.id!==item.id)?`<h2>Другие варианты</h2>${retailCards(variants.filter(p=>p.id!==item.id))}`:""}
    ${channelStrip()}`;
}
async function pricePreview(whole=false) {
  const filters=whole?retailDefaults():{...state.retail};
  if (!whole && !readRetailFilters(filters)) return;
  const query=new URLSearchParams();
  const applied=[];
  for(const key of ["brand","storage","color","sim","minPrice","maxPrice"]) {
    if(!filters[key]) continue;
    query.set(key,filters[key]);
    applied.push(key==="minPrice" ? "от "+filters[key]+" ₽" : key==="maxPrice" ? "до "+filters[key]+" ₽" : filters[key]);
  }
  const data=await api("/api/retail/prices?"+query);
  if (!data.ok) return toast("Прайс недоступен. Повторите позже.");
  MarketPrices.show({...data,fetchedAt:Date.now()},{...filters,applied});
}
async function onRetailAction(t) {
  const r=state.retail;
  if (t.id==="newFilters") {
    const panel=document.getElementById("retailFilters");
    panel.hidden=!panel.hidden;
    t.setAttribute("aria-expanded",!panel.hidden);
    return;
  }
  if (t.id==="homePrices"||t.id==="retailPrices")return pricePreview(t.id==="homePrices");
  if (t.id==="applyRetail"||t.id==="refreshRetail")return runRetailSearch();
  if (["clearRetail","retailReset","resetNew"].includes(t.id)) {
    Object.assign(r,retailDefaults());
    return render();
  }
  if (t.dataset.page) {
    r.offset=Math.max(0,r.offset+24*Number(t.dataset.page));
    return render();
  }
  if (t.hasAttribute("data-retailstock")) {
    if (!readRetailFilters()) return;
    r.stock=t.dataset.retailstock;
    return render();
  }
  if (t.dataset.shareproduct) {
    const p=state.retailItem.item;
    return share(MarketPrices.title(p)+" · "+retailPrice(p)+"\nКалуга · Цена и наличие после подтверждения.",window.MarketMax.marketLink("item_"+p.id));
  }
}
