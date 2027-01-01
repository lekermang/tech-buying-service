const esc = (value) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const box = document.getElementById("owner");
const tokenKey = "mp_owner";

async function api(path, options = {}) {
  const token = localStorage.getItem(tokenKey) || "";
  const res = await fetch(path, {
    ...options,
    headers: { "content-type": "application/json", "x-market-token": token, ...(options.headers || {}) },
  });
  return res.json();
}

function login() {
  box.innerHTML = `<div class="card"><h3>Вход владельца</h3><p class="muted">Введите токен кабинета.</p><label class="field">Токен<input id="tok" type="password" autocomplete="off"/></label><button class="btn" id="in">Открыть кабинет</button></div>`;
  document.getElementById("in").onclick = () => {
    localStorage.setItem(tokenKey, document.getElementById("tok").value.trim());
    render();
  };
}

async function render() {
  const data = await api("/api/owner/dashboard");
  if (!data.ok) return login();
  const invites = await api("/api/owner/invites");
  const promo = await api("/api/owner/promo-kit");
  const growth = await api("/api/owner/development");
  const sync = await api("/api/owner/sync");
  const retail = await api("/api/owner/retail");
  const maxNotes = await api("/api/owner/max-notices");
  const team = data.team || { employees: [], assistants: [], tasks: [] };
  const empOpts = team.employees.map((e) => `<option value="employee:${e.id}">${e.name}</option>`).join("");
  const asOpts = team.assistants.map((a) => `<option value="assistant:${a.id}">${a.name}</option>`).join("");
  const empPick = team.employees.map((e) => `<option value="${e.id}">${e.name}</option>`).join("");
  box.innerHTML = `
    <section class="hero"><div class="hero-copy"><h1>Кабинет владельца</h1><p>Платежи подтверждайте только после поступления денег. Чек сам подписку не включает.</p></div></section>
    <section class="card price-panel">
      <div class="owner-top"><h2>Новая техника</h2><strong>${retail.catalog || 0}</strong></div>
      <p>Прайс поставщика · ${esc(MarketPrices.date(retail.lastPriceUpdate))}<br>Устаревших цен · ${retail.expired || 0}</p>
      <button class="btn" id="ownerPrices">Собрать прайс от закупки</button>
      <button class="btn ghost" id="ownerChannel">Подготовить пост для MAX</button>
      <small id="deskStatus" role="status"></small>
      <details><summary>Обновить цены и наличие</summary>
        <h3>Telegram · DanEL</h3>
        ${retail.telegramMode==="off"?"":`<p>${retail.telegramForward?"Личная пересылка владельца":"Сообщения группы поставщика"}</p>`}
        <p>${retail.telegramMode==="auto"?"Обновление знакомых моделей включено":retail.telegramMode==="preview"?"Проверка без изменения цен":"Автоматический приём не подключён"}</p>
        ${retail.telegram?`<p>${esc(retail.telegram.message)} · ${esc(MarketPrices.date(retail.telegram.checkedAt))}<br>
          К обновлению · ${Number(retail.telegram.matched||0)} · Не сопоставлено · ${Number(retail.telegram.unknown||0)}
          ${retail.telegram.lastApplied?"<br>Последнее применение · "+esc(MarketPrices.date(retail.telegram.lastApplied)):""}</p>
          ${(retail.telegram.sample||[]).map(row=>`<p>${esc(row.title)} · ${row.amount?Number(row.amount).toLocaleString("ru-RU")+" ₽":"По запросу"}</p>`).join("")}`:""}
        <button class="btn ghost" id="telegramList">Собрать прайс из Telegram без публикации</button>
        <p>Автозагрузка · ${retail.feedEnabled ? "раз в 15 минут" : "источник не подключён"}</p>
        ${retail.feedEnabled ? `<p>${esc(retail.feed?.message || "Ожидаем первую проверку")} ${esc(MarketPrices.date(retail.feed?.checkedAt))}</p>
        <button class="btn" id="fetchFeed">Загрузить прайс сейчас</button>` : ""}
        <label class="field">Источник для обновления<select id="importSource">
          <option value="auto">Определить по тексту</option><option value="telegram">Telegram · DanEL</option>
          <option value="vk">VK</option><option value="plain">Обычный прайс</option>
        </select></label>
        <label class="field">Вставьте прайс поставщика<textarea id="retailPriceText" placeholder="Категория: iPhone 17&#10;17 Pro 256 Black — 105 000 ₽ ✅"></textarea></label>
        <label class="field">Дата прайса по Москве<input type="datetime-local" id="sourceDate"></label>
        <button class="btn" id="retailPreview">Проверить строки</button>
        <p id="previewResult" role="status"></p>
        <button class="btn" id="retailImport" hidden>Обновить распознанные товары</button>
        <p>Для DanEL скопируйте сообщение с «Категория» целиком. Сверьте закупку и время перед обновлением. Проверка доступности источников цены не меняет.</p>
        <button class="btn ghost" id="retailMonitor">Проверить доступность</button>
      </details>
      <details><summary>Наценка на витрине и история</summary>
        <p>Эта настройка меняет цены для покупателей. Для разовой отправки используйте «Собрать прайс».</p>
        <label class="field">Общая наценка, ₽<input type="number" min="0" inputmode="numeric" id="retailMarkup" value="${esc(retail.settings?.markupRub ?? 3000)}"></label>
        <button class="btn ghost" id="retailSaveMarkup">Пересчитать витрину</button>
        ${(retail.importReports || []).slice(0,5).map(r=>`<p>${esc(MarketPrices.date(r.at))} · Добавлено ${r.added} · Изменено ${r.changed??r.updated} · Пропущено ${r.skipped||0}</p>`).join("")}
      </details>
      <details><summary>Продвижение канала MAX</summary>
        <div class="channel-qr">${promo.channelQr || ""}</div>
        <p>Покажите код у стойки выдачи. Он ведёт прямо в канал MARKET PRO.</p>
        <button class="btn ghost" id="downloadChannel">Скачать QR-код для печати</button>
        <button class="btn ghost" data-copy="${esc(MarketPrices.channel)}">Скопировать ссылку на канал</button>
        ${(promo.posts || []).filter(p=>p.id==="pin" || p.id==="poll").map(post=>`<p>${esc(post.text).replaceAll("\n","<br>")}</p><button class="btn ghost" data-copy="${esc(post.text)}">${post.id==="pin"?"Копировать закреп":"Копировать опрос"}</button>`).join("")}
      </details>
      <details><summary>Переходы в канал за 30 дней · ${retail.channelClicks || 0}</summary>
        <p>Главная · ${retail.channelSources?.home || 0}<br>Каталог · ${retail.channelSources?.retail || 0}<br>Карточки · ${retail.channelSources?.product || 0}<br>Промостраница · ${retail.channelSources?.promo || 0}</p>
        <p>Считаем нажатия. Число подписчиков смотрите в MAX.</p>
      </details>
      <a href="/promo">Страница для подписчиков</a>
    </section>
    <div class="card"><h3>Развитие платформы</h3>
      <p>Готовность по модулям: <b>${growth.ready || 0}%</b>. Это оценка рабочих частей, не обещание запуска.</p>
      ${(growth.modules || []).map((item) => `<p><b>${esc(item.title)}</b> · ${item.ready}% · ${esc(item.status)}<br><span class="muted">${esc(item.note)}</span></p>`).join("")}
      <p>Пользователи: ${growth.users || 0} · полки: ${growth.shops || 0} · объявления: ${growth.listings || 0} · оплаты: ${growth.paidSubscriptions || 0} · сделки: ${growth.confirmedDeals || 0}</p>
      <h3>Блокеры</h3>
      ${(growth.blockers || []).map((item) => `<p>${esc(item)}</p>`).join("")}
      <h3>Дальше</h3>
      ${(growth.next || []).map((item) => `<p>${esc(item)}</p>`).join("")}
    </div>
    <div class="grid">
      <div class="card tone-0"><b>Выручка сегодня</b><div class="stat">${data.revenueToday || 0} ₽</div></div>
      <div class="card tone-1"><b>Выручка месяц</b><div class="stat">${data.revenueMonth || 0} ₽</div></div>
      <div class="card tone-2"><b>Чистая прибыль</b><div class="stat">${data.netProfit || 0} ₽</div></div>
      <div class="card tone-3"><b>Конверсия</b><div class="stat">${data.conversion || 0}%</div></div>
      <div class="card tone-0"><b>Новые пользователи</b><div class="stat">${data.newUsers || 0}</div></div>
      <div class="card tone-1"><b>Новые магазины</b><div class="stat">${data.newShops || 0}</div></div>
      <div class="card tone-2"><b>Объявления</b><div class="stat">${data.listings || 0}</div></div>
      <div class="card tone-3"><b>Предложения</b><div class="stat">${data.offers || 0}</div></div>
      <div class="card tone-0"><b>Подтверждённые сделки</b><div class="stat">${data.confirmedDeals || 0}</div></div>
      <div class="card tone-1"><b>Ожидают оплаты</b><div class="stat">${(data.paymentsPending || []).length}</div></div>
      <div class="card tone-0"><b>Продавцы</b><div class="stat">${data.freeSellers || 0}</div></div>
      <div class="card tone-1"><b>Активные PRO</b><div class="stat">${data.activePro || 0}</div></div>
      <div class="card tone-2"><b>Пробные</b><div class="stat">${data.trialPro || 0}</div></div>
      <div class="card tone-3"><b>Просроченные</b><div class="stat">${data.expiredPro || 0}</div></div>
      <div class="card tone-4"><b>Выручка</b><div class="stat">${data.revenueSubscriptions} ₽</div></div>
      <div class="card tone-0"><b>Скидки</b><div class="stat">${data.referralDiscounts || 0} ₽</div></div>
      <div class="card tone-1"><b>Расходы</b><div class="stat">${data.expensesRub || 0} ₽</div></div>
      <div class="card tone-2"><b>Продления</b><div class="stat">${data.renewals || 0}</div></div>
    </div>
    <div class="card"><h3>Розничный магазин</h3>
      <p>Заказы сегодня: <b>${retail.ordersToday || 0}</b> · продажи: <b>${retail.salesToday || 0}</b> · каталог: <b>${retail.catalog || 0}</b></p>
      <p>Выручка: ${retail.revenue || 0} ₽ · закупка: ${retail.purchaseCost || 0} ₽ · маржа: ${retail.margin || 0} ₽</p>
      <p>Ожидают: ${retail.pending || 0} · последнее обновление цен: ${esc(retail.lastPriceUpdate || "ещё не было")}</p>
      ${retail.stale ? "<p>Цены устарели и не выдаются покупателю как текущие.</p>" : ""}
      <h3>Заказы</h3>
      ${(retail.orders || []).slice(0, 20).map((order) => `<p><b>${esc(order.number)}</b> · ${esc(order.name)} · ${esc(order.phone)} · ${esc(order.title)} · ${esc(order.status)}
        <br>Розница ${esc(order.retailPriceAtOrder || "уточнить")} · закупка ${esc(order.supplierPriceAtOrder || "уточнить")} · маржа ${esc(order.margin || "уточнить")}
        <button class="btn" data-retailstatus="${esc(order.id)}" data-status="accepted">Принять</button>
        <button class="btn ghost" data-retailstatus="${esc(order.id)}" data-status="confirmed">Подтвердить</button>
        <button class="btn ghost" data-retailstatus="${esc(order.id)}" data-status="issued">Выдан</button>
        <button class="btn ghost" data-retailstatus="${esc(order.id)}" data-status="cancelled">Отменить</button></p>`).join("") || "<p class='muted'>Розничных заказов пока нет.</p>"}
    </div>
    <div class="card"><h3>LIVE SYNC</h3>
      <p>Синхронизировано на витрине: <b>${sync.synced || 0}</b> · скрыто по нулевому остатку: <b>${sync.hidden || 0}</b></p>
      ${(sync.integrations || []).map((item) => `<p><b>${esc(item.title)}</b> · ${esc(item.status)} · товаров ${item.lastCount || 0}<br><span class="muted">Последнее обновление: ${esc(item.lastOkAt || "ещё не было")} ${item.stale ? "· остатки могут быть неактуальны" : ""} ${item.lastError ? `· ${esc(item.lastError)}` : ""}</span></p>`).join("") || "<p class='muted'>Интеграции ещё не запускались.</p>"}
      <button class="btn" id="syncNow">Обновить остатки Скупка24</button>
      <p class="muted"><a href="/live-sync">Документация подключения CRM, 1С и МойСклад</a></p>
      <h3>Журнал синхронизации</h3>
      ${(sync.log || []).slice(0, 12).map((item) => `<p>${esc(item.at)} · ${esc(item.action)} · ${esc(item.externalId || item.source || "")}</p>`).join("") || "<p class='muted'>Записей пока нет.</p>"}
    </div>
    <div class="card"><h3>Приоритетный выкуп</h3>
      ${(data.interesting || data.priority || []).map((lot) => `<p>${lot.title} · ${lot.price} ₽
        <button class="btn" data-buy="${lot.id}">Покупаю</button>
        <button class="btn ghost" data-skip="${lot.id}">На биржу</button></p>`).join("") || "<p class='muted'>Нет интересных лотов</p>"}
    </div>
    <div class="card"><h3>Личные уведомления в MAX</h3>
      <p>Владельцу: розничный заказ, чек, счёт, сделка, спор, жалоба, смена статуса заказа.</p>
      <p>Участникам: бронь, предложение, чат, открытие телефона, оплата PRO, окончание подписки, статус розничного заказа, новый товар на полке, снижение цены.</p>
      <p>В очереди: <b>${maxNotes.queued || 0}</b> · доставлено: <b>${maxNotes.sent || 0}</b> · ошибок: <b>${maxNotes.error || 0}</b></p>
      ${(maxNotes.last || []).map((item) => `<p>${esc(item.createdAt)} · ${esc(item.type || "событие")} · ${esc(item.status)}<br><span class="muted">${esc(item.text)}${item.error ? ` · ${esc(item.error)}` : ""}</span></p>`).join("") || "<p class='muted'>Отправок ещё не было.</p>"}
      <button class="btn" id="maxTest">Проверить доставку мне в MAX</button>
    </div>
    <div class="card"><h3>SUPER_OWNER</h3>
      <p>${data.settings?.superOwnerMaxUserId ? "Владелец закреплён. Повторно закреплять не нужно." : "Ещё не закреплён. Нужен вход владельца через MAX."}</p>
      ${data.settings?.superOwnerMaxUserId ? "" : `${(data.maxLogins || []).map((item) => `<p>${item.name || "MAX"} · ${item.maxUserId} <button class="btn" data-bind="${item.maxUserId}">Закрепить</button></p>`).join("") || "<p class='muted'>Подтверждённых входов MAX пока нет.</p>"}
      <label class="field">initData Mini App<textarea id="ownerInit" rows="3" placeholder="Вставьте initData после входа в MAX"></textarea></label>
      <button class="btn" id="bindSuper">Закрепить SUPER_OWNER</button>`}
    </div>
    <div class="card"><h3>Постоянные приглашения</h3>
      ${(invites.invites || []).map((item) => `<p><b>${item.title}</b><br>${item.startapp}<br>${item.web || ""}<br><button class="btn ghost" data-copy="${esc(item.startapp)}">Скопировать</button></p>`).join("")}
    </div>
    <div class="card"><h3>Бесплатное продвижение</h3>
      <p class="muted">Сначала продавцы, потом перекупы. Рассылок нет. Пост в канал публикуйте сами, пока бот не администратор канала.</p>
      <p><a href="/promo">Открыть посадочную страницу</a> · <a href="/kaluga">Калуга</a> · <a href="/for-sellers">Продавцам</a> · <a href="/for-buyers">Скупщикам</a></p>
      ${(promo.posts || []).map((item) => `<p><b>${esc(item.title)}</b><br>${esc(item.text).replaceAll("\n", "<br>")}<br><button class="btn ghost" data-copy="${esc(item.text)}">Скопировать пост</button></p>`).join("")}
      ${(promo.week || []).map((item) => `<p><b>${esc(item.day)}</b> · ${esc(item.action)}</p>`).join("")}
    </div>
    <div class="card"><h3>Платежи</h3>
      ${(data.paymentsPending || []).map((inv) => `<p>${inv.number} · ${inv.amountRub} ₽ · ${inv.status}
        <button class="btn" data-pay="${inv.id}">Подтвердить</button>
        <button class="btn ghost" data-rej="${inv.id}">Отклонить</button></p>`).join("") || "<p class='muted'>Очередь пуста</p>"}
    </div>
    <div class="card tone-3">
      <h3>Сотрудники</h3>
      <label class="field">Имя<input id="empName" placeholder="Менеджер Анна"/></label>
      <label class="field">Роль<input id="empRole" placeholder="Закупки"/></label>
      <label class="field">Права<select id="empStaffRole"><option value="moderator">Модератор</option><option value="operator">Оператор</option><option value="admin">Администратор</option></select></label>
      <button class="btn" id="addEmp">Добавить сотрудника</button>
      ${(team.employees || []).map((e) => `<p>${e.name} · ${e.role} · код ${e.accessCode}</p>`).join("") || "<p class='muted'>Сотрудников нет</p>"}
    </div>
    <div class="card tone-1">
      <h3>Помощники сотрудников</h3>
      <label class="field">Сотрудник<select id="asEmp">${empPick}</select></label>
      <label class="field">Имя помощника<input id="asName" placeholder="Помощник Игорь"/></label>
      <label class="field">Навык<input id="asSkill" placeholder="Фото и карточки"/></label>
      <button class="btn" id="addAs">Добавить помощника</button>
      ${(team.assistants || []).map((a) => `<p>${a.name} · ${a.skill} · код ${a.accessCode}</p>`).join("") || "<p class='muted'>Помощников нет</p>"}
    </div>
    <div class="card tone-2">
      <h3>Задачи</h3>
      <label class="field">Название<input id="taskTitle" placeholder="Проверить лоты Apple"/></label>
      <label class="field">Кому
        <select id="taskWho">
          <optgroup label="Сотрудники">${empOpts}</optgroup>
          <optgroup label="Помощники">${asOpts}</optgroup>
        </select>
      </label>
      <label class="field">Приоритет<select id="taskPri"><option value="normal">Обычный</option><option value="high">Высокий</option><option value="low">Низкий</option></select></label>
      <button class="btn" id="addTask">Поставить задачу</button>
      ${(team.tasks || []).map((t) => `<p class="task ${t.priority} ${t.status === "done" ? "done" : ""}">${t.title} · ${t.status}
        <button class="btn ghost" data-done="${t.id}">Готово</button></p>`).join("") || "<p class='muted'>Задач нет</p>"}
      <p class="muted">Сотрудники и помощники открывают задачи на <a href="/staff">/staff</a> по своему коду. Сотрудник может сам поставить задачу своему помощнику.</p>
    </div>
    <div class="card"><h3>Споры и жалобы</h3>
      ${(data.disputes || []).map((d) => `<p>${d.number} · ${d.status}</p>`).join("") || "<p class='muted'>Споров нет</p>"}
      ${(data.complaints || []).map((c) => `<p>${esc(c.reason)} · ${esc(c.status)}</p>`).join("")}
      ${(data.appeals || []).map((a) => `<p>Апелляция: ${esc(a.text)} · ${esc(a.status)}</p>`).join("")}
    </div>
    <div class="card tone-4"><h3>Контроль качества</h3>
      ${(data.quality || []).map((q) => `<p>${q.code} · ${q.createdAt}</p>`).join("") || "<p class='muted'>Реальных ошибок в журнале нет</p>"}
      <p class="muted">Подозрительные: ${(data.suspicious || []).length} · заблокированные: ${(data.banned || []).length} · клики рефералов: ${data.referralClicks || 0}</p>
    </div>
    <div class="card"><h3>Цена и сроки</h3>
      <p>PRO ${data.settings?.tariffs?.PRO?.priceRub || 500} ₽ · ${data.settings?.proDays || 30} дней · пробный ${data.settings?.trialDays || 7} дней</p>
      <label class="field">Цена PRO<input id="proPrice" value="${data.settings?.tariffs?.PRO?.priceRub || 500}"/></label>
      <label class="field">Дней PRO<input id="proDays" value="${data.settings?.proDays || 30}"/></label>
      <label class="field">Пробный период<input id="trialDays" value="${data.settings?.trialDays || 7}"/></label>
      <label class="field">Цена BUSINESS<input id="bizPrice" value="${data.settings?.tariffs?.BUSINESS?.priceRub || 1490}"/></label>
      <label class="field">Акция, ₽<input id="promoPrice" value="${data.settings?.promo?.priceRub || ""}"/></label>
      <button class="btn" id="saveSettings">Сохранить тариф</button>
      <p class="muted">Автосверка банка выключена до официального согласования API. Автосписаний нет.</p>
      <button class="btn ghost" id="bankBtn">Проверить статус сверки</button>
      <p id="bankStatus" class="muted"></p>
    </div>
    <div class="card"><h3>Расходы</h3>
      <label class="field">Сумма<input id="expAmount" placeholder="0"/></label>
      <label class="field">Заметка<input id="expNote" placeholder="Реклама"/></label>
      <button class="btn" id="addExp">Записать расход</button>
      ${(data.expenses || []).map((e) => `<p>${e.amountRub} ₽ · ${e.note}</p>`).join("") || "<p class='muted'>Расходов нет</p>"}
    </div>
    <div class="card"><h3>Ежедневный отчёт</h3>
      <p>Выручка ${data.daily?.revenueSubscriptions || 0} ₽ · расход ${data.daily?.expensesRub || 0} ₽ · платежи на проверке ${data.daily?.pendingPayments || 0} · споры ${data.daily?.disputes || 0}</p>
    </div>
    <div class="card"><h3>Привлечение партнёров</h3>
      <p class="muted">Карточки ведутся локально. Рассылка не уходит без согласия и отдельной команды.</p>
      <label class="field">Название<input id="leadName" placeholder="Скупка Тула"/></label>
      <label class="field">Город<input id="leadCity" placeholder="Тула"/></label>
      <button class="btn" id="addLead">Добавить найденного партнёра</button>
      ${(data.marketingLeads || []).map((l) => `<p>${l.name} · ${l.city} · ${l.status} · согласие: ${l.consent ? "да" : "нет"}
        <button class="btn ghost" data-consent="${l.id}">Согласие получено</button>
        <button class="btn ghost" data-invite="${l.id}">Отметить приглашение</button></p>`).join("") || "<p class='muted'>Список пуст</p>"}
    </div>
    <div class="card"><h3>База знаний</h3>
      <label class="field">Вопрос<input id="kbQ" placeholder="Как оплатить PRO?"/></label>
      <label class="field">Ответ<input id="kbA" placeholder="Счёт, перевод, проверка владельцем"/></label>
      <button class="btn" id="saveKb">Сохранить ответ</button>
      ${(data.knowledge || []).map((k) => `<p><b>${k.q}</b> — ${k.a}</p>`).join("")}
    </div>
    <div class="card"><h3>Модерация</h3>
      <label class="field">ID пользователя<input id="modUser" placeholder="usr_..."/></label>
      <div class="row">
        <button class="btn ghost" data-mod="warn">Предупредить</button>
        <button class="btn ghost" data-mod="limit">Ограничить</button>
        <button class="btn ghost" data-mod="ban_temp">Временно</button>
        <button class="btn" data-mod="confirm_ban">Постоянно</button>
      </div>
    </div>
    <div class="card"><h3>Резервная копия</h3>
      <button class="btn ghost" id="backupBtn">Проверить локальную копию</button>
      <p id="backupStatus" class="muted"></p>
    </div>
    <div class="card"><h3>Журнал действий</h3>
      ${(data.audit || []).map((a) => `<p>${a.at} · ${a.action}</p>`).join("") || "<p class='muted'>Пусто</p>"}
    </div>`;
}

let verifiedImport = "";
function readPriceText() {
  const date = document.getElementById("sourceDate").value;
  const text=document.getElementById("retailPriceText").value;
  const source=document.getElementById("importSource").value;
  return { text, latestAt:date?date+":00+03:00":"", vk:source==="vk",
    telegram:source==="telegram" || (source==="auto" && /актуальное наличие и цены/i.test(text)),full:false };
}
box.addEventListener("input", e => {
  if (["sourceDate","retailPriceText","importSource"].includes(e.target.id)) {
    verifiedImport = "";
    document.getElementById("retailImport").hidden = true;
    document.getElementById("previewResult").textContent = "";
  }
});
box.onclick = async (e) => {
  const t = e.target.closest("button") || e.target;
  if (t.dataset.buy) await api("/api/owner/buyout", { method: "POST", body: JSON.stringify({ listingId: t.dataset.buy, action: "buy" }) });
  if (t.dataset.skip) await api("/api/owner/buyout", { method: "POST", body: JSON.stringify({ listingId: t.dataset.skip, action: "publish" }) });
  if (t.dataset.pay) await api("/api/owner/invoice", { method: "POST", body: JSON.stringify({ invoiceId: t.dataset.pay, action: "confirm" }) });
  if (t.dataset.rej) await api("/api/owner/invoice", { method: "POST", body: JSON.stringify({ invoiceId: t.dataset.rej, action: "reject" }) });
  if (t.dataset.done) await api("/api/owner/task", { method: "POST", body: JSON.stringify({ taskId: t.dataset.done, status: "done" }) });
  if (t.id === "addEmp") await api("/api/owner/employee", { method: "POST", body: JSON.stringify({ name: document.getElementById("empName").value, role: document.getElementById("empRole").value, staffRole: document.getElementById("empStaffRole").value }) });
  if (t.id === "saveSettings") {
    await api("/api/owner/settings", { method: "POST", body: JSON.stringify({
      proDays: Number(document.getElementById("proDays").value),
      trialDays: Number(document.getElementById("trialDays").value),
      tariffs: {
        PRO: { code: "PRO", title: "PRO", priceRub: Number(document.getElementById("proPrice").value), listings: 200, bulk: true, ai: true, showcase: true },
        BUSINESS: { code: "BUSINESS", title: "BUSINESS", priceRub: Number(document.getElementById("bizPrice").value), listings: 2000, bulk: true, ai: true, showcase: true },
      },
      promo: { active: Boolean(document.getElementById("promoPrice").value), priceRub: Number(document.getElementById("promoPrice").value || 0), title: "Акция" },
    }) });
  }
  if (t.id === "addExp") await api("/api/owner/expense", { method: "POST", body: JSON.stringify({ amountRub: document.getElementById("expAmount").value, note: document.getElementById("expNote").value }) });
  if (t.id === "addLead") await api("/api/owner/lead", { method: "POST", body: JSON.stringify({ name: document.getElementById("leadName").value, city: document.getElementById("leadCity").value }) });
  if (t.dataset.consent) await api("/api/owner/lead", { method: "POST", body: JSON.stringify({ leadId: t.dataset.consent, consent: true, status: "agreed" }) });
  if (t.dataset.invite) {
    const invited = await api("/api/owner/lead", { method: "POST", body: JSON.stringify({ leadId: t.dataset.invite, status: "invited" }) });
    if (!invited.ok) alert(invited.message);
  }
  if (t.id === "saveKb") {
    const current = (await api("/api/owner/dashboard")).knowledge || [];
    await api("/api/owner/knowledge", { method: "POST", body: JSON.stringify({ items: [...current, { q: document.getElementById("kbQ").value, a: document.getElementById("kbA").value }] }) });
  }
  if (t.dataset.mod) {
    const result = await api("/api/owner/moderate", { method: "POST", body: JSON.stringify({ userId: document.getElementById("modUser").value, action: t.dataset.mod, reason: "решение владельца" }) });
    if (!result.ok) alert(result.message);
  }
  if (t.dataset.bind) {
    const bound = await api("/api/owner/bind-super", { method: "POST", body: JSON.stringify({ maxUserId: Number(t.dataset.bind) }) });
    alert(bound.ok ? "SUPER_OWNER закреплён." : bound.message || bound.code || "Не удалось закрепить.");
    return render();
  }
  if (t.id === "bindSuper") {
    const bound = await api("/api/owner/bind-super", { method: "POST", body: JSON.stringify({ initData: document.getElementById("ownerInit").value }) });
    alert(bound.ok ? "SUPER_OWNER закреплён." : bound.message || bound.code || "Не удалось закрепить.");
    return render();
  }
  if(t.id==="telegramList")return MarketPrices.ownList("telegram");
  if (["ownerPrices","ownerChannel","retailPreview","retailImport","retailSaveMarkup","fetchFeed"].includes(t.id)) {
    const status = document.getElementById("deskStatus");
    t.disabled = true;
    try {
      if (t.id === "ownerPrices" || t.id === "ownerChannel") {
        const post = t.id === "ownerChannel";
        const data = await api(post ? "/api/retail/prices" : "/api/owner/retail/prices");
        if (!data.ok) return login();
        return MarketPrices.show({...data, fetchedAt:Date.now()}, {channel:post});
      }
      if (t.id === "retailSaveMarkup") {
        const value = document.getElementById("retailMarkup").value.trim();
        if (!/^\d{1,7}$/.test(value)) return alert("Введите наценку целыми рублями.");
        if (!confirm(`Применить наценку ${value} ₽ к закупочным ценам на витрине? Индивидуальные правила сохранятся.`)) return;
        const result = await api("/api/owner/retail/settings", {method:"POST",body:JSON.stringify({markupRub:Number(value)})});
        if (!result.ok) return alert(result.message || "Наценка не сохранена.");
        return render();
      }
      if (t.id === "fetchFeed") {
        const result = await api("/api/owner/retail/refresh",{method:"POST",body:"{}"});
        alert(result.message || "Проверьте доступ к источнику.");
        return render();
      }
      const payload = readPriceText();
      const preview = t.id === "retailPreview";
      const note = document.getElementById("previewResult");
      if (!payload.latestAt || Date.parse(payload.latestAt)>Date.now()+300000) {
        note.textContent="Укажите фактические дату и время прайса.";
        return;
      }
      if (!preview && verifiedImport !== JSON.stringify(payload)) return;
      const result = await api("/api/owner/retail/import", {method:"POST",body:JSON.stringify({...payload,preview})});
      if (!result.ok) { note.textContent=result.message || "Не удалось импортировать."; return; }
      if (preview) {
        if (JSON.stringify(readPriceText()) !== JSON.stringify(payload)) return;
        verifiedImport=JSON.stringify(payload);
        note.textContent=`Распознано ${result.recognized} · Без цены ${result.askPrice || 0}. Остальные позиции каталога сохранятся.`;
        if (result.sample?.length) {
          for (const row of result.sample) {
            const line=document.createElement("div");
            line.textContent=row.title+" · "+(row.amount ? row.amount.toLocaleString("ru-RU")+" ₽" : "Цена по запросу");
            note.append(line);
          }
        }
        document.getElementById("retailImport").hidden=false;
        return;
      }
      verifiedImport="";
      alert(`Добавлено ${result.added} · Изменено ${result.changed} · Пропущено ${result.skipped}`);
      return render();
    } catch { status.textContent="Нет связи. Проверьте состояние каталога перед повтором."; }
    finally { t.disabled=false; }
    return;
  }
  if (t.id === "retailMonitor") {
    const result = await api("/api/owner/retail/monitor", { method: "POST", body: "{}" });
    alert((result.sources || []).map((item) => `${item.id}: ${item.note || item.status}`).join("\n") || "Проверка завершена.");
    return render();
  }
  if (t.dataset.retailstatus) {
    const result = await api("/api/owner/retail/order", { method: "POST", body: JSON.stringify({ orderId: t.dataset.retailstatus, status: t.dataset.status }) });
    if (!result.ok) alert(result.message);
    return render();
  }
  if (t.id === "maxTest") {
    const result = await api("/api/owner/max-test", { method: "POST", body: "{}" });
    alert(result.ok ? "Проверка поставлена в очередь. Смотрите MAX и журнал ниже." : result.message || "Не удалось поставить проверку.");
    return render();
  }
  if (t.id === "syncNow") {
    const result = await api("/api/owner/sync-now", { method: "POST", body: "{}" });
    alert(result.ok ? `Синхронизация завершена. Карточек: ${result.total || 0}` : result.message || "Синхронизация не удалась.");
    return render();
  }
  if (t.id === "backupBtn") {
    const backup = await api("/api/owner/backup");
    document.getElementById("backupStatus").textContent = backup.ok ? `${backup.note} Размер: ${backup.bytes} байт.` : backup.message;
    return;
  }
  if (t.id === "bankBtn") {
    const bank = await api("/api/owner/bank");
    document.getElementById("bankStatus").textContent = bank.reason || "";
    return;
  }
  if (t.id === "addAs") await api("/api/owner/assistant", { method: "POST", body: JSON.stringify({ employeeId: document.getElementById("asEmp").value, name: document.getElementById("asName").value, skill: document.getElementById("asSkill").value }) });
  if (t.id === "addTask") {
    const [assigneeType, assigneeId] = document.getElementById("taskWho").value.split(":");
    await api("/api/owner/task", { method: "POST", body: JSON.stringify({ title: document.getElementById("taskTitle").value, assigneeId, assigneeType, priority: document.getElementById("taskPri").value }) });
  }
  if (t.id === "downloadChannel") {
    const svg=document.querySelector(".channel-qr svg");
    if (!svg) return alert("Загрузите кабинет ещё раз.");
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:"image/svg+xml"}));
    link.download="Market-Pro-MAX.svg";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    return;
  }
  if (t.dataset.copy) {
    try { await navigator.clipboard.writeText(t.dataset.copy); t.textContent = "Скопировано"; } catch { alert(t.dataset.copy); }
    return;
  }
  if (t.dataset.buy || t.dataset.skip || t.dataset.pay || t.dataset.rej || t.dataset.done || t.dataset.consent || t.dataset.invite || t.dataset.mod || t.id === "addEmp" || t.id === "addAs" || t.id === "addTask" || t.id === "saveSettings" || t.id === "addExp" || t.id === "addLead" || t.id === "saveKb") render();
};

render();
