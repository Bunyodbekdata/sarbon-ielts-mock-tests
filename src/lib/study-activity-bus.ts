"use client";

import type { StudyCategory } from "./study-time-format";

export type StudyModule = "listening" | "reading" | "writing" | "speaking";

export interface StudyActivityContext {
  category?: StudyCategory;
  module?: StudyModule;
  attemptId?: string;
  testTitle?: string;
  sectionId?: string;
  sectionTitle?: string;
}

type ActionListener = (delta: number) => void;
type ContextListener = (ctx: StudyActivityContext | null) => void;

const actionListeners = new Set<ActionListener>();
const contextListeners = new Set<ContextListener>();
let currentContext: StudyActivityContext | null = null;
let lastAudioBeatAt = 0;

/**
 * Signal that the student performed a genuine learning action
 * (answering a question, typing essay words, highlighting a passage,
 * inspecting a mistake in review, or listening to exam/review audio).
 */
export function emitStudyAction(delta = 1): void {
  const safeDelta = Math.max(1, Math.min(20, Math.round(delta)));
  for (const fn of actionListeners) {
    try {
      fn(safeDelta);
    } catch {}
  }
}

/**
 * Throttled helper for active audio playback (at most once every 10s).
 */
export function emitAudioStudyBeat(): void {
  const now = Date.now();
  if (now - lastAudioBeatAt < 10_000) return;
  lastAudioBeatAt = now;
  emitStudyAction(1);
}

export function setStudyContext(ctx: StudyActivityContext | null): void {
  currentContext = ctx;
  for (const fn of contextListeners) {
    try {
      fn(ctx);
    } catch {}
  }
}

export function getStudyContext(): StudyActivityContext | null {
  return currentContext;
}

export function subscribeStudyActions(fn: ActionListener): () => void {
  actionListeners.add(fn);
  return () => {
    actionListeners.delete(fn);
  };
}

export function subscribeStudyContext(fn: ContextListener): () => void {
  contextListeners.add(fn);
  return () => {
    contextListeners.delete(fn);
  };
}
