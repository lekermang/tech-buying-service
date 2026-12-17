/**
 * Presentational storefront. No payments, credentials, balance changes,
 * order creation or code delivery here. The host retains those operations.
 */
const regions = {
  AE: { flag: "🇦🇪", color: "emerald", art: "region-ae.webp", aliases: "dubai uae эмираты дубай" },
  SA: { flag: "🇸🇦", color: "jade", art: "region-sa.webp", aliases: "saudi кса саудовская аравия эр-рияд" },
  BE: { flag: "🇧🇪", color: "amber", art: "region-be.webp", aliases: "belgium брюссель" },
  AT: { flag: "🇦🇹", color: "rose", art: "region-at.webp", aliases: "austria вена" },
  FI: { flag: "🇫🇮", color: "ocean", art: "region-fi.webp", aliases: "finland финляндия хельсинки" },
  CA: { flag: "🇨🇦", color: "berry", art: "region-ca.webp", aliases: "canada канада" },
};
const fallbackRegion = { flag: "🌐", color: "ocean", art: "", aliases: "" };
const currency = new Intl.NumberFormat("ru-RU", {style:"currency",currency:"RUB",minimumFractionDigits:0,maximumFractionDigits:2});
const normal = value => String(value ?? "").toLocaleLowerCase("ru-RU").replace(/ё/g,"е").replace(/\u00a0/g," ").trim();
const codeOf = p => String(p.regionCode || "").toUpperCase();
const regionOf = p => regions[codeOf(p)] || fallbackRegion;
const nominalOf = p => String(p.nominalLabel || "").match(/\d+(?:[.,]\d+)?/)?.[0] || "";
const el = (tag, cls, value) => {
  const x = document.createElement(tag); if (cls) x.className=cls;
  if (value !== undefined) x.textContent=String(value); return x;
};
function btn(cls,text,click) {
  const b=el("button",cls,text);b.type="button";b.addEventListener("click",click);return b;
}
function currentPrice(p) {return typeof p.priceRub==="number"&&Number.isFinite(p.priceRub)&&p.priceRub>0;}
export function purchasable(p) {return !!p&&p.available!==false&&currentPrice(p);}
function russianCount(n, forms) {
  const a=Math.abs(n)%100,b=a%10;
  return a>=11&&a<=14?forms[2]:b===1?forms[0]:b>=2&&b<=4?forms[1]:forms[2];
}
export const nominalCount = n => `${n} ${russianCount(n,["номинал","номинала","номиналов"])}`;
const cardCount = n => `${n} ${russianCount(n,["карта","карты","карт"])}`;
export function catalogRegions(products) {
  const map=new Map();
  for(const p of products) {
    const code=codeOf(p);if(!code||!p.regionName)continue;
    if(!map.has(code))map.set(code,{code,name:p.regionName,count:0,min:Infinity,...regionOf(p)});
    const row=map.get(code);row.count++;if(purchasable(p))row.min=Math.min(row.min,p.priceRub);
  }
  return [...map.values()];
}
export function filterProducts(products,{region="",query="",sort="catalog"}={}) {
  const terms=normal(query).split(/\s+/).filter(Boolean);
  const items=products.filter(p=>{
    if(region&&codeOf(p)!==region.toUpperCase())return false;
    const search=normal([p.title,p.regionName,codeOf(p),p.nominalLabel,p.currencyCode,regionOf(p).aliases].join(" "));
    return terms.every(t=>/^\d+(?:[.,]\d+)?$/.test(t)?Number(t.replace(",","."))===Number(nominalOf(p).replace(",",".")):search.includes(t));
  });
  const val=p=>currentPrice(p)?p.priceRub:Infinity;
  if(sort==="low")items.sort((a,b)=>val(a)-val(b));
  if(sort==="high")items.sort((a,b)=>(currentPrice(b)?b.priceRub:-Infinity)-(currentPrice(a)?a.priceRub:-Infinity));
  return items;
}
/** Re-resolve selected product from live catalog; don't submit stale or unavailable data. */
export function resolvePurchase(products,snapshot){
  if(!snapshot)return {status:"unavailable"};
  const product=products.find(p=>p.id===snapshot.id);
  if(!purchasable(product))return {status:"unavailable"};
  if(product.priceRub!==snapshot.priceRub||codeOf(product)!==snapshot.regionCode||String(product.nominalLabel)!==snapshot.nominalLabel)return {status:"changed",product};
  return {status:"ready",product};
}
export function purchaseSnapshot(p){return {id:p.id,priceRub:p.priceRub,regionCode:codeOf(p),nominalLabel:String(p.nominalLabel)};}
function artTier(p,products){
  const n=Number(nominalOf(p).replace(",","."));
  const values=[...new Set(products.filter(q=>codeOf(q)===codeOf(p)).map(q=>Number(nominalOf(q).replace(",","."))).filter(Number.isFinite))].sort((a,b)=>a-b);
  return values.length>1?1+Math.round(4*Math.max(0,values.indexOf(n))/(values.length-1)):3;
}
function flagEl(cls,flag){const s=el("span",cls,flag);s.setAttribute("aria-hidden","true");return s;}

export function mountDigitalShowcase(root, initial) {
  if(!(root instanceof HTMLElement))throw new TypeError("A valid catalog root is required");
  let props=initial,state={region:"",query:"",sort:"catalog"},regionRows=[],disposed=false,selected=null,lastTrigger=null;
  const shell=el("div","sdx");
  const assetPath=path=>`${(props.assetBase||"/digital").replace(/\/$/,"")}/${path}`;
  function scrollToSection(section){section.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});}
  const hero=el("section","sdx-hero");
  const heroText=el("div","sdx-hero-copy");
  const logo=el("p","sdx-brand","СКУПКА24");logo.append(el("span","sdx-brand-digital","DIGITAL"));
  const heading=el("h1","sdx-title","Подарочные карты App Store");heading.append(el("span","sdx-accent","с оплатой в рублях"));
  const description=el("p","sdx-hero-description","Пополните баланс Apple Account цифровым кодом для своего региона. Выберите страну и номинал, оплатите заказ и получите код в личном кабинете.");
  const heroActions=el("div","sdx-hero-actions");
  const browse=btn("sdx-primary","Выбрать карту",()=>scrollToSection(regionSection.hidden?catalog:regionSection));
  const cabinet=btn("sdx-secondary","Личный кабинет и баланс",()=>props.onCabinet());
  heroActions.append(browse,cabinet);
  const benefits=el("div","sdx-benefits");
  for(const label of ["Карта или СБП","Код обычно за минуты","Возврат на баланс при сбое"])benefits.append(el("span","sdx-benefit",label));
  heroText.append(logo,heading,description,heroActions,benefits);
  const picture=el("picture","sdx-hero-picture"),source=el("source"),image=el("img","sdx-hero-image");
  source.media="(max-width: 640px)";image.alt="Иллюстрация цифровых подарочных карт App Store";image.fetchPriority="high";image.decoding="async";image.width=1200;image.height=900;picture.append(source,image);hero.append(heroText,picture);
  const motionButton=btn("sdx-motion","Остановить анимацию",()=>{const paused=shell.classList.toggle("sdx-motion-paused");motionButton.textContent=paused?"Включить анимацию":"Остановить анимацию";motionButton.setAttribute("aria-pressed",String(paused));});
  motionButton.setAttribute("aria-pressed","false");hero.append(motionButton);

  const regionSection=el("section","sdx-region-section");
  const regionHead=el("div","sdx-section-head");
  regionHead.append(el("h2","sdx-h2","Выберите регион"),el("span","sdx-muted","Страна карты должна совпадать с регионом Apple Account."));
  const regionGrid=el("div","sdx-regions");regionGrid.setAttribute("role","group");regionGrid.setAttribute("aria-label","Регион карты");
  const regionHelp=el("div","sdx-region-help");
  regionHelp.append(el("strong","","Не знаете регион своего аккаунта?"),el("span","","На iPhone откройте «Настройки» → ваше имя → «Медиаматериалы и покупки» → «Просмотреть учетную запись» → «Страна/регион». Названия пунктов могут немного различаться."));
  regionSection.append(regionHead,regionGrid,regionHelp);

  const popular=el("section","sdx-popular"),popularHead=el("div","sdx-section-head"),popularGrid=el("div","sdx-popular-grid");
  popularHead.append(el("h2","sdx-h2","Популярные номиналы"));popular.append(popularHead,popularGrid);
  const catalog=el("section","sdx-catalog");
  const catalogHeader=el("div","sdx-section-head sdx-catalog-head"),catalogTitle=el("h2","sdx-h2","Подарочные карты App Store"),count=el("p","sdx-count");
  count.setAttribute("aria-live","polite");catalogHeader.append(catalogTitle,count);
  const tools=el("div","sdx-tools"),search=el("input","sdx-search");
  search.type="search";search.placeholder="Например, Канада 25";search.setAttribute("aria-label","Поиск по стране или номиналу");
  search.addEventListener("input",()=>{state.query=search.value;renderResults();});
  const order=el("select","sdx-order");order.setAttribute("aria-label","Сортировка");
  for(const [value,label] of [["catalog","По умолчанию"],["low","Сначала дешевле"],["high","Сначала дороже"]]){const opt=el("option","",label);opt.value=value;order.append(opt);}
  order.addEventListener("change",()=>{state.sort=order.value;renderResults();});
  const reset=btn("sdx-reset","Сбросить",()=>{state={region:"",query:"",sort:"catalog"};search.value="";order.value="catalog";updateRegionSelection();renderResults();});
  tools.append(search,order,reset);
  const filters=el("div","sdx-filter-chips");filters.setAttribute("role","group");filters.setAttribute("aria-label","Фильтр региона");
  const items=el("div","sdx-grid"),status=el("div","sdx-status");status.setAttribute("aria-live","polite");
  catalog.append(catalogHeader,tools,filters,status,items);

  function stepsSection(title,items,cls){
    const section=el("section",cls);section.append(el("h2","sdx-h2",title));
    const grid=el("ol","sdx-steps");
    for(const [name,subtitle] of items){const step=el("li","sdx-step");step.append(el("strong","",name),el("p","",subtitle));grid.append(step);}
    section.append(grid);return section;
  }
  const how=stepsSection("Как купить",[
    ["Выберите регион","Страна карты должна совпадать с регионом вашего Apple Account."],
    ["Войдите в аккаунт","Один личный кабинет Скупка24 для цифровых услуг."],
    ["Оплатите в рублях","С баланса кабинета, который можно пополнить картой или СБП."],
    ["Получите код","Код появится в кабинете после выполнения заказа, обычно через несколько минут."]
  ],"sdx-how");
  const activation=stepsSection("Как активировать на iPhone",[
    ["Откройте App Store","Нажмите на фото своего профиля вверху."],
    ["Выберите погашение","Нажмите «Погасить подарочную карту или код»."],
    ["Введите код","Выберите «Ввести код вручную» и вставьте код из кабинета Скупка24."],
    ["Проверьте баланс","После погашения средства зачислятся на Apple Account подходящего региона."]
  ],"sdx-activation");
  const officialGuide=el("a","sdx-official-link","Инструкция Apple по погашению кода ↗");officialGuide.href="https://support.apple.com/ru-ru/118242";officialGuide.target="_blank";officialGuide.rel="noopener noreferrer";activation.append(officialGuide);
  const guarantee=el("section","sdx-guarantees");guarantee.append(el("h2","sdx-h2","Гарантии"));
  const guarantees=el("div","sdx-guarantee-grid");
  for(const [name,body] of [
    ["Оплата через ЮKassa","Карта или СБП. Зачисление после подтверждения банком."],
    ["Возврат при сбое","Если код не выдан, деньги возвращаются на баланс кабинета."],
    ["Код только в кабинете","Коды не пересылаются через письма и мессенджеры."],
    ["Поддержка","Поможем разобраться с заказом и его статусом."]
  ]){const tile=el("div","sdx-guarantee");tile.append(el("strong","",name),el("p","",body));guarantees.append(tile);}
  const support=btn("sdx-secondary","Обратиться в поддержку",()=>props.onSupport?.());support.hidden=true;
  guarantees.lastElementChild.append(support);guarantee.append(guarantees);
  const related=el("section","sdx-related");related.append(el("h2","sdx-h2","Также в Скупка24"));const relatedGrid=el("div","sdx-related-grid");related.append(relatedGrid);
  const faq=el("section","sdx-faq");faq.append(el("h2","sdx-h2","Вопросы и ответы"));
  for(const [q,a] of [
    ["Подойдёт ли карта для российского Apple Account?","Нет, карты из этого каталога предназначены для указанных зарубежных регионов. Страна карты и регион вашего Apple Account должны совпадать. Не покупайте код, пока не проверили регион."],
    ["Как быстро придёт код?","Обычно код появляется через несколько минут после оплаты и выполнения заказа. При задержке проверьте статус в личном кабинете."],
    ["Где я увижу код?","В личном кабинете Скупка24, в заказах цифровых товаров. Мы не отправляем коды в письмах и мессенджерах."],
    ["Можно ли вернуть деньги?","Если заказ не выполнен и код не выдан из-за сбоя, сумма возвращается на баланс кабинета. Если код уже выдан или возникла спорная ситуация, обратитесь в поддержку с номером заказа."],
    ["Нужен ли мой пароль от Apple Account?","Нет. Для покупки цифровой карты не нужно сообщать Скупка24 пароль от Apple Account. Вы самостоятельно погашаете полученный код в App Store."]
  ]){const d=el("details","sdx-faq-row");d.append(el("summary","",q),el("p","",a));faq.append(d);}
  const finalCta=el("div","sdx-final");const ctaCopy=el("div","");ctaCopy.append(el("strong","","Готовы выбрать карту?"),el("p","","Начните с региона своего Apple Account."));finalCta.append(ctaCopy,btn("sdx-primary","К выбору региона",()=>scrollToSection(regionSection.hidden?catalog:regionSection)));

  // One non-financial confirmation before invoking the host's checkout.
  const dialog=el("dialog","sdx-dialog");const dialogHead=el("div","sdx-dialog-head");const dialogTitle=el("h2","","Проверьте выбранную карту");
  dialog.setAttribute("aria-label","Проверьте выбранную карту");
  const close=btn("sdx-close","×",()=>dialog.close());close.setAttribute("aria-label","Закрыть");
  dialogHead.append(dialogTitle,close);
  const dialogProduct=el("div","sdx-dialog-product"),dialogInfo=el("div","sdx-dialog-info");
  const dialogPrice=el("strong","sdx-dialog-price");dialogProduct.append(dialogInfo,dialogPrice);
  const dialogMessage=el("p","sdx-dialog-message");dialogMessage.setAttribute("aria-live","polite");
  const confirmLabel=el("label","sdx-confirm");const checked=el("input","");checked.type="checkbox";
  const confirmText=el("span","","Регион моего Apple Account совпадает со страной карты.");
  confirmLabel.append(checked,confirmText);
  const continueButton=btn("sdx-primary sdx-continue","Продолжить к покупке",submitSelection);continueButton.disabled=true;
  const dialogFoot=el("p","sdx-dialog-foot","Далее откроется действующее оформление заказа. На этом шаге деньги не списываются.");
  checked.addEventListener("change",()=>{continueButton.disabled=!checked.checked;});
  dialog.append(dialogHead,dialogProduct,dialogMessage,confirmLabel,continueButton,dialogFoot);
  dialog.addEventListener("close",()=>{selected=null;checked.checked=false;continueButton.disabled=true;if(lastTrigger?.isConnected)lastTrigger.focus();lastTrigger=null;});
  const disclaimer=el("p","sdx-disclaimer","Скупка24 — независимая витрина цифровых кодов. Графика карточек — авторские иллюстрации для каталога. Подарочные карты Apple предназначены для товаров и сервисов Apple; не передавайте коды незнакомым людям.");
  shell.append(hero,regionSection,popular,catalog,how,activation,guarantee,related,faq,finalCta,disclaimer,dialog);root.append(shell);

  function pickRegion(code){state.region=code;updateRegionSelection();renderResults();}
  function updateRegionSelection(){for(const b of shell.querySelectorAll("button[data-region]"))b.setAttribute("aria-pressed",String((b.dataset.region||"")===state.region));}
  function showSelection(p,changed=false){
    selected=purchaseSnapshot(p);dialogInfo.replaceChildren(el("span","sdx-muted",`App Store · ${p.regionName}`),el("strong","",p.nominalLabel));
    dialogPrice.textContent=currency.format(p.priceRub);
    dialogMessage.textContent=changed?"Цена, регион или номинал были обновлены. Проверьте новые данные перед продолжением.":`Это цифровой код для региона «${p.regionName}». Для другого региона карта не подойдёт.`;
    confirmText.textContent=`Мой Apple Account использует регион «${p.regionName}».`;checked.checked=false;continueButton.disabled=true;confirmLabel.hidden=false;
  }
  function selectProduct(p,trigger){
    if(props.loading||props.error||!purchasable(p))return;
    const latest=resolvePurchase(props.products||[],purchaseSnapshot(p));
    if(latest.status==="unavailable")return;
    // The host may already implement equivalent region confirmation.
    if(props.confirmRegion===false&&latest.status==="ready"){props.onBuy(latest.product);return;}
    lastTrigger=trigger;showSelection(latest.product,latest.status==="changed");
    if(!dialog.open)dialog.showModal();
  }
  function submitSelection(){
    if(!checked.checked||props.loading||props.error)return;
    const resolution=resolvePurchase(props.products||[],selected);
    if(resolution.status==="changed"){showSelection(resolution.product,true);return;}
    if(resolution.status!=="ready"){dialogMessage.textContent="Карта больше недоступна. Закройте окно и выберите другой номинал.";continueButton.disabled=true;confirmLabel.hidden=true;return;}
    const product=resolution.product;selected=null;lastTrigger=null;dialog.close();props.onBuy(product);
  }
  function makeCard(p) {
    const region=regionOf(p),article=el("article","sdx-product");
    article.dataset.product=String(p.id);
    const art=el("div",`sdx-card-art sdx-${region.color} sdx-tier-${artTier(p,props.products||[])}`);
    if(region.art){const artImage=el("img","sdx-card-image");artImage.src=assetPath(region.art);artImage.alt="";artImage.loading="lazy";artImage.decoding="async";artImage.width=590;artImage.height=442;art.append(artImage);}
    const top=el("div","sdx-card-art-top");top.append(el("span","sdx-store-mark","App Store"),flagEl("sdx-card-flag",region.flag));
    art.append(top,el("div","sdx-face-value",p.nominalLabel),el("div","sdx-card-caption","ЦИФРОВАЯ КАРТА"));
    const body=el("div","sdx-product-body"),info=el("div","sdx-product-info");
    info.append(el("h3","sdx-product-title",p.regionName),el("p","sdx-product-subtitle","Цифровой код в кабинете"));
    const foot=el("div","sdx-product-footer"),price=el("div","sdx-price",currentPrice(p)?currency.format(p.priceRub):"Цена уточняется");
    const canBuy=purchasable(p)&&!props.loading&&!props.error;
    const buy=btn("sdx-buy",canBuy?"Купить":"Недоступно",()=>selectProduct(p,buy));buy.disabled=!canBuy;
    buy.setAttribute("aria-label",canBuy?`Купить ${p.nominalLabel}, ${p.regionName}, ${currency.format(p.priceRub)}`:"Карта недоступна");
    foot.append(price,buy);body.append(info,foot);article.append(art,body);return article;
  }
  function rebuildRegions(){
    regionRows=catalogRegions(props.products||[]);if(state.region&&!regionRows.some(r=>r.code===state.region))state.region="";
    regionGrid.replaceChildren();filters.replaceChildren();
    const all=btn("sdx-chip","Все страны",()=>pickRegion(""));all.dataset.region="";filters.append(all);
    for(const r of regionRows){
      const b=btn("sdx-region sdx-"+r.color,"",()=>{pickRegion(r.code);scrollToSection(catalog);});b.dataset.region=r.code;
      if(r.art){const img=el("img","sdx-region-image");img.src=assetPath(r.art);img.alt="";img.loading="lazy";img.decoding="async";b.append(img);}
      const top=el("div","sdx-region-top");top.append(flagEl("sdx-flag",r.flag),el("span","sdx-region-arrow","↗"));
      b.append(top,el("strong","sdx-region-name",r.name),el("span","sdx-region-meta",nominalCount(r.count)),el("span","sdx-region-price",Number.isFinite(r.min)?`от ${currency.format(r.min)}`:"Нет доступных карт"));regionGrid.append(b);
      const chip=btn("sdx-chip",`${r.flag} ${r.name}`,()=>pickRegion(r.code));chip.dataset.region=r.code;filters.append(chip);
    }
    regionSection.hidden=regionRows.length===0||!!props.error;updateRegionSelection();
  }
  function renderPopular(){popularGrid.replaceChildren();const products=(props.products||[]).filter(p=>p.popular&&purchasable(p)).slice(0,4);popular.hidden=!!(props.loading||props.error||!products.length);if(!popular.hidden)for(const p of products)popularGrid.append(makeCard(p));}
  function renderResults(){
    if(disposed)return;const products=filterProducts(props.products||[],state);items.replaceChildren();
    count.textContent=props.loading||props.error?"":cardCount(products.length);
    reset.hidden=!(state.region||state.query||state.sort!=="catalog");status.hidden=false;
    const region=regionRows.find(r=>r.code===state.region);catalogTitle.textContent=region?`App Store · ${region.name}`:"Подарочные карты App Store";
    if(props.loading){status.textContent="Загружаем каталог…";return;}
    if(props.error){status.textContent="Не удалось загрузить каталог. Попробуйте обновить данные.";if(props.onRetry)status.append(btn("sdx-secondary","Повторить",()=>props.onRetry()));return;}
    if(!products.length){status.textContent="Карты не найдены. Измените регион или запрос.";return;}
    status.hidden=true;status.textContent="";for(const p of products)items.append(makeCard(p));
  }
  function renderRelated(){
    relatedGrid.replaceChildren();
    for(const service of props.relatedServices||[]){
      if(!service.title||!/^\/(?!\/)/.test(service.href)||/[\\\u0000-\u001f]/.test(service.href))continue;
      const link=el("a","sdx-related-link");link.href=service.href;link.append(el("strong","",service.title),el("p","",service.description||""),el("span","sdx-related-arrow","↗"));relatedGrid.append(link);
    }
    related.hidden=!relatedGrid.childElementCount;
  }
  function update(next){
    if(disposed)return;props=next;
    const src=props.heroImage||assetPath("app-store-hero.webp"),small=props.heroImageSmall||assetPath("app-store-hero-small.webp");
    if(image.getAttribute("src")!==src)image.src=src;if(source.getAttribute("srcset")!==small)source.srcset=small;
    support.hidden=!props.onSupport;rebuildRegions();renderPopular();renderResults();renderRelated();
    if(dialog.open&&selected){
      const res=resolvePurchase(props.products||[],selected);
      if(props.loading||props.error||res.status==="unavailable"){dialogMessage.textContent="Каталог обновляется или карта недоступна. Выберите карту после обновления.";continueButton.disabled=true;checked.checked=false;confirmLabel.hidden=true;}
      else if(res.status==="changed")showSelection(res.product,true);
      else if(confirmLabel.hidden)showSelection(res.product,true);
    }
  }
  update(initial);
  return {update,destroy(){disposed=true;if(dialog.open)dialog.close();shell.remove();}};
}
