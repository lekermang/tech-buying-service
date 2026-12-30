import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { atom } from "./runtime";
import { type Intent } from "./commands";
import { FloatingOrb } from "./Orb";

export type Go = (to: string, options?: { state: { atomSearch: string } }) => void;
export function Controller({ path, allowed, navigate }: { path: string; allowed: boolean; navigate: Go }) {
  const { error } = useSyncExternalStore(atom.subscribe, atom.snapshot, atom.snapshot);
  useLayoutEffect(
    () => () => {
      atom.detach();
    },
    [],
  );
  useLayoutEffect(() => {
    function execute(action: Intent) {
      if (action.kind === "route") {
        const id = action.to.split("#")[1];
        const section = id && path === "/" ? document.getElementById(id) : null;
        if (section) section.scrollIntoView({ behavior: "smooth" });
        else navigate(action.to);
        return "Открываю.";
      }
      if (action.kind === "search") {
        if (path === "/catalog") return "Каталог ещё загружается.";
        navigate("/catalog", { state: { atomSearch: action.query } });
        return "Ищу в каталоге.";
      }
      if (action.kind === "scroll") {
        const d = action.direction;
        if (d === "up" || d === "down")
          window.scrollBy({ top: innerHeight * 0.72 * (d === "up" ? -1 : 1), behavior: "smooth" });
        else
          window.scrollTo({
            top: d === "top" ? 0 : document.documentElement.scrollHeight,
            behavior: "smooth",
          });
        return "";
      }
      return null;
    }
    atom.screen({ path, allowed, execute });
  }, [path, allowed, navigate]);
  useEffect(() => {
    const stop = () => atom.stop();
    window.addEventListener("pagehide", stop);
    const hidden = () => { if (document.hidden) stop(); };
    const identity = (e: StorageEvent) => {
      if (!e.key || e.key === "client_token" || e.key === "employee_token") stop();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("storage", identity);
    return () => {
      window.removeEventListener("pagehide", stop);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("storage", identity);
    };
  }, []);
  if (!allowed) return null;
  return (
    <>
      {path !== "/atom" && path !== "/atom/lab" && path !== "/reliseii" && !path.startsWith("/reliseii/") && <FloatingOrb />}
      {error && (
        <button className="s24-voice-alert" role="alert" onClick={() => atom.stop()}>
          Связь прервалась. Проверьте микрофон и нажмите на шар ещё раз.
        </button>
      )}
    </>
  );
}

// The main staff page mounts this inside its existing authenticated layout.
// Standalone staff pages must independently verify a session before rendering.
export function VerifiedStaff({
  authUrl,
  path,
  navigate,
  token,
  role,
  blocked = false,
}: {
  authUrl: string;
  path: string;
  navigate: Go;
  token?: string;
  role?: string;
  blocked?: boolean;
}) {
  const { voice } = useSyncExternalStore(atom.subscribe, atom.snapshot, atom.snapshot);
  const [verified, setVerified] = useState<string>();
  useLayoutEffect(() => {
    if (!voice || blocked) return;
    let active = true;
    let abort: AbortController | undefined;
    function revoke() {
      setVerified(undefined);
      atom.stop();
    }
    async function verify() {
      abort?.abort();
      const ctrl = (abort = new AbortController());
      const timer = setTimeout(() => ctrl.abort(), 8000);
      try {
        const credential = localStorage.getItem("employee_token");
        if (!credential || (token && token !== credential)) {
          revoke();
          return;
        }
        const r = await fetch(authUrl, {
          headers: { "X-Employee-Token": credential },
          cache: "no-store",
          signal: ctrl.signal,
        });
        const me = r.ok ? await r.json() : null;
        if (!active || abort !== ctrl) return;
        if (
          !me?.id ||
          !me.role ||
          (role && role !== me.role) ||
          credential !== localStorage.getItem("employee_token")
        )
          revoke();
        else setVerified(path);
      } catch {
        if (active && abort === ctrl) revoke();
      } finally {
        clearTimeout(timer);
      }
    }
    const storage = (event: StorageEvent) => {
      if (!event.key || event.key === "employee_token") revoke();
    };
    void verify();
    const timer = setInterval(verify, 60000);
    window.addEventListener("storage", storage);
    window.addEventListener("focus", verify);
    return () => {
      active = false;
      abort?.abort();
      clearInterval(timer);
      window.removeEventListener("storage", storage);
      window.removeEventListener("focus", verify);
      setVerified(undefined);
    };
  }, [path, token, role, blocked, voice, authUrl]);
  return <Controller path={path} navigate={navigate} allowed={voice && !blocked && verified === path} />;
}
