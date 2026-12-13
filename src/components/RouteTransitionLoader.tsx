"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

function RouteTransitionLoaderInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [navigating, setNavigating] = useState(false);
  const [progress, setProgress] = useState(0);
  const timerRef = useRef<number | null>(null);
  const failsafeRef = useRef<number | null>(null);
  const currentUrlRef = useRef<string>("");

  const fullKey = `${pathname}?${searchParams?.toString() || ""}`;

  useEffect(() => {
    currentUrlRef.current = fullKey;
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (failsafeRef.current) window.clearTimeout(failsafeRef.current);

    if (navigating) {
      setProgress(100);
      const doneTimer = window.setTimeout(() => {
        setNavigating(false);
        setProgress(0);
      }, 220);
      return () => window.clearTimeout(doneTimer);
    }
  }, [fullKey]);

  useEffect(() => {
    function handleDocumentClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor) return;

      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) {
        return;
      }
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      try {
        const nextUrl = new URL(anchor.href, window.location.href);
        if (nextUrl.origin !== window.location.origin) return;
        const nextKey = `${nextUrl.pathname}?${nextUrl.searchParams.toString()}`;
        if (nextKey === currentUrlRef.current) return;

        setNavigating(true);
        setProgress(18);

        if (timerRef.current) window.clearInterval(timerRef.current);
        timerRef.current = window.setInterval(() => {
          setProgress((prev) => {
            if (prev >= 88) return prev;
            const step = prev < 50 ? 12 : prev < 75 ? 5 : 2;
            return Math.min(88, prev + step);
          });
        }, 160);

        if (failsafeRef.current) window.clearTimeout(failsafeRef.current);
        failsafeRef.current = window.setTimeout(() => {
          setNavigating(false);
          setProgress(0);
          if (timerRef.current) window.clearInterval(timerRef.current);
        }, 8000);
      } catch {
        // Ignore malformed URLs
      }
    }

    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      document.removeEventListener("click", handleDocumentClick, true);
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (failsafeRef.current) window.clearTimeout(failsafeRef.current);
    };
  }, []);

  if (!navigating && progress === 0) return null;

  return (
    <>
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 z-[120] h-1 bg-transparent pointer-events-none"
      >
        <div
          className="h-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-amber-400 shadow-[0_0_12px_rgba(168,85,247,0.75)] transition-all duration-200 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>

      {navigating && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[120] inline-flex items-center gap-2.5 rounded-full bg-slate-900/95 text-white px-4 py-2 text-xs font-bold shadow-xl border border-white/15 backdrop-blur-md pointer-events-none animate-modal-pop"
        >
          <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
          <span>Cargando...</span>
        </div>
      )}
    </>
  );
}

export function RouteTransitionLoader() {
  return (
    <Suspense fallback={null}>
      <RouteTransitionLoaderInner />
    </Suspense>
  );
}
