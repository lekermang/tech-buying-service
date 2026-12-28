import { useLayoutEffect, useRef } from "react";
import { atom, type Page } from "./runtime";
import { pathKey } from "./commands";

export function useAtomPage(page: Page) {
  const pathname = typeof window === "undefined" ? "/" : window.location.pathname;
  const key = pathKey(pathname);
  const current = useRef(page);
  useLayoutEffect(() => {
    current.current = page;
  });
  useLayoutEffect(() => atom.bind(key, () => current.current), [key]);
}
