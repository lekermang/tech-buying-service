// Mobile trading, private requests, price tracking and owner tools.
const Club=(()=>{
  const byId=id=>document.getElementById(id);
  const value=id=>byId(id)?.value.trim()||"";
  const checked=id=>!!byId(id)?.checked;
  const number=v=>/^\d+$/.test(v.replace(/\s+/g,""))?Number(v.replace(/\s+/g,"")):0;
  const limit=id=>value(id)?number(value(id)):null;
  const paid=()=>state.me?.manage || (state.me?.user?.accountType!=="seller" && ["PRO","BUSINESS","PREMIUM"].includes(state.me?.tariff?.code));
  const premium=()=>state.me?.manage || state.me?.tariff?.code==="PREMIUM";
  const actionBtn=(k,title,id="",primary=false)=>`<button type="button" class="btn${primary?"":" ghost"}" data-club="${k}" data-id="${esc(id)}">${title}</button>`;
  const link=(view,title)=>`<button type="button" class="btn ghost" data-view="${view}">${title}</button>`;
  const gate=()=>actionBtn("login","Войти через MAX","",true);
  const head=(symbol,title,copy,buttons="")=>`<header class="club-head"><span>${icon(symbol)}</span><h1>${title}</h1><p>${copy}</p>${buttons?`<div class="club-line">${buttons}</div>`:""}</header>`;
  const field=(id,label,attrs="")=>`<label class="field"><b>${label}</b><input id="${id}" ${attrs}></label>`;
  const choice=(id,label,list,v="")=>`<label class="field"><b>${label}</b><select id="${id}">${list.map(entry=>{
    const [key,title]=Array.isArray(entry)?entry:[entry,entry];
    return `<option value="${esc(key)}" ${key===v?"selected":""}>${esc(title)}</option>`;
  }).join("")}</select></label>`;
  const check=(id,title,on=false)=>`<label class="club-check"><input type="checkbox" id="${id}" ${on?"checked":""}/><span>${title}</span></label>`;
  function doors(home){
    const tiles=[["auctions","stopwatch","Торги","5 минут"],["used","phone","Б/у техника","Биржа"],["auto","car","Авто","И запчасти"],
      ["hot","trend","Выгодное","За неделю"],["gold","gem","Золото","Оценка"],["watches","bell","Мои цены","Уведомления"]];
    return `<section class="club-doors" aria-label="Быстрый доступ">${tiles.map(([id,s,label,hint])=>
      `<button ${id==="used"?'data-club="used"':`data-view="${id}"`}>${icon(s)}<b>${label}</b><small>${id==="auctions"&&home.liveAuctions?`Идут · ${home.liveAuctions}`:hint}</small></button>`).join("")}</section>`;
  }
  function saleFields(){
    return `<div class="club-sale">${check("quickSale","Собирать ставки 5 минут",state.quick)}
      ${state.quick?'<p class="muted">Укажите стартовую цену. Решение о продаже остаётся за вами. Если ставок нет, объявление останется на бирже.</p>':""}</div>`;
  }
  function changeSale(){
    rememberDraftForm();
    invalidateDraft();
    state.quick=checked("quickSale");
    return render(window.scrollY);
  }
  const lotTools=(lot,a)=>(a?"":actionBtn("quick","Торги на 5 минут",lot.id)+actionBtn("day","Торги на сутки",lot.id))+
    (premium()?actionBtn("pin","Закрепить на сутки",lot.id):"")+`<button class="btn ghost" data-promote="${esc(lot.id)}">Поднять</button>`;
  function remaining(end){
    const s=Math.max(0,Math.ceil((Date.parse(end)-Date.now())/1000));
    return s?[Math.floor(s/3600),Math.floor(s/60)%60,s%60].slice(s>=3600?0:1).map(n=>String(n).padStart(2,"0")).join(":"):"Время вышло";
  }
  // Update only the clock. Never discard an amount being entered or accept a bid client-side.
  setInterval(()=>{
    if(document.hidden)return;
    for(const timer of document.querySelectorAll("time[data-count]")){
      const end=timer.dataset.count;
      timer.textContent=remaining(end);
      if(Date.parse(end)<=Date.now()){
        timer.removeAttribute("data-count");
        const box=timer.closest(".club-bid");
        box.querySelectorAll("input,[data-club=bid],[data-club=stop]").forEach(b=>b.disabled=true);
      }
    }
  },1000);
  function bid(a){
    const open=a.status==="open",id=esc(a.id);
    return `<div class="club-bid">
      <div class="club-split"><b>${a.bidCount?"Лучшая ставка":"Стартовая цена"}</b>${open?`<time data-count="${esc(a.endsAt)}">${remaining(a.endsAt)}</time>`:a.chosen?"Вы выбраны":a.status==="chosen"?"Бронь":"Завершены"}</div>
      <strong>${money(a.currentPrice)}</strong><small>Ставок · ${a.bidCount}${a.mine?` · Ваша ${money(a.mine)}`:""}</small>
      ${open?a.own?`<details><summary>Закончить досрочно</summary><p>Все полученные предложения сохранятся.</p>${actionBtn("stop","Завершить торги",id)}</details>`:
        a.leading?'<p>Ваша ставка лидирует</p>':a.canBid?
        `<div class="club-line"><input id="bid-${id}" inputmode="numeric" aria-label="Ваша ставка в рублях" placeholder="от ${a.currentPrice+1} ₽">${actionBtn("bid","Поставить",id,true)}</div>`:
        link("pro","Условия участия PRO"):""}
      ${open?actionBtn("reload","Обновить ставки"):""}</div>`;
  }
  async function auctions(){
    const r=await api("/api/auctions");
    if(!r.ok)throw Error();
    const p=r.alerts||{};
    return head("stopwatch","Торги за 5 минут","Добавьте фото и укажите стартовую цену. Продавец выбирает покупателя сам. Расчёт напрямую.",actionBtn("quickSale","Выставить товар","",true))+
      (paid()||r.alerts?`<details class="card club-box"><summary>${r.alerts?"Фильтр уведомлений":"Узнавать о новых торгах"}</summary>
        ${field("bidCity","Город",`value="${esc(p.city||"")}" placeholder="Любой" maxlength="50"`)}
        ${choice("bidCategory","Товар",[["","Все категории"],...CATS],p.category)}
        ${field("bidMax","Стартовая цена до, ₽",`inputmode="numeric" placeholder="Любая" value="${p.max||""}"`)}
        ${check("bidConsent","Присылать подходящие торги в MAX",!!r.alerts)}
        ${actionBtn("alerts","Сохранить","",true)}${r.alerts?actionBtn("unalert","Отключить"):""}</details>`:
        `<div class="club-split"><span>Ставки и уведомления для PRO</span>${link("pro","Условия")}</div>`)+
      `<div class="club-split"><h2>Торги</h2>${actionBtn("reload",icon("refresh")+" Обновить")}</div>
      ${r.items.map(a=>`<article class="card club-box">
        <h3>${esc(a.listing?.title||"Объявление снято")}</h3>
        <span class="muted">${esc(a.listing?.city||"")}${a.own?" · Ваш лот":""}</span>
        ${bid(a)}${a.listing?`<button class="btn ghost" data-open="${esc(a.listingId)}">${a.own?"К предложениям":"Открыть товар"}</button>`:""}</article>`).join("")||
        `<div class="card club-box"><h3>Открытых торгов пока нет</h3><p>Можно посмотреть объявления с фиксированной ценой.</p>${link("buy","Перейти на биржу")}</div>`}`;
  }
  async function hot(){
    const r=await api("/api/highlights");
    if(!r.ok)throw Error();
    return head("trend","Выгодное","Изменения розничных цен за 7 дней и предложения на бирже.",link("auctions","Торги · "+r.live))+
      `<section class="card club-box"><h2>Стало дешевле</h2>${r.drops.map(p=>`<button class="club-row" data-retail="${esc(p.id)}"><span>${esc(MarketPrices.title(p))}<small><s>${money(p.before)}</s> · −${money(p.delta)}</small></span><b>${money(p.retailPrice)}</b></button>`).join("")||
      '<p class="muted">За неделю снижений пока нет. Откройте товар и задайте свою цену для уведомления.</p>'}
      ${link("retail","Выбрать модель")}</section>`+
      (r.featured.length?`<section><h2>Закреплённые и срочные</h2>${lotCards(r.featured)}</section>`:"");
  }
  function tracker(item,{history=[],watch:w}){
    return `<details class="club-track"><summary>${icon("bell")} ${w?"Изменить уведомление":"Следить за ценой"}</summary>
      ${history.length>1?`<h3>История цены</h3>${history.map((p,i)=>`<div class="club-split"><small>${i?"До "+esc(MarketPrices.date(p.at)):"Сейчас"}</small><b>${money(p.price)}</b></div>`).join("")}`:""}
      ${state.me?`${field("watchMax","Уведомить при цене до, ₽",`inputmode="numeric" value="${w?.max||""}" placeholder="Любая цена"`)}
      ${check("watchStock","Только при наличии у поставщика или в Калуге",w?.stock)}
      ${check("watchConsent","Разрешаю уведомления в MAX",!!w)}
      <div class="club-line">${actionBtn("watch","Сохранить",item.id,true)}${w?actionBtn("unwatch","Отключить",item.id):""}</div>`:
      `<p>Войдите, чтобы указать нужную цену или дождаться поступления.</p>${gate()}`}</details>`;
  }
  async function watches(){
    const info=head("bell","Мои цены","Выберите товар и укажите сумму. Сообщим в MAX, когда обновлённый прайс впервые подойдёт под ваши условия.",link("retail","Выбрать товар"));
    if(!state.me)return info+gate();
    const r=await api("/api/club/watches");
    if(!r.ok)throw Error();
    return info+(r.items.map(w=>`<article class="card club-box"><h3>${esc(w.title)}</h3>
      <p>${w.price?money(w.price)+" · ":""}${esc(w.label)}</p>
      <p class="muted">${w.max?"До "+money(w.max):"Любая цена"}${w.stock?" · Только в наличии":""} · ${w.matched?"Условия выполнены":"Ждём изменения"}</p>
      <div class="club-line">${w.available?`<button class="btn" data-retail="${esc(w.id)}">Открыть</button>`:""}${actionBtn("unwatch","Отключить",w.id)}</div></article>`).join("")||
      '<div class="card"><h3>Список пока пуст</h3><p class="muted">Нажмите «Следить за ценой» в карточке новой техники.</p></div>');
  }
  function estimateCard(q,manage=false){
    const status={pending:"На оценке",cancelled:"Отменена",answered:"Готов ответ"};
    return `<article class="card club-box">
      <div class="club-split"><b>${esc(q.kind)}</b><small>${status[q.status]}</small></div>
      <span class="muted">${esc(MarketPrices.date(q.createdAt))} · ${q.grade==="Не знаю"?"Проба неизвестна":"Проба "+esc(q.grade)}${q.weight?" · "+q.weight+" г":""}</span>
      ${q.note?`<p>${esc(q.note)}</p>`:""}${q.hasPhoto?actionBtn("photo","Посмотреть фото",q.id):""}
      ${q.reply?`<div class="club-answer"><b>Предварительная оценка</b><p>${esc(q.reply)}</p></div>`:""}
      ${q.status!=="pending"?"":manage?`<label class="field">Ответ участнику<textarea maxlength="350" rows="3" id="reply-${esc(q.id)}" placeholder="Укажите ориентир и от чего зависит оценка"></textarea></label>
        ${actionBtn("answer","Отправить оценку",q.id,true)}`:
        `<details><summary>Отменить заявку</summary>${actionBtn("cancel","Да, удалить фото и отменить",q.id)}</details>`}</article>`;
  }
  async function gold(){
    const intro=head("gem","Оценка золота","Укажите пробу и примерный вес или приложите фото. Владелец ответит в вашем профиле. Заявка не появляется на бирже.");
    if(!state.me)return intro+`<div class="card club-box"><h2>Закрытая заявка</h2><p>Для предварительной оценки нужен личный профиль. Это бесплатно.</p>${gate()}</div>`;
    const r=await api("/api/club/estimates");
    if(!r.ok)throw Error();
    return intro+(r.items.length?`<div class="club-split"><h2>Мои заявки</h2>${actionBtn("reload","Обновить")}</div>`+r.items.map(q=>estimateCard(q)).join(""):"")+
      `<section class="card club-box"><h2>Новая заявка</h2>
      <div class="club-pairs">${choice("goldKind","Изделие",["Кольцо","Серьги","Цепочка","Браслет","Подвеска","Другое"])}
        ${choice("goldGrade","Проба",["Не знаю","375","500","583","585","750","875","916","958","999"])}</div>
      ${field("goldWeight","Примерный вес, г",'inputmode="decimal" placeholder="Например, 4,5" maxlength="10"')}
      ${field("goldPhoto","Фото изделия",'type="file" accept="image/jpeg,image/png,image/webp"')}
      <label class="field"><b>Особенности</b><textarea id="goldNote" rows="2" maxlength="240" placeholder="Есть ли камни, повреждения или клеймо?"></textarea></label>
      <p class="muted">Не добавляйте контакты, лица и документы. Заявка хранится в приложении до 30 дней. Через сутки после ответа фото удалится при следующей активности.</p>
      ${check("goldConsent","Разрешаю передать данные владельцу для оценки и получить ответ в MAX")}
      ${actionBtn("estimate","Отправить на оценку","",true)}</section>`;
  }
  function referrals(s){
    if(state.me.user.accountType==="seller")return "";
    const count=(s.rewarded||0)%5;
    return `<section class="club-reward"><b>+7 дней за партнёра</b>
      <p>После первой подтверждённой оплаты приглашённого участника подождём 3 дня и начислим бонус. За каждого пятого добавим ещё 30 дней.</p>
      <progress max="5" value="${count}"></progress><small>До 30 дней бонуса · ${5-count} из 5</small>
      <p>Начислено дней · ${s.days||0} &nbsp; Ожидают · ${s.waiting||0}</p></section>`;
  }
  function profile(lots){
    return `<div class="club-pairs club-profile">${link("watches",icon("bell")+"Мои цены")}${link("gold",icon("gem")+"Мои оценки")}
      ${link("auctions",icon("stopwatch")+"Торги")}${link("invite",icon("share")+"Пригласить")}</div>
      ${premium()?`<section class="card club-box"><h2>Моя витрина</h2>
        ${actionBtn("shelf","Прайс с моим брендом","",true)}
        <details><summary>Статистика товаров · ${lots.length}</summary>
        ${lots.map(l=>`<button class="club-row" data-open="${esc(l.id)}"><span>${esc(l.title)}<small>Просмотры · ${Number(l.views)||0} &nbsp; Предложения · ${l.offers?.length||0}</small></span>${icon("next")}</button>`).join("")||"<p>Добавьте первый товар на витрину.</p>"}</details></section>`:""}`;
  }
  async function desk(){
    if(!state.me?.manage)return `<div class="card">Откройте кабинет владельца в MAX.</div>`;
    const {ok,summary:m,requests,posts,feed}=await api("/api/club/desk");
    if(!ok)throw Error();
    const high=Math.max(1,...m.bars.map(b=>b.value));
    const metrics=[["Участники",m.members],["Новые за 7 дней",m.joined],["Подписки",m.subscribers],["Активные лоты",m.activeLots],["Торги сейчас",m.open],["Все ставки",m.offers],["Отслеживания",m.watching],["Бонусы за друзей",m.referrals]];
    return head("shield","Кабинет владельца","Поступления от подписок за сегодня · Москва",`<strong>${money(m.today)}</strong>`)+
      `<div class="club-line">${link("payments","Проверить переводы · "+m.waiting)}${actionBtn("reload",icon("refresh")+" Обновить")}</div>
        <section class="card club-box"><h2>Закрытые оценки · ${m.estimates}</h2>${requests.length?"":"<p class='muted'>Все заявки разобраны.</p>"}</section>
        ${requests.map(q=>estimateCard(q,true)).join("")}
        <section class="card club-box"><h2>Подтверждённые оплаты</h2>
        <div class="club-pairs"><div>7 дней<br><b>${money(m.week)}</b></div><div>30 дней<br><b>${money(m.month)}</b></div></div>
        <div class="club-bars">${m.bars.map(b=>`<div><small>${b.date.slice(-2)}.${b.date.slice(5,7)}</small><meter min="0" max="${high}" value="${b.value}" aria-label="Поступления за ${b.date}"></meter><b>${money(b.value)}</b></div>`).join("")}</div>
        <p class="muted">Ежедневный отчёт в MAX при первой активности после 21:00 мск.</p>
        ${actionBtn("report",m.ownerDigest?"Отключить отчёт":"Включить отчёт",m.ownerDigest?"no":"yes")}</section>
        <section class="card club-box"><h2>Активность</h2><div class="club-pairs">${metrics.map(([label,n])=>`<div class="club-stat"><small>${label}</small><b>${n}</b></div>`).join("")}</div>
        <h3>Чаще всего отслеживают</h3>${m.heat.map(h=>`<div class="club-split"><span>${esc(h.title)}</span><b>${h.value}</b></div>`).join("")||"<p>Пока нет подписок на товары.</p>"}
        </section><section class="card club-box"><h2>Материалы для канала</h2>
        <p class="muted">${feed?"Подключён источник прайса.":"Автообновление поставщика не подключено."} Проверьте текст и время перед публикацией. Отправка вручную.</p>
        ${posts.map(p=>`<details><summary>${esc(p.time)} · ${esc(p.heading)}</summary><p class="club-post">${esc(p.body)}</p>
          <button class="btn ghost" data-copy="${esc(p.body)}">Скопировать пост</button></details>`).join("")||"<p>Нет свежих данных для подборки.</p>"}</section>`;
  }
  async function action(t){
    const {club:k,id}=t.dataset;
    const post=(route,data)=>api(route.startsWith("/")?route:"/api/club/"+route,{method:"POST",body:JSON.stringify(data)});
    const save=async(route,data,note)=>{
      const r=await post(route,data);
      if(!t.isConnected)return;
      if(!r.ok)return toast(r.message||"Не удалось сохранить изменения.");
      await render(window.scrollY);
      toast(r.matched?"Условия уже выполнены. Подписка сохранена.":note||r.note||"Готово");
    };
    if(k==="login"){
      state.afterLogin=state.view;state.entry="seller";state.joinProfile=true;state.view="home";
      return render();
    }
    if(k==="reload")return render(window.scrollY);
    if(k==="used"){state.filters=blankFilters();state.section="used";state.filterOpen=false;return navigate("buy");}
    if(k==="quickSale"){
      state.quick=true;invalidateDraft();
      return navigate("add");
    }
    if(k==="quick"||k==="day")return save("/api/auction",{listingId:id,quick:k==="quick",hours:24},"Торги открыты");
    if(k==="stop")return save("/api/auction",{auctionId:id,close:true},"Торги завершены");
    if(k==="bid")return save("/api/auction",{auctionId:id,price:number(value("bid-"+id))},"Ставка принята");
    if(k==="alerts")return save("alerts",{city:value("bidCity"),category:value("bidCategory"),max:limit("bidMax"),consent:checked("bidConsent")},"Фильтр сохранён");
    if(k==="unalert")return save("alerts",{remove:true},"Уведомления о торгах отключены");
    if(k==="pin")return save("/api/promote",{listingId:id,kind:"pin"},"Товар закреплён на сутки");
    if(k==="watch")return save("watches",{id,max:limit("watchMax"),stock:checked("watchStock"),consent:checked("watchConsent")},"Подписка сохранена");
    if(k==="unwatch")return save("watches",{id,remove:true},"Отслеживание отключено");
    if(k==="report")return save("report",{enabled:id==="yes"},"Настройки отчёта сохранены");
    if(k==="answer")return save("estimates",{action:k,id,reply:value("reply-"+id)},"Ответ отправлен в профиль");
    if(k==="cancel")return save("estimates",{action:k,id},"Заявка отменена");
    if(k==="photo"){
      const r=await post("estimates",{action:k,id});
      if(!r.ok||!r.photo)return toast("Фото недоступно");
      const img=new Image();
      img.src=r.photo;img.alt="Изделие из заявки";
      t.replaceWith(img);return;
    }
    if(k==="estimate"){
      const file=byId("goldPhoto").files[0];
      const grams=value("goldWeight").replace(",",".");
      if(!checked("goldConsent"))return toast("Подтвердите согласие на обработку заявки.");
      if(grams&&!/^\d{1,5}(\.\d{1,3})?$/.test(grams))return toast("Проверьте вес в граммах.");
      if(!grams&&!file)return toast("Укажите вес или добавьте фото изделия.");
      if(file&&file.size>15000000)return toast("Выберите фото до 15 МБ.");
      const photo=file?await compressPhoto(file):"";
      if(!t.isConnected)return;
      if(file&&(!photo||photo.length>500000))return toast("Фото не прочитано. Выберите другое изображение.");
      const request=t.dataset.request ||= crypto.randomUUID();
      return save("estimates",{action:"new",kind:value("goldKind"),grade:value("goldGrade"),weight:grams?Number(grams):null,note:value("goldNote"),photo,consent:checked("goldConsent"),request},"Заявка отправлена владельцу");
    }
    if(k==="shelf"){
      const r=await api("/api/club/shelf");
      if(!r.ok)return toast(r.message);
      return MarketPrices.show({...r,fetchedAt:Date.now()});
    }
  }
  return {doors,profile,referrals,changeSale,saleFields,lotTools,auctions,hot,watches,tracker,bid,gold,desk,action};
})();
