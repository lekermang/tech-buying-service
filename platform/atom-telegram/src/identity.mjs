import { createTelegramClient, findAccount, issueSession } from "../../atlas/src/accounts.mjs";
import { openCabinet } from "../../atlas/src/cabinet.mjs";
import { bindTelegram, findBinding } from "./linking.mjs";

export async function ensureTelegramActor(files, { telegramUserId, verified }) {
  if (verified !== true) return { ok: false, code: "unverified_telegram" };
  if (!Number.isInteger(telegramUserId) || telegramUserId <= 0) return { ok: false, code: "unverified_telegram" };

  const linked = await findBinding({ bindingsFile: files.bindingsFile, telegramUserId });
  if (linked.ok) {
    const account = await findAccount({ accountsFile: files.accountsFile, accountId: linked.binding.accountId });
    if (!account.ok) return account;
    const session = await issueSession({
      accountsFile: files.accountsFile,
      sessionsFile: files.sessionsFile,
      accountId: account.account.id,
    });
    await openCabinet({ cabinetsFile: files.cabinetsFile, accountId: account.account.id });
    return { ok: true, actor: account.account, session: session.session, linked: true };
  }

  const created = await createTelegramClient({ accountsFile: files.accountsFile });
  await bindTelegram({
    bindingsFile: files.bindingsFile,
    accountId: created.account.id,
    telegramUserId,
    role: "client",
  });
  await openCabinet({ cabinetsFile: files.cabinetsFile, accountId: created.account.id });
  const session = await issueSession({
    accountsFile: files.accountsFile,
    sessionsFile: files.sessionsFile,
    accountId: created.account.id,
  });
  return { ok: true, actor: created.account, session: session.session, linked: false, created: true };
}

export function isolateRole(actor, allowed) {
  if (!actor || !allowed.includes(actor.role)) return { ok: false, code: "forbidden" };
  return { ok: true };
}
