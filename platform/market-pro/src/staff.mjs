import { audit } from "./store.mjs";
import { makeCode, makeId, nowIso } from "./ids.mjs";

function fail(code, message) {
  return { ok: false, code, message };
}

function team(state) {
  state.staff = state.staff || { employees: {}, assistants: {}, tasks: {}, sessions: {} };
  state.staff.sessions = state.staff.sessions || {};
  return state.staff;
}

export function createEmployee(state, input) {
  const name = String(input.name || "").trim();
  if (!name) return fail("name_required", "Укажите имя сотрудника.");
  const employee = {
    id: makeId("emp"),
    name,
    role: String(input.role || "сотрудник").trim(),
    staffRole: ["moderator", "operator", "admin"].includes(input.staffRole) ? input.staffRole : "operator",
    phone: String(input.phone || "").trim(),
    accessCode: makeCode("EM"),
    status: "active",
    createdAt: nowIso(),
  };
  team(state).employees[employee.id] = employee;
  audit(state, "owner", "employee_create", { employeeId: employee.id });
  return { ok: true, employee };
}

export function createAssistant(state, input) {
  const employee = team(state).employees[input.employeeId];
  if (!employee) return fail("employee", "Сначала добавьте сотрудника.");
  const name = String(input.name || "").trim();
  if (!name) return fail("name_required", "Укажите имя помощника.");
  const assistant = {
    id: makeId("ast"),
    employeeId: employee.id,
    name,
    skill: String(input.skill || "помощник").trim(),
    accessCode: makeCode("AS"),
    status: "active",
    createdAt: nowIso(),
  };
  team(state).assistants[assistant.id] = assistant;
  audit(state, "owner", "assistant_create", { assistantId: assistant.id, employeeId: employee.id });
  return { ok: true, assistant };
}

export function createTask(state, input) {
  const title = String(input.title || "").trim();
  if (!title) return fail("title_required", "Укажите задачу.");
  const assigneeType = input.assigneeType === "assistant" ? "assistant" : "employee";
  const bag = team(state);
  const assignee = assigneeType === "assistant" ? bag.assistants[input.assigneeId] : bag.employees[input.assigneeId];
  if (!assignee) return fail("assignee", "Выберите сотрудника или помощника.");
  const task = {
    id: makeId("tsk"),
    title,
    details: String(input.details || "").trim(),
    assigneeType,
    assigneeId: assignee.id,
    employeeId: assigneeType === "assistant" ? assignee.employeeId : assignee.id,
    priority: ["low", "normal", "high"].includes(input.priority) ? input.priority : "normal",
    status: "new",
    dueAt: input.dueAt || null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  bag.tasks[task.id] = task;
  audit(state, "owner", "task_create", { taskId: task.id, assigneeId: assignee.id });
  return { ok: true, task };
}

export function updateTask(state, taskId, patch, actor = "owner") {
  const task = team(state).tasks[taskId];
  if (!task) return fail("not_found", "Задача не найдена.");
  if (patch.status && ["new", "in_progress", "done", "cancelled"].includes(patch.status)) task.status = patch.status;
  if (patch.title) task.title = String(patch.title).trim();
  if (patch.details != null) task.details = String(patch.details).trim();
  task.updatedAt = nowIso();
  audit(state, actor, "task_update", { taskId, status: task.status });
  return { ok: true, task };
}

export function staffLogin(state, code) {
  const raw = String(code || "").trim().toUpperCase();
  const bag = team(state);
  const employee = Object.values(bag.employees).find((item) => item.accessCode === raw);
  const assistant = Object.values(bag.assistants).find((item) => item.accessCode === raw);
  const person = employee || assistant;
  if (!person) return fail("bad_code", "Код не найден.");
  const kind = employee ? "employee" : "assistant";
  const session = makeId("stf");
  bag.sessions[session] = { kind, personId: person.id, createdAt: nowIso() };
  return { ok: true, kind, person: publicPerson(person, kind), session };
}

export function staffFromSession(state, token) {
  const bag = team(state);
  const session = bag.sessions[String(token || "")];
  if (!session) return fail("staff_auth", "Нужен вход по коду.");
  const person = session.kind === "assistant" ? bag.assistants[session.personId] : bag.employees[session.personId];
  if (!person || person.status !== "active") return fail("staff_auth", "Сессия недействительна.");
  return { ok: true, kind: session.kind, person, session };
}

export function staffBoard(state, kind, personId) {
  const bag = team(state);
  const tasks = Object.values(bag.tasks).filter((task) => {
    if (kind === "assistant") return task.assigneeType === "assistant" && task.assigneeId === personId;
    return task.employeeId === personId;
  });
  const assistants = kind === "employee" ? Object.values(bag.assistants).filter((item) => item.employeeId === personId) : [];
  return { ok: true, tasks, assistants };
}

export function staffCreateTask(state, session, input) {
  if (session.kind !== "employee") return fail("forbidden", "Задачи помощникам ставит сотрудник.");
  const assistant = team(state).assistants[input.assigneeId];
  if (!assistant || assistant.employeeId !== session.person.id) return fail("assignee", "Можно ставить задачи только своим помощникам.");
  return createTask(state, { ...input, assigneeType: "assistant", assigneeId: assistant.id });
}

export function staffUpdateOwnTask(state, session, taskId, status) {
  const task = team(state).tasks[taskId];
  if (!task) return fail("not_found", "Задача не найдена.");
  const allowed = session.kind === "assistant"
    ? task.assigneeType === "assistant" && task.assigneeId === session.person.id
    : task.employeeId === session.person.id;
  if (!allowed) return fail("forbidden", "Это не ваша задача.");
  return updateTask(state, taskId, { status }, session.kind);
}

export function teamOverview(state) {
  const bag = team(state);
  return {
    employees: Object.values(bag.employees),
    assistants: Object.values(bag.assistants),
    tasks: Object.values(bag.tasks).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
  };
}

function publicPerson(person, kind) {
  return { id: person.id, name: person.name, kind, role: person.role || person.skill, employeeId: person.employeeId || person.id };
}
