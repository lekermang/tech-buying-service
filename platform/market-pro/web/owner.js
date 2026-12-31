const box = document.getElementById("owner");
const tokenKey = "mp_owner";

async function api(path, options = {}) {
  const token = localStorage.getItem(tokenKey) || "";
  const res = await fetch(path, {
    ...options,
    headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...(options.headers || {}) },
  });
  return res.json();
}

function login() {
  box.innerHTML = `<div class="card"><h3>Вход владельца</h3><p class="muted">Токен создаётся локально и не публикуется.</p><label class="field">Токен<input id="tok"/></label><button class="btn" id="in">Открыть AUTOPILOT</button></div>`;
  document.getElementById("in").onclick = () => {
    localStorage.setItem(tokenKey, document.getElementById("tok").value.trim());
    render();
  };
}

async function render() {
  const data = await api("/api/owner/dashboard");
  if (!data.ok) return login();
  const team = data.team || { employees: [], assistants: [], tasks: [] };
  const empOpts = team.employees.map((e) => `<option value="employee:${e.id}">${e.name}</option>`).join("");
  const asOpts = team.assistants.map((a) => `<option value="assistant:${a.id}">${a.name}</option>`).join("");
  const empPick = team.employees.map((e) => `<option value="${e.id}">${e.name}</option>`).join("");
  box.innerHTML = `
    <section class="hero"><img src="/assets/pro-club.jpg" alt=""/><div class="hero-copy"><h1>AUTOPILOT</h1><p>Закупки, платежи, команда и задачи помощников.</p></div></section>
    <div class="grid">
      <div class="card tone-0"><b>Продавцы</b><div class="stat">${data.freeSellers || 0}</div></div>
      <div class="card tone-1"><b>Активные PRO</b><div class="stat">${data.activePro || 0}</div></div>
      <div class="card tone-2"><b>Пробные</b><div class="stat">${data.trialPro || 0}</div></div>
      <div class="card tone-3"><b>Просроченные</b><div class="stat">${data.expiredPro || 0}</div></div>
      <div class="card tone-4"><b>Выручка</b><div class="stat">${data.revenueSubscriptions} ₽</div></div>
      <div class="card tone-0"><b>Скидки</b><div class="stat">${data.referralDiscounts || 0} ₽</div></div>
      <div class="card tone-1"><b>Расходы</b><div class="stat">${data.expensesRub || 0} ₽</div></div>
      <div class="card tone-2"><b>Продления</b><div class="stat">${data.renewals || 0}</div></div>
    </div>
    <div class="card"><h3>Приоритетный выкуп</h3>
      ${(data.interesting || data.priority || []).map((lot) => `<p>${lot.title} · ${lot.price} ₽
        <button class="btn" data-buy="${lot.id}">Покупаю</button>
        <button class="btn ghost" data-skip="${lot.id}">На биржу</button></p>`).join("") || "<p class='muted'>Нет интересных лотов</p>"}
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
      ${(data.complaints || []).map((c) => `<p>${c.reason} · ${c.status}</p>`).join("")}
      ${(data.appeals || []).map((a) => `<p>Апелляция: ${a.text} · ${a.status}</p>`).join("")}
    </div>
    <div class="card tone-4"><h3>Контроль качества</h3>
      ${(data.quality || []).map((q) => `<p>${q.code} · ${q.createdAt}</p>`).join("") || "<p class='muted'>Реальных ошибок в журнале нет</p>"}
      <p class="muted">Подозрительные: ${(data.suspicious || []).length} · заблокированные: ${(data.banned || []).length} · клики рефералов: ${data.referralClicks || 0}</p>
    </div>
    <div class="card"><h3>Цена и сроки</h3>
      <p>PRO ${data.settings?.tariffs?.PRO?.priceRub || 500} ₽ · ${data.settings?.proDays || 30} дней · пробный ${data.settings?.trialDays || 7} дней</p>
      <p class="muted">Автосверка банка выключена до официального согласования API.</p>
      <button class="btn ghost" id="bankBtn">Проверить статус сверки</button>
      <p id="bankStatus" class="muted"></p>
    </div>
    <div class="card"><h3>Журнал действий</h3>
      ${(data.audit || []).map((a) => `<p>${a.at} · ${a.action}</p>`).join("") || "<p class='muted'>Пусто</p>"}
    </div>`;
}

box.onclick = async (e) => {
  const t = e.target.closest("button") || e.target;
  if (t.dataset.buy) await api("/api/owner/buyout", { method: "POST", body: JSON.stringify({ listingId: t.dataset.buy, action: "buy" }) });
  if (t.dataset.skip) await api("/api/owner/buyout", { method: "POST", body: JSON.stringify({ listingId: t.dataset.skip, action: "publish" }) });
  if (t.dataset.pay) await api("/api/owner/invoice", { method: "POST", body: JSON.stringify({ invoiceId: t.dataset.pay, action: "confirm" }) });
  if (t.dataset.rej) await api("/api/owner/invoice", { method: "POST", body: JSON.stringify({ invoiceId: t.dataset.rej, action: "reject" }) });
  if (t.dataset.done) await api("/api/owner/task", { method: "POST", body: JSON.stringify({ taskId: t.dataset.done, status: "done" }) });
  if (t.id === "addEmp") await api("/api/owner/employee", { method: "POST", body: JSON.stringify({ name: document.getElementById("empName").value, role: document.getElementById("empRole").value, staffRole: document.getElementById("empStaffRole").value }) });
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
  if (t.dataset.buy || t.dataset.skip || t.dataset.pay || t.dataset.rej || t.dataset.done || t.id === "addEmp" || t.id === "addAs" || t.id === "addTask") render();
};

render();
