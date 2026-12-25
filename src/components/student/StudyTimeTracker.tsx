"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import type { StudyCategory } from "@/lib/study-time-format";
import {
  getStudyContext,
  subscribeStudyActions,
  subscribeStudyContext,
  type StudyActivityContext,
  type StudyModule,
} from "@/lib/study-activity-bus";

interface StudyTimeTrackerProps {
  /** Override category (e.g. "mock" or "practice" inside ExamShell) */
  category?: StudyCategory;
  /** Optional explicit module/test/section metadata */
  module?: StudyModule;
  attemptId?: string;
  testTitle?: string;
  sectionId?: string;
  sectionTitle?: string;
  /** Max time since last genuine study action to still count as active (default 65s; 150s for listening) */
  activeWindowMs?: number;
  /** Max time since any pointer/key interaction before pausing even idle logging (default 10m) */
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
  module,
  attemptId,
  testTitle,
  sectionId,
  sectionTitle,
  activeWindowMs,
  idleCutoffMs = 600_000,
}: StudyTimeTrackerProps) {
  const pathname = usePathname();
  const inferredCategory = category ?? inferCategoryFromPath(pathname);

  const propsCtxRef = useRef<StudyActivityContext>({
    category: inferredCategory,
    module,
    attemptId,
    testTitle,
    sectionId,
    sectionTitle,
  });
  const busCtxRef = useRef<StudyActivityContext | null>(getStudyContext());
  const actionsInWindowRef = useRef<number>(0);
  const lastStudyActionAtRef = useRef<number>(0);
  const lastAnyInteractionAtRef = useRef<number>(0);
  const lastFlushRef = useRef<number>(0);
  const activeWindowMsRef = useRef<number>(
    activeWindowMs ?? (module === "listening" ? 150_000 : 65_000)
  );

  useEffect(() => {
    propsCtxRef.current = {
      category: inferredCategory,
      module,
      attemptId,
      testTitle,
      sectionId,
      sectionTitle,
    };
    activeWindowMsRef.current =
      activeWindowMs ??
      ((module ?? busCtxRef.current?.module) === "listening" ? 150_000 : 65_000);
  }, [
    inferredCategory,
    module,
    attemptId,
    testTitle,
    sectionId,
    sectionTitle,
    activeWindowMs,
  ]);

  useEffect(() => {
    const now = Date.now();
    lastAnyInteractionAtRef.current = now;
    lastFlushRef.current = now;
    // Do NOT seed lastStudyActionAtRef on mount: genuine learning actions must occur
    // (or audio/answers/review clicks) to qualify as active study time.
    lastStudyActionAtRef.current = 0;
    actionsInWindowRef.current = 0;

    const markAnyInteraction = () => {
      lastAnyInteractionAtRef.current = Date.now();
    };

    const unsubActions = subscribeStudyActions((delta) => {
      const t = Date.now();
      actionsInWindowRef.current += delta;
      lastStudyActionAtRef.current = t;
      lastAnyInteractionAtRef.current = t;
    });

    const unsubCtx = subscribeStudyContext((ctx) => {
      busCtxRef.current = ctx;
      if (ctx?.module === "listening" && !activeWindowMs) {
        activeWindowMsRef.current = 150_000;
      }
    });

    const flush = (useBeacon = false) => {
      const current = Date.now();
      const elapsedSec = Math.round((current - lastFlushRef.current) / 1000);
      lastFlushRef.current = current;

      if (elapsedSec < 5) return;

      const actions = actionsInWindowRef.current;
      actionsInWindowRef.current = 0;

      // Stop counting even idle time if the browser tab was abandoned with zero input
      const recentlyInteracted =
        current - lastAnyInteractionAtRef.current <= idleCutoffMs;
      if (!recentlyInteracted && actions === 0) return;

      const merged = {
        ...propsCtxRef.current,
        ...(busCtxRef.current ?? {}),
      };
      // Explicit prop overrides bus only when mounted inside ExamShell
      const effectiveCategory: StudyCategory =
        category ?? busCtxRef.current?.category ?? inferredCategory;
      const effectiveModule = module ?? busCtxRef.current?.module;
      const effectiveAttemptId = attemptId ?? merged.attemptId;
      const effectiveTestTitle = testTitle ?? merged.testTitle;
      const effectiveSectionId = sectionId ?? merged.sectionId;
      const effectiveSectionTitle = sectionTitle ?? merged.sectionTitle;

      const totalSec = Math.min(90, elapsedSec);

      // Determine whether this slice represents genuine active study vs passive/idle time:
      // 1. General pages (Dashboard, Practice catalog, Profile, Lessons) count as idle browsing
      //    unless an explicit study action was emitted.
      // 2. Exam / Practice / Review pages count as active ONLY when a genuine study action
      //    (answer entry, essay typing, reading highlight, audio playback, or review inspection)
      //    occurred within the active window.
      const hasRecentStudyAction =
        actions > 0 ||
        (lastStudyActionAtRef.current > 0 &&
          current - lastStudyActionAtRef.current <= activeWindowMsRef.current);

      const isActiveStudy =
        effectiveCategory !== "general" && hasRecentStudyAction;

      const activeSeconds = isActiveStudy ? totalSec : 0;
      const idleSeconds = isActiveStudy ? 0 : totalSec;

      const payload = JSON.stringify({
        category: effectiveCategory,
        seconds: totalSec,
        activeSeconds,
        idleSeconds,
        actionsCount: actions,
        module: effectiveModule,
        attemptId: effectiveAttemptId,
        testTitle: effectiveTestTitle,
        sectionId: effectiveSectionId,
        sectionTitle: effectiveSectionTitle,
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
        lastAnyInteractionAtRef.current = t;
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
      window.addEventListener(ev, markAnyInteraction, { passive: true });
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        flush(false);
      }
    }, 30_000);

    return () => {
      flush(true);
      unsubActions();
      unsubCtx();
      window.clearInterval(timer);
      for (const ev of events) {
        window.removeEventListener(ev, markAnyInteraction);
      }
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [
    idleCutoffMs,
    category,
    inferredCategory,
    module,
    attemptId,
    testTitle,
    sectionId,
    sectionTitle,
    activeWindowMs,
  ]);

  return null;
}
