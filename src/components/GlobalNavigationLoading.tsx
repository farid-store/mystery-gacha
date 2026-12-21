"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

export function GlobalNavigationLoading() {
  const pathname = usePathname();
  const [active, setActive] = useState(false);
  const safetyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousPath = useRef(pathname);

  const clearTimers = useCallback(() => {
    if (safetyTimer.current) clearTimeout(safetyTimer.current);
    if (finishTimer.current) clearTimeout(finishTimer.current);
    safetyTimer.current = null;
    finishTimer.current = null;
  }, []);

  useEffect(() => {
    const start = () => {
      clearTimers();
      setActive(true);
      safetyTimer.current = setTimeout(() => setActive(false), 15000);
    };
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!(event.target instanceof Element)) return;
      const anchor = event.target.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      start();
    };
    const onPopState = () => start();
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState);
      clearTimers();
    };
  }, [clearTimers]);

  useEffect(() => {
    if (previousPath.current !== pathname) {
      previousPath.current = pathname;
      if (active) {
        if (safetyTimer.current) clearTimeout(safetyTimer.current);
        finishTimer.current = setTimeout(() => setActive(false), 220);
      }
    }
  }, [pathname, active]);

  if (!active) return null;
  return <div className="gb-navigation-progress" role="status" aria-live="polite" aria-label="Memuat halaman"><span /></div>;
}
