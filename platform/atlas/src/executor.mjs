import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { authorize, resolveInside } from "./policy.mjs";
import { findProject, projects } from "./projects.mjs";
import { getTool, validateArgs } from "./tools.mjs";

const execFileAsync = promisify(execFile);
const MAX_READ = 200_000;
const RUNNER_TOOLS = new Set([
  "git.push",
  "git.pull_request",
  "build.run",
  "browser.inspect",
  "browser.screenshot",
  "deployment.prepare",
  "deployment.publish",
  "deployment.rollback",
]);

const NOT_ENABLED = new Set([
  "file.delete",
  "git.push",
  "git.pull_request",
  "build.run",
  "lint.run",
  "browser.inspect",
  "browser.screenshot",
  "logs.read",
  "deployment.prepare",
  "deployment.publish",
  "deployment.rollback",
  "database.schema.inspect",
  "database.migration.prepare",
  "backup.create",
]);

const SECRET_MARKERS = ["BEGIN PRIVATE KEY", "BEGIN OPENSSH PRIVATE KEY", "POLZA_API_KEY=", "AWS_SECRET_ACCESS_KEY"];

export async function executeTool(ctx, name, args = {}) {
  const tool = getTool(name);
  const project = findProject(ctx.projectId);
  const auth = authorize({ actor: ctx.actor, project, mode: ctx.mode, tool: tool ? name : null });
  const record = (decision, code, extra = {}) => {
    ctx.audit.push({
      at: new Date().toISOString(),
      actor: ctx.actor?.id ?? null,
      role: ctx.actor?.role ?? null,
      projectId: ctx.projectId ?? null,
      tool: name,
      decision,
      code,
      ...extra,
    });
  };

  if (!tool) {
    record("deny", "unknown_tool");
    return { ok: false, code: "unknown_tool" };
  }
  const checked = validateArgs(tool, args);
  if (!checked.ok) {
    record("deny", checked.code);
    return checked;
  }
  if (!auth.ok) {
    record("deny", auth.code);
    return auth;
  }
  if (NOT_ENABLED.has(name)) {
    const code = RUNNER_TOOLS.has(name) ? "runner_required" : "not_enabled";
    record("deny", code);
    return {
      ok: false,
      code,
      executed: false,
      reason: "Операция зарегистрирована и закрыта, пока нет изолированного облачного раннера и отдельного подтверждения.",
    };
  }

  try {
    const data = await run(ctx, name, args, project);
    record("allow", "ok", data.path ? { path: data.path } : {});
    return { ok: true, tool: name, data };
  } catch (error) {
    const code = error.code && typeof error.code === "string" && error.code.length < 40 ? error.code : "tool_failed";
    record("deny", code);
    return { ok: false, code, reason: error.publicMessage ?? "Инструмент не выполнен." };
  }
}

async function run(ctx, name, args, project) {
  if (name === "project.list") {
    return {
      projects: projects.map((item) => ({
        id: item.id,
        name: item.name,
        domain: item.domain,
        status: item.status,
        writable: item.writable,
      })),
    };
  }
  if (name === "project.inspect") {
    const found = findProject(args.projectId);
    if (!found) fail("unknown_project", "Проект не найден.");
    return { project: found };
  }
  if (name === "deployment.status") {
    return {
      projectId: project.id,
      published: false,
      https: false,
      reason: "Домены ATOM и ATLAS стоят на парковке. Публикация не выполнялась.",
    };
  }
  if (!ctx.root) fail("no_workspace", "Рабочая копия не назначена.");

  if (name === "repo.tree") return tree(ctx.root, args.path || ".");
  if (name === "repo.search") return search(ctx.root, args.query);
  if (name === "file.read") return readFile(ctx.root, args.path);
  if (name === "file.create") return createFile(ctx.root, args.path, args.content);
  if (name === "file.patch") return patchFile(ctx.root, args.path, args.find, args.replace);
  if (name === "git.status") return { output: await git(ctx.root, ["status", "--short"]) };
  if (name === "git.diff") return { output: clip(await git(ctx.root, ["diff", "--no-color"])) };
  if (name === "git.branch") return createBranch(ctx.root, args.name);
  if (name === "git.commit") return commit(ctx, args.message);
  if (name === "test.run") return runTests(ctx.root, args.path);
  if (name === "security.scan") return scan(ctx.root);
  if (name === "preview.create") return createPreview(ctx.root, project);
  fail("unknown_tool", "Инструмент не реализован.");
}

async function tree(root, relativePath) {
  const resolved = relativePath === "." ? { ok: true, full: path.resolve(root), relative: "." } : resolveInside(root, relativePath);
  if (!resolved.ok) fail(resolved.code, "Путь недоступен.");
  const entries = [];
  await walk(root, resolved.full, resolved.relative === "." ? "" : resolved.relative, 0, entries);
  return { entries: entries.slice(0, 200), truncated: entries.length > 200 };
}

async function walk(root, full, relative, depth, entries) {
  if (depth > 3 || entries.length > 200) return;
  const items = await fs.readdir(full, { withFileTypes: true });
  for (const item of items) {
    if (item.name === ".git" || item.name === "node_modules" || item.name === "dist" || item.name === ".ssh") continue;
    const childRelative = relative ? `${relative}/${item.name}` : item.name;
    const checked = resolveInside(root, childRelative);
    if (item.isDirectory()) {
      if (!checked.ok) continue;
      entries.push({ path: childRelative, type: "dir" });
      await walk(root, checked.full, childRelative, depth + 1, entries);
      continue;
    }
    if (!checked.ok) {
      if (checked.code === "secret_path") entries.push({ path: childRelative, type: "blocked" });
      continue;
    }
    entries.push({ path: childRelative, type: "file" });
  }
}

async function search(root, query) {
  const hits = [];
  let seen = 0;
  async function visit(full, relative) {
    if (hits.length >= 50 || seen >= 2_000) return;
    const items = await fs.readdir(full, { withFileTypes: true });
    for (const item of items) {
      if (hits.length >= 50 || seen >= 2_000) return;
      if (item.name === ".git" || item.name === "node_modules" || item.name === "dist") continue;
      const childRelative = relative ? `${relative}/${item.name}` : item.name;
      const checked = resolveInside(root, childRelative);
      if (!checked.ok) continue;
      if (item.isDirectory()) {
        await visit(checked.full, childRelative);
        continue;
      }
      seen += 1;
      const stat = await fs.stat(checked.full);
      if (stat.size > MAX_READ) continue;
      const text = await fs.readFile(checked.full, "utf8");
      if (text.includes("\0")) continue;
      const index = text.indexOf(query);
      if (index >= 0) hits.push({ path: childRelative, line: text.slice(0, index).split("\n").length });
    }
  }
  await visit(path.resolve(root), "");
  return { hits };
}

async function readFile(root, relativePath) {
  const resolved = resolveInside(root, relativePath);
  if (!resolved.ok) fail(resolved.code, "Файл недоступен.");
  const stat = await fs.stat(resolved.full);
  if (stat.size > MAX_READ) fail("too_large", "Файл больше лимита чтения.");
  const content = await fs.readFile(resolved.full, "utf8");
  if (SECRET_MARKERS.some((marker) => content.includes(marker))) fail("secret_content", "Файл похож на секрет и не передаётся модели.");
  return { path: resolved.relative, content, sha256: sha(content) };
}

async function createFile(root, relativePath, content) {
  const resolved = resolveInside(root, relativePath);
  if (!resolved.ok) fail(resolved.code, "Файл недоступен.");
  if (SECRET_MARKERS.some((marker) => content.includes(marker))) fail("secret_content", "Содержимое похоже на секрет.");
  await fs.mkdir(path.dirname(resolved.full), { recursive: true });
  try {
    await fs.writeFile(resolved.full, content, { encoding: "utf8", flag: "wx" });
  } catch (error) {
    if (error.code === "EEXIST") fail("exists", "Файл уже существует.");
    throw error;
  }
  return { path: resolved.relative, sha256: sha(content) };
}

async function patchFile(root, relativePath, find, replace) {
  const current = await readFile(root, relativePath);
  const count = current.content.split(find).length - 1;
  if (count !== 1) fail("patch_mismatch", "Фрагмент должен встречаться ровно один раз.");
  const next = current.content.replace(find, replace);
  if (SECRET_MARKERS.some((marker) => next.includes(marker))) fail("secret_content", "Результат похож на секрет.");
  const resolved = resolveInside(root, relativePath);
  await fs.writeFile(resolved.full, next, "utf8");
  return { path: resolved.relative, sha256: sha(next) };
}

async function createBranch(root, name) {
  if (!/^atlas\/[a-z0-9]+(?:-[a-z0-9]+){0,6}$/.test(name)) fail("bad_branch", "Имя ветки должно быть вида atlas/slovo.");
  await git(root, ["checkout", "-b", name]);
  return { branch: name };
}

async function commit(ctx, message) {
  if (!ctx.author?.name || !ctx.author?.email) fail("author_required", "Автор коммита задаётся сервером.");
  if (/[\r\n]/.test(message)) fail("bad_message", "Сообщение коммита должно быть одной строкой.");
  const top = (await git(ctx.root, ["rev-parse", "--show-toplevel"])).trim();
  if (path.resolve(top) !== path.resolve(ctx.root)) fail("not_git_root", "Рабочая копия должна быть корнем репозитория.");
  const status = await git(ctx.root, ["status", "--porcelain"]);
  if (!status.trim()) fail("nothing_to_commit", "Нет изменений.");
  if (/(^|\n).*\.env/i.test(status)) fail("secret_path", "В изменениях есть секретный файл.");
  await git(ctx.root, ["add", "-A"]);
  await git(ctx.root, [
    "-c",
    `user.name=${ctx.author.name}`,
    "-c",
    `user.email=${ctx.author.email}`,
    "commit",
    "-m",
    message,
  ]);
  return { committed: true };
}

async function runTests(root, relativePath) {
  const resolved = resolveInside(root, relativePath);
  if (!resolved.ok) fail(resolved.code, "Тест недоступен.");
  if (!resolved.relative.endsWith(".mjs") && !resolved.relative.endsWith(".js")) fail("bad_test", "Разрешён только node --test для js или mjs.");
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, ["--test", resolved.full], {
      cwd: path.resolve(root),
      timeout: 20_000,
      windowsHide: true,
      maxBuffer: 1_000_000,
    });
    return { passed: true, output: clip(`${stdout}\n${stderr}`) };
  } catch (error) {
    return { passed: false, output: clip(`${error.stdout ?? ""}\n${error.stderr ?? ""}\n${error.message ?? ""}`) };
  }
}

async function createPreview(root, project) {
  const relative = "atlas-preview/status.json";
  const resolved = resolveInside(root, relative);
  if (!resolved.ok) fail(resolved.code, "Предпросмотр недоступен.");
  const body = {
    projectId: project.id,
    domain: project.domain,
    published: false,
    https: false,
    url: null,
    createdAt: new Date().toISOString(),
    note: "Локальная карточка предпросмотра. Сайт, DNS и касса магазина не изменялись.",
  };
  await fs.mkdir(path.dirname(resolved.full), { recursive: true });
  await fs.writeFile(resolved.full, `${JSON.stringify(body, null, 2)}\n`, "utf8");
  return body;
}

async function scan(root) {
  const findings = [];
  async function visit(full, relative) {
    if (findings.length >= 50) return;
    const items = await fs.readdir(full, { withFileTypes: true });
    for (const item of items) {
      if (item.name === ".git" || item.name === "node_modules") continue;
      const childRelative = relative ? `${relative}/${item.name}` : item.name;
      const checked = resolveInside(root, childRelative);
      if (!checked.ok) {
        if (checked.code === "secret_path") findings.push({ path: childRelative, rule: "secret_name" });
        continue;
      }
      if (item.isDirectory()) {
        await visit(checked.full, childRelative);
        continue;
      }
      const stat = await fs.stat(checked.full);
      if (stat.size > MAX_READ) continue;
      const text = await fs.readFile(checked.full, "utf8");
      if (SECRET_MARKERS.some((marker) => text.includes(marker))) findings.push({ path: childRelative, rule: "secret_marker" });
    }
  }
  await visit(path.resolve(root), "");
  return { findings, valuesIncluded: false };
}

async function git(root, args) {
  try {
    const { stdout } = await execFileAsync("git", ["-C", path.resolve(root), ...args], {
      timeout: 8_000,
      windowsHide: true,
      maxBuffer: 1_000_000,
    });
    return stdout;
  } catch (error) {
    const message = `${error.stderr ?? ""} ${error.message ?? ""}`;
    if (/not a git repository/i.test(message)) fail("not_git", "Рабочая копия не является репозиторием Git.");
    fail("git_failed", "Команда Git не выполнена.");
  }
}

function sha(content) {
  return createHash("sha256").update(content).digest("hex");
}

function clip(text) {
  return String(text).slice(0, 20_000);
}

function fail(code, publicMessage) {
  throw Object.assign(new Error(publicMessage), { code, publicMessage });
}
