import path from "node:path";

const SECRET_PATH =
  /(^|[\\/])(\.env($|\.)|id_rsa($|\.)|credentials\.(json|txt|ya?ml)$|secrets?\.(json|txt|ya?ml)$|.+\.(pem|key|p12|pfx)$)/i;

const DENIED_DIR = new Set([".git", "node_modules", "dist", ".ssh"]);

const WRITE_TOOLS = new Set([
  "file.create",
  "file.patch",
  "file.delete",
  "git.branch",
  "git.commit",
]);

const RELEASE_TOOLS = new Set([
  "git.push",
  "git.pull_request",
  "deployment.prepare",
  "deployment.publish",
  "deployment.rollback",
  "database.migration.prepare",
]);

const EXECUTE_TOOLS = new Set(["test.run", "build.run", "lint.run", "preview.create"]);

export function toolClass(name) {
  if (WRITE_TOOLS.has(name)) return "write";
  if (RELEASE_TOOLS.has(name)) return "release";
  if (EXECUTE_TOOLS.has(name)) return "execute";
  return "read";
}

export function containsPersonalData(text) {
  const value = String(text ?? "");
  return (
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(value) ||
    /(?:\+7|8)[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}/.test(value) ||
    /\b\d{4}\s?\d{6}\b/.test(value)
  );
}

export function resolveInside(root, relativePath) {
  if (typeof root !== "string" || root.length === 0) return fail("no_workspace");
  if (typeof relativePath !== "string" || relativePath.length === 0 || relativePath.length > 240) {
    return fail("bad_path");
  }
  if (relativePath.includes("\0")) return fail("bad_path");
  const normalized = path.normalize(relativePath);
  if (path.isAbsolute(normalized)) return fail("bad_path");
  const rootResolved = path.resolve(root);
  const full = path.resolve(rootResolved, normalized);
  const relative = path.relative(rootResolved, full);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return fail("escape");
  const parts = relative.split(path.sep).filter(Boolean);
  if (parts.some((part) => DENIED_DIR.has(part.toLowerCase()))) return fail("denied_dir");
  if (SECRET_PATH.test(relative)) return fail("secret_path");
  return { ok: true, full, relative };
}

export function authorize({ actor, project, mode, tool }) {
  if (!actor || (actor.role !== "owner" && actor.role !== "developer")) {
    return fail("forbidden");
  }
  if (!project) return fail("unknown_project");
  if (!tool) return fail("unknown_tool");
  const kind = toolClass(tool);
  if (mode === "analysis" && kind !== "read") return fail("wrong_mode");
  if (mode === "develop" && kind === "release") return fail("wrong_mode");
  if (mode === "publish" && (kind === "write" || kind === "execute")) return fail("wrong_mode");
  if (kind === "release" && actor.role !== "owner") return fail("owner_required");
  if ((kind === "write" || kind === "execute" || kind === "release") && !project.writable) {
    return fail("project_locked");
  }
  if (project.critical && kind !== "read") return fail("project_locked");
  return { ok: true, kind };
}

export function assertBudget(budget, amountRub) {
  if (!Number.isFinite(amountRub) || amountRub < 0) return fail("bad_cost");
  const nextTask = budget.taskSpent + amountRub;
  const nextDay = budget.daySpent + amountRub;
  const nextMonth = budget.monthSpent + amountRub;
  if (nextTask > budget.limits.taskRub) return fail("task_budget");
  if (nextDay > budget.limits.dayRub) return fail("day_budget");
  if (nextMonth > budget.limits.monthRub) return fail("month_budget");
  if (budget.attempts >= budget.limits.attempts) return fail("attempt_limit");
  return { ok: true };
}

export function defaultBudget() {
  return {
    limits: { taskRub: 500, dayRub: 2_000, monthRub: 20_000, attempts: 3, parallel: 1 },
    taskSpent: 0,
    daySpent: 0,
    monthSpent: 0,
    attempts: 0,
    active: 0,
  };
}

export function charge(budget, amountRub) {
  const check = assertBudget(budget, amountRub);
  if (!check.ok) return check;
  return {
    ok: true,
    budget: {
      ...budget,
      taskSpent: round(budget.taskSpent + amountRub),
      daySpent: round(budget.daySpent + amountRub),
      monthSpent: round(budget.monthSpent + amountRub),
      attempts: budget.attempts + 1,
    },
  };
}

function round(value) {
  return Math.round(value * 100) / 100;
}

function fail(code) {
  return { ok: false, code };
}
