export const employees = [
  { id: "analyst", title: "Аналитик", canWrite: false, canPublish: false },
  { id: "developer", title: "Разработчик", canWrite: true, canPublish: false },
  { id: "tester", title: "Тестировщик", canWrite: false, canPublish: false },
  { id: "finance", title: "Финансист", canWrite: false, canPublish: false },
  { id: "support", title: "Поддержка", canWrite: false, canPublish: false },
];

export function assignEmployee(employeeId, task) {
  const employee = employees.find((item) => item.id === employeeId);
  if (!employee) return { ok: false, code: "unknown_employee" };
  if (task?.publish) return { ok: false, code: "owner_required", published: false };
  if (task?.write && !employee.canWrite) return { ok: false, code: "read_only" };
  return {
    ok: true,
    employee: employee.id,
    task: String(task?.text ?? "").slice(0, 300),
    published: false,
  };
}
