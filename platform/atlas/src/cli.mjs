import { projects } from "./projects.mjs";
import { planTask } from "./orchestrator.mjs";
import { CATALOG_CAPTURED_AT, CATALOG_COUNT, roles } from "./roles.mjs";

const [command, ...rest] = process.argv.slice(2);

if (command === "projects") {
  console.log(JSON.stringify(projects, null, 2));
} else if (command === "models") {
  console.log(JSON.stringify({ capturedAt: CATALOG_CAPTURED_AT, count: CATALOG_COUNT, roles }, null, 2));
} else if (command === "plan") {
  const mode = rest[0] ?? "analysis";
  const projectId = rest[1] ?? "atom";
  const text = rest.slice(2).join(" ");
  console.log(JSON.stringify(planTask({ text, mode, projectId, actor: { id: "owner", role: "owner" } }), null, 2));
} else {
  console.log("Команды: projects | models | plan <analysis|develop|publish> <projectId> <текст>");
}
