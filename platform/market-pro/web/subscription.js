// Subscription screens shared by the MAX profile and the separate owner console.
(() => {
  const clean = v => String(v ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
  const money = n => Number(n).toLocaleString("ru-RU") + " ₽";
  const date = iso => iso ? MarketPrices.date(iso) : "без ограничения срока";
  const days = n => n+" "+(n%100>=11 && n%100<=14 ? "дней" : n%10===1 ? "день" : n%10>=2 && n%10<=4 ? "дня" : "дней");
  const names = {tested:"Тест, без начисления",partial:"Частичный возврат",refunded:"Возврат",pending:"Ждём перевод",receipt_uploaded:"На проверке",need_info:"Уточните перевод",paid:"Оплачен",cancelled:"Отменён",expired:"Срок истёк",rejected:"Не подтверждён"};
  const tag = i => `<span class="sub-tag sub-${clean(i.status)}">${i.online&&i.status==="pending"?"Проверяем Яндекс Пэй":names[i.status] || "Уточнить статус"}</span>`;
  const refresh = `<button type="button" class="sub-link" data-sub="refresh">Обновить</button>`;
  const field = (label,value,copy) => `<div class="sub-detail"><span><small>${label}</small><b>${clean(value)}</b></span>
    ${copy?`<button class="sub-link" data-sub="copy" data-value="${clean(copy)}" aria-label="Скопировать · ${label}">Копировать</button>`:""}</div>`;
  const phone = value => String(value).replace(/^(\+7)(\d{3})(\d{3})(\d{2})(\d{2})$/,"$1 $2 $3-$4-$5");
  function summary(me) {
    const m=me.membership, privateUser=me.user.accountType==="seller";
    const admin=me.user.platformRole==="SUPER_OWNER";
    if (admin) return `<section class="sub-hero"><small>Управление площадкой</small><h2>Кабинет владельца</h2>
      <p>${me.manage ? "Переводов на проверке · "+(me.waiting||0) : "Откройте приложение заново через MAX для проверки входа."}</p>
      ${me.manage?'<button data-view="payments">Платежи →</button>':""}${me.manage?'<button data-view="desk">Сводка и заявки →</button>':""}<a href="/owner">Управление</a></section>`;
    const free=privateUser || m.plan==="FREE";
    return `<section class="sub-hero"><small>${privateUser?"Личный профиль":"Бизнес-профиль"}</small>
      <h2>${privateUser?"Бесплатный доступ":free?"Базовый доступ":m.trial?"Пробный PRO":m.plan}</h2>
      <p>${free?(privateUser?"Смотрите товары и продавайте свои вещи.":"Просмотр открыт. Для сделок с магазинами нужен PRO."):m.until?`До ${date(m.until)} · осталось ${days(m.left)}`:"Без ограничения срока"}</p>
      ${m.current?`<p>${clean(m.current.number)} · ${m.current.online?"Яндекс Пэй":names[m.current.status]} · ${money(m.current.amountRub)}</p>`:""}
      <button data-view="pro">${m.current?"Открыть счёт":privateUser?"Возможности PRO":"Подписка"} →</button></section>`;
  }
  function plansText(d) {
    const offer=d?.offers?.find(p=>p.code==="PRO");
    return offer ? `${d.trialDays ? "Первые "+days(d.trialDays)+" PRO бесплатно, один раз. " : ""}PRO · ${money(offer.amountRub)} за ${days(offer.days)}. Автосписаний нет.` : "Тарифы и срок доступа доступны в профиле. Автосписаний нет.";
  }
  const onlineTitle=(split,rub)=>"Яндекс Пэй"+(split&&rub>=16?" · Сплит при одобрении":"");
  const ypLabels={creating:"Проверяем заказ",pending:"Ожидаем оплату",review:"Сверяем платёж",paid:"Оплата подтверждена",tested:"Тест завершён без выдачи",refunded:"Возврат",partial:"Частичный возврат",cancelled:"Отменён"};
  function choice(c,kind,item){
    const retail=kind==="retail",rub=retail?item.payable:item.amountRub;
    if(!c||!rub||(!retail&&!c.products.includes(item.code)))return "";
    return `<details class="sub-plan" data-yp><summary>${onlineTitle(c.split,rub)}</summary>
      <p>${c.test?"Тест без списания и выдачи. Укажите тестовую почту.":"Сумма и способ оплаты будут видны в Яндекс Пэй. Один платёж без автопродления."}</p>
      <label class="field">Электронная почта для чека<input type="email" required data-ypmail autocomplete="email" maxlength="200"></label>
      <button class="sub-button" data-sub="ypstart" data-kind="${kind}" data-plan="${clean(item.code)}"
        data-id="${clean(item.id)}" data-amount="${rub}" data-days="${item.days||0}" data-intent="${crypto.randomUUID()}">Перейти к оплате · ${money(rub)}</button>
      <p role="status" data-feedback></p></details>`;
  }
  function pendingCard(pay){
    if(!pay)return '<p>Обновите данные заказа.</p>';
    const active=["creating","pending","review"].includes(pay.state);
    return `<section class="sub-card"><b>Яндекс Пэй · ${money(pay.amount)}</b>
      <p role="status">${pay.test?"Тест · ":""}${ypLabels[pay.state]||"Статус уточняется"}</p>
      ${active?'<p>После списания не платите повторно. Статус сверяется автоматически.</p>':""}
      ${active&&pay.url?`<button class="sub-button" data-sub="ypresume" data-test="${pay.test?"yes":"no"}" data-link="${clean(pay.url)}">Вернуться к оплате</button>`:""}
      ${active?`<button class="sub-link" data-sub="ypcheck" data-id="${clean(pay.id)}">Проверить оплату</button>`:""}
      <p role="status" data-feedback></p></section>`;
  }
  function retailRow(item){
    const labels={accepted:"Заявка принята",new:"Ждём подтверждения",confirmed:"Заказ подтверждён",cancelled:"Заказ отменён",issued:"Выдан",returned:"Возвращён"};
    return `<section class="sub-card"><b>${clean(item.number)} · ${clean(item.title)}</b>
      <p>${clean(labels[item.status]||"В обработке")} · ${item.retailPrice?money(item.retailPrice):"Цена уточняется"}</p>
      ${item.payment?pendingCard(item.payment):""}
      ${!item.payment||["cancelled","tested"].includes(item.payment.state)?choice(item,"retail",item):""}</section>`;
  }
  function goToPay(url,test){
    const u=new URL(url);
    const origins=test?["https://sandbox.pay.yandex.ru","https://sandbox.pay.ya.ru"]:["https://pay.yandex.ru","https://pay.ya.ru"];
    if(!origins.includes(u.origin)||u.username||u.password||!url.startsWith(u.origin+"/")||/[\s\\]/.test(url))
      throw Error("Ссылка не подтверждена. Проверьте заказ.");
    if(window.WebApp?.openLink)window.WebApp.openLink(u.href);
    else location.assign(u.href);
  }
  function bill(b,bank) {
    const pending=b.status==="pending";
    return `<section class="sub-card" id="invoiceBox">
      <div class="sub-line"><b>Счёт ${clean(b.number)}</b>${tag(b)}</div>
      <div class="sub-sum">${money(b.amountRub)}</div>
      <p>${clean(b.tariff)}${b.days?" · "+days(b.days):""}${b.discountRub?" · скидка "+money(b.discountRub):""}</p>
      ${pending && bank ? `<p>Оплатите до ${date(b.expiresAt)}. Проверьте сумму и получателя в приложении банка.</p>
        ${bank.method==="phone" ? field("Банк",bank.bankName)+field("Перевод по телефону",phone(bank.phone),bank.phone) : field("Банк",bank.bankName)+field("Расчётный счёт",bank.account,bank.account)+field("БИК",bank.bik,bank.bik)+(bank.inn?field("ИНН",bank.inn,bank.inn):"")}
        ${field("Получатель",bank.recipient)}
        ${field(bank.method==="phone"?"Сообщение, если доступно":"Назначение",b.purpose,b.purpose)}
        <p>Если получатель не совпадает, остановитесь. Этот счёт только за доступ к площадке.</p>`:""}
      ${b.status==="receipt_uploaded" ? `<p>Владелец сверяет поступление по выписке. Результат появится здесь и в событиях. Не платите повторно.</p>
        <button class="sub-button" data-sub="refresh">Проверить статус</button>` : `
        ${!pending?`<p class="sub-warn">${clean(b.reviewNote||"Проверьте номер операции")}. Переводить деньги ещё раз не нужно.</p>`:""}
        <label class="field">Номер банковской операции<input id="receiptText" autocomplete="off" maxlength="90" placeholder="Из квитанции о переводе"></label>
        <p>Не вводите данные карты, пароли и коды из СМС.</p>
        <button class="sub-button" data-sub="report" data-id="${clean(b.id)}">${pending?"Я перевёл · на проверку":"Отправить уточнение"}</button>
        ${pending?`<details><summary>Отменить неоплаченный счёт</summary><button class="sub-link" data-sub="cancel" data-id="${clean(b.id)}">Я не переводил деньги. Отменить</button></details>`:""}`}
      </section>`;
  }
  function personal(me,m,roles) {
    const seller=me.user.accountType==="seller";
    const active=m.plan!=="FREE" && !m.trial;
    const plans=m.offers.filter(o=>!active||m.plan===o.code);
    const heading=`<div class="sub-line"><button class="sub-link" data-view="profile">← Профиль</button><h2>Подписка</h2>${refresh}</div>`;
    if (me.user.platformRole==="SUPER_OWNER") return heading+summary(me);
    if (seller) return heading+`<div class="sub-card"><h2>Продажа своих вещей бесплатна</h2><p>Для профессиональной торговли можно перевести этот профиль в бизнес. Товары и сделки сохранятся. Витрина станет доступна в списке магазинов.</p><p>${plansText(m)}</p>
      <details><summary>Перейти на бизнес-профиль</summary>
      <label class="field">Ваша деятельность<select id="changeRole">${Object.entries(roles).map(([v,n])=>`<option value="${v}">${n}</option>`).join("")}</select></label>
      <button class="sub-button" data-sub="business">Включить бизнес-профиль</button></details></div>`;
    return heading + (m.current ? (m.current.online?pendingCard(m.yapay?.order):bill(m.current,m.bank)) : `
      <div class="sub-card"><b>${active?"Действует "+m.plan:m.trial?"Пробный PRO":"Бесплатный просмотр"}</b>
      <p>${m.until?`Доступ до ${date(m.until)}. Оплаченные дни прибавим к оставшемуся сроку.`:"Просматривать каталог и биржу можно бесплатно."}</p>
      <p>PRO открывает массовую загрузку, чат, торг и бронь на профессиональных витринах. Телефон продавец открывает сам.</p>
      ${m.last?.status==="rejected"?`<p class="sub-warn">Счёт ${clean(m.last.number)} не подтверждён. ${clean(m.last.reviewNote)} Если вы переводили деньги, не платите повторно.</p>`:""}
      ${m.last?.status==="expired" ? '<p class="sub-warn">Срок счёта истёк. Если уже оплатили, обратитесь в поддержку до повторной оплаты.</p>':""}
      ${active&&!m.until?"":plans.map(p=>`<div class="sub-plan"><div class="sub-line"><b>${p.code}</b><strong>${money(p.amountRub)}</strong></div>
        <p>${p.code==="PREMIUM"?"Фирменный прайс с QR витрины, выделение лота и статистика по товарам.":p.code==="BUSINESS"?"Увеличенный лимит для магазинов и оптовых поставщиков.":"Ставки на выкуп, чат, торг и массовая загрузка."}</p>
        <small>${days(p.days)} · до ${p.listings} объявлений${p.discountRub?" · скидка "+money(p.discountRub):""}</small>
        ${choice(m.yapay,"subscription",p)}
        <button class="sub-button" data-sub="create" data-plan="${p.code}">${m.yapay?"Счёт для перевода":active?"Продлить":"Получить счёт"} · ${money(p.amountRub)}</button></div>`).join("")}
        <p>При переводе по реквизитам владелец сверяет поступление вручную. Автосписаний нет.</p></div>`)
      + `<section class="sub-card"><h3>История счетов</h3>${m.history.map(i=>`<div class="sub-history"><div class="sub-line"><b>${clean(i.number)} · ${money(i.amountRub)}</b>${tag(i)}</div><small>${clean(i.tariff)} · ${date(i.paidAt||i.createdAt)}</small>${i.reviewNote?`<p>${clean(i.reviewNote)}</p>`:""}</div>`).join("") || "<p>Закрытых счетов пока нет</p>"}<a href="/legal" target="_blank" rel="noopener">Условия доступа</a></section>`;
  }
  function reviewRow(i) {
    return `<div class="sub-review"><div class="sub-line"><b>${clean(i.number)} · ${clean(i.tariff)}</b><strong>${money(i.amountRub)}</strong></div>
      <p>${clean(i.name)} · ${date(i.receiptAt||i.createdAt)}</p>
      ${i.reference ? field("Номер от клиента",i.reference):""}
      <small>${i.method==="yapay"?"Яндекс Пэй":i.method==="phone"?"Сбербанк · по телефону":"Расчётный счёт"}${i.days?" · "+days(i.days):""}</small>
      ${i.status==="receipt_uploaded" ? `<details><summary>Сверить перевод</summary>
        <label class="field">Номер входящей операции в банке<input data-bank maxlength="64" autocomplete="off" placeholder="Из своей выписки"></label>
        <label class="sub-check"><input type="checkbox" data-verified>В выписке есть зачисление ${money(i.amountRub)} по счёту ${clean(i.number)}</label>
        <button class="sub-button" data-sub="confirm" data-id="${clean(i.id)}" data-rev="${i.revision}" data-amount="${i.amountRub}">Подтвердить и открыть ${clean(i.tariff)}</button>
        <label class="field">Если есть расхождение<input data-note maxlength="200" placeholder="Сообщение клиенту"></label>
        <div class="sub-line">${["clarify","reject"].map((a,j)=>`<button class="sub-link" data-sub="${a}" data-id="${clean(i.id)}" data-rev="${i.revision}">${j?"Отклонить":"Уточнить"}</button>`).join("")}</div></details>`:tag(i)}
      ${i.reviewNote?`<p>${clean(i.reviewNote)}</p>`:""}
      ${i.bankSuffix?`<p>Зачисление •••• ${clean(i.bankSuffix)} · доступ до ${date(i.accessUntil)}</p>`:""}
      <p role="status" data-feedback></p></div>`;
  }
  function desk(d, ownerConsole=false) {
    const c=d.transfer;
    return `<section class="sub-card"><div class="sub-line"><h2>Платежи</h2>${refresh}</div>
      <div class="sub-stats"><span>На проверке<b>${d.waiting.length}</b></span><span>Активных<b>${d.active}</b></span><span>За 30 дней<b>${money(d.revenue)}</b></span></div>
      <p>${c?.enabled?"Сбербанк · перевод по телефону":"Перевод на расчётный счёт ИП"}</p>
      ${!d.ownerLinked&&ownerConsole?'<p class="sub-warn">Для проверки платежей в MAX закрепите свой подтверждённый профиль в разделе «Владелец в MAX».</p>':""}
      ${d.waiting.map(reviewRow).join("")||"<p>Все поступления проверены. Новых заявок нет.</p>"}
      <details><summary>Ждём клиента · ${d.open.length}${d.open.some(i=>i.status==="need_info")?" · на уточнении "+d.open.filter(i=>i.status==="need_info").length:""}</summary>${d.open.map(reviewRow).join("")}</details>
      <details><summary>Последние решения · ${d.recent.length}</summary>${d.recent.map(reviewRow).join("")}</details>
      ${c?`<details><summary>Реквизиты для новых счетов</summary>
        ${field("Сбербанк",phone(c.phone))}${field("Получатель",c.recipient)}
        <p>Ранее созданные счета сохранят прежние реквизиты. Сервис не формирует кассовые чеки.</p>
        <label class="sub-check"><input type="checkbox" data-verified>${c.enabled?"Переключить новые счета на счёт ИП":"Получатель уполномочен, реквизиты и порядок выдачи чеков проверены"}</label>
        <button class="sub-button" data-sub="transfer" data-key="${c.key}" data-enable="${!c.enabled}">${c.enabled?"Вернуть счёт ИП":"Включить Сбербанк"}</button></details>`:""}
      <p role="status" data-feedback></p></section>`;
  }
  async function handle(t,{api,refresh,notify,ownerConsole=false}) {
    const {sub,id,plan,rev,amount,key,enable,value}=t.dataset;
    const root=t.closest(".sub-review,.sub-card");
    const note=root?.querySelector(":scope > [data-feedback]");
    const say=msg=>{ if(note) note.textContent=msg; else notify(msg); };
    if (sub==="refresh") return refresh();
    if (sub==="copy") {
      try {await navigator.clipboard.writeText(value);t.textContent="Готово";}
      catch {window.prompt("Скопируйте значение",value);}
      return;
    }
    const post=(route,body)=>api("/api/"+route,{method:"POST",body:JSON.stringify(body)});
    const scope=t.closest("details");
    const verified=!!scope?.querySelector("[data-verified]")?.checked;
    let result;
    if(sub==="ypresume")return goToPay(t.dataset.link,t.dataset.test==="yes");
    if(sub==="ypstart"||sub==="ypcheck"){
      if(t.disabled)return;
      const mail=t.closest("[data-yp]")?.querySelector("[data-ypmail]");
      if(sub==="ypstart"&&(!mail||!mail.reportValidity()))return;
      t.disabled=true;
      try{
        const r=sub==="ypcheck"?await post("yapay/check",{id}):await post("yapay/start",{
          kind:t.dataset.kind,orderId:id,tariff:plan,email:mail.value.trim(),intent:t.dataset.intent,
          expected:Number(amount),days:Number(t.dataset.days)});
        if(r.ok&&r.payment?.url)goToPay(r.payment.url,r.payment.test);
        if(t.isConnected)await refresh();
        if(!r.ok)notify(r.message||"Откройте заказ повторно.");
      }catch{notify("Проверьте статус заказа. Не платите повторно.");}
      finally{t.disabled=false;}
      return;
    }
    if (sub==="transfer") {
      if (!verified) return say("Подтвердите проверку реквизитов.");
      result=await post(ownerConsole?"owner/transfer":"payments/transfer",{key,enabled:enable==="true",verified});
    } else if (["confirm","reject","clarify"].includes(sub)) {
      if (sub==="confirm"&&!verified) return say("Сначала сверьте поступление в выписке.");
      result=await post(ownerConsole?"owner/invoice":"payments/review",{
        action:sub,invoiceId:id,revision:Number(rev),amountRub:Number(amount),verified,
        note:scope.querySelector("[data-note]").value,bankReference:scope.querySelector("[data-bank]").value
      });
    } else if(sub==="create") result=await post("invoice",{tariff:plan});
    else if(sub==="cancel") result=await post("subscription/cancel",{invoiceId:id});
    else if(sub==="business") result=await post("subscription/business",{role:document.getElementById("changeRole").value});
    else if(sub==="report") result=await post("receipt",{invoiceId:id,receiptText:document.getElementById("receiptText").value});
    if (!result?.ok) return say(result?.message || "Проверьте вход и обновите статус.");
    if (t.isConnected) await refresh();
  }
  globalThis.MarketSubscription=Object.freeze({summary,plansText,personal,desk,handle,retailRow});
})();
