export const ATOM_MANIFEST_HREF = "/atom-manifest.json";
export const ATOM_APPLE_TOUCH_ICON = "/atom-ai/pwa/apple-touch-icon.png";
export const ATOM_THEME_COLOR = "#050810";

export type AtomInstallPrompt = {
  prompt: () => Promise<void>;
};

type AtomWindow = Window & { deferredAtomInstall?: AtomInstallPrompt };

export function captureAtomInstallPrompt(event: Event) {
  event.preventDefault();
  (window as AtomWindow).deferredAtomInstall = event as Event & AtomInstallPrompt;
}

export function readAtomInstallPrompt(): AtomInstallPrompt | undefined {
  return (window as AtomWindow).deferredAtomInstall;
}

export async function promptAtomInstall(): Promise<boolean> {
  const promptEvent = readAtomInstallPrompt();
  if (!promptEvent) return false;
  delete (window as AtomWindow).deferredAtomInstall;
  await promptEvent.prompt();
  return true;
}

export function bindAtomInstallListener() {
  const onPrompt = (event: Event) => captureAtomInstallPrompt(event);
  window.addEventListener("beforeinstallprompt", onPrompt);
  return () => window.removeEventListener("beforeinstallprompt", onPrompt);
}

function upsertLink(rel: string, href: string) {
  let link = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement("link");
    link.rel = rel;
    document.head.appendChild(link);
  }
  const previous = link.getAttribute("href");
  link.href = href;
  return { link, previous };
}

export function applyAtomInstallSurface() {
  const manifest = upsertLink("manifest", ATOM_MANIFEST_HREF);
  const apple = upsertLink("apple-touch-icon", ATOM_APPLE_TOUCH_ICON);
  const theme = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
  const previousTheme = theme?.getAttribute("content") ?? null;
  if (theme) theme.setAttribute("content", ATOM_THEME_COLOR);
  const unbind = bindAtomInstallListener();
  return () => {
    unbind();
    if (manifest.previous) manifest.link.href = manifest.previous; else manifest.link.remove();
    if (apple.previous) apple.link.href = apple.previous; else apple.link.remove();
    if (theme && previousTheme) theme.setAttribute("content", previousTheme);
  };
}
