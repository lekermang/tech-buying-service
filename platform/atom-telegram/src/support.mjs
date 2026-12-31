import { randomBytes } from "node:crypto";
import { appendLedger, readLedger } from "../../atlas/src/ledger.mjs";

export async function saveTicket({ supportFile, accountId, text, kind = "support" }) {
  const body = String(text ?? "").trim();
  if (body.length < 3) return { ok: false, code: "empty_ticket" };
  const ticket = {
    id: randomBytes(6).toString("hex"),
    accountId,
    kind,
    text: body.slice(0, 1000),
    status: "open",
    at: new Date().toISOString(),
  };
  await appendLedger(supportFile, ticket);
  return { ok: true, ticket };
}

export async function listTickets({ supportFile, accountId }) {
  const rows = await readLedger(supportFile);
  const items = accountId ? rows.filter((row) => row.accountId === accountId) : rows;
  return { ok: true, items: items.slice(-50).reverse() };
}

export async function saveFavorite({ favoritesFile, accountId, title, text }) {
  const body = String(text ?? "").trim();
  if (!body) return { ok: false, code: "empty_favorite" };
  const item = {
    id: randomBytes(6).toString("hex"),
    accountId,
    title: String(title ?? "Результат").slice(0, 80),
    text: body.slice(0, 2000),
    at: new Date().toISOString(),
  };
  await appendLedger(favoritesFile, item);
  return { ok: true, item };
}

export async function listFavorites({ favoritesFile, accountId }) {
  const rows = await readLedger(favoritesFile);
  return { ok: true, items: rows.filter((row) => row.accountId === accountId).slice(-30).reverse() };
}
