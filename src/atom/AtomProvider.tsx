import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { atom, type AtomRuntime } from "./runtime";

const Ctx = createContext<AtomRuntime>(atom);

export function AtomProvider({ children }: { children: ReactNode }) {
  const value = useMemo(() => atom, []);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAtom() {
  const runtime = useContext(Ctx);
  return useSyncExternalStore(runtime.subscribe, runtime.snapshot, runtime.snapshot);
}

export function useAtomRuntime() {
  return useContext(Ctx);
}
