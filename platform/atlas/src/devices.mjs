import { randomUUID } from "node:crypto";
import { appendLedger, readLedger } from "./ledger.mjs";

const ALLOWED = new Set(["status", "notify"]);

export async function pairDevice({ devicesFile, accountId, kind, name, consent }) {
  if (consent !== "СОГЛАСЕН") return { ok: false, code: "consent_required" };
  if (kind !== "computer" && kind !== "phone") return { ok: false, code: "bad_kind" };
  if (!accountId || typeof name !== "string" || name.trim().length < 2) return { ok: false, code: "bad_device" };
  const device = {
    id: randomUUID(),
    accountId,
    kind,
    name: name.trim().slice(0, 80),
    pairedAt: new Date().toISOString(),
    remoteControl: false,
  };
  await appendLedger(devicesFile, device);
  return { ok: true, device };
}

export async function commandDevice({ devicesFile, accountId, deviceId, command }) {
  if (!ALLOWED.has(command)) return { ok: false, code: "command_blocked" };
  const devices = await readLedger(devicesFile);
  const device = devices.find((item) => item.id === deviceId && item.accountId === accountId);
  if (!device) return { ok: false, code: "unknown_device" };
  return {
    ok: true,
    deviceId: device.id,
    command,
    executed: false,
    reason: "Команда принята локально. Удалённое управление устройством не включено.",
  };
}
