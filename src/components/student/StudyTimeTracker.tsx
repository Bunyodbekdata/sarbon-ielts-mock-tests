"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import type { StudyCategory } from "@/lib/study-time-format";

interface StudyTimeTrackerProps {
  /** Override category (e.g. "mock" inside ExamShell) */
  category?: StudyCategory;
  /** Idle cutoff in ms before pausing tracking (default 90s; 180s during listening exams) */
  idleCutoffMs?: number;
}

function inferCategoryFromPath(pathname: string): StudyCategory {
  if (pathname.startsWith("/student/practice")) return "practice";
  if (pathname.startsWith("/student/results")) return "review";
  if (pathname.startsWith("/student/tests") || pathname.startsWith("/student/exam")) {
    return "mock";
  }
  return "general";
}

export function StudyTimeTracker({
  category,
  idleCutoffMs = 90_000,
}: StudyTimeTrackerProps) {
  const pathname = usePathname();
  const activeCategory = category ?? inferCategoryFromPath(pathname);
  const categoryRef = useRef<StudyCategory>(activeCategory);
  const lastInteractionRef = useRef<number>(0);
  const lastFlushRef = useRef<number>(0);

  useEffect(() => {
    categoryRef.current = activeCategory;
  }, [activeCategory]);

  useEffect(() => {
    const now = Date.now();
    lastInteractionRef.current = now;
    lastFlushRef.current = now;

    const markActive = () => {
      lastInteractionRef.current = Date.now();
    };

    const flush = (useBeacon = false) => {
      const current = Date.now();
      const elapsedSec = Math.round((current - lastFlushRef.current) / 1000);
      lastFlushRef.current = current;

      if (elapsedSec < 5) return;
      if (current - lastInteractionRef.current > idleCutoffMs) return;

      const payload = JSON.stringify({
        category: categoryRef.current,
        seconds: Math.min(90, elapsedSec),
      });

      if (useBeacon && typeof navigator !== "undefined" && navigator.sendBeacon) {
        try {
          const blob = new Blob([payload], { type: "application/json" });
          navigator.sendBeacon("/api/student/study-time", blob);
          return;
        } catch {}
      }

      fetch("/api/student/study-time", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        flush(true);
      } else {
        const t = Date.now();
        lastInteractionRef.current = t;
        lastFlushRef.current = t;
      }
    };

    const onPageHide = () => flush(true);

    const events: Array<keyof WindowEventMap> = [
      "pointerdown",
      "keydown",
      "scroll",
      "touchstart",
    ];
    for (const ev of events) {
      window.addEventListener(ev, markActive, { passive: true });
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        flush(false);
      }
    }, 30_000);

    return () => {
      window.clearInterval(timer);
      for (const ev of events) {
        window.removeEventListener(ev, markActive);
      }
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [idleCutoffMs]);

  return null;
}
