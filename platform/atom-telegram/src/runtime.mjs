import path from "node:path";
import { runtimeFiles } from "../../atlas/src/runtime.mjs";

export function telegramFiles(dataDir) {
  const atlas = runtimeFiles(dataDir);
  return {
    ...atlas,
    bindingsFile: path.join(dataDir, "telegram-bindings.json"),
    linksFile: path.join(dataDir, "telegram-links.json"),
    updatesFile: path.join(dataDir, "telegram-updates.json"),
    historyFile: path.join(dataDir, "telegram-history.json"),
    atomProjectsFile: path.join(dataDir, "telegram-projects.json"),
    jobsFile: path.join(dataDir, "telegram-jobs.json"),
    stateFile: path.join(dataDir, "telegram-state.json"),
    notifyFile: path.join(dataDir, "telegram-notify.json"),
    growthFile: path.join(dataDir, "telegram-growth.json"),
    uploadsFile: path.join(dataDir, "telegram-uploads.json"),
    uploadsDir: path.join(dataDir, "uploads"),
    errorsFile: path.join(dataDir, "telegram-errors.json"),
    draftsFile: path.join(dataDir, "telegram-drafts.json"),
    settingsFile: path.join(dataDir, "telegram-settings.json"),
    supportFile: path.join(dataDir, "telegram-support.json"),
    favoritesFile: path.join(dataDir, "telegram-favorites.json"),
    spendFile: path.join(dataDir, "telegram-spend.json"),
    publicUrlFile: path.join(dataDir, "public-url.json"),
    pollLockFile: path.join(dataDir, "poll.lock"),
    backupDir: path.join(dataDir, "../backups"),
  };
}
