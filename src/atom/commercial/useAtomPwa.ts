import { useEffect } from "react";
import { applyAtomInstallSurface } from "./pwa";

export function useAtomPwa(enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    return applyAtomInstallSurface();
  }, [enabled]);
}
