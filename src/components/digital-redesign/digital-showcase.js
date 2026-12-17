/**
 * Presentational catalog. It never creates orders, talks to a payment API,
 * changes prices, stores credentials or handles codes. The host owns all of that.
 * Product objects are passed back unchanged to onBuy.
 */
const regions = {
  AE: { flag: "🇦🇪", color: "emerald" },
  SA: { flag: "🇸🇦", color: "jade" },
  BE: { flag: "🇧🇪", color: "amber" },
  AT: { flag: "🇦🇹", color: "rose" },
  FI: { flag: "🇫🇮", color: "ocean" },
  CA: { flag: "🇨🇦", color: "berry" },
};
const currency = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const normal = value => String(value ?? "").toLocaleLowerCase("ru-RU").replace(/ё/g,"е").trim();
const el = (tag, cls, value) => {
  const x = document.createElement(tag);
  if (cls) x.className = cls;
  if (value !== undefined) x.textContent = String(value);
  return x;
};
function btn(cls, text, click) {
  const b = el("button", cls, text);
  b.type = "button";
  b.addEventListener("click", click);
  return b;
}
function currentPrice(p) {
  return typeof p.priceRub === "number" && Number.isFinite(p.priceRub) && p.priceRub > 0;
}
function active(p) { return p.available !== false && currentPrice(p); }
function countWord(n) {
  return n % 100 >= 11 && n % 100 <= 14 ? "вариантов" : n % 10 === 1 ? "вариант" : n % 10 >= 2 && n % 10 <= 4 ? "варианта" : "вариантов";
}
export function catalogRegions(products) {
  const map = new Map();
  for (const p of products) {
    const code = String(p.regionCode || "").toUpperCase();
    if (!code || !p.regionName) continue;
    if (!map.has(code)) map.set(code, { code, name: p.regionName, count: 0, min: Infinity, ...(regions[code] || { flag: "🌐", color: "ocean" }) });
    const row = map.get(code);
    row.count++;
    if (active(p)) row.min = Math.min(row.min, p.priceRub);
  }
  return [...map.values()];
}
export function filterProducts(products, { region = "", query = "", sort = "catalog" } = {}) {
  const terms = normal(query).split(/\s+/).filter(Boolean);
  const items = products.filter(p => {
    if (region && String(p.regionCode).toUpperCase() !== region) return false;
    const search = normal([p.title,p.regionName,p.regionCode,p.nominalLabel,p.currencyCode].join(" "));
    return terms.every(t => search.includes(t));
  });
  const val = p => currentPrice(p) ? p.priceRub : Infinity;
  if (sort === "low") items.sort((a,b) => val(a) - val(b));
  if (sort === "high") items.sort((a,b) => (currentPrice(b)?b.priceRub:-Infinity) - (currentPrice(a)?a.priceRub:-Infinity));
  return items;
}
export function mountDigitalShowcase(root, initial) {
  if (!(root instanceof HTMLElement)) throw new TypeError("A valid catalog root is required");
  let props = initial;
  let state = { region: "", query: "", sort: "catalog" };
  let regionRows = [];
  let disposed = false;
  const shell = el("div", "sdx");
  const hero = el("section","sdx-hero");
  const heroText = el("div","sdx-hero-copy");
  const logo = el("p","sdx-brand","СКУПКА24");
  logo.append(el("span","sdx-brand-digital","DIGITAL"));
  const heading = el("h1","sdx-title","Пополняйте App Store");
  heading.append(el("span","sdx-accent","в рублях"));
  const heroDescription = el("p","sdx-hero-description","Подарочные карты App Store. Выберите регион своего аккаунта и номинал — цифровой код получите онлайн.");
  const heroActions = el("div","sdx-hero-actions");
  const browse = btn("sdx-primary","Выбрать карту",()=>{ catalog.scrollIntoView({block:"start",behavior: matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"}); });
  const cabinet = btn("sdx-secondary","Личный кабинет",()=>props.onCabinet());
  heroActions.append(browse,cabinet);
  const benefits = el("div","sdx-benefits");
  for (const label of ["Оплата в рублях","Цифровой код","Выбор региона"]) benefits.append(el("span","sdx-benefit",label));
  heroText.append(logo,heading,heroDescription,heroActions,benefits);
  const picture = el("picture","sdx-hero-picture");
  const source = el("source");
  source.media = "(max-width: 640px)";
  const image = el("img","sdx-hero-image");
  image.alt = "Иллюстрация подарочных карт App Store разных регионов";
  image.fetchPriority = "high";
  image.decoding = "async";
  image.width = 1200;
  image.height = 900;
  picture.append(source,image);
  hero.append(heroText,picture);

  const regionSection = el("section","sdx-region-section");
  const regionHead = el("div","sdx-section-head");
  regionHead.append(el("h2","sdx-h2","Выберите регион"),el("span","sdx-muted","Регион карты должен совпадать с регионом Apple Account."));
  const regionGrid = el("div","sdx-regions");
  regionGrid.setAttribute("role","group");
  regionGrid.setAttribute("aria-label","Регион карты");
  regionSection.append(regionHead,regionGrid);

  const popular = el("section","sdx-popular");
  const popularHead = el("div","sdx-section-head");
  popularHead.append(el("h2","sdx-h2","Популярные номиналы"));
  const popularGrid = el("div","sdx-popular-grid");
  popular.append(popularHead,popularGrid);

  const catalog = el("section","sdx-catalog");
  const catalogHeader = el("div","sdx-section-head sdx-catalog-head");
  const catalogTitle = el("h2","sdx-h2","Подарочные карты");
  const count = el("p","sdx-count");
  count.setAttribute("aria-live","polite");
  catalogHeader.append(catalogTitle,count);
  const tools = el("div","sdx-tools");
  const search = el("input","sdx-search");
  search.type="search";
  search.placeholder="Поиск по стране или номиналу";
  search.setAttribute("aria-label","Поиск по стране или номиналу");
  search.addEventListener("input",()=>{state.query=search.value; renderResults();});
  const order = el("select","sdx-order");
  order.setAttribute("aria-label","Сортировка");
  for (const [value,label] of [["catalog","По умолчанию"],["low","Сначала дешевле"],["high","Сначала дороже"]]) {
    const opt = el("option","",label); opt.value=value; order.append(opt);
  }
  order.addEventListener("change",()=>{state.sort=order.value;renderResults();});
  const reset = btn("sdx-reset","Сбросить",()=>{state={region:"",query:"",sort:"catalog"};search.value="";order.value="catalog";updateRegionSelection();renderResults();});
  tools.append(search,order,reset);
  const filters = el("div","sdx-filter-chips");
  filters.setAttribute("role","group"); filters.setAttribute("aria-label","Фильтр региона");
  const items = el("div","sdx-grid");
  const status = el("div","sdx-status");
  status.setAttribute("aria-live","polite");
  catalog.append(catalogHeader,tools,filters,status,items);
  const explainer = el("section","sdx-how");
  explainer.append(el("h2","sdx-h2","Как купить"));
  const steps = el("div","sdx-steps");
  for(const [title,subtitle] of [["Регион и номинал","Выберите карту для региона своего аккаунта."],["Оплата","Перейдите к оплате доступным способом."],["Получение кода","Найдите цифровой код в личном кабинете после выполнения заказа."]]){
    const step = el("div","sdx-step");step.append(el("strong","",title),el("p","",subtitle));steps.append(step);
  }
  explainer.append(steps);
  shell.append(hero,regionSection,popular,catalog,explainer);
  root.append(shell);

  function pickRegion(code) { state.region=code;updateRegionSelection();renderResults(); }
  function updateRegionSelection() {
    for(const b of shell.querySelectorAll("button[data-region]")) b.setAttribute("aria-pressed",String((b.dataset.region || "")===state.region));
  }
  function makeCard(p) {
    const region = regions[String(p.regionCode).toUpperCase()] || {flag:"🌐",color:"ocean"};
    const article = el("article","sdx-product");
    const art = el("div","sdx-card-art sdx-"+region.color);
    const artTop = el("div","sdx-card-art-top");
    // Pure CSS gift-card artwork, not a physical Apple gift card facsimile.
    const storeName=el("span","sdx-store-mark","App Store");
    const flag=el("span","sdx-card-flag",region.flag);
    flag.setAttribute("aria-hidden","true");
    artTop.append(storeName,flag);
    const face=el("div","sdx-face-value",p.nominalLabel);
    const cardCaption=el("div","sdx-card-caption","ПОДАРОЧНАЯ КАРТА");
    art.append(artTop,face,cardCaption);
    const body=el("div","sdx-product-body");
    const info=el("div","sdx-product-info");
    info.append(el("h3","sdx-product-title",p.regionName),el("p","sdx-product-subtitle",p.title || "App Store · цифровой код"));
    const foot=el("div","sdx-product-footer");
    const price=el("div","sdx-price",currentPrice(p)?currency.format(p.priceRub):"Цена уточняется");
    const canBuy=active(p)&&!props.loading&&!props.error;
    const buy=btn("sdx-buy",canBuy?"Купить":"Недоступно",()=>{ if (active(p) && !props.loading && !props.error) props.onBuy(p); });
    buy.disabled=!canBuy;
    buy.setAttribute("aria-label",canBuy?`Купить ${p.nominalLabel}, ${p.regionName}, ${currency.format(p.priceRub)}`:"Карта недоступна");
    foot.append(price,buy);body.append(info,foot);article.append(art,body);
    return article;
  }
  function rebuildRegions() {
    regionRows=catalogRegions(props.products || []);
    if(state.region && !regionRows.some(r=>r.code===state.region)) state.region="";
    regionGrid.replaceChildren();
    filters.replaceChildren();
    const all=btn("sdx-chip","Все страны",()=>pickRegion(""));all.dataset.region="";filters.append(all);
    for(const r of regionRows){
      const b=btn("sdx-region sdx-"+r.color,"",()=>{pickRegion(r.code);catalog.scrollIntoView({block:"start",behavior:"auto"});});
      b.dataset.region=r.code;
      const top=el("div","sdx-region-top");top.append(el("span","sdx-flag",r.flag),el("span","sdx-region-arrow","↗"));
      b.append(top,el("strong","sdx-region-name",r.name),el("span","sdx-region-meta",Number.isFinite(r.min)?`от ${currency.format(r.min)}`:`${r.count} ${countWord(r.count)}`));
      regionGrid.append(b);
      const chip=btn("sdx-chip",`${r.flag} ${r.name}`,()=>pickRegion(r.code));chip.dataset.region=r.code;filters.append(chip);
    }
    regionSection.hidden=regionRows.length===0;
    updateRegionSelection();
  }
  function renderPopular() {
    popularGrid.replaceChildren();
    const products=(props.products||[]).filter(p=>p.popular&&active(p)).slice(0,4);
    popular.hidden=props.loading||!!props.error||products.length===0;
    if(!popular.hidden) for(const p of products) popularGrid.append(makeCard(p));
  }
  function renderResults() {
    if(disposed) return;
    const products=filterProducts(props.products||[],state);
    items.replaceChildren();
    count.textContent=props.loading||props.error?"":`${products.length} ${countWord(products.length)}`;
    reset.hidden=!(state.region||state.query||state.sort!=="catalog");
    status.hidden=false;
    const activeRegion=regionRows.find(r=>r.code===state.region);
    catalogTitle.textContent=activeRegion?`Карты App Store · ${activeRegion.name}`:"Подарочные карты App Store";
    if(props.loading){status.textContent="Загружаем каталог…";return;}
    if(props.error){status.textContent="Не удалось загрузить каталог. Попробуйте обновить данные.";if(props.onRetry)status.append(btn("sdx-secondary","Повторить",()=>props.onRetry()));return;}
    if(!products.length){status.textContent="Карты не найдены. Измените регион или запрос.";return;}
    status.hidden=true;status.textContent="";
    for(const p of products) items.append(makeCard(p));
  }
  function update(next) {
    if(disposed)return;
    props=next;
    const src=props.heroImage||"/digital/app-store-hero.webp";
    const small=props.heroImageSmall||"/digital/app-store-hero-small.webp";
    if(image.getAttribute("src")!==src)image.src=src;
    if(source.getAttribute("srcset")!==small)source.srcset=small;
    rebuildRegions();renderPopular();renderResults();
  }
  update(initial);
  return { update, destroy(){disposed=true;shell.remove();} };
}
