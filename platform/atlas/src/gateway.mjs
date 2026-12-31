import { POLZA_BASE_URL } from "./roles.mjs";

export async function completeChat({
  apiKey,
  model,
  messages,
  tools,
  fetchImpl = fetch,
  signal,
}) {
  if (!apiKey) {
    throw Object.assign(new Error("Ключ Polza не задан на сервере."), { code: "missing_key" });
  }
  if (!model || !Array.isArray(messages) || messages.length === 0) {
    throw Object.assign(new Error("Некорректный запрос к модели."), { code: "bad_request" });
  }

  const body = { model, messages };
  if (Array.isArray(tools) && tools.length > 0) {
    body.tools = tools;
    body.tool_choice = "auto";
  }

  let response;
  try {
    response = await fetchImpl(`${POLZA_BASE_URL}/chat/completions`, {
      method: "POST",
      signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  } catch (error) {
    throw Object.assign(new Error("Сеть Polza недоступна."), { code: "network", cause: error });
  }

  const raw = await response.text();
  const safe = raw.split(apiKey).join("[redacted]");
  if (!response.ok) {
    throw Object.assign(new Error(`Polza ответила ${response.status}.`), {
      code: "upstream",
      status: response.status,
      detail: safe.slice(0, 500),
    });
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw Object.assign(new Error("Polza вернула не JSON."), { code: "bad_upstream" });
  }
  return parsed;
}

export function toModelTools(names, catalog) {
  const wanted = new Set(names);
  return catalog
    .filter((tool) => wanted.has(tool.name))
    .map((tool) => ({
      type: "function",
      function: {
        name: tool.name,
        description: tool.description,
        parameters: {
          type: "object",
          properties: tool.schema.properties,
          required: tool.schema.required,
          additionalProperties: false,
        },
      },
    }));
}
