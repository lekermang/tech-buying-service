import { readSession } from "./accounts.mjs";
import { completeChat } from "./gateway.mjs";
import { selectModel } from "./orchestrator.mjs";
import { containsPersonalData } from "./policy.mjs";

export async function chatTurn({ accountsFile, sessionsFile, sessionId, text, purpose = "develop", apiKey = "", fetchImpl }) {
  const session = await readSession({ accountsFile, sessionsFile, sessionId });
  if (!session.ok) return session;
  if (typeof text !== "string" || text.trim().length === 0 || text.length > 8_000) {
    return { ok: false, code: "bad_text" };
  }
  const selected = selectModel({ purpose, text });
  if (containsPersonalData(text) && selected.model.tools) {
    return { ok: false, code: "personal_data" };
  }
  try {
    const completion = await completeChat({
      apiKey,
      model: selected.model.id,
      messages: [{ role: "user", content: text }],
      fetchImpl,
    });
    const answer = completion?.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) {
      return { ok: false, code: "empty", model: selected.model.id, published: false };
    }
    return {
      ok: true,
      model: selected.model.id,
      reason: selected.reason,
      published: false,
      text: answer.trim(),
    };
  } catch (error) {
    if (error.code === "missing_key") {
      return { ok: false, code: "missing_key", model: selected.model.id, published: false };
    }
    return { ok: false, code: error.code || "upstream", published: false };
  }
}
